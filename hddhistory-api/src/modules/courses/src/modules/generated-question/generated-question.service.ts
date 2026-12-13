import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { IUserMeta } from '@base/database/mongodb/abstract.interface';
import { RequestService } from '@base/service/request.service';

import {
  ListGeneratedQuestionsDto,
  RejectGeneratedQuestionDto,
  UpdateGeneratedQuestionDto,
} from './dto/generated-question.dto';
import { GeneratedQuestionStatus } from './enum/generated-question.enum';
import { GeneratedQuestionPublishService } from './generated-question-publish.service';
import { GeneratedQuestionGraph } from './generated-question.graph';
import { GeneratedQuestionRepository } from './repository/generated-question.repository';
import { ReviewTargetRepository } from './repository/review-target.repository';
import { GeneratedQuestion } from './schema/generated-question.schema';

/** Duyệt câu sinh tự động: xem, sửa, duyệt (đăng), từ chối. */
@Injectable()
export class GeneratedQuestionService {
  constructor(
    private readonly questionRepository: GeneratedQuestionRepository,
    private readonly targetRepository: ReviewTargetRepository,
    private readonly publishService: GeneratedQuestionPublishService,
    private readonly graph: GeneratedQuestionGraph,
    private readonly requestService: RequestService,
  ) {}

  private actor(): IUserMeta | null {
    const user = this.requestService.user;
    if (!user) return null;
    return { _id: user._id ?? (user.id as any), name: user.name, email: user.email };
  }

  async list(dto: ListGeneratedQuestionsDto) {
    const [page, counts] = await Promise.all([
      this.questionRepository.list(dto),
      this.questionRepository.countByStatus(),
    ]);
    return { ...page, items: await this.withKeypoints(page.items), counts };
  }

  async get(id: string) {
    const [item] = await this.withKeypoints([await this.mustFind(id)]);
    return item;
  }

  /** Sửa nội dung/keypoint → về nháp, chạy lại bộ kiểm tra luật. */
  async update(id: string, dto: UpdateGeneratedQuestionDto) {
    const current = await this.mustFind(id);
    if (current.status === GeneratedQuestionStatus.APPROVED) {
      throw new ConflictException(
        'Câu đã đăng vào bài tập của keypoint; sửa ở trang bài tập',
      );
    }

    const next = { ...current, ...this.pick(dto) };
    const patch: Partial<GeneratedQuestion> = {
      ...this.pick(dto),
      status: GeneratedQuestionStatus.DRAFT,
      rejectReason: null,
      editedBy: this.actor(),
      editedAt: new Date(),
    };
    try {
      patch.validation = await this.graph.validateDraft(
        {
          question: next.question,
          options: next.options,
          answer: next.answer,
          explanation: next.explanation,
        },
        { facts: next.facts ?? [], entityIds: next.entityIds ?? [] },
      );
    } catch {
      // Đồ thị tạm không đọc được: giữ kết quả kiểm tra cũ, không chặn việc sửa.
    }

    await this.questionRepository.updateFields(id, patch);
    return this.get(id);
  }

  async approve(id: string) {
    const current = await this.mustFind(id);
    if (current.status === GeneratedQuestionStatus.APPROVED) {
      return this.get(id);
    }
    if (!current.keypointId) {
      throw new BadRequestException('Chọn keypoint trước khi duyệt');
    }
    const options = current.options.map(o => o.trim());
    if (
      options.length !== 4 ||
      new Set(options).size !== 4 ||
      !options.includes(current.answer.trim())
    ) {
      throw new BadRequestException('Cần đúng 4 phương án khác nhau và đáp án là một trong số đó');
    }

    const published = await this.publishService.publish(current, current.keypointId);
    await this.questionRepository.markApproved(id, {
      reviewedBy: this.actor(),
      reviewedAt: new Date(),
      rejectReason: null,
      publishedLearningItemId: published.learningItemId,
      publishedQuestionId: published.exerciseId,
    });
    return this.get(id);
  }

  async reject(id: string, dto: RejectGeneratedQuestionDto) {
    const current = await this.mustFind(id);
    if (current.status === GeneratedQuestionStatus.APPROVED) {
      throw new ConflictException('Câu đã đăng; gỡ ở trang bài tập của keypoint');
    }
    await this.questionRepository.updateFields(id, {
      status: GeneratedQuestionStatus.REJECTED,
      rejectReason: dto.reason?.trim() || null,
      reviewedBy: this.actor(),
      reviewedAt: new Date(),
    });
    return this.get(id);
  }

  private pick(dto: UpdateGeneratedQuestionDto): Partial<GeneratedQuestion> {
    const out: Partial<GeneratedQuestion> = {};
    if (dto.question !== undefined) out.question = dto.question.trim();
    if (dto.options !== undefined) out.options = dto.options.map(o => o.trim());
    if (dto.answer !== undefined) out.answer = dto.answer.trim();
    if (dto.explanation !== undefined) out.explanation = dto.explanation.trim();
    if (dto.keypointId !== undefined) out.keypointId = dto.keypointId || null;
    return out;
  }

  private async mustFind(id: string): Promise<GeneratedQuestion> {
    const row = await this.questionRepository.findLeanById(id);
    if (!row) throw new NotFoundException('Không có câu hỏi này');
    return row;
  }

  /** Gắn tiêu đề keypoint để trang duyệt hiển thị mà không gọi thêm. */
  private async withKeypoints(items: GeneratedQuestion[]) {
    const ids = [...new Set(items.map(i => i.keypointId).filter(Boolean))] as string[];
    const briefs = await this.targetRepository.findKeypointBriefs(ids);
    const byId = new Map(briefs.map(b => [b._id, b]));
    return items.map(i => ({
      ...i,
      keypoint: i.keypointId ? byId.get(i.keypointId) ?? null : null,
    }));
  }
}
