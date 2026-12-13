"""Dữ kiện của một lượt hỏi (`ICoachFact` bên TS) và dạng JSON của nó."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class FactDraft:
    text: str
    entity_ids: tuple[str, ...]
    source_ids: tuple[str, ...]


@dataclass(frozen=True)
class CoachFact:
    """Số hiệu gốc 1..n trong lượt; `entity_ids` = mọi thực thể dữ kiện nhắc tới."""

    n: int
    text: str
    entity_ids: tuple[str, ...]
    source_ids: tuple[str, ...]

    @staticmethod
    def of(n: int, draft: FactDraft) -> "CoachFact":
        return CoachFact(n=n, text=draft.text, entity_ids=draft.entity_ids, source_ids=draft.source_ids)

    def to_json(self) -> dict[str, Any]:
        # Thứ tự khoá như `{ n, ...draft }` bên TS.
        return {"n": self.n, "text": self.text, "entityIds": list(self.entity_ids), "sourceIds": list(self.source_ids)}
