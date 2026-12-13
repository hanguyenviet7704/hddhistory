/**
 * Sinh bộ đối chiếu TypeScript ↔ kg-service cho phần sinh câu hỏi phụ thuộc
 * đồ thị (`generated-question/util/*`). Mỗi tệp là mảng `{request, expected}`
 * ở mức dây đúng như `kg_service/questions/api.py` nhận/trả.
 *
 *   npx ts-node -T -r tsconfig-paths/register scripts/kg/kg-question-fixtures.ts \
 *     ../../../kg-service/tests/fixtures/questions
 *
 * Đọc `kg-service/tests/fixtures/snapshot-rows.json` (đồ thị thật dump từ Neo4j)
 * — không cần Neo4j.
 */
import * as fs from 'fs';
import * as path from 'path';

import {
  GENERATED_QUESTION_PROMPT_VERSION,
} from 'src/modules/courses/src/modules/generated-question/enum/generated-question.enum';
import { IKgPath } from 'src/modules/courses/src/modules/generated-question/interface/generated-question.interface';
import { extractKgPaths } from 'src/modules/courses/src/modules/generated-question/util/kg-path.extractor';
import { buildConstrainedPrompt } from 'src/modules/courses/src/modules/generated-question/util/question-prompt.builder';
import {
  isMetaOption,
  parseQuestionJson,
  stripLetter,
  validateQuestion,
} from 'src/modules/courses/src/modules/generated-question/util/question-validator';
import { buildKgSnapshot } from 'src/modules/knowledge-graph/util/kg-snapshot.builder';

const FIXTURE_LOADED_AT = 1_700_000_000_000;
const outDir = path.resolve(process.argv[2] ?? '.');
const rowsPath = path.resolve(outDir, '..', 'snapshot-rows.json');
const rows = JSON.parse(fs.readFileSync(rowsPath, 'utf8'));
const snapshot = buildKgSnapshot(rows, new Date(FIXTURE_LOADED_AT));

/** Qua JSON một lượt: đúng thứ mà HTTP gửi đi (undefined bị bỏ). */
const wire = <T>(x: T): T => JSON.parse(JSON.stringify(x));

// --- các hàm mức dây, cùng hình với api.py ------------------------------------

function pathsWire(body: any, now?: number) {
  const realNow = Date.now;
  if (now !== undefined) Date.now = () => now;
  try {
    const paths = extractKgPaths(snapshot, {
      count: body.count,
      anchorEntityIds: body.anchorEntityIds,
      periodId: body.periodId,
      seed: body.seed,
    });
    return {
      promptVersion: GENERATED_QUESTION_PROMPT_VERSION,
      seed: body.seed ?? now,
      paths: paths.map((p, index) => ({ index, ...p, prompt: buildConstrainedPrompt(p.facts) })),
    };
  } finally {
    Date.now = realNow;
  }
}

function validateWire(body: { raw: string; path: any }) {
  const draft = parseQuestionJson(body.raw);
  return { draft, validation: validateQuestion(draft, body.path, snapshot) };
}

function validateDraftWire(body: { draft: any; path: any }) {
  return { validation: validateQuestion(body.draft, body.path, snapshot) };
}

function checkEntitiesWire(body: { entityIds: string[] }) {
  return { missing: body.entityIds.filter(id => !snapshot.entities.has(id)) };
}

// --- tiện ích -----------------------------------------------------------------

/** LCG cố định để chọn seed/thực thể — chỉ dùng trong script, seed được ghi vào fixture. */
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}

const entityIds = [...snapshot.entities.keys()];
const periodIds = [...snapshot.periods.keys()];
const focusDegree = new Map<string, number>();
for (const list of snapshot.outgoing.values()) {
  for (const r of list) {
    for (const id of [r.head, r.tail]) focusDegree.set(id, (focusDegree.get(id) ?? 0) + 1);
  }
}
const byDegree = [...entityIds].sort((a, b) => (focusDegree.get(b) ?? 0) - (focusDegree.get(a) ?? 0) || (a < b ? -1 : 1));
const isolated = entityIds.filter(id => !snapshot.outgoing.get(id)!.length && !snapshot.incoming.get(id)!.length);
const leafy = entityIds.filter(id => (focusDegree.get(id) ?? 0) === 1);

