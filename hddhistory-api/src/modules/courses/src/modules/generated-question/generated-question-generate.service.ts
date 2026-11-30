import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { KgSnapshot } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';
import { KnowledgeGraphSnapshotService } from 'src/modules/knowledge-graph/knowledge-graph-snapshot.service';

import { GeminiQuestionClient } from './ai/gemini-question.client';
import {
  GenerateQuestionsDto,
  ImportGeneratedQuestionsDto,
} from './dto/generated-question.dto';
import {
  GENERATED_QUESTION_PROMPT_VERSION,
  GeneratedQuestionStatus,
} from './enum/generated-question.enum';
import {
  IExportPathsResult,
  IGenerateResult,
  IKeypointCandidate,
  IKgPath,
} from './interface/generated-question.interface';
import { GeneratedQuestionRepository } from './repository/generated-question.repository';
import { ReviewTargetRepository } from './repository/review-target.repository';
import { GeneratedQuestion } from './schema/generated-question.schema';
import { extractKgPaths } from './util/kg-path.extractor';
import { buildConstrainedPrompt } from './util/question-prompt.builder';
import { parseQuestionJson, validateQuestion } from './util/question-validator';
import { pickKeypoint } from './util/review-question.mapper';

const DEFAULT_COUNT = 5;
/** Hai lượt lỗi liên tiếp (thường là 503 quá tải) thì dừng, không đốt hạn mức. */
const MAX_CONSECUTIVE_FAILURES = 2;

/**
 * Sinh câu hỏi nháp: đường đi 1–2 bước trên bản chụp đồ thị trong bộ nhớ →
 * prompt ràng buộc → Gemini → bộ kiểm tra luật → gợi ý keypoint → lưu nháp.
 * Không câu nào tới người học trước khi giáo viên duyệt.
 */
@Injectable()
export class GeneratedQuestionGenerateService {
  private readonly logger = new Logger(GeneratedQuestionGenerateService.name);

  constructor(
    private readonly snapshotService: KnowledgeGraphSnapshotService,
    private readonly client: GeminiQuestionClient,
    private readonly questionRepository: GeneratedQuestionRepository,
    private readonly targetRepository: ReviewTargetRepository,
  ) {}

  /**
   * Đường đi + keypoint ứng viên cho một yêu cầu sinh. Dùng chung cho
   * `generate` (Gemini) và cho xuất/nhập ngoài (`exportPaths`/`importDrafts`),
   * nên cùng seed + cùng đồ thị cho ra đúng các đường đi đó.
   */
  private async resolvePaths(dto: GenerateQuestionsDto) {
    const snapshot = await this.snapshotService.get();
    const anchors: string[] = [];
    if (dto.entityId) {
      if (!snapshot.entities.has(dto.entityId)) {
        throw new NotFoundException(`Không có thực thể ${dto.entityId}`);
      }
      anchors.push(dto.entityId);
    }

    let fixedKeypoint: IKeypointCandidate | null = null;
    if (dto.keypointId) {
      const [brief] = await this.targetRepository.findKeypointBriefs([
        dto.keypointId,
      ]);
      if (!brief) throw new NotFoundException('Không có keypoint này');
      if (!brief.entityIds.length) {
        throw new BadRequestException('Keypoint chưa gắn thực thể đồ thị');
      }
      fixedKeypoint = brief;
      if (!dto.entityId) anchors.push(...brief.entityIds);
    }

    const count = dto.count ?? DEFAULT_COUNT;
    const paths = extractKgPaths(snapshot, {
      count,
      anchorEntityIds: anchors,
      periodId: dto.periodId,
      seed: dto.seed,
    });

    const candidates = fixedKeypoint
      ? [fixedKeypoint]
      : await this.targetRepository.findKeypointsByEntityIds([
          ...new Set(paths.flatMap(p => p.entityIds)),
        ]);

    return { snapshot, count, paths, candidates };
  }

