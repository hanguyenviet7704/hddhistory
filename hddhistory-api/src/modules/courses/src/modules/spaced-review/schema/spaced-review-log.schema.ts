import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

import { AbstractDocument } from '@base/database/mongodb/abstract.schema';

export type SpacedReviewLogDocument = SpacedReviewLog & Document;

export enum SpacedReviewScheduler {
  LEITNER = 'leitner',
  FSRS = 'fsrs',
}

/**
 * Lịch dùng trạng thái FSRS. Giá trị lạ (vd. `'grsr'` của config cũ, lịch đã
 * gỡ) cũng tính là FSRS — xem `normalizeScheduler`.
 */
export const usesFsrs = (scheduler: SpacedReviewScheduler): boolean =>
  scheduler !== SpacedReviewScheduler.LEITNER;

/** Config lưu giá trị đã gỡ (`'grsr'`) → FSRS; thiếu → FSRS (mặc định). */
export const normalizeScheduler = (value: unknown): SpacedReviewScheduler =>
  value === SpacedReviewScheduler.LEITNER
    ? SpacedReviewScheduler.LEITNER
    : SpacedReviewScheduler.FSRS;

/** Lần ôn xảy ra ở đâu. */
export enum SpacedReviewLogContext {
  /** Trong phiên "Ôn tập hôm nay": đúng hay sai đều là một lần ôn. */
  SESSION = 'session',
  /**
   * Ngoài phiên: lần trả lời đầu tiên của câu (đúng hay sai) và mọi lần trả
   * lời SAI câu đã có lịch; trả lời đúng câu đã có lịch thì không ghi.
   */
  LESSON = 'lesson',
  EXAM = 'exam',
  /**
   * Ngoài phiên, ngoài bài học: câu bài học trả lời ở màn luyện tập (Warm-up,
   * khởi động hằng ngày, quiz keypoint) qua POST /spaced-review/practice-answers.
   * Cùng quy tắc với LESSON; tách riêng chỉ để phân tích nguồn câu trả lời.
   */
  PRACTICE = 'practice',
}

/**
 * Nhật ký từng lần ôn (chỉ thêm, không sửa): một dòng cho mỗi CÂU được chấm.
 * Là dữ liệu để đánh giá và tối ưu mô hình trí nhớ.
 *
 * Dòng cũ (lịch theo keypoint) không có `questionKey`; mọi truy vấn log của lịch
 * theo câu lọc theo trường này nên dòng cũ được để nguyên và bỏ qua.
 */
@Schema({ timestamps: true, collection: 'spaced_review_logs' })
export class SpacedReviewLog extends AbstractDocument {
  @Prop({ required: true })
  userId: string;

  /** Khoá câu (`ex:<exerciseId>` | `exam:<paperId>:<order>`). Dòng cũ: không có. */
  @Prop()
  questionKey?: string;

  /** Keypoint của câu, chỉ để nhóm/hiển thị; câu luyện đề → null. */
  @Prop({ type: String, default: null })
  keypointId: string | null;

  /** _id của dòng lịch (`spaced_review_questions`; dòng cũ: `spaced_review_items`). */
  @Prop()
  itemId: string;

  @Prop({ type: String, enum: Object.values(SpacedReviewLogContext) })
  context?: SpacedReviewLogContext;

  @Prop({ type: Date, required: true })
  reviewedAt: Date;

  @Prop({ type: Boolean, required: true })
  correct: boolean;

  /** ts-fsrs Rating 1..4 suy ra từ đúng/sai (+ thời gian). */
  @Prop({ type: Number })
  rating: number;

  /** Thời gian trả lời câu (ms), chỉ có trong phiên khi app gửi; không có → null. */
  @Prop({ type: Number, default: null })
  responseTimeMs: number | null;

  /** Số ngày từ lần ôn trước; lần ôn đầu → null. */
  @Prop({ type: Number, default: null })
  elapsedDays: number | null;

  @Prop({ type: String, enum: Object.values(SpacedReviewScheduler) })
  scheduler: SpacedReviewScheduler;

  /** Xác suất nhớ FSRS ngay trước lần ôn; chưa có trạng thái FSRS → null. */
  @Prop({ type: Number, default: null })
  predictedRecall: number | null;

  @Prop({ type: Date, default: null })
  previousDueAt: Date | null;

  @Prop({ type: Date, default: null })
  nextDueAt: Date | null;
}

export const SpacedReviewLogSchema =
  SchemaFactory.createForClass(SpacedReviewLog);

// Lịch sử theo người (tối ưu trọng số), theo thời gian.
SpacedReviewLogSchema.index({ userId: 1, reviewedAt: 1 });