const files: Record<string, { request: any; now?: number; expected: any }[]> = {};
const add = (file: string, request: any, expected: any, now?: number) => {
  (files[file] ??= []).push(now === undefined ? { request, expected: wire(expected) } : { request, now, expected: wire(expected) });
};
const addPaths = (file: string, body: any, now?: number) => add(file, body, pathsWire(wire(body), now), now);

// --- 1. paths: seed --------------------------------------------------------------

const specialSeeds = [
  0, 1, -1, 2, 42, 7, 99, -99, 20261127, 123456789, -123456789,
  2 ** 31 - 1, 2 ** 31, -(2 ** 31), -(2 ** 31) - 1, 2 ** 32 - 1, 2 ** 32, 2 ** 32 + 5, -(2 ** 32),
  2 ** 53 - 1, -(2 ** 53 - 1), 2 ** 53, 1e15, 1e20, -1e20, 1e21, 1.7e12, 1_764_900_000_000,
  0x6d2b79f5, -0x6d2b79f5, 0x92d4860b,
  // Không phải số nguyên — DTO chặn (`@IsInt`), nhưng extractor vẫn nhận: ToUint32 cắt phần lẻ.
  1.5, -2.7, 0.999, 4294967295.9, -0.5,
];
const rnd = lcg(20261205);
const seeds: number[] = [...specialSeeds];
for (let i = 0; i < 300; i += 1) {
  const a = rnd();
  const b = rnd();
  switch (i % 5) {
    case 0: seeds.push(a % 1000); break;
    case 1: seeds.push(a); break;
    case 2: seeds.push(-(a | 0) || -1); break;
    case 3: seeds.push(a * 4096 + (b % 4096)); break; // > 2^32, < 2^53
    default: seeds.push(1_700_000_000_000 + (a % 200_000_000_000)); break; // giống Date.now()
  }
}
seeds.forEach((seed, i) => addPaths('paths-seeds', { count: 1 + (i % 20), anchorEntityIds: [], seed }));

// --- 2. paths: count -----------------------------------------------------------

for (const seed of [7, -99, 20261127]) {
  for (let count = 1; count <= 20; count += 1) addPaths('paths-counts', { count, anchorEntityIds: [], seed });
}
// Ngoài DTO (0, 21, 25, 2.5, 1000) — vẫn phải trùng.
for (const count of [0, 21, 25, 2.5, 1000]) addPaths('paths-counts', { count, anchorEntityIds: [], seed: 5 });

// --- 3. paths: thời kỳ ---------------------------------------------------------

periodIds.forEach((periodId, i) => {
  for (const seed of [i, 1000 + i * 7919, -(i + 1) * 104729]) {
    addPaths('paths-periods', { count: 20, anchorEntityIds: [], periodId, seed });
  }
  addPaths('paths-periods', { count: 5, anchorEntityIds: [], periodId, seed: 3 });
});
addPaths('paths-periods', { count: 10, anchorEntityIds: [], periodId: '', seed: 11 });
addPaths('paths-periods', { count: 10, anchorEntityIds: [], periodId: null, seed: 11 });
addPaths('paths-periods', { count: 10, anchorEntityIds: [], periodId: 'p99_khong_co', seed: 11 });
addPaths('paths-periods', { count: 10, anchorEntityIds: [], periodId: 'P11_PHAPTHUOC', seed: 11 });

// --- 4. paths: neo (entityId / keypoint entityIds) ----------------------------

