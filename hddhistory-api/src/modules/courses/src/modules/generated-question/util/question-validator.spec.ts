import { buildConstrainedPrompt } from './question-prompt.builder';
import { isMetaOption, parseQuestionJson, validateQuestion } from './question-validator';
import { kgFixture } from '../testing/kg-fixture';

const snapshot = kgFixture();
const path = {
  facts: [
    'Hòa ước Giáp Tuất (1874) — diễn ra trước → Hòa ước Quý Mùi (1883)',
    'Nhà Nguyễn (1802–1945) — tham gia → Hòa ước Quý Mùi (1883)',
  ],
  entityIds: ['hu_1874', 'hu_1883', 'nha_nguyen'],
};
const good = {
  question: 'Hòa ước nào diễn ra sau Hòa ước Giáp Tuất và có Nhà Nguyễn tham gia?',
  options: ['Hòa ước Quý Mùi', 'Hòa ước Nhâm Tuất', 'Hòa ước Patenôtre', 'Hiệp ước Pháp – Thanh'],
  answer: 'Hòa ước Quý Mùi',
  explanation: 'Theo dữ kiện [1] và [2], Hòa ước Quý Mùi (1883) diễn ra sau.',
  usedFacts: [1, 2],
};

describe('parseQuestionJson', () => {
  it('reads used_facts and strips a ```json fence', () => {
    const raw = '```json\n' + JSON.stringify({ ...good, usedFacts: undefined, used_facts: [2, '1'] }) + '\n```';
    expect(parseQuestionJson(raw)).toMatchObject({ answer: 'Hòa ước Quý Mùi', usedFacts: [2, 1] });
  });

  it('strips "A. " / "B) " labels from options and answer', () => {
    const raw = JSON.stringify({ ...good, options: ['A. Quý Mùi', 'B) Giáp Tuất', 'C. X', 'D. Y'], answer: 'A. Quý Mùi' });
    expect(parseQuestionJson(raw)).toMatchObject({ options: ['Quý Mùi', 'Giáp Tuất', 'X', 'Y'], answer: 'Quý Mùi' });
  });

  it('returns null on broken JSON or missing question', () => {
    expect(parseQuestionJson('{"question": ')).toBeNull();
    expect(parseQuestionJson('{"options": []}')).toBeNull();
  });
});

describe('validateQuestion', () => {
  it('passes a question that stays inside the path', () => {
    const v = validateQuestion(good, path, snapshot);
    expect(v).toEqual({ passed: true, violations: [], warnings: [] });
  });

  it('flags years and entities outside the path', () => {
    const v = validateQuestion(
      { ...good, explanation: 'Trước đó Trần Hưng Đạo thắng năm 1288; Hòa ước Nhâm Tuất 1862.' },
      path,
      snapshot,
    );
    expect(v.passed).toBe(false);
    expect(v.violations).toContain('year_outside_path:1288,1862');
    expect(v.violations).toContain('entity_outside_path:hu_1862,thd');
  });

  it('allows a short name contained in a path entity name (no false positive)', () => {
    // "Hòa ước Quý Mùi" matches; alias "Hòa ước Harmand" belongs to the same entity.
    const v = validateQuestion({ ...good, explanation: 'Còn gọi là Hòa ước Harmand (1883).' }, path, snapshot);
    expect(v.passed).toBe(true);
  });

  it('checks the option shape', () => {
    const v = validateQuestion({ ...good, options: ['A', 'A', 'B'], answer: 'Z' }, path, snapshot);
    expect(v.violations).toEqual(expect.arrayContaining(['options', 'answer_not_in_options']));
  });

  it('warns (without failing) when the answer cannot be tied to the question by a KG edge', () => {
    const v = validateQuestion({ ...good, question: 'Chọn đáp án đúng?' }, path, snapshot);
    expect(v.passed).toBe(true);
    expect(v.warnings).toEqual(['answer_unverified']);
  });

  it('warns on "all/none of the above" options', () => {
    const v = validateQuestion({ ...good, options: ['Hòa ước Quý Mùi', 'B', 'C', 'Cả ba phương án trên đều đúng'] }, path, snapshot);
    expect(v.passed).toBe(true);
    expect(v.warnings).toContain('meta_option');
    expect(validateQuestion({ ...good, options: ['Hòa ước Quý Mùi', 'B', 'C', 'Không có đáp án đúng'] }, path, snapshot).warnings).toContain('meta_option');
  });

  it('a null draft is a json violation', () => {
    expect(validateQuestion(null, path, snapshot)).toEqual({ passed: false, violations: ['json'], warnings: [] });
  });
});

