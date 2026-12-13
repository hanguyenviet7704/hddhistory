import { dayMs } from './spaced-review.clock';

/**
 * Lặp lại ngắt quãng kiểu Leitner (lịch thay thế, admin bật được), có chủ đích
 * đơn giản: mỗi CÂU HỎI trong lịch đứng ở một "bậc", bậc quyết định bao lâu
 * nữa mới phải ôn lại.
 *
 * - Trả lời câu lần đầu (đúng hay sai) → vào lịch ở bậc 0, ôn sau 1 ngày.
 * - Ôn đúng → lên một bậc (1 → 3 → 7 → 14 → 30 ngày), kịch trần ở 30.
 * - Ôn sai → về bậc 0, mai ôn lại.
 */
export const REVIEW_INTERVAL_DAYS = [1, 3, 7, 14, 30];


/**
 * Câu đến hạn mà nội dung không còn (câu/đề đã xoá, không còn là câu trắc
 * nghiệm hỏi được) bị GÁC: lùi hạn 30 ngày lịch ôn, giữ nguyên trạng thái nhớ,
 * không ghi log — thay vì nằm mãi ở đầu hàng đợi và chặn những câu ôn được.
 * Không xoá: nội dung có thể quay lại (đổi tag, khôi phục đề), khi đó câu ôn
 * tiếp từ đúng trạng thái cũ.
 */
export const MISSING_CONTENT_PARK_DAYS = 30;

export const addDays = (from: Date, days: number): Date =>
  new Date(from.getTime() + days * dayMs());

export interface IReviewStep {
  step: number;
  dueAt: Date;
}

/** Bậc và hạn ôn tiếp theo sau một lần ôn, tính từ lúc ôn (`now`). */
export const nextReview = (
  step: number,
  correct: boolean,
  now: Date,
): IReviewStep => {
  if (!correct) {
    return { step: 0, dueAt: addDays(now, REVIEW_INTERVAL_DAYS[0]) };
  }

  const current = Math.max(0, Math.floor(step || 0));
  const next = Math.min(current + 1, REVIEW_INTERVAL_DAYS.length - 1);

  return { step: next, dueAt: addDays(now, REVIEW_INTERVAL_DAYS[next]) };
};
