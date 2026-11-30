import { KgSnapshot } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';

import { QuestionViolation } from '../enum/generated-question.enum';
import {
  IQuestionDraft,
  IQuestionValidation,
} from '../interface/generated-question.interface';

const YEAR = /(?<!\d)(\d{3,4})(?!\d)/g;
const norm = (s: string) => s.normalize('NFC').toLowerCase();
const yearsIn = (s: string) => new Set(s.match(YEAR) ?? []);

/**
 * Phương án "độn" không kiểm tra kiến thức: "Cả hai sự kiện trên", "Không có
 * sự kiện nào", "Không có ai", "Tất cả các đáp án trên", "Không phải các đáp
 * án trên", "Một nhân vật khác…", "Tổ chức X". Chạy trên chữ đã chuẩn hoá
 * (NFC, thường). Không dùng `\b` vì JS coi chữ có dấu là ngoài từ.
 */
const KINDS =
  'sự kiện|nhân vật|tổ chức|địa danh|địa điểm|người|triều đại|triều|trận|' +
  'hòa ước|hiệp ước|hiệp định|nước|quốc gia|phong trào|đảng|mặt trận|' +
  'cuộc khởi nghĩa|khởi nghĩa|chiến dịch|thời kỳ';
const KIND = `(?:${KINDS})`;
const END = '(?=$|[\\s.,;:!?)])';
const META_OPTION_PATTERNS: readonly RegExp[] = [
  // "Cả hai sự kiện trên", "Cả ba phương án đều đúng", "Cả A và B đều sai"
  new RegExp(`(?:^|\\s)cả\\s+(?:hai|ba|bốn|[234])${END}.*(?:trên|đều)${END}`),
  new RegExp(`(?:^|\\s)đều\\s+(?:đúng|sai)${END}`),
  // "Tất cả các đáp án trên", "Tất cả đều đúng"
  new RegExp(`(?:^|\\s)tất cả\\s+(?:(?:các|những)\\s+)?(?:(?:phương án|đáp án|ý|câu|${KINDS})\\s*)?(?:trên|đều|đã nêu)${END}`),
  // "Không có sự kiện nào", "Không có ai", "Không phải các đáp án trên", "Không có đáp án đúng"
  new RegExp(`(?:^|\\s)(?:không|chẳng)\\s+(?:có|phải)\\s+(?:(?:các|những)\\s+)?(?:ai|phương án|đáp án|ý|câu|${KINDS})${END}`),
  // "Một nhân vật khác", "do một tổ chức khác lãnh đạo"
  new RegExp(`(?:^|\\s)một\\s+${KIND}\\s+khác${END}`),
  // Tên giữ chỗ: "Tổ chức X", "Hòa ước Y", "Sự kiện Z"
  new RegExp(`^${KIND}\\s+[xyz]$`),
];
export const isMetaOption = (option: string): boolean => {
  const text = norm(option).trim().replace(/\s+/g, ' ');
  return META_OPTION_PATTERNS.some(re => re.test(text));
};

/**
 * Bỏ nhãn "A. ", "B) " mô hình hay tự thêm: app tự xáo và tự gắn nhãn phương
 * án, giữ lại thì người học thấy "A. C. Cao Thắng". Chỉ bỏ khi là đúng một
 * chữ A–D đứng đầu kèm dấu chấm/ngoặc và khoảng trắng.
 */
export const stripLetter = (s: string) =>
  s.trim().replace(/^[A-D][.)]\s+/, '');

/** Parse câu trả lời của LLM; bỏ rào ```json nếu có. Sai định dạng → null. */
export function parseQuestionJson(raw: string): IQuestionDraft | null {
  const text = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/, '')
    .trim();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || typeof data.question !== 'string') {
    return null;
  }

  const usedFacts = data.used_facts ?? data.usedFacts ?? [];
  return {
    question: data.question.trim(),
    options: Array.isArray(data.options)
      ? data.options.map((o: unknown) => stripLetter(String(o)))
      : [],
    answer: typeof data.answer === 'string' ? stripLetter(data.answer) : '',
    explanation:
      typeof data.explanation === 'string' ? data.explanation.trim() : '',
    usedFacts: Array.isArray(usedFacts)
      ? usedFacts.map(Number).filter(Number.isFinite)
      : [],
  };
}

