import {
  ExamAttemptMode,
  ExamAttemptStatus,
  ExamQuestionType,
  ExamStatus,
  ExplanationStatus,
} from '../enum/exam.enum';

export interface IExamOption {
  key: string;
  text: string;
}

export interface IExamStatement {
  key: string;
  text: string;
  answer: boolean;
  explanation?: string;
}

export interface IExamQuestion {
  /** 1-based position in the whole paper (MCQ first, then true/false). */
  order: number;
  type: ExamQuestionType;
  stem: string;
  passage?: string;
  passageSource?: string;
  topic?: string;
  options?: IExamOption[];
  correctKey?: string;
  statements?: IExamStatement[];
  explanation?: string;
}

export interface IExamPaper {
  code: string;
  title: string;
  year: number;
  subject: string;
  source?: string;
  durationMinutes: number;
  questions: IExamQuestion[];
  questionCount: number;
  status: ExamStatus;
  answerSource?: string;
  answerVerified: boolean;
  explanationStatus: ExplanationStatus;
}

/** One user answer. MCQ: `choice`. True/false: `statements` = { a: true, b: false, ... }. */
export interface IExamAnswer {
  order: number;
  choice?: string;
  statements?: Record<string, boolean>;
}

export interface IExamAttempt {
  userId: string;
  paperId: string;
  mode: ExamAttemptMode;
  status: ExamAttemptStatus;
  startedAt: Date;
  submittedAt?: Date;
  answers: IExamAnswer[];
  score?: number;
  maxScore: number;
  mcqScore?: number;
  trueFalseScore?: number;
  durationSec?: number;
  wrongOrders?: number[];
}