const anchorRnd = lcg(77);
const pick = (list: string[]) => list[anchorRnd() % list.length];
const singles = [
  ...byDegree.slice(0, 15),
  ...leafy.slice(0, 8),
  ...isolated.slice(0, 4),
  entityIds[0],
  entityIds[entityIds.length - 1],
];
for (let i = 0; i < 25; i += 1) singles.push(pick(entityIds));
singles.forEach((id, i) => {
  addPaths('paths-anchors', { count: 20, anchorEntityIds: [id], seed: i * 31 - 400 });
  if (i % 3 === 0) addPaths('paths-anchors', { count: 3, anchorEntityIds: [id], seed: i });
});
for (let i = 0; i < 30; i += 1) {
  const n = 2 + (i % 4);
  const ids = Array.from({ length: n }, () => (i % 2 ? pick(byDegree.slice(0, 60)) : pick(entityIds)));
  addPaths('paths-anchors', { count: 1 + (i % 20), anchorEntityIds: ids, seed: 900 + i });
  const periodId = periodIds[i % periodIds.length];
  addPaths('paths-anchors', { count: 20, anchorEntityIds: ids, periodId, seed: -900 - i });
}
const someEvent = entityIds.find(id => snapshot.entities.get(id)!.type === 'event' && (focusDegree.get(id) ?? 0) > 3)!;
for (const anchorEntityIds of [
  ['khong_co_thuc_the'],
  ['khong_co_thuc_the', someEvent],
  [someEvent, someEvent],
  isolated.slice(0, 3),
  [],
]) {
  addPaths('paths-anchors', { count: 20, anchorEntityIds, seed: 2024 });
}
addPaths('paths-anchors', { count: 20, anchorEntityIds: null, seed: 2024 });
addPaths('paths-anchors', { count: 20, seed: 2024 });
addPaths('paths-anchors', { count: 20, anchorEntityIds: [someEvent], periodId: snapshot.entities.get(someEvent)!.periodId, seed: 1 });

// --- 5. paths: không gửi seed → Date.now() ------------------------------------

for (const [i, now] of [1_700_000_000_000, 1_764_912_345_678, 1_799_999_999_999, 4_294_967_296, 0, 1].entries()) {
  addPaths('paths-now', { count: 5 + i, anchorEntityIds: [] }, now);
  addPaths('paths-now', { count: 8, anchorEntityIds: [], seed: null, periodId: periodIds[i] }, now);
}

// --- 6. validate: câu từ dữ kiện + từng luật -------------------------------------

const name = (id: string) => snapshot.entities.get(id)!.name;
const basePaths: IKgPath[] = [
  ...extractKgPaths(snapshot, { count: 20, anchorEntityIds: [], seed: 2026 }),
  ...extractKgPaths(snapshot, { count: 10, anchorEntityIds: [], periodId: 'p11_phapthuoc', seed: 99 }),
  ...extractKgPaths(snapshot, { count: 10, anchorEntityIds: [], periodId: 'p05_tran', seed: 5 }),
];
const yearOf = (id: string) => (snapshot.entities.get(id)!.date ?? '').match(/(?<!\d)\d{3,4}(?!\d)/)?.[0];
const distractors = (p: IKgPath, k: number) => {
  const out: string[] = [];
  for (let i = 0; out.length < 3; i += 1) {
    const id = entityIds[(k * 37 + i * 11) % entityIds.length];
    if (!p.entityIds.includes(id) && !out.includes(name(id))) out.push(name(id));
  }
  return out;
};
const nfd = (s: string) => s.normalize('NFD');
const stripAccents = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

