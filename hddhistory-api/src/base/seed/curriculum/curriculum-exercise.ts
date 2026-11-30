/**
 * Câu hỏi trắc nghiệm đi kèm một bài trong file nội dung (`lesson.exercises`).
 *
 * Tuỳ chọn: bài không có `exercises` vẫn chỉ sinh theory như trước. Bài có thì
 * builder sinh thêm một learning item loại exercise ("Câu hỏi ôn tập", index 1)
 * — đúng hình item mà việc duyệt câu sinh tự động tạo ra, để phiên ôn đọc được
 * (`isDailyWarmUp: true`). `exerciseId` nằm sẵn trong file để seed lại ra cùng
 * id với dữ liệu đang chạy.
 */
export interface CurriculumExercise {
  exerciseId: string;
  questionVi: string;
  optionsVi: string[];
  answerVi: string;
  explanationVi?: string;
  /** Nguồn soạn câu, ví dụ "claude-authored". */
  source?: string;
}

export const EXERCISE_ITEM_TITLE = { vi: 'Câu hỏi ôn tập', en: 'Review questions' };

const OBJECT_ID = /^[0-9a-f]{24}$/;
const OPTION_COUNT = 4;

/** Lỗi của `lesson.exercises`; mảng rỗng khi không có trường này. */
export function validateExercises(raw: unknown, at: string): string[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) return [`${at}.exercises: phải là mảng`];
  const errors: string[] = [];
  raw.forEach((q: Partial<CurriculumExercise>, i) => {
    const qat = `${at}.exercises[${i}]`;
    if (!q || typeof q !== 'object') {
      errors.push(`${qat}: không phải object`);
      return;
    }
    if (typeof q.exerciseId !== 'string' || !OBJECT_ID.test(q.exerciseId)) {
      errors.push(`${qat}: exerciseId phải là ObjectId 24 ký tự hex`);
    }
    if (typeof q.questionVi !== 'string' || !q.questionVi.trim()) {
      errors.push(`${qat}: thiếu questionVi`);
    }
    const opts = q.optionsVi;
    if (
      !Array.isArray(opts) ||
      opts.length !== OPTION_COUNT ||
      new Set(opts.map(o => String(o).trim())).size !== OPTION_COUNT
    ) {
      errors.push(`${qat}: optionsVi phải có ${OPTION_COUNT} phương án khác nhau`);
    } else if (opts.filter(o => o === q.answerVi).length !== 1) {
      errors.push(`${qat}: answerVi phải trùng đúng một phương án`);
    }
  });
  return errors;
}

/** Câu hỏi theo hình `ExerciseInput` mà app và phiên ôn đọc. */
export function toExerciseQuestions(
  exercises: CurriculumExercise[],
  keypointId?: string,
) {
  return exercises.map((q, i) => ({
    id: i + 1,
    exerciseId: q.exerciseId,
    type: 'single_choice',
    document: [
      { id: 1, type: 'text', data: { content: { vi: q.questionVi } } },
    ],
    explanation: { vi: q.explanationVi ?? '' },
    options: q.optionsVi.map(o => ({
      value: { vi: o },
      isCorrect: o === q.answerVi,
    })),
    level: [],
    maxScore: 1,
    isDailyWarmUp: true,
    ...(keypointId ? { keypointId } : {}),
    ...(q.source ? { source: q.source } : {}),
  }));
}
