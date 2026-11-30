import { KgSnapshot } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';

import {
  CoachAdminTurnView,
  CoachConversationView,
  CoachEntityRef,
  CoachFactView,
  CoachTurnView,
  ICoachFact,
} from '../interface/coach.interface';
import { displayName } from '../retrieval/kg-graph.util';
import { suggestionsForContext } from '../retrieval/suggestions';
import { HistoryCoachConversation } from '../schema/history-coach-conversation.schema';
import { HistoryCoachTurn } from '../schema/history-coach-turn.schema';

/**
 * Bản ghi Mongo → hình dạng HTTP (design §5b). Thuần.
 *
 * `snapshot` có thể null: đọc lại lịch sử không được chết theo Neo4j. Khi đó
 * tham chiếu thực thể bị bỏ (không có tên/loại để trả) và tên nguồn rơi về id.
 */

function iso(value: Date | string | undefined): string {
  const date = value instanceof Date ? value : new Date(value ?? Date.now());
  return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
}

export function entityRef(
  id: string,
  snapshot: KgSnapshot | null,
): CoachEntityRef | null {
  const entity = snapshot?.entities.get(id);
  return entity
    ? { id: entity.id, type: entity.type, name: displayName(entity) }
    : null;
}

export function entityRefs(
  ids: readonly string[] | undefined,
  snapshot: KgSnapshot | null,
): CoachEntityRef[] {
  return (ids ?? [])
    .map(id => entityRef(id, snapshot))
    .filter((ref): ref is CoachEntityRef => !!ref);
}

/**
 * Dữ kiện được dẫn, đánh số 1..k theo `citedFacts`. `text` chép NGUYÊN VĂN
 * từ dữ kiện đã lưu — admin đánh dấu "đã dẫn" bằng cách so chữ với `allFacts`.
 */
export function citedFactViews(
  facts: readonly ICoachFact[],
  citedFacts: readonly number[],
  snapshot: KgSnapshot | null,
): CoachFactView[] {
  const byN = new Map(facts.map(fact => [fact.n, fact]));
  const views: CoachFactView[] = [];
  for (const n of citedFacts) {
    const fact = byN.get(n);
    if (!fact) continue;
    views.push({
      n: views.length + 1,
      text: fact.text,
      sources: [...new Set(fact.sourceIds)].map(
        id => snapshot?.sources.get(id)?.title ?? id,
      ),
    });
  }
  return views;
}

export function toTurnView(
  turn: HistoryCoachTurn,
  snapshot: KgSnapshot | null,
): CoachTurnView {
  return {
    id: String(turn._id),
    question: turn.question,
    answer: turn.answer,
    status: turn.status,
    facts: citedFactViews(turn.facts ?? [], turn.citedFacts ?? [], snapshot),
    entities: entityRefs(turn.seedEntityIds, snapshot),
    followUps: entityRefs(turn.followUpEntityIds, snapshot),
    suggestions: [...(turn.suggestions ?? [])],
    createdAt: iso(turn.createdAt),
  };
}

export function toAdminTurnView(
  turn: HistoryCoachTurn,
  snapshot: KgSnapshot | null,
): CoachAdminTurnView {
  return {
    ...toTurnView(turn, snapshot),
    conversationId: String(turn.conversationId),
    userId: String(turn.userId),
    linkMethod: turn.linkMethod,
    allFacts: (turn.facts ?? []).map(fact => ({ n: fact.n, text: fact.text })),
    validationErrors: [...(turn.validationErrors ?? [])],
    model: turn.model ?? null,
    latencyMs: turn.latencyMs ?? 0,
  };
}

export function toConversationView(
  conversation: HistoryCoachConversation,
  turns: readonly HistoryCoachTurn[],
  snapshot: KgSnapshot | null,
): CoachConversationView {
  return {
    id: String(conversation._id),
    context: {
      kind: conversation.contextKind,
      title: conversation.title ?? null,
      entities: entityRefs(conversation.contextEntityIds, snapshot),
    },
    suggestions: snapshot
      ? suggestionsForContext(conversation.contextEntityIds ?? [], snapshot)
      : [],
    turns: turns.map(turn => toTurnView(turn, snapshot)),
    createdAt: iso(conversation.createdAt),
  };
}
