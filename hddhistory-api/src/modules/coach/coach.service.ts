import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { KeypointRepository } from 'src/modules/courses/src/modules/keypoint/repository/keypoint.repository';
import { KgSnapshot } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';
import { KnowledgeGraphSnapshotService } from 'src/modules/knowledge-graph/knowledge-graph-snapshot.service';

import { linkQuestion } from './answer/link-question';
import { buildTurnOutcome } from './answer/turn-outcomes';
import { COACH_QUESTION_MAX_LENGTH, CreateCoachConversationDto } from './dto/coach-request.dto';
import { COACH_ENGINE } from './enum/coach.enum';
import { CoachConversationView, CoachTurnView, ICoachConfig } from './interface/coach.interface';
import { HistoryCoachConfigRepository } from './repository/history-coach-config.repository';
import { HistoryCoachConversationRepository } from './repository/history-coach-conversation.repository';
import { HistoryCoachTurnRepository } from './repository/history-coach-turn.repository';
import { HistoryCoachConversation } from './schema/history-coach-conversation.schema';
import { toConversationView, toTurnView } from './util/coach-view.mapper';
import { resolveConversationContext } from './util/conversation-context';
import { startOfVietnamDay } from './util/vietnam-day.util';

export const COACH_DISABLED_MESSAGE = 'Coach đang tạm nghỉ';
export const COACH_CONVERSATION_NOT_FOUND_MESSAGE =
  'Không tìm thấy cuộc trò chuyện';

/** Tối đa seed mỗi lượt. */
const MAX_SEEDS = 3;
/** Số lượt trả về khi đọc lại một cuộc trò chuyện (mới nhất). */
const MAX_HISTORY_TURNS = 100;

/**
 * Coach lịch sử phía người học: mở cuộc trò chuyện, đọc lại, và một lượt hỏi
 * (design §5c–§5d).
 *
 * Căn cứ duy nhất là đồ thị tri thức, và không có LLM nào trong đường đi:
 * câu hỏi → thực thể (tên, bí danh, ngày tháng; luật phạm vi) → loại câu hỏi
 * (luật cụm từ) → dữ kiện trả lời nó → câu tiếng Việt từ mẫu, mỗi câu dẫn
 * `[n]` tới dữ kiện → gợi ý hỏi tiếp từ láng giềng trong đồ thị.
 */
@Injectable()
export class CoachService {
  constructor(
    private readonly configRepository: HistoryCoachConfigRepository,
    private readonly conversationRepository: HistoryCoachConversationRepository,
    private readonly turnRepository: HistoryCoachTurnRepository,
    private readonly keypointRepository: KeypointRepository,
    private readonly snapshotService: KnowledgeGraphSnapshotService,
  ) {}

  async getStatus(): Promise<{ enabled: boolean }> {
    const config = await this.configRepository.getConfig();
    return { enabled: config.enabled };
  }

  async createConversation(
    userId: string,
    dto: CreateCoachConversationDto,
  ): Promise<CoachConversationView> {
    await this.requireEnabled();

    const { snapshot, ...context } = await resolveConversationContext(
      dto,
      this.snapshotService,
      this.keypointRepository,
    );
    const conversation = await this.conversationRepository.createConversation({
      userId,
      ...context,
    });

    return toConversationView(conversation, [], snapshot);
  }

  async getConversation(
    userId: string,
    conversationId: string,
  ): Promise<CoachConversationView> {
    await this.requireEnabled();
    const conversation = await this.requireConversation(userId, conversationId);
    const turns = await this.turnRepository.findLatestByConversation(
      conversation._id,
      MAX_HISTORY_TURNS,
    );
    return toConversationView(conversation, turns, await this.snapshotOrNull());
  }

  async ask(
    userId: string,
    conversationId: string,
    text: string,
  ): Promise<CoachTurnView> {
    const startedAt = Date.now();
    const question = (text ?? '').trim();
    if (!question) throw new BadRequestException('Câu hỏi không được để trống');
    if (question.length > COACH_QUESTION_MAX_LENGTH) {
      throw new BadRequestException(
        `Câu hỏi tối đa ${COACH_QUESTION_MAX_LENGTH} ký tự`,
      );
    }

    // 1. Bật, quyền sở hữu, giới hạn ngày.
    const config = await this.requireEnabled();
    const conversation = await this.requireConversation(userId, conversationId);
    await this.enforceDailyLimit(userId, config.dailyQuestionLimit);

    // 2. Bản chụp đồ thị (503 nếu chưa từng nạp được).
    const snapshot = await this.snapshotService.get();

    // 3–9. Nhận diện, chọn dữ kiện, viết câu trả lời — thuần, không I/O.
    const link = linkQuestion(question, conversation, snapshot, MAX_SEEDS);
    const outcome = buildTurnOutcome(question, link, conversation, snapshot);

    // 10. Lưu.
    const turn = await this.turnRepository.createTurn({
      conversationId: conversation._id,
      userId,
      question,
      linkMethod: link.method,
      seedEntityIds: link.seeds,
      facts: outcome.facts,
      citedFacts: outcome.citedFacts,
      answer: outcome.answer,
      status: outcome.status,
      followUpEntityIds: outcome.followUpEntityIds,
      suggestions: outcome.suggestions,
      validationErrors: [],
      model: COACH_ENGINE,
      latencyMs: Date.now() - startedAt,
    });
    await this.conversationRepository.recordTurn(
      conversation._id,
      link.seeds.length ? link.seeds : null,
    );

    return toTurnView(turn, snapshot);
  }

  // -------------------------------------------------------------------------
  // Kiểm tra đầu vào
  // -------------------------------------------------------------------------

  private async requireEnabled(): Promise<ICoachConfig> {
    const config = await this.configRepository.getConfig();
    if (!config.enabled) throw new ForbiddenException(COACH_DISABLED_MESSAGE);
    return config;
  }

  private async requireConversation(
    userId: string,
    conversationId: string,
  ): Promise<HistoryCoachConversation> {
    const conversation = await this.conversationRepository.findOwned(
      conversationId,
      userId,
    );
    if (!conversation) {
      throw new NotFoundException(COACH_CONVERSATION_NOT_FOUND_MESSAGE);
    }
    return conversation;
  }

  private async enforceDailyLimit(userId: string, limit: number): Promise<void> {
    const asked = await this.turnRepository.countByUserSince(
      userId,
      startOfVietnamDay(),
    );
    if (asked >= limit) {
      throw new HttpException(
        `Hôm nay bạn đã hỏi đủ ${limit} câu, mai hỏi tiếp nhé`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Đọc lại lịch sử không được chết theo Neo4j — thiếu bản chụp thì trả thiếu tên. */
  private async snapshotOrNull(): Promise<KgSnapshot | null> {
    try {
      return await this.snapshotService.get();
    } catch {
      return null;
    }
  }
}
