"""Port 1-1 `coach/answer/fact-ledger.ts`: sổ dữ kiện của một lượt."""

from __future__ import annotations

from typing import Sequence

from ...snapshot import Claim, Relation, Snapshot
from ..facts import CoachFact
from ..retrieval.fact_text import claim_text, draft, profile_text, relation_text


class FactLedger:
    """Dữ kiện đã có thì dùng lại số; chưa có thì thêm vào cuối với số mới."""

    def __init__(self, base: Sequence[CoachFact], snapshot: Snapshot) -> None:
        self._facts: list[CoachFact] = list(base)
        self._snapshot = snapshot

    @property
    def all(self) -> list[CoachFact]:
        return self._facts

    def profile(self, entity_id: str) -> int | None:
        entity = self._snapshot.entities.get(entity_id)
        if entity is None:
            return None
        return self._cite(profile_text(entity, self._snapshot), [entity_id], entity.source_ids)

    def relation(self, relation: Relation) -> int:
        return self._cite(relation_text(relation, self._snapshot), [relation.head, relation.tail], relation.source_ids)

    def claim(self, claim: Claim) -> int:
        return self._cite(
            claim_text(claim, self._snapshot), [claim.topic_entity_id], [p.source_id for p in claim.positions]
        )

    def _cite(self, text: str, ids: list[str], source_ids: Sequence[str]) -> int:
        for fact in self._facts:
            if fact.text == text:
                return fact.n
        n = max([0, *(f.n for f in self._facts)]) + 1
        self._facts.append(CoachFact.of(n, draft(text, ids, source_ids, self._snapshot)))
        return n
