/**
 * Mọi tham số FSRS dùng chung nằm ở đây để thay một chỗ là đủ.
 *
 * `FSRS_DEFAULT_WEIGHTS`: bộ FSRS-6 (21 số) do dự án FSRS huấn luyện trên log Anki,
 * trùng `default_w` của ts-fsrs 5.4/6.0 và fsrs-optimizer 6.5. Đánh giá offline
 * (ml-2026-11-25/p1-offline) chọn bộ này để phát hành; bộ huấn luyện trên dữ liệu
 * Duolingo bị suy biến nên không dùng. Ghim cứng để nâng cấp gói không đổi lịch ôn.
 */
export const FSRS_DEFAULT_WEIGHTS: readonly number[] = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666,
  0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658,
  0.1542,
];

/** Xác suất nhớ mục tiêu tại thời điểm đến hạn. */
export const FSRS_DESIRED_RETENTION = 0.9;

/** Giữ đồng bộ với trần 30 ngày của Leitner thì quá ngắn; 365 là đủ cho app. */
export const FSRS_MAXIMUM_INTERVAL_DAYS = 365;

/**
 * Ngưỡng thời gian trả lời cho MỖI câu (ms) khi đúng:
 * - nhanh hơn `EASY_BELOW_MS` (4 giây)  → Easy
 * - chậm hơn  `HARD_ABOVE_MS` (20 giây) → Hard
 * - còn lại → Good.
 * Câu ôn là trắc nghiệm ngắn: đọc đề + chọn mất ~6–12 giây; dưới 4 giây là
 * nhận ra ngay, trên 20 giây là phải nghĩ lâu / gần như đoán.
 */
export const FSRS_EASY_BELOW_MS = 4_000;
export const FSRS_HARD_ABOVE_MS = 20_000;

/** Số lần ôn đã ghi log tối thiểu để tối ưu trọng số riêng cho một người. */
export const FSRS_MIN_REVIEWS_FOR_OPTIMIZE = 400;
