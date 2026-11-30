import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

import { AbstractDocument } from '@base/database/mongodb/abstract.schema';

import { CoachLinkMethod, CoachTurnStatus } from '../enum/coach.enum';

/** Một dữ kiện của lượt hỏi, lưu nguyên văn — admin so chữ với `facts`. */
@Schema({ _id: false })
export class HistoryCoachFact {
  @Prop({ type: Number, required: true })
  n: number;

  @Prop({ type: String, required: true })
  text: string;

  @Prop({ type: [String], default: [] })
  entityIds: string[];

  @Prop({ type: [String], default: [] })
  sourceIds: string[];
}

export const HistoryCoachFactSchema =
  SchemaFactory.createForClass(HistoryCoachFact);

@Schema({ collection: 'history_coach_turns' })
export class HistoryCoachTurn extends AbstractDocument {
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  conversationId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  userId: Types.ObjectId;

  @Prop({ type: String, required: true })
  question: string;

  @Prop({ type: String, enum: Object.values(CoachLinkMethod), required: true })
  linkMethod: CoachLinkMethod;

  @Prop({ type: [String], default: [] })
  seedEntityIds: string[];

  /** MỌI dữ kiện đã đưa vào prompt, với số hiệu gốc. */
  @Prop({ type: [HistoryCoachFactSchema], default: [] })
  facts: HistoryCoachFact[];

  /**
   * Số hiệu GỐC (`facts[].n`) của các dữ kiện được dẫn, theo thứ tự marker
   * `[k]` trong `answer`: `citedFacts[k - 1]` là dữ kiện của marker `[k]`.
   */
  @Prop({ type: [Number], default: [] })
  citedFacts: number[];

  /** Câu trả lời đã đánh số lại — marker `[1]..[k]`. */
  @Prop({ type: String, required: true })
  answer: string;

  @Prop({ type: String, enum: Object.values(CoachTurnStatus), required: true })
  status: CoachTurnStatus;

  @Prop({ type: [String], default: [] })
  followUpEntityIds: string[];

  /** Câu hỏi gợi ý đã trả cho app, giữ lại để đọc lại lịch sử y như lúc hỏi. */
  @Prop({ type: [String], default: [] })
  suggestions: string[];

  @Prop({ type: [String], default: [] })
  validationErrors: string[];

  @Prop({ type: String, default: null })
  model?: string | null;

  @Prop({ type: Number, default: 0 })
  latencyMs: number;

  @Prop({ type: Number })
  inputTokens?: number;

  @Prop({ type: Number })
  outputTokens?: number;
}

export const HistoryCoachTurnSchema =
  SchemaFactory.createForClass(HistoryCoachTurn);

HistoryCoachTurnSchema.index({ conversationId: 1, createdAt: 1 });
// Đếm giới hạn câu hỏi mỗi ngày.
HistoryCoachTurnSchema.index({ userId: 1, createdAt: 1 });
// Nhật ký admin lọc theo trạng thái, mới nhất trước.
HistoryCoachTurnSchema.index({ status: 1, createdAt: -1 });
