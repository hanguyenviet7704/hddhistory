import { ITranslation } from '@utils/interface/common.interface';

import { ExerciseInput } from '../../learning-item/interface/learning-item.interface';
import { SpacedReviewQuestionSource } from '../spaced-review.question-key';

/** Một câu trong phiên "Ôn tập hôm nay". */
export interface ISpacedReviewQuestion {
  /** Gửi lại nguyên văn trong POST /spaced-review/answers. */
  questionKey: string;
  source: SpacedReviewQuestionSource;
  /** Chỉ để hiển thị/nhóm; câu luyện đề → ''. */
  keypointId: string;
  lessonId: string;
  courseId: string;
  /** Chỉ câu luyện đề; câu bài học → ''. */
  examPaperId: string;
  /** Tên keypoint (câu bài học) hoặc tên đề (câu luyện đề). */
  title: ITranslation;
  dueAt: Date;
  /**
   * Câu hỏi theo đúng dạng bài tập của bài học/Warm-up. Câu luyện đề được đổi
   * sang `single_choice` (`exerciseId` = `questionKey`).
   */
  question: ExerciseInput;
}

export interface ISpacedReviewTodayResponse {
  /** Tổng số câu đang đến hạn — có thể lớn hơn số câu trong phiên này. */
  dueCount: number;
  /** Phiên hôm nay: tối đa 10 câu đến hạn sớm nhất. */
  questions: ISpacedReviewQuestion[];
  /** Ước lượng thời gian phiên (giây), ~18 s/câu. */
  estimatedSeconds: number;
  /** Hạn ôn gần nhất khi hôm nay không còn gì — để app báo "ôn tiếp vào…". */
  nextDueAt: Date | null;
}

export interface ISpacedReviewSubmitResponse {
  updated: number;
  nextDueAt: Date | null;
}

export interface ISpacedReviewPracticeResponse {
  /** Số câu được ghi vào lịch: câu mới vào lịch + câu đã có lịch bị trả lời sai. */
  recorded: number;
}
