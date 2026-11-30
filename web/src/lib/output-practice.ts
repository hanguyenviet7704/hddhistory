/**
 * Luyện nói (output practice) — REST của hddhistory-api.
 *
 * Cả file là server action: trang luyện nói là client component (nó phải mở
 * socket), nên mọi lần tải lại hội thoại, lượt dùng hay lịch sử đều đi qua
 * đây để token vẫn nằm trong cookie httpOnly. Mỗi hàm gói kết quả bằng
 * `attempt` — không bao giờ ném ra client.
 *
 * `sectionId` là id NÚT lộ trình (`node.id`), không phải id bài học — giống
 * `resolveOutputPracticeSectionId` của app.
 */
'use server';

import { attempt, type ActionResult } from './action-result';
import { request, type PageBreak } from './api';

export type OutputPracticeStatus =
  | 'active'
  | 'select_option_pending'
  | 'summary_decision_pending'
  | 'finished'
  | 'conversation_limit_in_month';

export type OutputPracticeMessageType =
  | 'message'
  | 'select_option'
  | 'summary_decision';

export interface OutputPracticeOption {
  value: number;
  label?: string;
  description?: string;
}

export interface OutputPracticeConversation {
  _id: string;
  sectionId?: string;
  lastSeq?: number;
  status?: OutputPracticeStatus | string;
  reply?: {
    type?: OutputPracticeMessageType | string;
    content?: string;
    options?: OutputPracticeOption[];
  };
}

export interface OutputPracticeUsage {
  remainingInThisMonth: number;
  monthlyLimit: number;
}

export interface OutputPracticeMessage {
  conversationId?: string;
  seq: number;
  content?: string;
  type?: OutputPracticeMessageType | string;
  role?: 'user' | 'assistant' | 'system';
}

const CONVERSATIONS = '/api/v1/courses-output-practice-conversations';
const MESSAGES = '/api/v1/courses-output-practice-messages';

const section = (sectionId: string) =>
  `${CONVERSATIONS}/section/${encodeURIComponent(sectionId)}`;

/** Hội thoại gần nhất của người đang xem ở nút này; `null` khi chưa có. */
export async function getOutputPracticeConversation(
  sectionId: string,
): Promise<ActionResult<OutputPracticeConversation | null>> {
  return attempt(() =>
    request<OutputPracticeConversation | null>(section(sectionId), {
      revalidate: 0,
    }),
  );
}

export async function getOutputPracticeUsage(
  sectionId: string,
): Promise<ActionResult<OutputPracticeUsage>> {
  return attempt(() =>
    request<OutputPracticeUsage>(`${section(sectionId)}/usage`, {
      revalidate: 0,
    }),
  );
}

/**
 * Mở lượt luyện tập mới — tốn một lượt trong tháng. Hết lượt thì API vẫn trả
 * một hội thoại `conversation_limit_in_month` kèm lời giải thích của trợ lý.
 */
export async function createOutputPracticeConversation(
  sectionId: string,
): Promise<ActionResult<OutputPracticeConversation>> {
  return attempt(() =>
    request<OutputPracticeConversation>(CONVERSATIONS, {
      method: 'POST',
      body: { sectionId, language: 'vi' },
    }),
  );
}

/** Một trang tin nhắn, mới nhất trước (như app); client tự xếp lại theo `seq`. */
export async function getOutputPracticeMessages(
  conversationId: string,
  page = 1,
): Promise<ActionResult<PageBreak<OutputPracticeMessage>>> {
  const params = new URLSearchParams({
    conversationId,
    page: String(page),
    take: '30',
    orderBy: 'createdAt',
    order: 'desc',
  });
  return attempt(() =>
    request<PageBreak<OutputPracticeMessage>>(`${MESSAGES}?${params}`, {
      revalidate: 0,
    }),
  );
}

export type OutputPracticeInput =
  | { type: 'message'; message: string }
  | { type: 'select_option' | 'summary_decision'; value: number };

/**
 * Gửi một lượt. API chỉ trả lời SAU KHI trợ lý nói xong — trong lúc chờ, từng
 * mẩu câu trả lời đi qua socket (`output-practice:event`). Kết quả là các tin
 * nhắn đã lưu (của người học, và của trợ lý nếu có).
 */
export async function sendOutputPracticeMessage(
  conversationId: string,
  input: OutputPracticeInput,
): Promise<ActionResult<OutputPracticeMessage[]>> {
  return attempt(() =>
    request<OutputPracticeMessage[]>(`${MESSAGES}/send`, {
      method: 'POST',
      body: { conversationId, ...input },
    }),
  );
}
