import { tokenize } from '../retrieval/entity-linker';

/**
 * Loại câu hỏi bằng luật cụm từ — không LLM.
 *
 * Câu hỏi được tách từ (chữ thường, giữ dấu) rồi dò từng cụm theo ranh giới
 * từ: " ai " khớp "Ai là vua…" nhưng không khớp "hai". Một câu có thể mang
 * nhiều loại ("diễn ra thế nào VÀ ai chỉ huy?"), bộ viết trả lời từng loại.
 */
export enum QuestionIntent {
  WHO = 'who',
  WHEN = 'when',
  WHERE = 'where',
  FIRST = 'first',
  LAST = 'last',
  WHAT = 'what',
  HOW = 'how',
  RESULT = 'result',
  RELATION = 'relation',
  YES_NO = 'yes_no',
  COUNT = 'count',
  WHICH_ORG = 'which_org',
}

const INTENT_CUES: ReadonlyArray<[QuestionIntent, readonly string[]]> = [
  [QuestionIntent.YES_NO, ['đúng không', 'phải không', 'có phải', 'đúng chứ', 'có đúng', 'đúng hay sai', 'chăng']],
  [QuestionIntent.FIRST, ['đầu tiên', 'thứ nhất', 'khai sáng']],
  [QuestionIntent.LAST, ['cuối cùng', 'sau cùng']],
  [QuestionIntent.WHO, ['ai', 'người nào', 'vị nào', 'tướng nào', 'vua nào']],
  [QuestionIntent.WHICH_ORG, ['triều đại nào', 'triều nào', 'nhà nào', 'nước nào']],
  [QuestionIntent.WHEN, ['năm nào', 'khi nào', 'bao giờ', 'ngày nào', 'tháng nào', 'lúc nào', 'thời gian nào', 'thời điểm nào', 'năm bao nhiêu', 'thế kỷ nào', 'vào năm']],
  [QuestionIntent.WHERE, ['ở đâu', 'tại đâu', 'nơi nào', 'chỗ nào', 'vùng nào', 'đâu']],
  [QuestionIntent.RESULT, ['kết quả', 'kết thúc', 'ý nghĩa', 'dẫn đến', 'hệ quả', 'chấm dứt']],
  [QuestionIntent.HOW, ['thế nào', 'ra sao', 'diễn ra', 'diễn biến']],
  [QuestionIntent.RELATION, ['quan hệ', 'liên quan', 'mối liên hệ', 'với nhau', 'giữa']],
  [QuestionIntent.COUNT, ['mấy', 'bao nhiêu']],
  [QuestionIntent.WHAT, ['là gì', 'gì', 'là ai', 'nói về', 'giới thiệu', 'kể về']],
];

/**
 * Động từ trong câu hỏi → mã quan hệ của đồ thị. Thứ tự trong mảng kết quả
 * theo thứ tự cụm xuất hiện trong bảng, không lặp.
 */
const VERB_CUES: ReadonlyArray<[readonly string[], readonly string[]]> = [
  [['chỉ huy', 'lãnh đạo', 'cầm quân', 'thống lĩnh'], ['led']],
  [['đánh thắng', 'đánh bại', 'đại phá', 'đánh tan', 'chiến thắng', 'thắng'], ['defeated']],
  [['chống lại', 'chống', 'kháng chiến'], ['opposed']],
  [['viết', 'soạn', 'sáng tác', 'tác giả'], ['authored']],
  [['thành lập', 'sáng lập', 'lập ra', 'lập nhà', 'lập nước', 'dựng nước'], ['founded']],
  [['dời đô'], ['moved_capital_to', 'capital_at']],
  [['đóng đô', 'kinh đô', 'kinh thành', 'thủ đô'], ['capital_at']],
  [['kết thúc', 'chấm dứt'], ['ended', 'resulted_in']],
  [['kết quả', 'dẫn đến', 'hệ quả'], ['resulted_in', 'led_to']],
  [['xây', 'xây dựng', 'đắp'], ['built']],
  [['ban hành'], ['enacted']],
  [['kế vị', 'nối ngôi', 'kế tục'], ['succeeded']],
  [['con của', 'con trai', 'con gái', 'cha', 'mẹ'], ['child_of']],
  [['vợ', 'chồng', 'kết hôn'], ['married']],
  [['quê'], ['native_of']],
  [['tham gia'], ['participated_in']],
  [['thôn tính', 'chinh phục', 'đánh chiếm'], ['conquered']],
  [['tuyên bố', 'quốc hiệu'], ['declared']],
  [['khởi xướng'], ['initiated']],
  [['thờ'], ['worships']],
];

/** Câu hỏi dạng " tok tok tok " để dò cụm theo ranh giới từ. */
export function padded(question: string): string {
  return ` ${tokenize(question).join(' ')} `;
}

function hasCue(text: string, cue: string): boolean {
  return text.includes(` ${cue} `);
}

export function detectIntents(question: string): QuestionIntent[] {
  const text = padded(question);
  const out: QuestionIntent[] = [];
  for (const [intent, cues] of INTENT_CUES) {
    if (cues.some(cue => hasCue(text, cue))) out.push(intent);
  }
  return out;
}

export function verbRelationTypes(question: string): string[] {
  const text = padded(question);
  const out: string[] = [];
  for (const [cues, types] of VERB_CUES) {
    if (!cues.some(cue => hasCue(text, cue))) continue;
    for (const type of types) if (!out.includes(type)) out.push(type);
  }
  return out;
}

/** Câu hỏi đã bỏ mọi cụm hỏi ("triều đại nào", "ở đâu"…) — chỉ còn phần nội dung. */
export function withoutCues(question: string): string {
  let text = padded(question);
  for (const [, cues] of INTENT_CUES) {
    for (const cue of cues) text = text.split(` ${cue} `).join('  ');
  }
  return text.trim();
}

/** Từ hư / từ hỏi — bỏ khi so chữ câu hỏi với tên sự kiện, nhận định. */
const STOPWORDS = new Set(
  (
    'ai là gì nào năm khi bao giờ đâu ở tại của và với có không phải đúng ' +
    'thế như ra sao the do bởi được bị đã cho trong vào lần mấy nhiêu những ' +
    'các một này đó ấy về từ đến hay hoặc thì mà người vị nhau giữa chứ nhé ' +
    'ngày tháng thời gian điểm lúc kỳ gì'
  ).split(' '),
);

/** Từ mang nghĩa của câu hỏi (bỏ từ hư), dạng tách từ có dấu. */
export function contentTokens(text: string): string[] {
  return tokenize(text).filter(token => !STOPWORDS.has(token));
}

/** Năm (3–4 chữ số) nhắc trong câu hỏi, vd "1789". */
export function yearsIn(text: string): string[] {
  return [...new Set((text ?? '').match(/(?<!\d)\d{3,4}(?!\d)/g) ?? [])];
}
