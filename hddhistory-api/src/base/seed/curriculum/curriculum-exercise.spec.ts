import { toExerciseQuestions, validateExercises } from './curriculum-exercise';

const good = {
  exerciseId: '6b0c4686e4fb37e695d1a7cd',
  questionVi: 'Ai chỉ huy trận Bạch Đằng năm 938?',
  optionsVi: ['Ngô Quyền', 'Lê Hoàn', 'Trần Hưng Đạo', 'Lý Thường Kiệt'],
  answerVi: 'Ngô Quyền',
  explanationVi: 'Ngô Quyền đóng cọc trên sông Bạch Đằng.',
  source: 'claude-authored',
};

describe('curriculum exercises', () => {
  it('không có trường exercises thì không lỗi', () => {
    expect(validateExercises(undefined, 'l')).toEqual([]);
  });

  it('nhận câu hợp lệ', () => {
    expect(validateExercises([good], 'l')).toEqual([]);
  });

  it('bắt exerciseId sai, phương án trùng và đáp án không khớp', () => {
    const errors = validateExercises(
      [
        { ...good, exerciseId: 'abc' },
        { ...good, optionsVi: ['A', 'A', 'B', 'C'] },
        { ...good, answerVi: 'Không có trong phương án' },
      ],
      'l',
    );
    expect(errors).toHaveLength(3);
  });

  it('đổi sang hình câu hỏi mà phiên ôn đọc', () => {
    const [q] = toExerciseQuestions([good], 'kp1');
    expect(q).toMatchObject({
      id: 1,
      exerciseId: good.exerciseId,
      type: 'single_choice',
      isDailyWarmUp: true,
      keypointId: 'kp1',
      source: 'claude-authored',
    });
    expect(q.options.filter(o => o.isCorrect)).toEqual([
      { value: { vi: 'Ngô Quyền' }, isCorrect: true },
    ]);
  });
});
