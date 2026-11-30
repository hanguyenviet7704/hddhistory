import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes } from 'mongoose';

import { IUserMeta } from '@base/database/mongodb/abstract.interface';
import { AbstractDocument } from '@base/database/mongodb/abstract.schema';

import { GeneratedQuestionStatus } from '../enum/generated-question.enum';
import {
  IKgPathEdge,
  IQuestionValidation,
} from '../interface/generated-question.interface';

/**
 * Câu hỏi trắc nghiệm sinh từ một đường đi trên đồ thị tri thức, chờ giáo
 * viên duyệt. Chỉ câu đã duyệt mới thành câu hỏi ôn của keypoint
 * (`publishedLearningItemId` + `publishedQuestionId`).
 */
@Schema({ collection: 'generated_questions' })
export class GeneratedQuestion extends AbstractDocument {
  /** Keypoint sẽ nhận câu hỏi; tự gợi ý theo `entityIds`, admin đổi được. */
  @Prop({ type: String, default: null })
  keypointId: string | null;

  /** Số thực thể chung giữa đường đi và keypoint được gợi ý. */
  @Prop({ type: Number, default: 0 })
  keypointOverlap: number;

  @Prop({ type: [String], default: [] })
  entityIds: string[];

  @Prop({ type: String, default: null })
  periodId: string | null;

  @Prop({ type: SchemaTypes.Array, default: [] })
  kgPath: IKgPathEdge[];

  /** Dữ kiện đúng như đã đưa vào prompt, đánh số theo thứ tự. */
  @Prop({ type: [String], default: [] })
  facts: string[];

  @Prop({ type: String, default: '' })
  question: string;

  @Prop({ type: [String], default: [] })
  options: string[];

  @Prop({ type: String, default: '' })
  answer: string;

  @Prop({ type: String, default: '' })
  explanation: string;

  @Prop({ type: [Number], default: [] })
  usedFacts: number[];

  @Prop({ type: String })
  model: string;

  /** Bộ sinh ngoài Gemini (vd "claude-opus-5-5 (Claude Code agent)"); null = sinh qua `generate`. */
  @Prop({ type: String, default: null })
  generator: string | null;

  @Prop({ type: String })
  promptVersion: string;

  @Prop({ type: SchemaTypes.Mixed })
  validation: IQuestionValidation;

  @Prop({
    type: String,
    enum: Object.values(GeneratedQuestionStatus),
    default: GeneratedQuestionStatus.DRAFT,
  })
  status: GeneratedQuestionStatus;

  @Prop({ type: SchemaTypes.Mixed, default: null })
  editedBy: IUserMeta | null;

  @Prop({ type: Date, default: null })
  editedAt: Date | null;

  @Prop({ type: SchemaTypes.Mixed, default: null })
  reviewedBy: IUserMeta | null;

  @Prop({ type: Date, default: null })
  reviewedAt: Date | null;

  @Prop({ type: String, default: null })
  rejectReason: string | null;

  /** `learning_item._id` chứa câu đã đăng. */
  @Prop({ type: String, default: null })
  publishedLearningItemId: string | null;

  /** `exerciseId` của câu đã đăng trong `learning_item.questions[]`. */
  @Prop({ type: String, default: null })
  publishedQuestionId: string | null;
}

export const GeneratedQuestionSchema =
  SchemaFactory.createForClass(GeneratedQuestion);

GeneratedQuestionSchema.index({ status: 1, createdAt: -1 });
GeneratedQuestionSchema.index({ keypointId: 1, status: 1 });
GeneratedQuestionSchema.index({ periodId: 1, status: 1 });
