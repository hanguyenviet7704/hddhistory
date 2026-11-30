import { Injectable, Logger } from '@nestjs/common';

import { GrsrService } from './grsr/grsr.service';
import { SpacedReviewUserParamsRepository } from './repository/spaced-review-user-params.repository';
import { SpacedReviewItem } from './schema/spaced-review-item.schema';
import { SpacedReviewScheduler } from './schema/spaced-review-log.schema';
import { SpacedReviewConfigService } from './spaced-review-config.service';

/** Một phiên ~3 phút: tối đa 5 keypoint × 2 câu. */
export const MAX_KEYPOINTS_PER_SESSION = 5;
export const MAX_QUESTIONS_PER_KEYPOINT = 2;

export interface IChosenSession {
  items: SpacedReviewItem[];
  /** Chỉ GRSR: ngân sách và ước lượng thời gian phiên (giây). */
  budgetSeconds?: number;
  estimatedSeconds?: number;
}

/**
 * Chọn keypoint cho phiên hôm nay từ các keypoint đến hạn hỏi được (đã xếp
 * hạn sớm nhất trước).
 *
 * - Leitner / FSRS: 5 keypoint đầu hàng — y như trước.
 * - GRSR: tham lam theo lợi ích / thời gian dưới ngân sách T_max. Lỗi bất kỳ
 *   → quay về cách chọn cũ.
 */
@Injectable()
export class SpacedReviewSessionService {
  private readonly logger = new Logger(SpacedReviewSessionService.name);

  constructor(
    private readonly configService: SpacedReviewConfigService,
    private readonly userParamsRepository: SpacedReviewUserParamsRepository,
    private readonly grsrService: GrsrService,
  ) {}

  async choose(
    userId: string,
    askable: SpacedReviewItem[],
    questionCount: (keypointId: string) => number,
    now: Date,
  ): Promise<IChosenSession> {
    const fallback = { items: askable.slice(0, MAX_KEYPOINTS_PER_SESSION) };
    if (!askable.length || !(await this.isGrsr())) return fallback;

    const weights = await this.userParamsRepository
      .findWeights(userId)
      .catch(() => null);
    const result = await this.grsrService.session({
      userId,
      due: askable as any,
      questionCount: id =>
        Math.min(MAX_QUESTIONS_PER_KEYPOINT, questionCount(id)),
      weights,
      now,
    });
    if (!result?.picks.length) return fallback;

    const byId = new Map(askable.map(item => [item.keypointId, item]));

    return {
      items: result.picks.map(pick => byId.get(pick.keypointId)),
      budgetSeconds: result.budgetSeconds,
      estimatedSeconds: Math.round(result.usedSeconds),
    };
  }

  private async isGrsr(): Promise<boolean> {
    try {
      return (
        (await this.configService.current()).scheduler ===
        SpacedReviewScheduler.GRSR
      );
    } catch (error: any) {
      this.logger.error(`spaced-review config read failed: ${error?.message}`);

      return false;
    }
  }
}

export const pickRandom = <T>(items: T[], limit: number): T[] => {
  if (items.length <= limit) return items;

  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled.slice(0, limit);
};
