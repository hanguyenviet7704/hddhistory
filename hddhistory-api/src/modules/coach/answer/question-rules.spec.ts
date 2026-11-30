import { dateKey, dayMonthYear, firstYear, reignStart, whenPhrase } from './date-utils';
import {
  contentTokens,
  detectIntents,
  QuestionIntent as Q,
  verbRelationTypes,
  withoutCues,
  yearsIn,
} from './question-rules';
import { hasHistoryCue, isFollowUp, mentionsForeignName } from './scope-rules';

describe('detectIntents', () => {
  it.each([
    ['Ai là vua đầu tiên của nhà Trần?', [Q.FIRST, Q.WHO]],
    ['Lý Công Uẩn dời đô về Thăng Long năm nào?', [Q.WHEN]],
    ['Kinh đô Phú Xuân ở đâu và gắn với triều đại nào?', [Q.WHICH_ORG, Q.WHERE]],
    ['Trận Bạch Đằng năm 938 diễn ra như thế nào và ai chỉ huy?', [Q.WHO, Q.HOW]],
    ['Khởi nghĩa Lam Sơn kết thúc như thế nào?', [Q.RESULT, Q.HOW]],
    ['Ngô Quyền và Lý Thường Kiệt có quan hệ gì với nhau?', [Q.RELATION, Q.WHAT]],
    ['Quang Trung đánh bại quân Minh năm 1789 đúng không?', [Q.YES_NO]],
    ['Trần Hưng Đạo đánh thắng quân Nguyên Mông mấy lần?', [Q.COUNT]],
    ['Vị vua cuối cùng của nhà Nguyễn là ai?', [Q.LAST, Q.WHO, Q.WHAT]],
    ['Hội nghị Diên Hồng là gì?', [Q.WHAT]],
  ])('%s', (question, intents) => {
    expect(detectIntents(question)).toEqual(intents);
  });

  it('matches on word boundaries only ("hai" is not "ai")', () => {
    expect(detectIntents('Khởi nghĩa Hai Bà Trưng')).toEqual([]);
  });
});

describe('verbRelationTypes', () => {
  it.each([
    ['Ai chỉ huy trận Bạch Đằng?', ['led']],
    ['Quang Trung đại phá quân Thanh', ['defeated']],
    ['Bình Ngô đại cáo do ai viết?', ['authored']],
    ['Lý Công Uẩn dời đô', ['moved_capital_to', 'capital_at']],
    ['Nhà Nguyễn được thành lập năm nào, kinh đô ở đâu?', ['founded', 'capital_at']],
    ['Triệu Đà thôn tính Âu Lạc', ['conquered']],
  ])('%s', (question, types) => {
    expect(verbRelationTypes(question)).toEqual(types);
  });

  it('"độc lập" is not "lập" (founded)', () => {
    expect(verbRelationTypes('Ngày độc lập là ngày nào?')).toEqual([]);
  });
});

describe('text helpers', () => {
  it('strips question cues and stopwords', () => {
    expect(withoutCues('Kinh đô Phú Xuân ở đâu và gắn với triều đại nào?')).not.toContain('triều đại');
    expect(contentTokens('Ai là vua đầu tiên của nhà Trần?')).toEqual(['vua', 'đầu', 'tiên', 'nhà', 'trần']);
    expect(yearsIn('năm 1789, không phải 1789 hay 17')).toEqual(['1789']);
  });
});

describe('scope rules', () => {
  it('foreign proper names', () => {
    expect(mentionsForeignName('Trận Waterloo diễn ra năm nào?')).toBe(true);
    expect(mentionsForeignName('Hiệp định Genève')).toBe(false);
    expect(mentionsForeignName('trận waterloo')).toBe(false);
  });

  it('history cues and follow-ups', () => {
    expect(hasHistoryCue('Vua nào có nhiều vợ nhất?')).toBe(true);
    expect(hasHistoryCue('Năm 1945 có gì?')).toBe(true);
    expect(hasHistoryCue('Hôm nay thời tiết thế nào?')).toBe(false);
    expect(isFollowUp('Ông mất năm nào?')).toBe(true);
    expect(isFollowUp('Thời tiết thế nào?')).toBe(false);
  });
});

describe('date-utils', () => {
  it('reads years, reigns, days', () => {
    expect(firstYear('sinh năm 1218, mất năm 1277; trị vì 1225–1258')).toBe(1218);
    expect(firstYear('khoảng 179 TCN')).toBe(-179);
    expect(firstYear('ngày 30/4/1975')).toBe(1975);
    expect(reignStart('sinh năm 1218, mất năm 1277; trị vì 1225–1258')).toBe(1225);
    expect(reignStart('sinh năm 1753; lên ngôi hoàng đế năm 1788')).toBe(1788);
    expect(dayMonthYear('Ngày 30 tháng 4 năm 1975 có sự kiện gì?')).toBe('30/4/1975');
    expect(dateKey('ngày 10/12/1427')! > dateKey('1427')!).toBe(true);
  });

  it('phrases a date for a sentence', () => {
    expect(whenPhrase('1225–1400')).toBe('từ năm 1225 đến năm 1400');
    expect(whenPhrase('938')).toBe('năm 938');
    expect(whenPhrase('ngày 7/5/1954')).toBe('ngày 7/5/1954');
  });
});
