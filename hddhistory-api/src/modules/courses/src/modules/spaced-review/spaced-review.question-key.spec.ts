import {
  examQuestionKey,
  lessonQuestionKey,
  parseQuestionKey,
} from './spaced-review.question-key';

describe('spaced-review question key', () => {
  it('câu bài học: ex:<exerciseId>', () => {
    const key = lessonQuestionKey('6650f1c2a1b2c3d4e5f60718');
    expect(key).toBe('ex:6650f1c2a1b2c3d4e5f60718');
    expect(parseQuestionKey(key)).toEqual({
      source: 'lesson',
      exerciseId: '6650f1c2a1b2c3d4e5f60718',
    });
  });

  it('câu luyện đề: exam:<paperId>:<order>', () => {
    const key = examQuestionKey('p1', 7);
    expect(key).toBe('exam:p1:7');
    expect(parseQuestionKey(key)).toEqual({
      source: 'exam',
      paperId: 'p1',
      order: 7,
    });
  });

  it('khoá lạ → null', () => {
    for (const bad of ['', 'ex:', 'exam:p1', 'exam:p1:0', 'exam:p1:x', 'kp:1']) {
      expect(parseQuestionKey(bad)).toBeNull();
    }
  });
});
