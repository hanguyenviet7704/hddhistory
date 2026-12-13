"""Port 1-1 `coach/answer/intent-sentences.ts`: mỗi loại câu hỏi → các dữ kiện trả lời nó.

Hàm nào cũng trả True nếu đã thêm được ít nhất một câu.
"""

from __future__ import annotations

import re
from typing import Sequence

from ...jstext import JS_S, js_trim
from ...snapshot import Entity, Relation, Snapshot
from ..retrieval.kg_graph import other_end, relations_of
from .answer_draft import AnswerDraft
from .date_utils import date_key, first_year, reign_start
from .sentence_templates import capitalize, rank_sentence

WHO_IN = ("led", "founded", "authored", "initiated", "enacted", "declared", "built")
WHO_OUT = ("commissioned_by",)
WHERE_OUT = ("occurred_at", "capital_at", "moved_capital_to", "native_of", "border_at")
PLACE_IN = ("capital_at", "moved_capital_to", "occurred_at")
RESULT_OUT = ("resulted_in", "led_to", "ended")
HOW_IN = ("led",)
HOW_OUT = ("occurred_at", "defeated", "opposed", "resulted_in", "ended")
ORG_TYPES = ("capital_at", "founded", "served", "part_of", "ruled_during", "ruled", "succeeded")
RULER_TYPES = ("founded", "served", "ruled", "ruled_during", "part_of")


def outgoing(id_: str, snapshot: Snapshot, types: Sequence[str]) -> list[Relation]:
    rels = snapshot.outgoing.get(id_, ())
    return [r for type_ in types for r in rels if r.type == type_]


def incoming(id_: str, snapshot: Snapshot, types: Sequence[str]) -> list[Relation]:
    rels = snapshot.incoming.get(id_, ())
    return [r for type_ in types for r in rels if r.type == type_]


# `/[\s.]+$/u`
_DESC_TAIL = re.compile(f"[{JS_S}.]+\\Z")


def _with_description(core: str, entity: Entity) -> str:
    desc = _DESC_TAIL.sub("", js_trim(entity.description), count=1) if entity.description is not None else None
    return f"{core}. {capitalize(desc)}" if desc else core


def _add_all(d: AnswerDraft, relations: Sequence[Relation], max_: int = 3) -> bool:
    added = 0
    for relation in relations:
        if added >= max_:
            break
        if d.relation(relation):
            added += 1
    return added > 0


def _type_of(snapshot: Snapshot, id_: str) -> str | None:
    entity = snapshot.entities.get(id_)
    return entity.type if entity is not None else None


def answer_who(d: AnswerDraft, id_: str) -> bool:
    s = d.snapshot
    if _type_of(s, id_) == "figure":
        return d.profile(id_)
    return _add_all(d, [*incoming(id_, s, WHO_IN), *outgoing(id_, s, WHO_OUT)])


def answer_when(d: AnswerDraft, id_: str) -> bool:
    return d.when(id_) or d.profile(id_)


def answer_where(d: AnswerDraft, id_: str) -> bool:
    s = d.snapshot
    if _type_of(s, id_) == "place":
        profile = d.profile(id_)
        capitals = incoming(id_, s, ("capital_at", "moved_capital_to"))
        rels = capitals if capitals else incoming(id_, s, PLACE_IN)
        return _add_all(d, rels) or profile
    return _add_all(d, outgoing(id_, s, WHERE_OUT))


def answer_capital(d: AnswerDraft, subjects: Sequence[str]) -> bool:
    s = d.snapshot
    return _add_all(d, [r for id_ in subjects for r in outgoing(id_, s, ("capital_at", "moved_capital_to"))])


def answer_which_org(d: AnswerDraft, id_: str) -> bool:
    s = d.snapshot
    orgs = [r for r in relations_of(id_, s) if r.type in ORG_TYPES and _type_of(s, other_end(r, id_)) == "organization"]
    return _add_all(d, orgs)


def answer_result(d: AnswerDraft, id_: str) -> bool:
    """Quan hệ dẫn tới/kết thúc, rồi phần (part_of) muộn nhất của sự kiện."""
    s = d.snapshot
    ok = _add_all(d, outgoing(id_, s, RESULT_OUT))
    parts = []
    for r in incoming(id_, s, ("part_of",)):
        head = s.entities.get(r.head)
        year = date_key(head.date if head is not None else None)
        if year is not None:
            parts.append((r.head, year))
    parts.sort(key=lambda p: -p[1])  # ổn định như JS
    if parts:
        anchor = s.entities[id_]
        last = s.entities[parts[0][0]]
        n = d.ledger.profile(last.id)
        ok = d.custom(_with_description(rank_sentence(last, anchor, "last", "sự kiện"), last), n) or ok
    return ok


def answer_how(d: AnswerDraft, id_: str) -> bool:
    s = d.snapshot
    profile = d.profile(id_)
    rels = _add_all(d, [*incoming(id_, s, HOW_IN), *outgoing(id_, s, HOW_OUT)], 3)
    return profile or rels


_RULER_CUE = re.compile(" (vua|hoàng đế|ngôi|trị vì|chúa|vương) ")


def answer_rank(d: AnswerDraft, id_: str, rank: str, padded_question: str) -> bool:
    """"Vua đầu tiên/cuối cùng của X": so năm trị vì; câu không hỏi về vua thì so năm sự kiện."""
    s = d.snapshot
    anchor = s.entities.get(id_)
    if anchor is None:
        return False
    want_ruler = bool(_RULER_CUE.search(padded_question))
    pool: list[tuple[Entity, int]] = []
    for r in relations_of(id_, s):
        if want_ruler and r.type not in RULER_TYPES:
            continue
        e = s.entities[other_end(r, id_)]
        if e.type != ("figure" if want_ruler else "event"):
            continue
        year = reign_start(e.date) if want_ruler else first_year(e.date)
        if year is not None:
            pool.append((e, year))
    if not pool:
        return False
    pool.sort(key=lambda x: x[1] if rank == "first" else -x[1])
    pick = pool[0][0]
    n = d.ledger.profile(pick.id)
    role = "vua trị vì" if want_ruler else "sự kiện"
    return d.custom(_with_description(rank_sentence(pick, anchor, rank, role), pick), n)


def _contains_same(items: Sequence[Relation], target: Relation) -> bool:
    """`Array.prototype.includes` trên đối tượng: so danh tính."""
    return any(x is target for x in items)


def answer_verbs(
    d: AnswerDraft, subjects: Sequence[str], seeds: Sequence[str], types: Sequence[str], broad: bool
) -> bool:
    """Quan hệ theo động từ của câu hỏi; tới seed khác luôn nói, tới ngoài câu hỏi chỉ khi `broad`."""
    if not types:
        return False
    s = d.snapshot
    seed_set = set(seeds)
    rels = [(r, id_) for id_ in subjects for r in relations_of(id_, s) if r.type in types]
    paired = [r for r, id_ in rels if other_end(r, id_) in seed_set]
    ok = _add_all(d, paired)
    if not broad and (ok or d.count):
        return ok
    return _add_all(d, [r for r, _ in rels if not _contains_same(paired, r)]) or ok
