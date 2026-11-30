import {
  DocumentType,
  ExerciseType,
} from '../../learning-item/enum/learning-item.enum';
import { IKeypointCandidate } from '../interface/generated-question.interface';

/**
 * Keypoint hợp nhất với đường đi: nhiều thực thể chung nhất với
 * `Keypoint.entityIds`; hoà thì keypoint "gọn" hơn (ít thực thể khác) thắng,
 * vì nó nói đúng chuyện của đường đi hơn. Không chung thực thể nào → null.
 */
export function pickKeypoint(
  candidates: readonly IKeypointCandidate[],
  pathEntityIds: readonly string[],
): { keypointId: string; overlap: number } | null {
  const onPath = new Set(pathEntityIds);
  let best: { keypointId: string; overlap: number; size: number } | null = null;

  for (const c of candidates) {
    const overlap = c.entityIds.filter(id => onPath.has(id)).length;
    if (!overlap) continue;
    const size = c.entityIds.length;
    if (
      !best ||
      overlap > best.overlap ||
      (overlap === best.overlap && size < best.size)
    ) {
      best = { keypointId: String(c._id), overlap, size };
    }
  }

  return best ? { keypointId: best.keypointId, overlap: best.overlap } : null;
}

export interface IReviewQuestionSource {
  _id: unknown;
  question: string;
  options: string[];
  answer: string;
  explanation: string;
}

/**
 * Câu sinh tự động → câu hỏi bài tập một lựa chọn, ĐÚNG dạng phiên ôn đang đọc
 * (`learning_item.questions[]` của một item loại exercise, `isDailyWarmUp`).
 *
 * `exerciseId` = `_id` của câu sinh: duyệt lại lần hai tìm ra đúng câu đã đăng
 * thay vì thêm bản sao, và từ câu trong bài truy ngược được về đường đi KG.
 */
export function toReviewQuestion(
  source: IReviewQuestionSource,
  args: { id: number; keypointId: string },
) {
  return {
    id: args.id,
    exerciseId: String(source._id),
    type: ExerciseType.SINGLE_CHOICE,
    document: [
      {
        id: 1,
        type: DocumentType.TEXT,
        data: { content: { vi: source.question } },
      },
    ],
    explanation: { vi: source.explanation },
    options: source.options.map(option => ({
      value: { vi: option },
      isCorrect: option.trim() === source.answer.trim(),
    })),
    level: [] as string[],
    maxScore: 1,
    isDailyWarmUp: true,
    keypointId: args.keypointId,
  };
}

/** Số `id` kế tiếp trong mảng câu hỏi của một item (id đánh 1..n). */
export function nextQuestionNumber(questions: readonly { id?: unknown }[]) {
  return (
    questions.reduce((max, q) => Math.max(max, Number(q?.id) || 0), 0) + 1
  );
}
