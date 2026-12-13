import { Injectable, Logger } from '@nestjs/common';
import { Types } from 'mongoose';

import { RequestService } from '@base/service/request.service';

import { SubmitSpacedReviewDto } from './dto/spaced-review.dto';
import { ISpacedReviewSubmitResponse } from './interface/spaced-review.interface';
import { SpacedReviewLogRepository } from './repository/spaced-review-log.repository';
import { SpacedReviewQuestionRepository } from './repository/spaced-review-question.repository';
import { SpacedReviewUserParamsRepository } from './repository/spaced-review-user-params.repository';
import {
  SpacedReviewLogContext,
  SpacedReviewScheduler,
  usesFsrs,
} from './schema/spaced-review-log.schema';
import { SpacedReviewConfigService } from './spaced-review-config.service';
import {
  IOutsideAnswer,
  IPlannedReview,
  planOutsideAnswers,
  planReview,
} from './spaced-review.planner';

interface ISessionResult {
  correct: boolean;
  times: number[];
}

/**
 * Mọi chỗ ghi lịch ôn theo câu:
 * - `submit`: kết quả phiên "Ôn tập hôm nay" (quy tắc 2).
 * - `recordOutsideAnswers`: câu trả lời ở bài học / luyện đề / màn luyện tập
 *   (quy tắc 1 + 3).
 */
@Injectable()
export class SpacedReviewSubmitService {
  private readonly logger = new Logger(SpacedReviewSubmitService.name);

  constructor(
    private readonly questionRepository: SpacedReviewQuestionRepository,
    private readonly logRepository: SpacedReviewLogRepository,
    private readonly userParamsRepository: SpacedReviewUserParamsRepository,
    private readonly configService: SpacedReviewConfigService,
    private readonly requestService: RequestService,
  ) {}

  /**
   * Quy tắc 2: trong phiên, mỗi câu đã trả lời là một lần ôn — sai → Again,
   * đúng → Hard/Good/Easy theo thời gian trả lời (`ratingFor`).
   *
   * Chỉ dời lịch những câu đang đến hạn: gửi lại cùng một kết quả (mạng chập
   * chờn, bấm hai lần) không đẩy câu ra xa thêm một bậc nữa.
   */
  async submit(
    dto: SubmitSpacedReviewDto,
  ): Promise<ISpacedReviewSubmitResponse> {
    const userId = this.requestService.user.id.toString();
    // Nạp lại config (≤10 s cache) để đồng hồ test đổi trên admin có hiệu lực.
    await this.configService.current();
    const now = new Date();

    // Một câu gửi nhiều lần: một lần sai là sai, thời gian lấy trung bình.
    const byQuestion = new Map<string, ISessionResult>();
    for (const result of dto.results ?? []) {
      const entry = byQuestion.get(result.questionKey) ?? {
        correct: true,
        times: [],
      };
      entry.correct = entry.correct && result.correct;
      if (result.responseTimeMs != null) {
        entry.times.push(result.responseTimeMs);
      }
      byQuestion.set(result.questionKey, entry);
    }

    const due = await this.questionRepository.findDueByKeys(
      userId,
      Array.from(byQuestion.keys()),
      now,
    );

    const scheduler = await this.schedulerInUse();
    const weights = usesFsrs(scheduler) ? await this.weightsOf(userId) : null;

    const planned: IPlannedReview[] = due.map(item => {
      const result = byQuestion.get(item.questionKey);
      const times = result?.times ?? [];

      return planReview({
        userId,
        item,
        correct: result?.correct ?? false,
        responseTimeMs: times.length
          ? Math.round(times.reduce((a, b) => a + b, 0) / times.length)
          : null,
        scheduler,
        weights,
        now,
        context: SpacedReviewLogContext.SESSION,
      });
    });

    await this.questionRepository.applyReviews(
      userId,
      planned.map(p => p.update),
      now,
    );
    await this.writeLogs(planned.map(p => p.log));

    return {
      updated: planned.length,
      nextDueAt: await this.questionRepository.findNextDueAt(userId),
    };
  }

  /**
   * Quy tắc 1 + 3, cho câu trả lời ngoài phiên ôn (bài học, luyện đề, màn
   * luyện tập — `SpacedReviewPracticeService`): câu chưa có lịch → vào lịch
   * (lần ôn đầu Good nếu đúng, Again nếu sai); câu đã có lịch mà SAI → một lần
   * ôn Again; đã có lịch mà ĐÚNG → không đổi gì.
   *
   * Không bao giờ ném lỗi: lịch ôn là phụ, không được làm hỏng lần nộp bài
   * học/đề thi gọi nó.
   */
  async recordOutsideAnswers(
    userId: string,
    context:
      | SpacedReviewLogContext.LESSON
      | SpacedReviewLogContext.EXAM
      | SpacedReviewLogContext.PRACTICE,
    answers: IOutsideAnswer[],
  ): Promise<{ created: number; reviewed: number }> {
    const none = { created: 0, reviewed: 0 };
    const keys = [...new Set(answers.map(a => a?.questionKey))].filter(
      Boolean,
    );
    if (!userId || !keys.length) return none;

    try {
      // Nạp lại config (đồng hồ test); lỗi thì `schedulerInUse` tự lùi về Leitner.
      await this.configService.current().catch(() => undefined);
      const now = new Date();
      const [existing, scheduler] = await Promise.all([
        this.questionRepository.findByKeys(userId, keys),
        this.schedulerInUse(),
      ]);
      const weights = usesFsrs(scheduler) ? await this.weightsOf(userId) : null;

      const { entries, reviews } = planOutsideAnswers({
        userId,
        answers,
        existing,
        scheduler,
        weights,
        now,
        context,
      });

      // _id có trước để dòng log trỏ được về dòng lịch vừa tạo.
      for (const entry of entries) {
        const id = new Types.ObjectId();
        (entry.row as any)._id = id;
        entry.log.itemId = String(id);
      }

      await this.questionRepository.insertNew(entries.map(e => e.row));
      await this.questionRepository.applyReviews(
        userId,
        reviews.map(r => r.update),
        now,
      );
      await this.writeLogs([
        ...entries.map(e => e.log),
        ...reviews.map(r => r.log),
      ]);

      return { created: entries.length, reviewed: reviews.length };
    } catch (error: any) {
      this.logger.error(
        `spaced-review ${context} answers not recorded: ${error?.message}`,
      );

      return none;
    }
  }

  /** Ghi log không bao giờ được làm hỏng lần nộp bài. */
  private async writeLogs(rows: IPlannedReview['log'][]): Promise<void> {
    try {
      await this.logRepository.insertRows(rows);
    } catch (error: any) {
      this.logger.error(`spaced_review_logs write failed: ${error?.message}`);
    }
  }

  /** Lỗi đọc config → Leitner (lịch đơn giản, an toàn nhất). */
  private async schedulerInUse(): Promise<SpacedReviewScheduler> {
    try {
      return (
        (await this.configService.current()).scheduler ??
        SpacedReviewScheduler.LEITNER
      );
    } catch (error: any) {
      this.logger.error(`spaced-review config read failed: ${error?.message}`);

      return SpacedReviewScheduler.LEITNER;
    }
  }

  private async weightsOf(userId: string): Promise<number[] | null> {
    try {
      return await this.userParamsRepository.findWeights(userId);
    } catch (error: any) {
      this.logger.error(`user FSRS params read failed: ${error?.message}`);

      return null;
    }
  }
}
