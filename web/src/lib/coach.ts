/**
 * Coach lịch sử — hỏi đáp dựa trên đồ thị tri thức (API `coach/`).
 *
 * Hình dạng chép từ `coach-response.dto.ts` của API và trùng
 * `hddhistory-flutter/lib/src/coach/domain/entities/coach_entity.dart`. Không
 * streaming: một câu hỏi là một request, câu trả lời mang marker `[n]` khớp
 * `facts[].n`.
 *
 * Module thường (không `server-only`): client component cần các kiểu này;
 * lời gọi API thật nằm ở `actions/coach.ts` và `getCoachStatus` dưới đây chỉ
 * được gọi từ server component.
 */
import type { KgEntityType } from './kg';

export type CoachTurnStatus =
  | 'answered'
  | 'no_data'
  | 'out_of_scope'
  | 'fallback'
  | 'error';

export interface CoachEntityRef {
  id: string;
  type: KgEntityType;
  name: string;
}

export interface CoachFact {
  n: number;
  text: string;
  sources: string[];
}

export interface CoachTurn {
  id: string;
  question: string;
  answer: string;
  status: CoachTurnStatus;
  facts: CoachFact[];
  entities: CoachEntityRef[];
  followUps: CoachEntityRef[];
  suggestions: string[];
  createdAt: string;
}

export interface CoachConversation {
  id: string;
  context: {
    kind: 'free' | 'entity' | 'keypoint';
    title: string | null;
    entities: CoachEntityRef[];
  };
  suggestions: string[];
  turns: CoachTurn[];
  createdAt: string;
}

/** Lỗi của một lời gọi coach, theo mã HTTP của API (xem coach.controller). */
export type CoachFailure =
  | 'paused' // 403 — admin tắt coach
  | 'quota' // 429 — hết lượt hỏi hôm nay
  | 'unavailable' // 503 — đồ thị chưa truy cập được
  | 'notFound' // 404 — cuộc trò chuyện không còn / không của bạn
  | 'invalid' // 400
  | 'network'
  | 'unknown';

export const COACH_QUESTION_MAX_LENGTH = 500;
