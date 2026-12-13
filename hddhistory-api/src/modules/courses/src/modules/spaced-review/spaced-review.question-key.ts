/**
 * Khoá ổn định của MỘT câu hỏi trong lịch ôn — mỗi (người, khoá) là một dòng
 * `spaced_review_questions` với trạng thái FSRS/Leitner riêng.
 *
 * - Câu trong bài học (bài tập, câu phụ, câu trong roleplay/video):
 *   `ex:<exerciseId>`. `exerciseId` là ObjectId riêng của từng câu, gán một lần
 *   khi tạo câu (`LearningItemService.ensureExerciseIdsInPayload`) và giữ
 *   nguyên khi đóng tag phiên bản khoá học — nên đổi thứ tự câu, sửa nội dung
 *   hay phát hành tag mới đều không đổi khoá. Không dùng `<learningItemId>:<chỉ số>`
 *   vì chỉ số đổi khi admin sắp xếp lại câu.
 * - Câu trắc nghiệm trong đề luyện thi THPT: `exam:<paperId>:<order>` — câu
 *   nhúng trong đề, không có id riêng; `order` là số thứ tự trong đề, duy nhất
 *   trong một đề (`validateQuestions` chặn trùng).
 */
export enum SpacedReviewQuestionSource {
  LESSON = 'lesson',
  EXAM = 'exam',
}

const LESSON_PREFIX = 'ex:';
const EXAM_PREFIX = 'exam:';

export const lessonQuestionKey = (exerciseId: string): string =>
  `${LESSON_PREFIX}${exerciseId}`;

export const examQuestionKey = (paperId: string, order: number): string =>
  `${EXAM_PREFIX}${paperId}:${order}`;

export type ParsedQuestionKey =
  | { source: SpacedReviewQuestionSource.LESSON; exerciseId: string }
  | { source: SpacedReviewQuestionSource.EXAM; paperId: string; order: number };

/** Khoá lạ → null (không bao giờ ném lỗi). */
export const parseQuestionKey = (key: string): ParsedQuestionKey | null => {
  if (typeof key !== 'string') return null;
  if (key.startsWith(LESSON_PREFIX)) {
    const exerciseId = key.slice(LESSON_PREFIX.length);

    return exerciseId
      ? { source: SpacedReviewQuestionSource.LESSON, exerciseId }
      : null;
  }
  if (key.startsWith(EXAM_PREFIX)) {
    const [paperId, orderText, ...rest] = key
      .slice(EXAM_PREFIX.length)
      .split(':');
    const order = Number(orderText);
    if (!paperId || rest.length || !Number.isInteger(order) || order < 1) {
      return null;
    }

    return { source: SpacedReviewQuestionSource.EXAM, paperId, order };
  }

  return null;
};
