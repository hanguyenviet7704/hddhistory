import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

import { AbstractDocument } from '@base/database/mongodb/abstract.schema';

import { ExamStatus, ExplanationStatus } from '../enum/exam.enum';
import { IExamPaper, IExamQuestion } from '../interface/exam.interface';

@Schema({ collection: 'exam_papers' })
export class ExamPaper extends AbstractDocument implements IExamPaper {
  @Prop({ required: true, trim: true })
  code: string;

  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ required: true })
  year: number;

  @Prop({ default: 'history' })
  subject: string;

  @Prop()
  source?: string;

  @Prop({ default: 50 })
  durationMinutes: number;

  // Questions are embedded: a paper is always read and written as a whole
  // (≤ ~40 questions), and the grader needs them all at once.
  @Prop({ type: [Object], default: [] })
  questions: IExamQuestion[];

  @Prop({ default: 0 })
  questionCount: number;

  @Prop({ enum: ExamStatus, default: ExamStatus.DRAFT })
  status: ExamStatus;

  @Prop()
  answerSource?: string;

  // True once the key was checked against the Ministry's official answer key.
  @Prop({ default: false })
  answerVerified: boolean;

  @Prop({ enum: ExplanationStatus, default: ExplanationStatus.AI_DRAFT })
  explanationStatus: ExplanationStatus;
}

export const ExamPaperSchema = SchemaFactory.createForClass(ExamPaper);

// One paper per (year, code); also backs the code lookup used by the seeder.
ExamPaperSchema.index({ year: 1, code: 1 }, { unique: true });
ExamPaperSchema.index({ status: 1, year: -1 });
