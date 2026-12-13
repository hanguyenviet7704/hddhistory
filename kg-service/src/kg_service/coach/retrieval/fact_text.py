"""Port 1-1 `coach/retrieval/fact-text.ts`: chữ của từng loại dữ kiện."""

from __future__ import annotations

import re
from typing import Iterable, Sequence

from ...jstext import JS_S
from ...labels import entity_type_label, relation_label
from ...snapshot import Claim, Entity, Relation, Snapshot
from ..facts import FactDraft
from .entity_linker import find_entity_mentions
from .kg_graph import display_name

# `/[\s.;]+$/` — `$` của JS (không cờ m) chỉ khớp cuối chuỗi; Python cần `\Z`.
_CLAIM_POSITION_TAIL = re.compile(f"[{JS_S}.;]+\\Z")


def unique(ids: Iterable[str]) -> list[str]:
    return list(dict.fromkeys(ids))


def source_title(snapshot: Snapshot, id_: str) -> str:
    source = snapshot.sources.get(id_)
    return source.title if source is not None else id_


def draft(text: str, explicit: Sequence[str], source_ids: Sequence[str], snapshot: Snapshot) -> FactDraft:
    """`entity_ids` = thực thể dựng nên dữ kiện + mọi thực thể linker nhận ra trong chữ."""
    mentioned = [m.entity_id for m in find_entity_mentions(text, snapshot)]
    return FactDraft(text=text, entity_ids=tuple(unique([*explicit, *mentioned])), source_ids=tuple(unique(source_ids)))


def profile_text(entity: Entity, snapshot: Snapshot) -> str:
    """"{tên} — {loại}; thời kỳ {thời kỳ} ({bắt đầu} – {kết thúc}); {mốc}: {mô tả} {ghi chú}"."""
    head = f"{entity.name} — {entity_type_label(entity.type).lower()}"

    period = snapshot.periods.get(entity.period_id) if entity.period_id else None
    if period is not None:
        range_ = f"{period.start} – {period.end}" if period.start and period.end else (period.start or period.end)
        head += f"; thời kỳ {period.name}{f' ({range_})' if range_ else ''}"
    if entity.date:
        head += f"; {entity.date}"

    body = " ".join(x for x in (entity.description, entity.note) if x)
    return f"{head}: {body}" if body else head


def relation_text(relation: Relation, snapshot: Snapshot) -> str:
    """"{head} {nhãn quan hệ} {tail}{. ghi chú}"."""
    head = snapshot.entities.get(relation.head)
    tail = snapshot.entities.get(relation.tail)
    base = (
        f"{display_name(head) if head else relation.head} {relation_label(relation.type)} "
        f"{display_name(tail) if tail else relation.tail}"
    )
    return f"{base}. {relation.note}" if relation.note else base


def claim_text(claim: Claim, snapshot: Snapshot) -> str:
    """"Các nguồn chưa thống nhất: {mô tả} {nguồn A}: {ý}; {nguồn B}: {ý}"."""
    positions = "; ".join(
        f"{source_title(snapshot, p.source_id)}: {_CLAIM_POSITION_TAIL.sub('', p.text, count=1)}"
        for p in claim.positions
    )
    return f"Các nguồn chưa thống nhất: {claim.description}{f' {positions}.' if positions else ''}"
