"""Port 1-1 `coach/answer/turn-outcomes.ts`: một lượt hỏi, thuần và tất định."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Sequence

from ...snapshot import Snapshot
from ..enums import CoachTurnStatus
from ..facts import CoachFact
from ..retrieval.fact_builder import DEFAULT_MAX_FACTS, build_facts
from ..retrieval.kg_graph import display_name, existing_ids, top_neighbours
from ..retrieval.suggestions import opening_entity_ids, suggestions_for_context, suggestions_for_entities
from .answer_composer import compose_answer
from .fallback_answer import COACH_NO_SEED_ANSWER, COACH_OUT_OF_SCOPE_ANSWER, insufficient_answer
from .link_question import LinkOutcome

MAX_FOLLOW_UPS = 3


@dataclass(frozen=True)
class ConversationEntities:
    last_entity_ids: Sequence[Any] | None = None
    context_entity_ids: Sequence[Any] | None = None


@dataclass
class TurnOutcome:
    status: CoachTurnStatus
    answer: str
    facts: list[CoachFact]
    cited_facts: list[int]
    follow_up_entity_ids: list[str] = field(default_factory=list)
    suggestions: list[str] = field(default_factory=list)

    def to_json(self) -> dict[str, Any]:
        return {
            "status": self.status.value,
            "answer": self.answer,
            "facts": [f.to_json() for f in self.facts],
            "citedFacts": list(self.cited_facts),
            "followUpEntityIds": list(self.follow_up_entity_ids),
            "suggestions": list(self.suggestions),
        }


def _with_follow_ups(
    status: CoachTurnStatus, answer: str, facts: list[CoachFact], cited: list[int], follow_ups: list[str], snapshot: Snapshot
) -> TurnOutcome:
    return TurnOutcome(status, answer, facts, cited, follow_ups, suggestions_for_entities(follow_ups, snapshot))


# Kết cục của một lượt hỏi, ba nhánh:
#   1. out_of_scope: ngoài phạm vi lịch sử -> lời từ chối lịch sự + gợi ý
#   2. no_data     : không tìm được thực thể nào, hoặc có nhưng chưa đủ dữ kiện
#                    -> gợi ý thực thể liên quan để hỏi tiếp
#   3. answered    : build_facts (lấy dữ kiện từ đồ thị) -> compose_answer (viết câu)
# Luôn kèm `follow_ups` (gợi ý hỏi tiếp) lấy từ các thực thể láng giềng.
def build_turn_outcome(
    question: str, link: LinkOutcome, conversation: ConversationEntities, snapshot: Snapshot
) -> TurnOutcome:
    if link.out_of_scope:
        return TurnOutcome(
            CoachTurnStatus.OUT_OF_SCOPE,
            COACH_OUT_OF_SCOPE_ANSWER,
            [],
            [],
            [],
            suggestions_for_context(list(conversation.context_entity_ids or []), snapshot),
        )

    if not link.seeds:
        context = existing_ids(
            [*(conversation.last_entity_ids or []), *(conversation.context_entity_ids or [])], snapshot, MAX_FOLLOW_UPS
        )
        follow_ups = context if context else opening_entity_ids(snapshot)
        return _with_follow_ups(CoachTurnStatus.NO_DATA, COACH_NO_SEED_ANSWER, [], [], follow_ups, snapshot)

    base = build_facts(link.seeds, snapshot, DEFAULT_MAX_FACTS)
    composed = compose_answer(question, link.seeds, snapshot, base)
    subjects = composed.subjects
    follow_ups = top_neighbours(subjects, snapshot, MAX_FOLLOW_UPS, subjects)

    if composed.status == "insufficient":
        return _with_follow_ups(
            CoachTurnStatus.NO_DATA,
            insufficient_answer([display_name(snapshot.entities[i]) for i in follow_ups]),
            composed.facts,
            [],
            follow_ups,
            snapshot,
        )
    return _with_follow_ups(
        CoachTurnStatus.ANSWERED, composed.answer, composed.facts, composed.cited_facts, follow_ups, snapshot
    )
