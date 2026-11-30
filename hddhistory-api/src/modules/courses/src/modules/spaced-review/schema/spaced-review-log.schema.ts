import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

import { AbstractDocument } from '@base/database/mongodb/abstract.schema';

export type SpacedReviewLogDocument = SpacedReviewLog & Document;

export enum SpacedReviewScheduler {
  LEITNER = 'leitner',
  FSRS = 'fsrs',
  /** FSRS-6 + lan truyền quên trên đồ thị tri thức + chọn phiên theo ngân sách. */
  GRSR = 'grsr',
}

/** Lịch dùng trạng thái FSRS (FSRS thuần hoặc GRSR). */
export const usesFsrs = (scheduler: SpacedReviewScheduler): boolean =>
  scheduler === SpacedReviewScheduler.FSRS ||
  scheduler === SpacedReviewScheduler.GRSR;

/**
 * Nhật ký từng lần ôn (chỉ thêm, không sửa): một dòng cho mỗi keypoint được
 * chấm trong một lần nộp. Là dữ liệu để đánh giá và tối ưu mô hình trí nhớ.
 */
@Schema({ timestamps: true, collection: 'spaced_review_logs' })
export class SpacedReviewLog extends AbstractDocument {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true })
  keypointId: string;

  /** _id của dòng lịch `spaced_review_items`. */
  @Prop()
  itemId: string;

  @Prop({ type: Date, required: true })
  reviewedAt: Date;

  @Prop({ type: Boolean, required: true })
  correct: boolean;

  /** ts-fsrs Rating 1..4 suy ra từ đúng/sai (+ thời gian). */
  @Prop({ type: Number })
  rating: number;

  /** Trung bình ms/câu của keypoint trong phiên; app cũ không gửi → null. */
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
