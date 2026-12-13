import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

import { AbstractDocument } from '@base/database/mongodb/abstract.schema';

import { ExamAttemptMode, ExamAttemptStatus } from '../enum/exam.enum';
import { IExamAnswer, IExamAttempt } from '../interface/exam.interface';

@Schema({ collection: 'exam_attempts' })
export class ExamAttempt extends AbstractDocument implements IExamAttempt {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true })
  paperId: string;

  @Prop({ enum: ExamAttemptMode, default: ExamAttemptMode.EXAM })
  mode: ExamAttemptMode;

  @Prop({ enum: ExamAttemptStatus, default: ExamAttemptStatus.IN_PROGRESS })
  status: ExamAttemptStatus;

  @Prop({ type: Date, default: Date.now })
  startedAt: Date;

  @Prop({ type: Date })
  submittedAt?: Date;

  @Prop({ type: [Object], default: [] })
  answers: IExamAnswer[];

  @Prop()
  score?: number;

  @Prop({ default: 10 })
  maxScore: number;

  @Prop()
  mcqScore?: number;

  @Prop()
  trueFalseScore?: number;

  @Prop()
  durationSec?: number;

  @Prop({ type: [Number], default: [] })
  wrongOrders?: number[];
}

export const ExamAttemptSchema = SchemaFactory.createForClass(ExamAttempt);

ExamAttemptSchema.index({ userId: 1, createdAt: -1 });
ExamAttemptSchema.index({ userId: 1, paperId: 1, status: 1 });
