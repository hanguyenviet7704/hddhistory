/**
 * Định dạng ngày cho nhóm tiến độ. Mọi mốc API trả về là thời điểm UTC của nửa
 * đêm theo giờ người học, nên phải đổi về giờ Việt Nam rồi mới lấy ngày — lấy
 * thẳng `slice(0, 10)` sẽ lùi một ngày (vd. 2026-10-25T17:00Z là thứ Hai 26/10).
 */
const TIME_ZONE = 'Asia/Ho_Chi_Minh';

export const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
export const WEEKDAY_NAMES = [
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
  'Chủ Nhật',
];

/** Thứ (0 = thứ Hai) của một ngày lịch `YYYY-MM-DD` — không phụ thuộc múi giờ. */
export function mondayIndex(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/** Ngày lịch (giờ Việt Nam) của một mốc ISO, dạng `YYYY-MM-DD`. */
export function localDateOf(iso: string): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return '';
  return new Date(time + 7 * 60 * 60_000).toISOString().slice(0, 10);
}
