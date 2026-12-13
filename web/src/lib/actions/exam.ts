'use server';

/**
 * Luyện đề THPT: đọc đề/kết quả (gọi từ server component) và các thao tác
 * của client (bắt đầu, lưu nháp, nộp). Id và đáp án từ client được dựng lại
 * thành object sạch trước khi gửi API; người dùng luôn lấy từ cookie phiên.
 */
import { attempt, type ActionResult } from '../action-result';
import { request } from '../api';
import type {
  ExamAnswer,
  ExamAttempt,
  ExamHistoryItem,
  ExamMode,
  ExamPaper,
  ExamPaperSummary,
  ExamResult,
} from '../exam';

function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
}

function cleanAnswers(value: unknown): ExamAnswer[] {
  if (!Array.isArray(value)) return [];
  const out: ExamAnswer[] = [];
  for (const raw of value.slice(0, 200)) {
    if (!raw || typeof raw !== 'object') continue;
    const source = raw as Record<string, unknown>;
    const order = Number(source.order);
    if (!Number.isInteger(order) || order < 1) continue;
    const answer: ExamAnswer = { order };
    if (typeof source.choice === 'string' && /^[A-Za-z]$/.test(source.choice)) {
      answer.choice = source.choice;
    }
    if (source.statements && typeof source.statements === 'object') {
      const statements: Record<string, boolean> = {};
      for (const [key, v] of Object.entries(source.statements)) {
        if (/^[a-z]$/.test(key) && typeof v === 'boolean') statements[key] = v;
      }
      if (Object.keys(statements).length) answer.statements = statements;
    }
    if (answer.choice || answer.statements) out.push(answer);
  }
  return out;
}

// ---- Đọc (server component) -------------------------------------------

export async function getExamPapers(): Promise<ExamPaperSummary[]> {
  return request<ExamPaperSummary[]>('/api/v1/exams', { revalidate: 0 });
}

export async function getExamPaper(id: string): Promise<ExamPaper> {
  return request<ExamPaper>(`/api/v1/exams/${encodeURIComponent(id)}`, {
    revalidate: 0,
  });
}

export async function getExamHistory(): Promise<ExamHistoryItem[]> {
  return request<ExamHistoryItem[]>('/api/v1/exams/attempts/mine', {
    revalidate: 0,
  });
}

/** Kết quả một lượt đã nộp. Lượt đang làm dở trả về thông tin lượt (có `deadline`). */
export async function getExamAttempt(
  attemptId: string,
): Promise<ExamResult | ExamAttempt> {
  return request<ExamResult | ExamAttempt>(
    `/api/v1/exams/attempts/${encodeURIComponent(attemptId)}`,
    { revalidate: 0 },
  );
}

// ---- Thao tác của client ----------------------------------------------

/** Bắt đầu, hoặc tiếp tục lượt đang làm dở của đề này. */
export async function startExamAttempt(
  paperId: string,
  mode: ExamMode,
): Promise<ActionResult<ExamAttempt>> {
  if (!isId(paperId)) return { ok: false, error: 'Đề không hợp lệ.' };
  const safeMode: ExamMode = mode === 'practice' ? 'practice' : 'exam';
  return attempt(() =>
    request<ExamAttempt>(`/api/v1/exams/${paperId}/attempts`, {
      method: 'POST',
      body: { mode: safeMode },
    }),
  );
}

export async function saveExamAnswers(
  attemptId: string,
  answers: ExamAnswer[],
): Promise<ActionResult> {
  if (!isId(attemptId)) return { ok: false, error: 'Lượt làm không hợp lệ.' };
  return attempt(async () => {
    await request(`/api/v1/exams/attempts/${attemptId}/answers`, {
      method: 'PUT',
      body: { answers: cleanAnswers(answers) },
    });
    return undefined;
  });
}

export async function submitExamAttempt(
  attemptId: string,
  answers: ExamAnswer[],
): Promise<ActionResult<{ attemptId: string }>> {
  if (!isId(attemptId)) return { ok: false, error: 'Lượt làm không hợp lệ.' };
  return attempt(async () => {
    await request(`/api/v1/exams/attempts/${attemptId}/submit`, {
      method: 'POST',
      body: { answers: cleanAnswers(answers) },
    });
    return { attemptId };
  });
}
