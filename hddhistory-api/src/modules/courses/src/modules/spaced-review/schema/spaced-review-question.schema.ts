import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

import { AbstractDocument } from '@base/database/mongodb/abstract.schema';

import { SpacedReviewQuestionSource } from '../spaced-review.question-key';

export type SpacedReviewQuestionDocument = SpacedReviewQuestion & Document;

/**
 * Lịch ôn của MỘT câu trắc nghiệm cho MỘT người. Dòng sinh ra lần đầu người
 * học trả lời câu đó (bài học, luyện đề), đúng hay sai — mọi câu đã làm đều
 * có lịch FSRS riêng.
 *
 * Thay cho lịch theo keypoint cũ (`spaced_review_items`): collection đó được
 * để nguyên, không đọc, không ghi, không di chuyển dữ liệu — nó có index
 * unique (userId, keypointId) nên cũng không thể chứa nhiều câu của một
 * keypoint. keypointId/lessonId/courseId ở đây chỉ để hiển thị và nhóm.
 */
@Schema({ timestamps: true, collection: 'spaced_review_questions' })
export class SpacedReviewQuestion extends AbstractDocument {
  @Prop({ required: true })
  userId: string;

  /** `ex:<exerciseId>` hoặc `exam:<paperId>:<order>` — xem `spaced-review.question-key.ts`. */
  @Prop({ required: true })
  questionKey: string;

  @Prop({ type: String, enum: Object.values(SpacedReviewQuestionSource) })
  source: SpacedReviewQuestionSource;

  @Prop()
  keypointId?: string;

  @Prop()
  lessonId?: string;

  @Prop()
  courseId?: string;

  /** Chỉ câu luyện đề. */
  @Prop()
  examPaperId?: string;

  /** Chỉ số trong `REVIEW_INTERVAL_DAYS` (Leitner) đã sinh ra `dueAt` hiện tại. */
  @Prop({ type: Number, default: 0 })
  step: number;

  @Prop({ type: Date, required: true })
  dueAt: Date;

  @Prop({ type: Date })
  lastReviewedAt?: Date;

  /** Số lần ôn, tính cả lần trả lời đầu tiên đưa câu vào lịch. */
  @Prop({ type: Number, default: 0 })
  reviewCount: number;

  /** Số lần trả lời sai (tính cả lần đầu nếu sai). */
  @Prop({ type: Number, default: 0 })
  lapses: number;

  // --- Trạng thái FSRS: có khi lịch đang dùng là FSRS (mặc định).
  @Prop({ type: Number })
  fsrsStability?: number;

  @Prop({ type: Number })
  fsrsDifficulty?: number;

  /** ts-fsrs `State`: 0 New, 1 Learning, 2 Review, 3 Relearning. */
  @Prop({ type: Number })
  fsrsState?: number;

  @Prop({ type: Number })
  fsrsReps?: number;

  @Prop({ type: Number })
  fsrsLapses?: number;

  @Prop({ type: Date })
  fsrsLastReview?: Date;

  /**
   * Lần gần nhất câu bị gác lại vì nội dung không còn (câu/đề đã xoá). Không
   * đổi trạng thái nhớ; câu có lại thì ôn tiếp như thường.
   */
  @Prop({ type: Date })
  parkedAt?: Date;
}

export const SpacedReviewQuestionSchema =
  SchemaFactory.createForClass(SpacedReviewQuestion);

// Một lịch cho mỗi (người, câu) — hai lần nộp song song không nhân đôi.
SpacedReviewQuestionSchema.index(
  { userId: 1, questionKey: 1 },
  { unique: true },
);
// Hàng đợi "đến hạn": của người này, hạn sớm nhất trước.
SpacedReviewQuestionSchema.index({ userId: 1, dueAt: 1 });
