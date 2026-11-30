import { ratingFor } from './fsrs/fsrs-rating';
import { fsrsReview, IFsrsState, predictRecall } from './fsrs/fsrs-scheduler';
import { SpacedReviewLogRow } from './repository/spaced-review-log.repository';
import {
  SpacedReviewScheduler,
  usesFsrs,
} from './schema/spaced-review-log.schema';
import { dayMs } from './spaced-review.clock';
import { nextReview } from './spaced-review.schedule';


type ItemLike = Record<string, any>;

export interface IReviewUpdate {
  keypointId: string;
  step: number;
  dueAt: Date;
  correct: boolean;
  fsrs?: IFsrsState;
}

export interface IPlannedReview {
  update: IReviewUpdate;
  log: SpacedReviewLogRow;
}

/**
 * Tính lịch mới + dòng log cho MỘT keypoint, không chạm DB.
 *
 * Dưới FSRS, `step` Leitner vẫn được cập nhật song song để tắt FSRS (quay về
 * Leitner) không làm lịch nhảy lung tung.
 */
export const planReview = (args: {
  userId: string;
  item: ItemLike;
  correct: boolean;
  responseTimeMs?: number | null;
  scheduler: SpacedReviewScheduler;
  weights?: readonly number[] | null;
  /** R_target của GRSR; bỏ trống → mặc định FSRS (0.9). */
  retention?: number;
  now: Date;
}): IPlannedReview => {
  const { userId, item, correct, scheduler, now } = args;
  const weights = args.weights ?? undefined;
  const responseTimeMs = args.responseTimeMs ?? null;
  const rating = ratingFor(correct, responseTimeMs);
  const leitner = nextReview(item.step, correct, now);

  let update: IReviewUpdate = { keypointId: item.keypointId, correct, ...leitner };
  let predictedRecall: number | null;

  if (usesFsrs(scheduler)) {
    const outcome = fsrsReview(item, rating, now, weights, args.retention);
    update = { ...update, dueAt: outcome.dueAt, fsrs: outcome.state };
    predictedRecall = outcome.predictedRecall;
  } else {
    predictedRecall = predictRecall(item, now, weights);
  }

  const last = item.lastReviewedAt ? new Date(item.lastReviewedAt) : null;

  return {
    update,
    log: {
      userId,
      keypointId: item.keypointId,
      itemId: item._id ? String(item._id) : null,
      reviewedAt: now,
      correct,
      rating,
      responseTimeMs,
      elapsedDays: last ? (now.getTime() - last.getTime()) / dayMs() : null,
      scheduler,
      predictedRecall,
      previousDueAt: item.dueAt ? new Date(item.dueAt) : null,
      nextDueAt: update.dueAt,
    },
  };
};
