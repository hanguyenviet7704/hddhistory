import { Card, createEmptyCard, fsrs, FSRS, Grade, State } from 'ts-fsrs';

import {
  FSRS_DEFAULT_WEIGHTS,
  FSRS_DESIRED_RETENTION,
  FSRS_MAXIMUM_INTERVAL_DAYS,
} from './fsrs.params';
import { dayMs, fromFsrsClock, toFsrsClock } from '../spaced-review.clock';
import { addDays, REVIEW_INTERVAL_DAYS } from '../spaced-review.schedule';

/** Trạng thái FSRS lưu kèm lịch ôn (các trường tuỳ chọn, thêm sau). */
export interface IFsrsState {
  fsrsStability: number;
  fsrsDifficulty: number;
  /** ts-fsrs `State`: 0 New, 1 Learning, 2 Review, 3 Relearning. */
  fsrsState: number;
  fsrsReps: number;
  fsrsLapses: number;
  fsrsLastReview: Date;
}

/** Phần lịch Leitner cần để khởi tạo FSRS cho keypoint chưa từng chạy FSRS. */
export interface ILeitnerHistory {
  step?: number;
  reviewCount?: number;
  lapses?: number;
  lastReviewedAt?: Date | null;
  dueAt?: Date | null;
}

export interface IFsrsOutcome {
  state: IFsrsState;
  dueAt: Date;
  /** Xác suất nhớ ngay trước lần ôn này (null nếu chưa có trạng thái). */
  predictedRecall: number | null;
}

const schedulers = new Map<string, FSRS>();

/**
 * Một FSRS cho mỗi (bộ trọng số, xác suất nhớ mục tiêu); không fuzz và không
 * bước học ngắn hạn. `retention` chỉ khác mặc định khi lịch GRSR đặt R_target.
 */
export const schedulerFor = (
  weights?: readonly number[],
  retention: number = FSRS_DESIRED_RETENTION,
): FSRS => {
  const w = weights?.length ? weights : FSRS_DEFAULT_WEIGHTS;
  const key = `${w.join(',')}|${retention}`;
  let scheduler = schedulers.get(key);
  if (!scheduler) {
    scheduler = fsrs({
      w: [...w],
      request_retention: retention,
      maximum_interval: FSRS_MAXIMUM_INTERVAL_DAYS,
      enable_fuzz: false,
      // Phiên ôn tính theo ngày: tắt bước học tính bằng phút.
      enable_short_term: false,
    });
    schedulers.set(key, scheduler);
  }

  return scheduler;
};

export const hasFsrsState = (item: Partial<IFsrsState>): boolean =>
  Number(item?.fsrsStability) > 0 && item?.fsrsLastReview != null;

/**
 * Thẻ ts-fsrs ở "giờ ảo" (`toFsrsClock`): `due` truyền vào đã ở giờ ảo,
 * `last_review` (giờ thật trong DB) được đổi theo.
 */
export const toCard = (s: IFsrsState, due: Date): Card => ({
  due,
  stability: s.fsrsStability,
  difficulty: s.fsrsDifficulty,
  // Bỏ qua: ts-fsrs tự tính lại từ `last_review`.
  elapsed_days: 0,
  scheduled_days: 0,
  learning_steps: 0,
  reps: s.fsrsReps,
  lapses: s.fsrsLapses,
  state: s.fsrsState as State,
  last_review: toFsrsClock(new Date(s.fsrsLastReview)),
});

const fromCard = (card: Card, now: Date): IFsrsState => ({
  fsrsStability: card.stability,
  fsrsDifficulty: card.difficulty,
  fsrsState: card.state,
  fsrsReps: card.reps,
  fsrsLapses: card.lapses,
  fsrsLastReview: card.last_review ? fromFsrsClock(card.last_review) : now,
});

/**
 * Leitner → FSRS lần đầu. Chưa ôn lần nào → thẻ mới. Đã ôn → coi khoảng
 * Leitner hiện tại là độ bền (stability), độ khó tăng theo tỉ lệ ôn sai
 * (4 khi chưa sai lần nào, tới 10 khi sai mọi lần), lần ôn gần nhất là
 * `lastReviewedAt` (thiếu thì lùi từ `dueAt` một khoảng bậc hiện tại).
 */
export const initFromLeitner = (
  item: ILeitnerHistory,
  now: Date,
): IFsrsState | null => {
  const reviews = Math.max(0, Math.floor(item.reviewCount ?? 0));
  if (!reviews) return null;

  const step = Math.min(
    Math.max(0, Math.floor(item.step ?? 0)),
    REVIEW_INTERVAL_DAYS.length - 1,
  );
  const interval = REVIEW_INTERVAL_DAYS[step];
  const lapses = Math.min(reviews, Math.max(0, item.lapses ?? 0));
  const lastReview =
    item.lastReviewedAt ??
    (item.dueAt ? addDays(new Date(item.dueAt), -interval) : now);

  return {
    fsrsStability: interval,
    fsrsDifficulty: 4 + 6 * (lapses / reviews),
    fsrsState: State.Review,
    fsrsReps: reviews,
    fsrsLapses: lapses,
    fsrsLastReview: new Date(lastReview),
  };
};

/** Xác suất nhớ hiện tại theo trạng thái FSRS (null khi chưa có). */
export const predictRecall = (
  item: Partial<IFsrsState>,
  now: Date,
  weights?: readonly number[],
): number | null => {
  if (!hasFsrsState(item)) return null;
  const at = toFsrsClock(now);
  const card = toCard(item as IFsrsState, at);

  return schedulerFor(weights).get_retrievability(card, at, false);
};

/** Một lần ôn theo FSRS; `dueAt` giữ nghĩa cũ: lúc keypoint đến hạn ôn. */
export const fsrsReview = (
  item: Partial<IFsrsState> & ILeitnerHistory,
  rating: Grade,
  now: Date,
  weights?: readonly number[],
  retention?: number,
): IFsrsOutcome => {
  const current = hasFsrsState(item)
    ? (item as IFsrsState)
    : initFromLeitner(item, now);
  const at = toFsrsClock(now);
  const card = current ? toCard(current, at) : createEmptyCard(at);
  const predictedRecall = current ? predictRecall(current, now, weights) : null;

  const next = schedulerFor(weights, retention).next(card, at, rating).card;
  // Không bao giờ hẹn sớm hơn một ngày: phiên ôn chạy theo ngày.
  const dueAt = new Date(
    Math.max(fromFsrsClock(next.due).getTime(), now.getTime() + dayMs()),
  );

  return { state: fromCard(next, now), dueAt, predictedRecall };
};
