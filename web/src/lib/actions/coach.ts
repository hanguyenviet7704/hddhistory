'use server';

import { ApiError, request } from '../api';
import type { CoachConversation, CoachFailure, CoachTurn } from '../coach';

export type CoachResult<T> =
  | { ok: true; data: T }
  | { ok: false; failure: CoachFailure };

function failureOf(error: unknown): CoachFailure {
  if (!(error instanceof ApiError)) return 'unknown';
  switch (error.status) {
    case 0:
      return 'network';
    case 400:
      return 'invalid';
    case 403:
      return 'paused';
    case 404:
      return 'notFound';
    case 429:
      return 'quota';
    case 503:
      return 'unavailable';
    default:
      return 'unknown';
  }
}

async function run<T>(call: () => Promise<T>): Promise<CoachResult<T>> {
  try {
    return { ok: true, data: await call() };
  } catch (error) {
    return { ok: false, failure: failureOf(error) };
  }
}

/** Coach có bật không — tắt thì ẩn nút nổi (mọi route khác trả 403). */
export async function getCoachStatus(): Promise<boolean> {
  try {
    const status = await request<{ enabled: boolean }>(
      '/api/v1/coach/status',
      { revalidate: 60 },
    );
    return status.enabled;
  } catch {
    // Không hỏi được thì vẫn hiện nút: mở ra sẽ nói đúng lỗi gì.
    return true;
  }
}

/** Mở cuộc trò chuyện mới: tự do, hoặc về một thực thể đồ thị. */
export async function startCoachConversation(
  entityId?: string,
): Promise<CoachResult<CoachConversation>> {
  return run(() =>
    request<CoachConversation>('/api/v1/coach/conversations', {
      method: 'POST',
      body: entityId ? { entityId } : {},
    }),
  );
}

/** Nạp lại một cuộc trò chuyện kèm các lượt đã hỏi. */
export async function getCoachConversation(
  id: string,
): Promise<CoachResult<CoachConversation>> {
  return run(() =>
    request<CoachConversation>(
      `/api/v1/coach/conversations/${encodeURIComponent(id)}`,
      { revalidate: 0 },
    ),
  );
}

export async function askCoach(
  conversationId: string,
  text: string,
): Promise<CoachResult<CoachTurn>> {
  return run(() =>
    request<CoachTurn>(
      `/api/v1/coach/conversations/${encodeURIComponent(conversationId)}/turns`,
      { method: 'POST', body: { text } },
    ),
  );
}
