"""Port 1-1 `coach/retrieval/kg-graph.util.ts`."""

from __future__ import annotations

import math
import re
from typing import Any, Iterable, Sequence

from ...jstext import JS_S, js_collapse_spaces, js_trim
from ...snapshot import Entity, Relation, Snapshot

_PARENTHETICAL = re.compile(f"[{JS_S}]*\\([^)]*\\)")


def strip_parenthetical(name: str) -> str:
    """Bỏ mọi phần `( … )` khỏi tên: "Trần Hưng Đạo (Trần Quốc Tuấn)" → "Trần Hưng Đạo"."""
    return js_trim(js_collapse_spaces(_PARENTHETICAL.sub("", name)))


def display_name(entity: Entity) -> str:
    return strip_parenthetical(entity.name) or entity.name


def relations_of(id_: str, snapshot: Snapshot) -> list[Relation]:
    """Mọi quan hệ chạm tới thực thể: ra trước, vào sau."""
    return [*snapshot.outgoing.get(id_, ()), *snapshot.incoming.get(id_, ())]


def degree(id_: str, snapshot: Snapshot) -> int:
    return len(snapshot.outgoing.get(id_, ())) + len(snapshot.incoming.get(id_, ()))


def other_end(relation: Relation, id_: str) -> str:
    return relation.tail if relation.head == id_ else relation.head


def neighbour_ids(ids: Sequence[str], snapshot: Snapshot) -> list[str]:
    """Láng giềng 1 bước theo thứ tự quan hệ xuất hiện, không trùng."""
    seeds = set(ids)
    seen: dict[str, None] = {}
    for id_ in ids:
        for relation in relations_of(id_, snapshot):
            other = other_end(relation, id_)
            if other not in seeds:
                seen.setdefault(other, None)
    return list(seen)


def top_neighbours(
    ids: Sequence[str], snapshot: Snapshot, max_: int, exclude: Iterable[str] = ()
) -> list[str]:
    """Láng giềng 1 bước bậc cao trước, hoà thì giữ thứ tự xuất hiện."""
    skip = set(exclude)
    items = [
        (id_, order, degree(id_, snapshot))
        for order, id_ in enumerate(i for i in neighbour_ids(ids, snapshot) if i not in skip)
    ]
    items.sort(key=lambda item: (-item[2], item[1]))
    return [item[0] for item in items[:max_]]  # slice(0, max) của JS


def existing_ids(ids: Iterable[Any] | None, snapshot: Snapshot, max_: float = math.inf) -> list[str]:
    """Giữ các id có trong bản chụp, bỏ trùng, giữ thứ tự, tối đa `max_`."""
    out: list[str] = []
    for id_ in ids or ():
        if len(out) >= max_:
            break
        if not isinstance(id_, str) or id_ not in snapshot.entities:
            continue
        if id_ not in out:
            out.append(id_)
    return out
