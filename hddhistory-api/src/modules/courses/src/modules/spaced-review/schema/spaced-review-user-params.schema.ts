import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

import { AbstractDocument } from '@base/database/mongodb/abstract.schema';

/** Trọng số FSRS tối ưu riêng cho một người (job tối ưu ghi). */
@Schema({ collection: 'spaced_review_user_params' })
export class SpacedReviewUserParams extends AbstractDocument {
  @Prop({ required: true, unique: true })
  userId: string;

  /** 21 số FSRS-6; rỗng = chưa tối ưu được, dùng bộ mặc định. */
  @Prop({ type: [Number], default: [] })
  weights: number[];

  /** Số dòng log đã dùng cho lần tối ưu gần nhất. */
  @Prop({ type: Number, default: 0 })
  reviewCount: number;

  @Prop({ type: Number, default: 0 })
  correctRate: number;

  @Prop({ type: Date })
  fittedAt: Date;

  /** Lỗi của lần tối ưu gần nhất (vd. NotEnoughData), null nếu ổn. */
  @Prop({ type: String, default: null })
  error: string | null;
}

export const SpacedReviewUserParamsSchema = SchemaFactory.createForClass(
  SpacedReviewUserParams,
);
