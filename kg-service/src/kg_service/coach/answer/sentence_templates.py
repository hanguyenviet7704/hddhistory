"""Port 1-1 `coach/answer/sentence-templates.ts`: mẫu câu tiếng Việt từ dữ kiện đồ thị."""

from __future__ import annotations

import re

from ...jstext import JS_S, js_capitalize, js_ci, js_trim
from ...labels import entity_type_label, relation_label
from ...snapshot import Claim, Entity, Relation, Snapshot
from ..retrieval.fact_text import source_title
from ..retrieval.kg_graph import display_name
from .date_utils import when_phrase

EXTRA_LABELS: dict[str, str] = {
    "native_of": "quê ở",
    "sibling_of": "là anh chị em với",
}

capitalize = js_capitalize

# `/[\s.!?…;:,]+$/u`
_TRAILING = re.compile(f"[{JS_S}.!?…;:,]+\\Z")


def trim_end(text: str) -> str:
    return _TRAILING.sub("", js_trim(text), count=1)


def cited(core: str, n: int) -> str:
    """"{câu} [F{n}]." — marker trước dấu chấm, chữ đầu viết hoa."""
    return f"{capitalize(trim_end(core))} [F{n}]."


def name_of(id_: str, snapshot: Snapshot) -> str:
    entity = snapshot.entities.get(id_)
    return display_name(entity) if entity is not None else id_


def label_of(type_: str) -> str:
    return EXTRA_LABELS[type_] if type_ in EXTRA_LABELS else relation_label(type_)


def relation_sentence(relation: Relation, snapshot: Snapshot) -> str:
    base = f"{name_of(relation.head, snapshot)} {label_of(relation.type)} {name_of(relation.tail, snapshot)}"
    return f"{base} ({trim_end(relation.note)})" if relation.note else base


def profile_sentence(entity: Entity) -> str:
    type_ = entity_type_label(entity.type).lower()
    date = f" ({entity.date})" if entity.date else ""
    body = f": {trim_end(entity.description)}" if entity.description else ""
    return f"{display_name(entity)} là {type_}{date}{body}"


# `/^(\d|năm|ngày|tháng|từ|khoảng|thế kỷ|đầu|cuối|giữa|mùa)/i`
_WHEN_PREFIX = re.compile(
    "(?:[0-9]|" + "|".join(js_ci(w) for w in ("năm", "ngày", "tháng", "từ", "khoảng", "thế kỷ", "đầu", "cuối", "giữa", "mùa")) + ")"
)


def when_sentence(entity: Entity) -> str | None:
    if not entity.date:
        return None
    name = display_name(entity)
    when = when_phrase(entity.date)
    tail = f". {trim_end(entity.description)}" if entity.description else ""
    if entity.type == "event" and _WHEN_PREFIX.match(when):
        return f"{name} diễn ra {when}{tail}"
    if entity.type == "organization" and when.startswith("từ năm"):
        return f"{name} tồn tại {when}{tail}"
    return f"{name}: {entity.date}{tail}"


def claim_sentences(claim: Claim, snapshot: Snapshot) -> list[str]:
    return [
        f"Các nguồn chưa thống nhất: {trim_end(claim.description)}",
        *(f"Theo {source_title(snapshot, p.source_id)}: {trim_end(p.text)}" for p in claim.positions),
    ]


def rank_sentence(entity: Entity, anchor: Entity, rank: str, role: str) -> str:
    word = "sớm nhất" if rank == "first" else "muộn nhất"
    date = f" ({entity.date})" if entity.date else ""
    return f"Trong tư liệu, {role} {word} gắn với {display_name(anchor)} là {display_name(entity)}{date}"