describe('isMetaOption', () => {
  // 18 filler options auto-approved by the bulk run before this pattern was
  // widened (exp/bulkqg/metascan.json: generated-question id, option).
  it.each([
    ["6b0a8414f43c87468706b8c9", "Một nhân vật khác sinh ngày 20/5/1890"],
    ["6b0a840df43c87468706b8a4", "Cả hai sự kiện trên"],
    ["6b0a83dcf43c87468706b851", "Tổ chức X"],
    ["6b0a83d7f43c87468706b82e", "Không có sự kiện nào"],
    ["6b0a839bf43c87468706b7c1", "Một sự kiện khác không có trong dữ kiện"],
    ["6b0a8355f43c87468706b730", "Một tổ chức khác"],
    ["6b0a82ecf43c87468706b670", "Không có ai"],
    ["6b0a82e9f43c87468706b65b", "Một sự kiện khác không rõ"],
    ["6b0a82def43c87468706b63b", "Không có sự kiện nào"],
    ["6b0a82aff43c87468706b5f5", "Không có sự kiện nào"],
    ["6b0a82aef43c87468706b5ed", "Không có ai"],
    ["6b0a82aef43c87468706b5e4", "Một nhân vật khác ngoài Huyền Quang"],
    ["6b0a823cf43c87468706b4fc", "Một nhân vật khác"],
    ["6b0a8239f43c87468706b4eb", "Không có sự kiện nào"],
    ["6b0a81fef43c87468706b475", "Diễn ra tại Nghệ An và do một tổ chức khác lãnh đạo"],
    ["6b0a81bff43c87468706b3fa", "Không có ai"],
    ["6b0a40030fce8823e4a5fa10", "Không có sự kiện nào"],
    ["6b0a40030fce8823e4a5fa12", "Không có sự kiện nào"],
  ])('flags bulk-run filler option of %s: %s', (_id, option) => {
    expect(isMetaOption(option)).toBe(true);
  });

  it.each([
    'Tất cả các đáp án trên',
    'Tất cả đều đúng',
    'Không phải các đáp án trên',
    'Không có đáp án đúng',
    'Cả ba phương án trên đều đúng',
    'Cả A và B đều sai',
    'Chẳng có nhân vật nào',
    'Một trận khác',
    'Hòa ước Y',
    '  CẢ HAI  SỰ KIỆN TRÊN ',
  ])('flags generic filler option: %s', option => {
    expect(isMetaOption(option)).toBe(true);
  });

  it.each([
    'Hồ Chí Minh (Nguyễn Ái Quốc)',
    'Toàn quốc kháng chiến',
    'Hòa ước Quý Mùi (ngày 25/8/1883)',
    'Nhật đảo chính Pháp (ngày 9/3/1945)',
    'Không quân Mỹ ném bom Hà Nội',
    'Cách mạng tháng Tám',
    'Tổ chức Việt Nam Quang phục Hội',
    'Một trong những người sáng lập Hội Duy Tân',
    'Chiến dịch Hồ Chí Minh',
    'Tất cả nông dân Nam Kỳ',
    'Phong trào Cần Vương',
    'Nhà Nguyễn (1802–1945)',
  ])('does not flag a real option: %s', option => {
    expect(isMetaOption(option)).toBe(false);
  });
});

describe('buildConstrainedPrompt', () => {
  it('numbers the facts and forbids names/years outside them', () => {
    const p = buildConstrainedPrompt(path.facts);
    expect(p).toContain('[1] Hòa ước Giáp Tuất (1874)');
    expect(p).toContain('[2] Nhà Nguyễn');
    expect(p).toContain('dựa CHỈ trên các dữ kiện trên');
    expect(p).toContain('không được dùng bất kỳ tên riêng hay năm/ngày nào');
    expect(p).toContain('"used_facts"');
  });
});
