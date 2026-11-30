/**
 * Chuyển đổi nội dung ghi chú video giữa web (chữ thường) và app (Quill
 * delta JSON). Thuần, không import gì — dùng được ở client lẫn node:test.
 */

interface DeltaOp {
  insert?: unknown;
}

/** Chữ đọc được của một ghi chú, dù lưu dạng delta hay chữ thường. */
export function notePlainText(raw: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const decoded: unknown = JSON.parse(trimmed);
    if (Array.isArray(decoded)) {
      return (decoded as DeltaOp[])
        .map((op) => (typeof op?.insert === 'string' ? op.insert : ''))
        .join('')
        .replace(/\n+$/, '');
    }
  } catch {
    // Ghi chú đời cũ là chữ thường.
  }
  return raw.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
}

/** Bọc chữ thường thành delta như app ghi, để app mở lại được. */
export function noteContentFromText(text: string): string {
  const body = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  return JSON.stringify([{ insert: `${body}\n` }]);
}

/** 75 → "1:15", 3725 → "1:02:05". */
export function formatSecond(total: number): string {
  const s = Math.max(0, Math.floor(total || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