const validateCases: { raw: string; path: any }[] = [];
const draftCases: { draft: any; path: any }[] = [];
basePaths.forEach((p, k) => {
  const [head, , tail] = [p.edges[0].head, p.edges[0].relation, p.edges[0].tail];
  const answer = name(tail);
  const ds = distractors(p, k);
  const opts = [answer, ...ds];
  const good = {
    question: `${name(head)} có quan hệ với thực thể nào?`,
    options: opts,
    answer,
    explanation: `Theo dữ kiện [1]: ${p.facts[0]}.`,
    used_facts: [1],
  };
  const outsider = entityIds.find(id => !p.entityIds.includes(id) && name(id).length >= 6 && !p.facts.join(' ').toLowerCase().includes(name(id).toLowerCase()))!;
  const variants: any[] = [
    good,
    { ...good, used_facts: undefined, usedFacts: [1, 2] },
    { ...good, options: [ds[0], answer, ds[1], ds[2]] },
    // options
    { ...good, options: opts.slice(0, 3) },
    { ...good, options: [...opts, 'Phương án thứ năm'] },
    { ...good, options: [answer, ds[0], ds[0], ds[1]] },
    { ...good, options: [answer, ds[0], '   ', ds[1]] },
    { ...good, options: [] },
    // answer_not_in_options
    { ...good, answer: 'Một đáp án không có' },
    { ...good, answer: ` ${answer} ` },
    // year_outside_path
    { ...good, explanation: `${good.explanation} Việc này xảy ra năm 1234 và 987.` },
    { ...good, question: `Năm 2999, ${good.question}` },
    { ...good, explanation: `${good.explanation} Mã 12345, số 99, năm ${yearOf(head) ?? '1000'}.` },
    // entity_outside_path
    { ...good, explanation: `${good.explanation} Liên quan tới ${name(outsider)}.` },
    { ...good, question: `${good.question} (${name(outsider).toUpperCase()})` },
    { ...good, explanation: `${good.explanation} ${nfd(name(outsider))}` },
    { ...good, explanation: `${good.explanation} ${stripAccents(name(outsider))}` },
    // meta_option
    { ...good, options: [answer, ds[0], ds[1], 'Cả ba phương án trên đều đúng'] },
    { ...good, options: [answer, ds[0], ds[1], 'Không có sự kiện nào'] },
    { ...good, options: [answer, ds[0], ds[1], 'Tổ chức X'] },
    // answer_unverified
    { ...good, question: 'Chọn đáp án đúng?' },
    // đáp án là năm
    ...(yearOf(tail) ? [{ ...good, question: `${name(tail)} diễn ra năm nào?`, answer: yearOf(tail), options: [yearOf(tail), '1', '2', '3'] }] : []),
    ...(yearOf(head) ? [{ ...good, question: 'Năm nào?', answer: `Năm ${yearOf(head)}`, options: [`Năm ${yearOf(head)}`, 'a', 'b', 'c'] }] : []),
    // chữ tiếng Việt dạng NFD / không dấu / viết hoa
    { ...good, question: nfd(good.question), answer: nfd(answer), options: [nfd(answer), ...ds] },
    { ...good, question: stripAccents(good.question) },
    { ...good, question: good.question.toUpperCase() },
    // nhãn A./B)
    { ...good, options: opts.map((o, i) => `${'ABCD'[i]}. ${o}`), answer: `A. ${answer}` },
    { ...good, options: opts.map((o, i) => `${'ABCD'[i]}) ${o}`), answer: `A) ${answer}` },
  ];
  for (const v of variants) validateCases.push({ raw: JSON.stringify(v), path: p });
  validateCases.push({ raw: '```json\n' + JSON.stringify(good, null, 2) + '\n```', path: p });
  if (k % 4 === 0) {
    draftCases.push({ draft: { question: good.question, options: good.options, answer, explanation: good.explanation }, path: { facts: p.facts, entityIds: p.entityIds } });
    draftCases.push({ draft: { question: good.question, options: [answer, ds[0], ds[0]], answer: 'x', explanation: 'năm 1111' }, path: { facts: p.facts, entityIds: p.entityIds } });
  }
});

