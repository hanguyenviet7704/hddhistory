import { Grade, Rating } from 'ts-fsrs';

import { FSRS_EASY_BELOW_MS, FSRS_HARD_ABOVE_MS } from './fsrs.params';

/**
 * Đúng/sai (+ thời gian trả lời nếu app gửi) → mức đánh giá FSRS.
 *
 * Sai luôn là Again. Đúng mặc định là Good; chỉ khi có `responseTimeMs` mới
 * nâng thành Easy (rất nhanh) hoặc hạ thành Hard (rất chậm) — thiếu thời gian
 * thì không đoán.
 */
export const ratingFor = (
  correct: boolean,
  responseTimeMs?: number | null,
): Grade => {
  if (!correct) return Rating.Again;
  if (responseTimeMs == null || !Number.isFinite(responseTimeMs)) {
    return Rating.Good;
  }
  if (responseTimeMs < FSRS_EASY_BELOW_MS) return Rating.Easy;
  if (responseTimeMs > FSRS_HARD_ABOVE_MS) return Rating.Hard;

  return Rating.Good;
};
