import { ExamQuestionType } from 'src/modules/exam/enum/exam.enum';
import {
  IExamPaper,
  IExamQuestion,
} from 'src/modules/exam/interface/exam.interface';

import {
  DocumentType,
  ExerciseType,
} from '../learning-item/enum/learning-item.enum';
import { ExerciseInput } from '../learning-item/interface/learning-item.interface';

type Doc = Record<string, any>;

/**
 * Lịch ôn chỉ giữ câu TRẮC NGHIỆM (một hay nhiều đáp án đúng): đúng/sai chấm
 * được chắc chắn và màn ôn hiển thị lại được. Kéo thả, ghi âm, câu không có
 * đáp án đúng không vào lịch.
 */
export const SCHEDULED_EXERCISE_TYPES: string[] = [
  ExerciseType.SINGLE_CHOICE,
  ExerciseType.MULTIPLE_CHOICE,
];

export const isScheduledExerciseType = (type: unknown): boolean =>
  SCHEDULED_EXERCISE_TYPES.includes(String(type ?? '').toLowerCase());

/** Câu trắc nghiệm còn hỏi được: đúng loại, có phương án và có đáp án đúng. */
export const isAskableChoice = (question: Doc | null | undefined): boolean => {
  if (!question || !isScheduledExerciseType(question.type)) return false;
  const options: Doc[] = Array.isArray(question.options)
    ? question.options
    : [];

  return options.length >= 2 && options.some(option => option?.isCorrect);
};

/**
 * Mọi câu trắc nghiệm hỏi được trong các learning item, theo `exerciseId` —
 * cùng những chỗ `LearningItemService.ensureExerciseIdsInPayload` gán id:
 * `questions`, `subQuestions`, câu trong roleplay, câu trong video.
 */
export const choiceQuestionsByExerciseId = (
  items: Doc[],
): Map<string, ExerciseInput> => {
  const out = new Map<string, ExerciseInput>();
  const add = (question: Doc | null | undefined) => {
    const id = question?.exerciseId ? String(question.exerciseId) : '';
    if (!id || out.has(id) || !isAskableChoice(question)) return;
    out.set(id, question as ExerciseInput);
  };

  for (const item of items ?? []) {
    for (const question of item?.questions ?? []) add(question);
    for (const question of item?.subQuestions ?? []) add(question);
    for (const content of item?.roleplay?.contents ?? []) add(content?.exercise);
    for (const video of item?.videoQuestions ?? []) add(video?.exercise);
  }

  return out;
};

/** Câu trắc nghiệm `order` của đề, hoặc null nếu không còn/không phải trắc nghiệm. */
export const examMcqAt = (
  paper: Pick<IExamPaper, 'questions'> | null | undefined,
  order: number,
): IExamQuestion | null => {
  const question = (paper?.questions ?? []).find(q => q?.order === order);
  if (!question || question.type !== ExamQuestionType.MCQ) return null;
  const keys = (question.options ?? []).map(option => option.key);
  if (keys.length < 2 || !question.correctKey) return null;
  if (!keys.includes(question.correctKey)) return null;

  return question;
};

/**
 * Câu trắc nghiệm của đề thi → dạng bài tập `single_choice` mà màn ôn (dùng
 * chung player Warm-up) hiển thị được. Đoạn tư liệu (nếu có) đặt trước đề bài.
 */
export const examMcqAsExercise = (
  question: IExamQuestion,
  questionKey: string,
): ExerciseInput => {
  const correctKey = String(question.correctKey ?? '').toUpperCase();
  const passage = question.passage?.trim();
  const source = question.passageSource?.trim();
  const stem = [
    passage ? `${passage}${source ? `\n(${source})` : ''}` : '',
    question.stem ?? '',
  ]
    .filter(Boolean)
    .join('\n\n');

  return {
    id: question.order,
    exerciseId: questionKey,
    type: ExerciseType.SINGLE_CHOICE,
    document: [
      { id: 1, type: DocumentType.TEXT, data: { content: { vi: stem } } },
    ],
    options: (question.options ?? []).map(option => ({
      value: { vi: `${option.key}. ${option.text}` },
      isCorrect: String(option.key).toUpperCase() === correctKey,
    })),
    explanation: { vi: question.explanation ?? '' },
    level: [],
    maxScore: 1,
  } as ExerciseInput;
};
