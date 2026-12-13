import {
  CoachAdminTurnView,
  CoachConversationView,
  CoachEntityRef,
  CoachFactView,
  CoachTurnView,
  ICoachFact,
} from '../interface/coach.interface';
import { ICoachRefs } from '../coach.graph';
import { HistoryCoachConversation } from '../schema/history-coach-conversation.schema';
import { HistoryCoachTurn } from '../schema/history-coach-turn.schema';

/**
 * Bản ghi Mongo → hình dạng HTTP (design §5b). Thuần.
 *
 * Tên thực thể, tên nguồn và gợi ý đến từ kg-service (`ICoachRefs`, xem
 * `refIdsFor`). `refs` có thể null: đọc lại lịch sử không được chết theo đồ
 * thị — khi đó tham chiếu thực thể bị bỏ và tên nguồn rơi về id.
 */

function iso(value: Date | string | undefined): string {
  const date = value instanceof Date ? value : new Date(value ?? Date.now());
  return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
}

/** Các id cần tra ở kg-service để dựng view cho những bản ghi này. */
export function refIdsFor(
  turns: readonly HistoryCoachTurn[],
  conversation?: HistoryCoachConversation | null,
): { entityIds: string[]; sourceIds: string[] } {
  const entityIds = new Set<string>(conversation?.contextEntityIds ?? []);
  const sourceIds = new Set<string>();
  for (const turn of turns) {
    for (const id of turn.seedEntityIds ?? []) entityIds.add(id);
    for (const id of turn.followUpEntityIds ?? []) entityIds.add(id);
    const cited = new Set(turn.citedFacts ?? []);
    for (const fact of turn.facts ?? []) {
      if (cited.has(fact.n)) for (const id of fact.sourceIds ?? []) sourceIds.add(id);
    }
  }
  return { entityIds: [...entityIds], sourceIds: [...sourceIds] };
}

export function entityRefs(
  ids: readonly string[] | undefined,
  refs: ICoachRefs | null,
): CoachEntityRef[] {
  return (ids ?? [])
    .map(id => refs?.entities[id] ?? null)
    .filter((ref): ref is CoachEntityRef => !!ref);
}

/**
 * Dữ kiện được dẫn, đánh số 1..k theo `citedFacts`. `text` chép NGUYÊN VĂN
 * từ dữ kiện đã lưu — admin đánh dấu "đã dẫn" bằng cách so chữ với `allFacts`.
 */
export function citedFactViews(
  facts: readonly ICoachFact[],
  citedFacts: readonly number[],
  refs: ICoachRefs | null,
): CoachFactView[] {
  const byN = new Map(facts.map(fact => [fact.n, fact]));
  const views: CoachFactView[] = [];
  for (const n of citedFacts) {
    const fact = byN.get(n);
    if (!fact) continue;
    views.push({
      n: views.length + 1,
      text: fact.text,
      sources: [...new Set(fact.sourceIds)].map(id => refs?.sources[id] ?? id),
    });
  }
  return views;
}

export function toTurnView(
  turn: HistoryCoachTurn,
  refs: ICoachRefs | null,
): CoachTurnView {
  return {
    id: String(turn._id),
    question: turn.question,
    answer: turn.answer,
    status: turn.status,
    facts: citedFactViews(turn.facts ?? [], turn.citedFacts ?? [], refs),
    entities: entityRefs(turn.seedEntityIds, refs),
    followUps: entityRefs(turn.followUpEntityIds, refs),
    suggestions: [...(turn.suggestions ?? [])],
    createdAt: iso(turn.createdAt),
  };
}

export function toAdminTurnView(
  turn: HistoryCoachTurn,
  refs: ICoachRefs | null,
): CoachAdminTurnView {
  return {
    ...toTurnView(turn, refs),
    conversationId: String(turn.conversationId),
    userId: String(turn.userId),
    linkMethod: turn.linkMethod,
    allFacts: (turn.facts ?? []).map(fact => ({ n: fact.n, text: fact.text })),
    validationErrors: [...(turn.validationErrors ?? [])],
    model: turn.model ?? null,
    latencyMs: turn.latencyMs ?? 0,
  };
}

/** `refs` phải được tra kèm `contextEntityIds` để có `suggestions`. */
export function toConversationView(
  conversation: HistoryCoachConversation,
  turns: readonly HistoryCoachTurn[],
  refs: ICoachRefs | null,
): CoachConversationView {
  return {
    id: String(conversation._id),
    context: {
      kind: conversation.contextKind,
      title: conversation.title ?? null,
      entities: entityRefs(conversation.contextEntityIds, refs),
    },
    suggestions: refs?.suggestions ?? [],
    turns: turns.map(turn => toTurnView(turn, refs)),
    createdAt: iso(conversation.createdAt),
  };
}