/** Tên + bí danh (≥ 4 ký tự, đã chuẩn hoá) của mọi thực thể trong đồ thị. */
function surfaces(snapshot: KgSnapshot): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const e of snapshot.entities.values()) {
    out.set(
      e.id,
      [e.name, ...e.aliases].filter(s => s.length >= 4).map(norm),
    );
  }
  return out;
}

function mentionedIn(text: string, all: Map<string, string[]>): Set<string> {
  const found = new Set<string>();
  for (const [id, list] of all) {
    if (list.some(s => text.includes(s))) found.add(id);
  }
  return found;
}

/**
 * Bộ kiểm tra luật (cùng luật đã dùng khi đo):
 * - định dạng: có câu hỏi, đúng 4 phương án khác nhau, đáp án ∈ phương án;
 * - mọi năm (3–4 chữ số) trong câu hỏi/đáp án/giải thích phải có trong dữ kiện;
 * - mọi thực thể của đồ thị được nhắc tới phải nằm trên đường đi.
 * Cảnh báo (không chặn): đáp án không kiểm chứng được bằng một cạnh của đồ thị.
 */
export function validateQuestion(
  draft: IQuestionDraft | null,
  path: { facts: readonly string[]; entityIds: readonly string[] },
  snapshot: KgSnapshot,
): IQuestionValidation {
  if (!draft || !draft.question) {
    return { passed: false, violations: [QuestionViolation.JSON], warnings: [] };
  }

  const violations: string[] = [];
  const warnings: string[] = [];
  const options = draft.options.map(o => o.trim());
  if (options.length !== 4 || new Set(options).size !== 4 || options.some(o => !o)) {
    violations.push(QuestionViolation.OPTIONS);
  }
  if (!options.includes(draft.answer.trim())) {
    violations.push(QuestionViolation.ANSWER_NOT_IN_OPTIONS);
  }

  const qa = norm(`${draft.question} ${draft.answer} ${draft.explanation}`);
  const allowedYears = yearsIn(path.facts.join(' '));
  const badYears = [...yearsIn(qa)].filter(y => !allowedYears.has(y)).sort();
  if (badYears.length) {
    violations.push(`${QuestionViolation.YEAR_OUTSIDE_PATH}:${badYears.join(',')}`);
  }

  const all = surfaces(snapshot);
  const onPath = new Set(path.entityIds);
  const pathStrings = path.entityIds.flatMap(id => all.get(id) ?? []);
  const badEntities = [...mentionedIn(qa, all)]
    .filter(id => !onPath.has(id))
    // "Pháp" khớp trong "Thực dân Pháp" của đường đi thì không tính là ngoài.
    .filter(id => !(all.get(id) ?? []).some(s => pathStrings.some(p => p.includes(s))))
    .sort();
  if (badEntities.length) {
    violations.push(
      `${QuestionViolation.ENTITY_OUTSIDE_PATH}:${badEntities.join(',')}`,
    );
  }

  if (options.some(isMetaOption)) {
    warnings.push(QuestionViolation.META_OPTION);
  }
  if (!answerSupported(draft, path, snapshot, all)) {
    warnings.push(QuestionViolation.ANSWER_UNVERIFIED);
  }

  return { passed: violations.length === 0, violations, warnings };
}

/** Đáp án gọi tên thực thể nối bằng một cạnh tới thực thể trong câu hỏi, hoặc là năm của thực thể trong câu/đường đi. */
function answerSupported(
  draft: IQuestionDraft,
  path: { entityIds: readonly string[] },
  snapshot: KgSnapshot,
  all: Map<string, string[]>,
): boolean {
  const answerEntities = mentionedIn(norm(draft.answer), all);
  const questionEntities = mentionedIn(norm(draft.question), all);

  for (const a of answerEntities) {
    const linked = [
      ...(snapshot.outgoing.get(a) ?? []).map(r => r.tail),
      ...(snapshot.incoming.get(a) ?? []).map(r => r.head),
    ];
    if (linked.some(id => id !== a && questionEntities.has(id))) return true;
  }

  const answerYears = yearsIn(draft.answer);
  if (!answerYears.size) return false;
  for (const id of new Set([...questionEntities, ...path.entityIds])) {
    const date = snapshot.entities.get(id)?.date ?? '';
    if ([...yearsIn(date)].some(y => answerYears.has(y))) return true;
  }
  return false;
}
