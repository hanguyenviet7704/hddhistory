/**
 * Đọc nhận xét AI dạng SSE/markdown như `speaking_cubit.dart` của app:
 * phần sau 🟢 là điểm tốt, sau 🔵 là điểm cần cải thiện, mỗi ý bắt đầu bằng
 * "-" hoặc "•". Thuần — chạy được ở client và node:test.
 */

/** Gộp các dòng `data:` của SSE thành chữ; dừng ở `[DONE]`. */
export function ssePayloads(chunk: string): { text: string; done: boolean } {
  let text = '';
  let done = false;
  for (const raw of chunk.split('\n')) {
    let line = raw.replace(/\r/g, '');
    if (!line.startsWith('data:')) continue;
    while (line.startsWith('data:')) {
      line = line.slice(5);
      if (line.startsWith(' ')) line = line.slice(1);
    }
    line = line.trimEnd();
    if (line === '[DONE]') {
      done = true;
      continue;
    }
    text += line;
  }
  return { text, done };
}

/** Lỗi nhà cung cấp lọt vào luồng (vd. "[Error: ...]") thì không phải nhận xét. */
export function isStreamError(text: string): boolean {
  return /^\s*\[Error/i.test(text);
}

function points(section: string): string[] {
  const cleaned = section.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  return cleaned
    .split(/[-•]\s+/)
    .slice(1)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function splitFeedback(raw: string): { good: string[]; improve: string[] } {
  const text = raw.replace('[DONE]', '').trim();
  const good = /🟢\s*\*\*?[\s\S]*?\*\*?/.exec(text);
  const improve = /🔵\s*\*\*?[\s\S]*?\*\*?/.exec(text);
  const goodSection = good
    ? text.slice(good.index + good[0].length, improve ? improve.index : text.length)
    : '';
  const improveSection = improve ? text.slice(improve.index + improve[0].length) : '';
  return { good: points(goodSection), improve: points(improveSection) };
}
