/**
 * Đọc mốc năm từ chữ ngày tháng của đồ thị ("sinh năm 1218, mất năm 1277;
 * trị vì 1225–1258", "542–544", "khoảng 179 TCN"). TCN thành số âm.
 */

const YEAR_RE = /(?<!\d)(\d{1,4})(\s*TCN)?(?!\d)/gi;

function toYear(digits: string, bc: string | undefined): number {
  const value = Number(digits);
  return bc ? -value : value;
}

/** Năm đầu tiên xuất hiện; không có thì null. Bỏ ngày/tháng "30/4/1975" → 1975. */
export function firstYear(text: string | undefined): number | null {
  if (!text) return null;
  const cleaned = text.replace(/\b\d{1,2}\/(\d{1,2}\/)?(?=\d{3,4})/g, '');
  YEAR_RE.lastIndex = 0;
  const match = YEAR_RE.exec(cleaned);
  return match ? toYear(match[1], match[2]) : null;
}

/** Năm bắt đầu trị vì: số sau "trị vì" / "lên ngôi" / "xưng vương". */
export function reignStart(date: string | undefined): number | null {
  if (!date) return null;
  const match = /(trị vì|lên ngôi[^\d]*|xưng vương[^\d]*)\s*(\d{1,4})/i.exec(date);
  return match ? Number(match[2]) : null;
}

/** "1225–1400" → "từ năm 1225 đến năm 1400"; "542" → "năm 542"; còn lại giữ nguyên. */
export function whenPhrase(date: string): string {
  const text = date.trim();
  const range = /^(\d{1,4})\s*[–-]\s*(\d{1,4})$/.exec(text);
  if (range) return `từ năm ${range[1]} đến năm ${range[2]}`;
  if (/^\d{1,4}(\s*TCN)?$/i.test(text)) return `năm ${text}`;
  return text;
}

/** "ngày 30 tháng 4 năm 1975", "30/4/1975" → "30/4/1975"; chỉ có năm → null. */
export function dayMonthYear(text: string): string | null {
  const slash = /(?<!\d)(\d{1,2})\/(\d{1,2})\/(\d{3,4})(?!\d)/.exec(text);
  if (slash) return `${Number(slash[1])}/${Number(slash[2])}/${slash[3]}`;
  const words = /ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{3,4})/i.exec(text);
  return words ? `${Number(words[1])}/${Number(words[2])}/${words[3]}` : null;
}

/**
 * Khoá so thời điểm: năm*10000 + tháng*100 + ngày (thiếu thì 0). Chỉ có năm
 * thì xếp trước mọi ngày cụ thể trong năm đó. Không có năm → null.
 */
export function dateKey(text: string | undefined): number | null {
  if (!text) return null;
  const full = /(?<!\d)(\d{1,2})\/(\d{1,2})\/(\d{3,4})(?!\d)/.exec(text);
  if (full) return Number(full[3]) * 10000 + Number(full[2]) * 100 + Number(full[1]);
  const monthYear = /(?<!\d)(\d{1,2})\/(\d{3,4})(?!\d)/.exec(text);
  if (monthYear) return Number(monthYear[2]) * 10000 + Number(monthYear[1]) * 100;
  const year = firstYear(text);
  return year === null ? null : year * 10000;
}
