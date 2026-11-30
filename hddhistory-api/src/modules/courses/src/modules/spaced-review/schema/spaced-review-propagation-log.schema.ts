import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

import { AbstractDocument } from '@base/database/mongodb/abstract.schema';

export type SpacedReviewPropagationLogDocument = SpacedReviewPropagationLog &
  Document;

/**
 * Nhật ký lan truyền GRSR (chỉ thêm): một dòng cho mỗi keypoint bị kéo lịch
 * sớm hơn / giảm độ bền vì một keypoint liên quan vừa trả lời sai. Dùng để
 * đo CFR, làm ví dụ minh hoạ và kiểm tra lại quyết định của lịch.
 */
@Schema({ timestamps: true, collection: 'spaced_review_propagation_logs' })
export class SpacedReviewPropagationLog extends AbstractDocument {
  @Prop({ required: true })
  userId: string;

  /** Keypoint vừa sai, đóng góp nhiều nhất. */
  @Prop({ required: true })
  sourceKeypointId: string;

  /** Keypoint bị ảnh hưởng. */
  @Prop({ required: true })
  targetKeypointId: string;

  /** _id dòng `spaced_review_items` của keypoint bị ảnh hưởng. */
  @Prop()
  targetItemId: string;

  /** Đường thực thể trội nhất: [a] (chung thực thể), [a, b] hoặc [a, m, b]. */
  @Prop({ type: [String], default: [] })
  path: string[];

  /** Lớp quan hệ của cạnh đầu đường; `shared_entity` khi 0 bước. */
  @Prop()
  relationClass: string;

  @Prop({ type: Number })
  hops: number;

  /** κ của đường trội nhất. */
  @Prop({ type: Number })
  linkWeight: number;

  /** Số keypoint sai trong lần nộp cùng tác động lên keypoint này. */
  @Prop({ type: Number, default: 1 })
  sourceCount: number;

  /** ΔS = α Σ κ (chưa kẹp). */
  @Prop({ type: Number })
  deltaS: number;

  /** min(ΔS, ρ_max) — phần độ bền thực sự bị trừ. */
  @Prop({ type: Number })
  appliedDelta: number;

  @Prop({ type: Number })
  stabilityBefore: number;

  @Prop({ type: Number })
  stabilityAfter: number;

  @Prop({ type: Date })
  dueBefore: Date;

  @Prop({ type: Date })
  dueAfter: Date;
}

export const SpacedReviewPropagationLogSchema = SchemaFactory.createForClass(
  SpacedReviewPropagationLog,
);

SpacedReviewPropagationLogSchema.index({ userId: 1, createdAt: 1 });
SpacedReviewPropagationLogSchema.index({ sourceKeypointId: 1 });
