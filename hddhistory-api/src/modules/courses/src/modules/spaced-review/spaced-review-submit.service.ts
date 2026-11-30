import { Injectable, Logger } from '@nestjs/common';

import { RequestService } from '@base/service/request.service';

import { SubmitSpacedReviewDto } from './dto/spaced-review.dto';
import { GrsrService } from './grsr/grsr.service';
import { ISpacedReviewSubmitResponse } from './interface/spaced-review.interface';
import { SpacedReviewItemRepository } from './repository/spaced-review-item.repository';
import { SpacedReviewLogRepository } from './repository/spaced-review-log.repository';
import { SpacedReviewUserParamsRepository } from './repository/spaced-review-user-params.repository';
import {
  SpacedReviewScheduler,
  usesFsrs,
} from './schema/spaced-review-log.schema';
import { SpacedReviewConfigService } from './spaced-review-config.service';
import { IPlannedReview, planReview } from './spaced-review.planner';

interface IKeypointResult {
  correct: boolean;
  times: number[];
}

@Injectable()
export class SpacedReviewSubmitService {
  private readonly logger = new Logger(SpacedReviewSubmitService.name);

  constructor(
    private readonly spacedReviewItemRepository: SpacedReviewItemRepository,
    private readonly logRepository: SpacedReviewLogRepository,
    private readonly userParamsRepository: SpacedReviewUserParamsRepository,
    private readonly configService: SpacedReviewConfigService,
    private readonly requestService: RequestService,
    private readonly grsrService: GrsrService,
  ) {}

  /**
   * Chỉ dời lịch những keypoint đang đến hạn: gửi lại cùng một kết quả (mạng
   * chập chờn, bấm hai lần) không đẩy keypoint ra xa thêm một bậc nữa.
   */
  async submit(
    dto: SubmitSpacedReviewDto,
  ): Promise<ISpacedReviewSubmitResponse> {
    const userId = this.requestService.user.id.toString();
    // Nạp lại config (≤10 s cache) để đồng hồ test đổi trên admin có hiệu lực.
    await this.configService.current();
    const now = new Date();

    // Một keypoint xuất hiện nhiều lần thì chỉ cần một lần sai là sai.
    const byKeypoint = new Map<string, IKeypointResult>();
    for (const result of dto.results ?? []) {
      const entry = byKeypoint.get(result.keypointId) ?? {
        correct: true,
        times: [],
      };
      entry.correct = entry.correct && result.correct;
      if (result.responseTimeMs != null)
        entry.times.push(result.responseTimeMs);
      byKeypoint.set(result.keypointId, entry);
    }

    const due = await this.spacedReviewItemRepository.findDueByKeypointIds(
      userId,
      Array.from(byKeypoint.keys()),
      now,
    );

    const scheduler = await this.schedulerInUse();
    const isGrsr = scheduler === SpacedReviewScheduler.GRSR;
    const weights = usesFsrs(scheduler) ? await this.weightsOf(userId) : null;
    const retention = isGrsr
      ? (await this.configService.grsrParams()).targetRetention
      : undefined;

    const planned: IPlannedReview[] = due.map(item => {
      const result = byKeypoint.get(item.keypointId);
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
        retention,
        now,
      });
    });

    await this.spacedReviewItemRepository.applyReviews(
      userId,
      planned.map(p => p.update),
      now,
    );
    await this.writeLogs(planned);

    // GRSR: keypoint sai kéo các keypoint liên quan trên đồ thị về sớm hơn.
    const propagated = isGrsr
      ? await this.grsrService.propagate({
          userId,
          failedKeypointIds: planned
            .filter(p => !p.update.correct)
            .map(p => p.update.keypointId),
          reviewedKeypointIds: Array.from(byKeypoint.keys()),
          weights,
          now,
        })
      : 0;

    return {
      updated: planned.length,
      ...(isGrsr ? { propagated } : {}),
      nextDueAt: await this.spacedReviewItemRepository.findNextDueAt(userId),
    };
  }

  /** Ghi log không bao giờ được làm hỏng lần nộp bài. */
  async writeLogs(planned: IPlannedReview[]): Promise<void> {
    try {
      await this.logRepository.insertRows(planned.map(p => p.log));
    } catch (error: any) {
      this.logger.error(`spaced_review_logs write failed: ${error?.message}`);
    }
  }

  /** Lỗi đọc config → Leitner (lịch cũ, an toàn nhất). */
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
