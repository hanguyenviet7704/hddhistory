// Mirrors hddhistory-api src/modules/coach (Coach lịch sử) — the HTTP contract
// in plans/260930-coach-lich-su/design.md §5b. Dates are ISO strings.

export type CoachEntityType = "figure" | "event" | "organization" | "place";

export interface CoachEntityRef {
  id: string;
  type: CoachEntityType;
  name: string;
}

export type CoachTurnStatus = "answered" | "no_data" | "out_of_scope" | "fallback";

/** A fact the answer cites; `sources` are source names, not ids. */
export interface CoachFactView {
  n: number;
  text: string;
  sources: string[];
}

export interface CoachTurnView {
  id: string;
  question: string;
  /** Carries `[1]`, `[2]`… markers matching `facts[].n`. */
  answer: string;
  status: CoachTurnStatus;
  /** Only the cited facts, renumbered 1..k in order of first citation. */
  facts: CoachFactView[];
  /** Entities the coach grounded the answer on (the seeds). */
  entities: CoachEntityRef[];
  /** 0–3 entities suggested to ask about next. */
  followUps: CoachEntityRef[];
  /** 0–3 suggested next questions. */
  suggestions: string[];
  createdAt: string;
}

export interface CoachConfigView {
  enabled: boolean;
  /** `null` = the server's default model (`defaultModel`). */
  model: string | null;
  defaultModel: string;
  dailyQuestionLimit: number;
  /** How the Coach reads questions; absent on servers older than the switch. */
  understanding?: CoachUnderstanding;
}

/** `rules` = phrase rules (default, old behaviour); `model` = trained model, rules as fallback. */
export type CoachUnderstanding = "rules" | "model";

export interface CoachConfigUpdate {
  enabled?: boolean;
  model?: string | null;
  /** 1–1000. */
  dailyQuestionLimit?: number;
  understanding?: CoachUnderstanding;
}

export interface CoachAdminTurnView extends CoachTurnView {
  conversationId: string;
  userId: string;
  /** 'match' | 'llm' | 'carry' | 'none' today; typed loosely by the API. */
  linkMethod: string;
  /** Every fact handed to the model, in its original numbering. */
  allFacts: { n: number; text: string }[];
  validationErrors: string[];
  model: string | null;
  latencyMs: number;
}

export interface CoachAdminTurnQuery {
  status?: CoachTurnStatus;
  /** Searches inside `question`. */
  q?: string;
  page?: number;
  /** ≤ 100; the API defaults to 20. */
  limit?: number;
}

export interface CoachAdminTurnPage {
  items: CoachAdminTurnView[];
  total: number;
  page: number;
  limit: number;
}