  private buildRow(
    raw: string,
    model: string,
    generator: string | null,
    path: IKgPath,
    candidates: IKeypointCandidate[],
    snapshot: KgSnapshot,
  ): Partial<GeneratedQuestion> {
    const draft = parseQuestionJson(raw);
    const match = pickKeypoint(candidates, path.entityIds);
    return {
      keypointId: match?.keypointId ?? null,
      keypointOverlap: match?.overlap ?? 0,
      entityIds: path.entityIds,
      periodId: path.periodId ?? null,
      kgPath: path.edges,
      facts: path.facts,
      question: draft?.question ?? '',
      options: draft?.options ?? [],
      answer: draft?.answer ?? '',
      explanation: draft?.explanation ?? '',
      usedFacts: draft?.usedFacts ?? [],
      model,
      generator,
      promptVersion: GENERATED_QUESTION_PROMPT_VERSION,
      validation: validateQuestion(draft, path, snapshot),
      status: GeneratedQuestionStatus.DRAFT,
    };
  }

  async generate(dto: GenerateQuestionsDto): Promise<IGenerateResult> {
    if (!this.client.isConfigured()) {
      throw new ServiceUnavailableException('Chưa cấu hình khoá Gemini');
    }

    const { snapshot, count, paths, candidates } = await this.resolvePaths(dto);

    const rows: Partial<GeneratedQuestion>[] = [];
    let failedCalls = 0;
    let consecutive = 0;
    for (const path of paths) {
      let call: { text: string; model: string };
      try {
        call = await this.client.generate(buildConstrainedPrompt(path.facts));
        consecutive = 0;
      } catch (error) {
        failedCalls += 1;
        consecutive += 1;
        this.logger.warn(`Sinh câu lỗi: ${(error as Error).message}`);
        if (consecutive >= MAX_CONSECUTIVE_FAILURES) break;
        continue;
      }
      rows.push(
        this.buildRow(call.text, call.model, null, path, candidates, snapshot),
      );
    }

    const items = await this.questionRepository.insertMany(rows);
    return {
      requested: count,
      pathsFound: paths.length,
      created: items.length,
      failedCalls,
      items,
    };
  }

  /**
   * Xuất đúng đường đi + prompt mà `generate` sẽ gửi Gemini, để một bộ sinh
   * khác (vd tác tử Claude Code) soạn câu. Không gọi LLM, không ghi gì.
   */
  async exportPaths(dto: GenerateQuestionsDto): Promise<IExportPathsResult> {
    const { paths } = await this.resolvePaths(dto);
    return {
      promptVersion: GENERATED_QUESTION_PROMPT_VERSION,
      paths: paths.map((path, index) => ({
        index,
        ...path,
        prompt: buildConstrainedPrompt(path.facts),
      })),
    };
  }

  /**
   * Nhập câu do bộ sinh ngoài soạn. Đường đi được tính lại phía máy chủ từ
   * cùng tham số (seed, count…), không tin đường đi client gửi; mỗi câu qua
   * đúng parse + bộ kiểm tra luật + lưu nháp như câu Gemini, và mang
   * `generator` để luôn tách được khỏi câu Gemini.
   */
  async importDrafts(
    dto: ImportGeneratedQuestionsDto,
  ): Promise<IGenerateResult> {
    if (dto.seed === undefined || dto.seed === null) {
      throw new BadRequestException('Cần seed đã dùng khi gọi /paths');
    }
    const { snapshot, count, paths, candidates } = await this.resolvePaths(dto);
    const rows: Partial<GeneratedQuestion>[] = [];
    let failedCalls = 0;
    for (const item of dto.items) {
      const path = paths[item.pathIndex];
      if (!path) {
        failedCalls += 1;
        continue;
      }
      rows.push(
        this.buildRow(
          item.raw,
          dto.model,
          dto.generator,
          path,
          candidates,
          snapshot,
        ),
      );
    }

    const items = await this.questionRepository.insertMany(rows);
    return {
      requested: count,
      pathsFound: paths.length,
      created: items.length,
      failedCalls,
      items,
    };
  }
}
