import { Rating } from 'ts-fsrs';

import {
  hasFsrsState,
  IFsrsState,
  ILeitnerHistory,
  initFromLeitner,
  schedulerFor,
  toCard,
} from '../fsrs/fsrs-scheduler';
import {
  FSRS_DEFAULT_WEIGHTS,
  FSRS_MAXIMUM_INTERVAL_DAYS,
} from '../fsrs/fsrs.params';
import { dayMs, toFsrsClock } from '../spaced-review.clock';

/** Một ngày THẬT (ms). Code lịch ôn dùng `dayMs()` (co được khi test). */
export const DAY_MS = 24 * 60 * 60 * 1000;
export { dayMs };

const weightsOrDefault = (weights?: readonly number[] | null) =>
  weights?.length ? weights : FSRS_DEFAULT_WEIGHTS;

/** w_20 — số mũ đường quên của FSRS-6. */
const decayOf = (weights?: readonly number[] | null): number =>
  weightsOrDefault(weights)[20];

/** f = 0.9^{-1/w20} − 1, để R(S, S) = 0.9. */
const factorOf = (decay: number): number => Math.pow(0.9, -1 / decay) - 1;

/** R(t, S) = (1 + f·t/S)^{-w20}. t, S tính bằng ngày. */
export const recallAt = (
  elapsedDays: number,
  stability: number,
  weights?: readonly number[] | null,
): number => {
  if (!(stability > 0)) return 0;
  const decay = decayOf(weights);
  const t = Math.max(0, elapsedDays);

  return Math.pow(1 + (factorOf(decay) * t) / stability, -decay);
};

/**
 * I(S) = S/f · (R_target^{-1/w20} − 1), làm tròn ngày, kẹp [1, 365] — cùng
 * công thức khoảng ôn của ts-fsrs khi tắt fuzz.
 */
export const intervalDays = (
  stability: number,
  targetRetention: number,
  weights?: readonly number[] | null,
): number => {
  const decay = decayOf(weights);
  const raw =
    (stability / factorOf(decay)) * (Math.pow(targetRetention, -1 / decay) - 1);

  return Math.min(Math.max(Math.round(raw), 1), FSRS_MAXIMUM_INTERVAL_DAYS);
};

export type GrsrItemLike = Partial<IFsrsState> &
  ILeitnerHistory & { keypointId: string };

/**
 * Trạng thái FSRS hiện có của một dòng lịch; chưa chạy FSRS lần nào thì khởi
 * tạo từ lịch Leitner (`initFromLeitner`). Chưa ôn lần nào → null.
 */
export const fsrsStateOf = (
  item: GrsrItemLike,
  now: Date,
): IFsrsState | null =>
  hasFsrsState(item) ? (item as IFsrsState) : initFromLeitner(item, now);

/** Số ngày từ lần ôn gần nhất của trạng thái tới `at`. */
export const daysSince = (state: IFsrsState, at: Date): number =>
  (at.getTime() - new Date(state.fsrsLastReview).getTime()) / dayMs();

/** Độ bền sau một lần ôn Again (S'_f) và Good (S'_r) ngay bây giờ. */
export const nextStabilities = (
  state: IFsrsState,
  now: Date,
  weights?: readonly number[] | null,
  retention?: number,
): { again: number; good: number } => {
  const scheduler = schedulerFor(weights ?? undefined, retention);
  const at = toFsrsClock(now);
  const card = toCard(state, at);

  return {
    again: scheduler.next(card, at, Rating.Again).card.stability,
    good: scheduler.next(card, at, Rating.Good).card.stability,
  };
};
