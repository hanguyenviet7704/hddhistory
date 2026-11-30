import { padded } from './question-rules';

/**
 * Luật phạm vi khi câu hỏi KHÔNG khớp tên thực thể nào — thay cho bước
 * "Gemini đọc câu hỏi" cũ. Chỉ là luật chữ, nên có giới hạn (xem W1-REPORT):
 * tên nước ngoài viết theo kiểu Việt ("Na-pô-lê-ông") không bị nhận ra.
 */

/** Chữ không có trong bảng chữ cái tiếng Việt — tên riêng chứa chúng là tên ngoại. */
const FOREIGN_LETTERS = /[fjwz]/i;

/**
 * Câu hỏi nhắc một tên riêng ngoại (viết hoa, có f/j/w/z), vd "Waterloo",
 * "Napoleon" thì không (không có chữ lạ).
 */
export function mentionsForeignName(question: string): boolean {
  const words = (question ?? '').split(/[^\p{L}]+/u).filter(Boolean);
  return words.some(
    word =>
      word[0] === word[0].toLocaleUpperCase('vi') &&
      word[0] !== word[0].toLocaleLowerCase('vi') &&
      FOREIGN_LETTERS.test(word),
  );
}

const HISTORY_CUES: readonly string[] = [
  'lịch sử', 'sử', 'vua', 'chúa', 'hoàng đế', 'triều', 'triều đại', 'nhà',
  'khởi nghĩa', 'kháng chiến', 'chiến tranh', 'chiến dịch', 'trận', 'quân',
  'tướng', 'hiệp định', 'hòa ước', 'cách mạng', 'thế kỷ', 'kinh đô', 'đô',
  'xâm lược', 'độc lập', 'đại việt', 'việt nam', 'quốc hiệu', 'sự kiện',
  'nhân vật', 'lên ngôi', 'dời đô', 'bắc thuộc', 'phong kiến', 'đảng',
];

/** Câu có mùi lịch sử (để trả "tư liệu chưa có" thay vì "ngoài phạm vi"). */
export function hasHistoryCue(question: string): boolean {
  const text = padded(question);
  if (/(?<!\d)\d{3,4}(?!\d)/.test(question ?? '')) return true;
  return HISTORY_CUES.some(cue => text.includes(` ${cue} `));
}

const FOLLOW_UP_CUES: readonly string[] = [
  'ông', 'bà', 'ông ấy', 'bà ấy', 'người này', 'người đó', 'nhân vật này',
  'sự kiện này', 'sự kiện đó', 'trận này', 'trận đó', 'triều đại này',
  'triều này', 'nhà này', 'nơi này', 'nơi đó', 'nó', 'họ', 'vị này', 'ngài',
  'cuộc này', 'khi đó', 'lúc đó', 'sau đó', 'trước đó', 'còn',
];

/** Câu hỏi nối tiếp lượt trước ("ông mất năm nào?") — mượn thực thể cũ. */
export function isFollowUp(question: string): boolean {
  const text = padded(question);
  return FOLLOW_UP_CUES.some(cue => text.includes(` ${cue} `));
}
