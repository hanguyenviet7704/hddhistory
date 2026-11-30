/**
 * Asia/Ho_Chi_Minh là UTC+7 cố định — Việt Nam không dùng giờ mùa hè từ 1975
 * — nên một phép cộng trừ là đúng, không cần bảng múi giờ.
 */
export const VIETNAM_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Thời điểm (UTC) của 00:00 giờ Việt Nam của ngày chứa `now`. Giới hạn câu
 * hỏi mỗi ngày đếm từ đây: 23:59 và 00:01 giờ Việt Nam là hai ngày, dù cùng
 * một ngày UTC.
 */
export function startOfVietnamDay(now: Date = new Date()): Date {
  const local = now.getTime() + VIETNAM_UTC_OFFSET_MS;
  const localMidnight = local - (((local % DAY_MS) + DAY_MS) % DAY_MS);
  return new Date(localMidnight - VIETNAM_UTC_OFFSET_MS);
}