// Câu trả lời dị dạng (trên một đường đi cố định).
const P = basePaths[0];
const g0 = JSON.parse(validateCases[0].raw);
const body = JSON.stringify(g0);
const inner = body.slice(1, -1);
const odd: string[] = [
  '', '   ', 'null', 'true', '0', '1', '"chuỗi"', '[]', '[1,2]', '{}', `[${body}]`,
  '{"question": ', '{"options": []}', '{"question": null}', '{"question": 5}', '{"question": ["a"]}',
  '{"question": ""}', '{"question": "   "}', '{"question": "\\u00a0x\\u00a0"}',
  '{"question": "\\u001cx\\u001c"}', '{"question": "\\ufeffx"}',
  body + '\nGiải thích thêm.', 'Đây là câu hỏi:\n' + body, body + ' ', ' \n\t' + body + '\u00a0\u3000\ufeff',
  '\ufeff' + body, '\u001c' + body,
  '```json' + body + '```', '```JSON\n' + body + '\n```', '```Json ' + body + '```', '```\n' + body + '\n```',
  '``` json\n' + body + '\n```', '```json\n' + body + '\n```\n', '```json\n' + body, body + '\n```',
  '```jſon\n' + body + '\n```', '```json\n```', '```', '``````', '```json\n' + body + '\n``` ```',
  `{${inner},}`, `{${inner}, // chú thích\n}`, body.replace(/"/g, "'"), `{${inner}, "x": NaN}`,
  `{${inner}, "x": Infinity}`, `{${inner}, "x": -Infinity}`, `{${inner}, "x": 1e400}`, `{${inner}, "x": 0x10}`,
  `{${inner}, "x": 01}`, `{${inner}, "x": .5}`, `{${inner}, "x": +1}`, `{${inner}, "x": "\t"}`,
  `{${inner}, "x": "\u0661"}`, `{${inner}, "x": \u0661}`, `{${inner}, "question": "trùng khoá"}`,
  `{"question": "trước", ${inner}}`, `{${inner}, "__proto__": {"question": "x"}}`,
  `{${inner}, "used_facts": null, "usedFacts": [3]}`, `{${inner}, "used_facts": 5}`,
  `{${inner}, "used_facts": "1,2"}`, `{${inner}, "used_facts": {"0": 1}}`,
  `{${inner}, "used_facts": [1, "2", " 3 ", "\\u00a04\\n", "0x10", "0o17", "0b101", "-0x1", "1e3", ".5", "5.", "+7", "-0", -0, "", " ", "abc", "1_000", "inf", "Infinity", "-Infinity", "infinity", "NaN", null, true, false, [], [8], ["9"], [[10]], [1, 2], [null], [true], {}, 1e400, -1e400, 1.5, 1e21, 123456789012345678901234567890, 1e-7, "1e400", "\\u001c5", "\\u20281", "١"]}`,
  `{${inner}, "usedFacts": ["2"], "used_facts": [1]}`,
  `{"question": "Q?", "options": [1, 1.0, 1e21, 1e-7, 0.000001, -0, 123456789012345680000, 0.1, 100, 1.5e300, 5e-324, true, false, null, [], [1, [2, 3]], [null, 1], {}, {"a": 1}, "A. x", "B) y", "E. z", "a. w", "A.x", "A.  \\u00a0v", "D)\\n u", "C . t", "AB. s", " A. r"], "answer": 5, "explanation": 7}`,
  `{"question": "Q?", "options": "A,B,C,D", "answer": "A. B. C", "explanation": "  giải thích  "}`,
  `{"question": "Q?", "options": null, "answer": null, "explanation": null, "used_facts": null}`,
  `{"question": "Q?", "options": ["x", "y", "z", "w"], "answer": "B)  y\\t", "explanation": ["e"]}`,
  JSON.stringify({ ...g0, question: 'Hòa ước nào?\u2028Năm 1883' }),
  JSON.stringify({ ...g0, explanation: 'Năm 1883, 1884; mã 12345; số 99; ٣٤٥٦ (chữ số Ả Rập)' }),
  JSON.stringify({ ...g0, explanation: '１８８３ là năm' }),
];
for (const raw of odd) validateCases.push({ raw, path: P });
// Đường đi lạ: id không có trong đồ thị, dữ kiện rỗng.
validateCases.push({ raw: validateCases[0].raw, path: { facts: [], entityIds: [] } });
validateCases.push({ raw: validateCases[0].raw, path: { facts: P.facts, entityIds: [...P.entityIds, 'khong_co'] } });

for (const c of validateCases) add('validate', c, validateWire(wire(c)));

draftCases.push({ draft: null, path: { facts: P.facts, entityIds: P.entityIds } });
draftCases.push({ draft: { question: '', options: ['a', 'b', 'c', 'd'], answer: 'a', explanation: '' }, path: { facts: P.facts, entityIds: P.entityIds } });
draftCases.push({ draft: { question: 'Q', options: [' a ', 'b', 'c', 'd'], answer: ' a', explanation: '' }, path: { facts: P.facts, entityIds: P.entityIds } });
for (const c of draftCases) add('validate-draft', c, validateDraftWire(wire(c)));

// --- 7. isMetaOption, stripLetter, check_entities ----------------------------

const KINDS = [
  'sự kiện', 'nhân vật', 'tổ chức', 'địa danh', 'địa điểm', 'người', 'triều đại', 'triều', 'trận',
  'hòa ước', 'hiệp ước', 'hiệp định', 'nước', 'quốc gia', 'phong trào', 'đảng', 'mặt trận',
  'cuộc khởi nghĩa', 'khởi nghĩa', 'chiến dịch', 'thời kỳ', 'hoà ước', 'vương triều',
];
const metaOptions: string[] = [
  'Một nhân vật khác sinh ngày 20/5/1890', 'Cả hai sự kiện trên', 'Tổ chức X', 'Không có sự kiện nào',
  'Một sự kiện khác không có trong dữ kiện', 'Không có ai', 'Diễn ra tại Nghệ An và do một tổ chức khác lãnh đạo',
  'Tất cả các đáp án trên', 'Tất cả đều đúng', 'Không phải các đáp án trên', 'Không có đáp án đúng',
  'Cả ba phương án trên đều đúng', 'Cả A và B đều sai', 'Chẳng có nhân vật nào', 'Một trận khác', 'Hòa ước Y',
  '  CẢ HAI  SỰ KIỆN TRÊN ', 'Hồ Chí Minh (Nguyễn Ái Quốc)', 'Toàn quốc kháng chiến', 'Hòa ước Quý Mùi (ngày 25/8/1883)',
  'Nhật đảo chính Pháp (ngày 9/3/1945)', 'Không quân Mỹ ném bom Hà Nội', 'Cách mạng tháng Tám',
  'Tổ chức Việt Nam Quang phục Hội', 'Một trong những người sáng lập Hội Duy Tân', 'Chiến dịch Hồ Chí Minh',
  'Tất cả nông dân Nam Kỳ', 'Phong trào Cần Vương', 'Nhà Nguyễn (1802–1945)',
  'Cả 2 đều đúng', 'cả 4 trên', 'cả hai,trên', 'cả hai.trên', 'cả haitrên', 'cả bốn đáp án trên!', 'cả ba trên)',
  'Đều đúng', 'đều sai.', 'đều đúngg', 'Tất cả những ý trên', 'Tất cả đã nêu', 'tất cả các câu đều', 'tất cả trên',
  'Không phải những phương án', 'chẳng phải ai', 'không có ai cả', 'không có aii', 'Tổ chức Z', 'tổ chức w',
  'Tổ chức X ', 'Tổ chức X.', 'Tổ chức  X', 'sự kiện x\n', 'Tổ\u00a0chức\u00a0X', 'Tổ\u001cchức X', 'Một\u2028trận\u2029khác',
  'Cả hai\nsự kiện\ntrên', 'Một\ufefftrận khác', 'Cả hai sự kiện trên\u0085', 'MỘT TRẬN KHÁC', 'một trận khác\u001c',
  nfd('Không có sự kiện nào'), nfd('Tất cả đều đúng'), 'Khong co su kien nao', '', '   ', 'x',
  'Không có\u3000ai', 'Tổ chức\u001cX', 'Một\u001ctrận khác', 'Một trận\u0085khác', 'một trận khác\u0085', 'cả hai\u001ctrên', 'Tổ chức\u00a0X', 'Một trận\u2003khác', 'Không\ufeffcó ai', 'Cả hai trên\u000b', 'Cả hai —trên', 'Cả hai trên:', 'Cả hai trên;x', 'İ cả hai trên',
];
for (const k of KINDS) {
  const cap = k[0].toUpperCase() + k.slice(1);
  metaOptions.push(`Một ${k} khác`, `${cap} X`, `${cap} y`, `Không có ${k} nào`, `Tất cả ${k} trên`, `Tất cả các ${k} đều`, `${cap} Xy`, `Một ${k}khác`);
}
for (const option of metaOptions) add('meta-option', { option }, { meta: isMetaOption(option) });

const strips = [
  'A. x', 'B) y', 'C.  z', 'D)\tw', 'E. v', 'a. u', 'A.t', ' A. s ', 'A. B. r', 'A.\u00a0q', 'A.\u001cp', 'AB. o',
  'A .n', '', '  ', 'A.', 'A. ', 'B)\n\nm', 'A)\u2028l', 'Ａ. k', 'A．j',
];
for (const s of strips) add('strip-letter', { s }, { out: stripLetter(s) });

for (const ids of [[], [entityIds[0]], ['khong_co'], [entityIds[5], 'khong_co', entityIds[9], 'Trần Hưng Đạo', ''], isolated.slice(0, 2)]) {
  add('check-entities', { entityIds: ids }, checkEntitiesWire({ entityIds: ids }));
}

// --- ghi ------------------------------------------------------------------------

fs.mkdirSync(outDir, { recursive: true });
for (const [file, cases] of Object.entries(files)) {
  fs.writeFileSync(path.join(outDir, `${file}.json`), JSON.stringify(cases) + '\n');
  console.log(`${file}: ${cases.length}`);
}
