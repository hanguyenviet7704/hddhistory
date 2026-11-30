import {
  nextQuestionNumber,
  pickKeypoint,
  toReviewQuestion,
} from './review-question.mapper';

describe('pickKeypoint', () => {
  const path = ['hu_1874', 'hu_1883', 'nha_nguyen'];

  it('picks the keypoint sharing most entities; ties go to the narrower one', () => {
    const r = pickKeypoint(
      [
        { _id: 'wide', entityIds: ['hu_1883', 'nha_nguyen', 'a', 'b', 'c'] },
        { _id: 'narrow', entityIds: ['hu_1883', 'nha_nguyen'] },
        { _id: 'one', entityIds: ['hu_1874'] },
      ],
      path,
    );
    expect(r).toEqual({ keypointId: 'narrow', overlap: 2 });
  });

  it('returns null when no keypoint shares an entity', () => {
    expect(pickKeypoint([{ _id: 'x', entityIds: ['thd'] }], path)).toBeNull();
  });
});

describe('toReviewQuestion (approve mapping)', () => {
  const source = {
    _id: '665f1c2e8a1b2c3d4e5f6a7b',
    question: 'Hòa ước nào ký năm 1883?',
    options: ['Quý Mùi', 'Giáp Tuất', 'Nhâm Tuất', 'Patenôtre'],
    answer: 'Quý Mùi',
    explanation: 'Dữ kiện [1].',
  };

  it('maps to a single-choice review question the session already reads', () => {
    const q = toReviewQuestion(source, { id: 3, keypointId: 'kp1' });
    expect(q).toMatchObject({
      id: 3,
      exerciseId: '665f1c2e8a1b2c3d4e5f6a7b',
      type: 'single_choice',
      isDailyWarmUp: true,
      keypointId: 'kp1',
      explanation: { vi: 'Dữ kiện [1].' },
      document: [{ id: 1, type: 'text', data: { content: { vi: source.question } } }],
    });
    expect(q.options.filter(o => o.isCorrect)).toEqual([{ value: { vi: 'Quý Mùi' }, isCorrect: true }]);
    expect(q.options).toHaveLength(4);
  });

  it('exerciseId is stable, so approving twice targets the same question', () => {
    const a = toReviewQuestion(source, { id: 1, keypointId: 'kp1' });
    const b = toReviewQuestion(source, { id: 9, keypointId: 'kp1' });
    expect(a.exerciseId).toBe(b.exerciseId);
  });

  it('numbers after the highest existing id', () => {
    expect(nextQuestionNumber([])).toBe(1);
    expect(nextQuestionNumber([{ id: 2 }, { id: 7 }, {}])).toBe(8);
  });
});
