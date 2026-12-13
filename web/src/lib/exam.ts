/**
 * Luyện đề THPT môn Lịch sử (API `exam/`).
 *
 * Hình dạng chép từ `exam.service.ts` và `helper/exam-grading.helper.ts` của
 * API. Module thường (không `server-only`) để client component dùng chung các
 * kiểu; lời gọi API nằm ở `actions/exam.ts`.
 */

export type ExamMode = 'exam' | 'practice';
export type ExamQuestionType = 'mcq' | 'true_false';

export interface ExamPaperSummary {
  id: string;
  code: string;
  title: string;
  year: number;
  subject?: string;
  durationMinutes: number;
  questionCount: number;
}

export interface ExamOption {
  key: string;
  text: string;
}

export interface ExamQuestion {
  order: number;
  /** Số câu trong từng phần (phần II đánh lại từ 1). */
  number: number;
  type: ExamQuestionType;
  stem: string;
  passage?: string;
  passageSource?: string;
  options?: ExamOption[];
  statements?: ExamOption[];
}

export interface ExamPaper {
  id: string;
  code: string;
  title: string;
  year: number;
  durationMinutes: number;
  questions: ExamQuestion[];
}

/** Một đáp án gửi lên/nhận về: trắc nghiệm dùng `choice`, đúng/sai dùng `statements`. */
export interface ExamAnswer {
  order: number;
  choice?: string;
  statements?: Record<string, boolean>;
}

export interface ExamAttempt {
  attemptId: string;
  paperId: string;
  mode: ExamMode;
  status: string;
  startedAt: string;
  /** Giờ máy chủ chốt bài (ISO); null khi luyện tập. */
  deadline: string | null;
  answers: ExamAnswer[];
}

export interface ExamStatementResult {
  key: string;
  text: string;
  answer: boolean;
  chosen: boolean | null;
  correct: boolean;
  explanation?: string;
}

export interface ExamQuestionResult {
  order: number;
  number: number;
  type: ExamQuestionType;
  topic?: string;
  stem: string;
  passage?: string;
  passageSource?: string;
  options?: ExamOption[];
  correctKey?: string;
  chosenKey: string | null;
  statements?: ExamStatementResult[];
  explanation?: string;
  correct: boolean;
  points: number;
  correctCount?: number;
}

export interface ExamResult {
  attemptId: string;
  paperId: string;
  title: string;
  code: string;
  score: number;
  maxScore: number;
  mcqScore: number;
  trueFalseScore: number;
  durationSec: number | null;
  submittedAt: string | null;
  wrongOrders: number[];
  answerVerified: boolean;
  explanationStatus?: string;
  questions: ExamQuestionResult[];
}

export interface ExamHistoryItem {
  id: string;
  paperId: string;
  mode: ExamMode;
  score: number;
  maxScore: number;
  submittedAt: string | null;
  durationSec: number | null;
}

/** Đã làm xong câu này chưa: trắc nghiệm có chọn; đúng/sai phải đủ cả 4 ý. */
export function isAnswered(
  question: ExamQuestion,
  answer: ExamAnswer | undefined,
): boolean {
  if (!answer) return false;
  if (question.type === 'mcq') return Boolean(answer.choice);
  const total = question.statements?.length ?? 4;
  return Object.keys(answer.statements ?? {}).length >= total;
}

/** Đã đụng vào câu này nhưng chưa xong (đúng/sai mới chọn một vài ý). */
export function isPartial(
  question: ExamQuestion,
  answer: ExamAnswer | undefined,
): boolean {
  return (
    question.type === 'true_false' &&
    !isAnswered(question, answer) &&
    Object.keys(answer?.statements ?? {}).length > 0
  );
}

/** 3725 -> "62 phút 5 giây". */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m} phút ${s} giây` : `${s} giây`;
}

/** 7.25 -> "7,25". */
export function formatScore(value: number): string {
  return value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
}
