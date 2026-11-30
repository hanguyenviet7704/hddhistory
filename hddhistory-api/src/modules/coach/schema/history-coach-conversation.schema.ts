import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

import { AbstractDocument } from '@base/database/mongodb/abstract.schema';

import { CoachContextKind } from '../enum/coach.enum';

@Schema({ collection: 'history_coach_conversations' })
export class HistoryCoachConversation extends AbstractDocument {
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  userId: Types.ObjectId;

  @Prop({
    type: String,
    enum: Object.values(CoachContextKind),
    required: true,
  })
  contextKind: CoachContextKind;

  /** Id thực thể đồ thị, khi mở từ trang hồ sơ thực thể. */
  @Prop({ type: String })
  entityId?: string;

  /** Id keypoint, khi mở từ màn hình hoàn thành bài. */
  @Prop({ type: String })
  keypointId?: string;

  @Prop({ type: String, default: null })
  title?: string | null;

  /** Thực thể của ngữ cảnh mở đầu (≤ 5). */
  @Prop({ type: [String], default: [] })
  contextEntityIds: string[];

  /** Seed của lượt gần nhất có seed — để câu hỏi tiếp "ông ấy…" còn bám. */
  @Prop({ type: [String], default: [] })
  lastEntityIds: string[];

  @Prop({ type: Number, default: 0 })
  turnCount: number;
}

export const HistoryCoachConversationSchema = SchemaFactory.createForClass(
  HistoryCoachConversation,
);

HistoryCoachConversationSchema.index({ userId: 1, updatedAt: -1 });
