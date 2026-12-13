import { KgEntityType } from 'src/modules/knowledge-graph/interface/entity-profile.interface';

import { CoachContextKind, CoachTurnStatus } from '../enum/coach.enum';

// ---------------------------------------------------------------------------
// Hợp đồng HTTP (design.md §5b). Flutter và admin dựng model theo ĐÚNG các tên
// trường dưới đây — đổi một chữ là vỡ hai client.
// ---------------------------------------------------------------------------

export interface CoachEntityRef {
  id: string;
  type: KgEntityType;
  /** Tên đã bỏ phần ngoặc: "Trần Hưng Đạo", không phải "… (Trần Quốc Tuấn)". */
  name: string;
}

export interface CoachFactView {
  /** 1..k, đánh lại theo thứ tự được dẫn trong `answer`. */
  n: number;
  text: string;
  /** Tên nguồn (không phải id). */
  sources: string[];
}

export interface CoachTurnView {
  id: string;
  question: string;
  /** Có marker `[1]`, `[2]`… khớp `facts[].n`. */
  answer: string;
  status: CoachTurnStatus;
  facts: CoachFactView[];
  entities: CoachEntityRef[];
  followUps: CoachEntityRef[];
  suggestions: string[];
  createdAt: string;
}

export interface CoachConversationContextView {
  kind: CoachContextKind;
  title: string | null;
  entities: CoachEntityRef[];
}

export interface CoachConversationView {
  id: string;
  context: CoachConversationContextView;
  suggestions: string[];
  turns: CoachTurnView[];
  createdAt: string;
}

export interface CoachConfigView {
  enabled: boolean;
  model: string | null;
  defaultModel: string;
  dailyQuestionLimit: number;
}

export interface CoachAdminFactView {
  n: number;
  text: string;
}

export interface CoachAdminTurnView extends CoachTurnView {
  conversationId: string;
  userId: string;
  linkMethod: string;
  allFacts: CoachAdminFactView[];
  validationErrors: string[];
  model: string | null;
  latencyMs: number;
}

export interface CoachAdminTurnPage {
  items: CoachAdminTurnView[];
  total: number;
  page: number;
  limit: number;
}

// ---------------------------------------------------------------------------
// Kiểu nội bộ
// ---------------------------------------------------------------------------

/** Một dữ kiện của lượt hỏi, lưu nguyên vào turn. */
export interface ICoachFact {
  /** Số hiệu gốc 1..n trong lượt đó (`[F{n}]` trước khi đánh số lại). */
  n: number;
  text: string;
  /** Mọi thực thể dữ kiện nhắc tới. */
  entityIds: string[];
  sourceIds: string[];
}

export interface ICoachConfig {
  enabled: boolean;
  model: string | null;
  dailyQuestionLimit: number;
}
