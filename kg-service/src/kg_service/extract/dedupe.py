"""Tránh trùng thực thể và quan hệ: so với đồ thị đang có và so trong cùng một lượt trích.

Thực thể: khớp CHÍNH XÁC (tên/bí danh, có dấu, bỏ phần trong ngoặc) → `existing`;
khớp gần (cùng loại, cùng chữ không dấu hoặc chứa nhau) → `similar`, KHÔNG tự gộp vì
"Hưng Đạo" có thể là hai người; không khớp → `new`.

Quan hệ: cùng (đầu, loại, đuôi) → `duplicate`; quan hệ đối xứng hoặc nghịch đảo đã có
theo chiều ngược → `inverse_duplicate`.
"""

from __future__ import annotations

from dataclasses import dataclass
from difflib import SequenceMatcher
from typing import Iterable, Sequence

from ..coach.retrieval.entity_linker import plain_key, tokenize, tone_key
from ..coach.retrieval.kg_graph import strip_parenthetical
from ..snapshot import Snapshot

SYMMETRIC = frozenset({"contemporary_with", "married", "sibling_of", "allied_with", "border_at"})
INVERSE = {"preceded": "followed", "followed": "preceded"}
FUZZY_RATIO = 0.86


def exact_key(text: str) -> str:
    """Khoá so CÓ dấu: bỏ phần trong ngoặc, hạ chữ thường, dấu thanh chuẩn hoá."""
    return " ".join(tone_key(t) for t in tokenize(strip_parenthetical(text)))


def loose_key(text: str) -> str:
    return " ".join(plain_key(t) for t in tokenize(strip_parenthetical(text)))


def names_of(name: str, aliases: Iterable[str] = ()) -> list[str]:
    seen: list[str] = []
    for n in (name, *aliases):
        if n and exact_key(n) not in [exact_key(s) for s in seen]:
            seen.append(n)
    return seen


@dataclass(frozen=True)
class Resolution:
    status: str  # 'existing' | 'similar' | 'new'
    ids: tuple[str, ...] = ()
    note: str | None = None


class EntityIndex:
    def __init__(self, snapshot: Snapshot) -> None:
        self.snapshot = snapshot
        self.exact: dict[str, list[str]] = {}
        self.loose: list[tuple[str, str, str]] = []  # (id, type, khoá không dấu)
        for e in snapshot.entities.values():
            for n in names_of(e.name, e.aliases):
                bucket = self.exact.setdefault(exact_key(n), [])
                if e.id not in bucket:
                    bucket.append(e.id)
                self.loose.append((e.id, e.type, loose_key(n)))

    def resolve(self, name: str, type_: str, aliases: Sequence[str] = ()) -> Resolution:
        ids: list[str] = []
        for n in names_of(name, aliases):
            for i in self.exact.get(exact_key(n), ()):
                if i not in ids:
                    ids.append(i)
        if len(ids) == 1:
            found = self.snapshot.entities[ids[0]]
            if found.type != type_:
                return Resolution("similar", (found.id,), f"trùng tên nhưng khác loại ({found.type} ≠ {type_})")
            return Resolution("existing", (found.id,))
        if len(ids) > 1:
            return Resolution("similar", tuple(ids), "tên này khớp nhiều thực thể đang có")

        close = self._close(loose_key(name), type_)
        if close:
            return Resolution("similar", tuple(close), "tên gần giống thực thể đang có")
        return Resolution("new")

    def _close(self, key: str, type_: str) -> list[str]:
        if not key:
            return []
        tokens = set(key.split())
        scored: dict[str, float] = {}
        for id_, etype, other in self.loose:
            if etype != type_ or not other:
                continue
            other_tokens = set(other.split())
            small, big = (tokens, other_tokens) if len(tokens) <= len(other_tokens) else (other_tokens, tokens)
            contained = len(small) >= 2 and small <= big
            ratio = SequenceMatcher(None, key, other).ratio()
            if contained or ratio >= FUZZY_RATIO:
                scored[id_] = max(scored.get(id_, 0.0), 1.0 if contained else ratio)
        return [i for i, _ in sorted(scored.items(), key=lambda kv: -kv[1])[:3]]


class RelationIndex:
    def __init__(self, snapshot: Snapshot) -> None:
        self.by_triple = {(r.head, r.type, r.tail): r for rels in snapshot.outgoing.values() for r in rels}
        self.by_pair: dict[frozenset[str], set[str]] = {}
        for h, t, tl in self.by_triple:
            self.by_pair.setdefault(frozenset((h, tl)), set()).add(t)

    def status(self, head: str, type_: str, tail: str) -> tuple[str, str | None]:
        """(trạng thái, nhãn loại đang có giữa hai đầu) — `head`/`tail` có thể là id tạm `new:…`."""
        if (head, type_, tail) in self.by_triple:
            return "duplicate", None
        if type_ in SYMMETRIC and (tail, type_, head) in self.by_triple:
            return "inverse_duplicate", None
        inverse = INVERSE.get(type_)
        if inverse and (tail, inverse, head) in self.by_triple:
            return "inverse_duplicate", None
        return "new", None

    def other_types(self, head: str, tail: str, type_: str) -> list[str]:
        return sorted(self.by_pair.get(frozenset((head, tail)), set()) - {type_})


def relation_key(head: str, type_: str, tail: str) -> tuple[str, str, str]:
    """Khoá chuẩn để loại trùng TRONG một lượt trích: đối xứng/nghịch đảo quy về một chiều."""
    if type_ in SYMMETRIC and tail < head:
        return tail, type_, head
    if type_ in INVERSE and type_ == "followed":
        return tail, "preceded", head
    return head, type_, tail
