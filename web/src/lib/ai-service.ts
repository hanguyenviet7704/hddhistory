/**
 * Dịch vụ AI chấm nói / nhận xét nhập vai (`aiDio` của app). CHỈ gọi từ máy
 * chủ: trình duyệt không bao giờ thấy địa chỉ dịch vụ này.
 */
import 'server-only';

const BASE_URL =
  process.env.AI_SERVICE_BASE_URL ?? 'https://voice-dev.meup.training';

/** Ngôn ngữ app gửi cho AI khi đặt tiếng Việt (`languageAISupport`). */
export const AI_LANGUAGE = 'Vietnamese';

export class AiServiceError extends Error {}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(60_000),
    });
  } catch (error) {
    throw new AiServiceError(`Không nối được dịch vụ AI: ${(error as Error).message}`);
  }
  if (!res.ok) throw new AiServiceError(`Dịch vụ AI trả về ${res.status}`);
  return (await res.json()) as T;
}

export interface ScoreRecordBody {
  question: string;
  /** Tiêu chí → điểm tối đa. */
  criteria: Record<string, number>;
  /** Tên keypoint → mô tả. */
  theory: Record<string, string>;
  user_answer_type: 'audio' | 'text';
  audio_url?: string;
  answer_text?: string;
}

export function scoreRecord(
  body: ScoreRecordBody,
): Promise<{ score?: number; timeGpt?: number }> {
  return postJson('/score-record', body);
}

export interface RoleplayFeedbackBody {
  theory: Record<string, string>;
  keypoint_score: Record<string, number>;
  language_feedback: string;
}

export function feedbackRoleplay(
  body: RoleplayFeedbackBody,
): Promise<{ feedback_text?: string; time_gpt?: number }> {
  return postJson('/feedback-roleplay', body);
}

export interface FeedbackStreamBody {
  input_type: 'audio' | 'text';
  answer_text?: string;
  audio_url?: string;
  knowledge: string;
  origin_language: string;
  language_feedback: string;
}

/** Mở luồng SSE nhận xét câu trả lời; trả nguyên Response để chuyển tiếp. */
export async function feedbackStream(body: FeedbackStreamBody): Promise<Response> {
  const res = await fetch(`${BASE_URL}/feedback-stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (!res.ok || !res.body) throw new AiServiceError(`Dịch vụ AI trả về ${res.status}`);
  return res;
}
