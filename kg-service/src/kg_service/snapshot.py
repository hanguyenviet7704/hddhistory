"""Bản chụp đồ thị trong bộ nhớ: port 1-1 `KgSnapshot` + `buildKgSnapshot`
(hddhistory-api `knowledge-graph/interface/kg-snapshot.interface.ts`,
`knowledge-graph/util/kg-snapshot.builder.ts`).

Bất biến, dùng chung giữa mọi request. Thứ tự lặp của mọi `dict` ở đây là thứ
tự chèn — trùng thứ tự lặp `Map` bên TS, và các phần Coach / sinh câu hỏi dựa
vào thứ tự đó (thực thể theo `ORDER BY id`, quan hệ theo `head, type, tail`).

Bất biến của bản chụp: mọi thực thể trong `entities` đều có một mục (có thể
rỗng) trong `outgoing`, `incoming`, `claims_by_entity`; quan hệ / nhận định trỏ
tới thực thể không có đã bị lọc khi dựng.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from types import MappingProxyType
from typing import Any, Mapping

from .jstext import js_trim
from .labels import is_kg_entity_type


@dataclass(frozen=True)
class Entity:
    id: str
    type: str  # 'figure' | 'event' | 'organization' | 'place'
    name: str
    description: str | None = None
    note: str | None = None
    date: str | None = None
    aliases: tuple[str, ...] = ()
    period_id: str | None = None
    source_ids: tuple[str, ...] = ()


@dataclass(frozen=True)
class Period:
    id: str
    name: str
    start: str
    end: str


@dataclass(frozen=True)
class Source:
    id: str
    title: str
    note: str | None = None


@dataclass(frozen=True)
class Relation:
    head: str
    type: str
    tail: str
    note: str | None = None
    source_ids: tuple[str, ...] = ()


@dataclass(frozen=True)
class ClaimPosition:
    source_id: str
    text: str


@dataclass(frozen=True)
class Claim:
    id: str
    topic_entity_id: str
    description: str
    positions: tuple[ClaimPosition, ...] = ()


@dataclass(frozen=True)
class Snapshot:
    entities: Mapping[str, Entity]
    periods: Mapping[str, Period]
    sources: Mapping[str, Source]
    outgoing: Mapping[str, tuple[Relation, ...]]  # theo head
    incoming: Mapping[str, tuple[Relation, ...]]  # theo tail
    claims_by_entity: Mapping[str, tuple[Claim, ...]]
    loaded_at: int  # ms epoch, như `loadedAt.getTime()`
    relation_count: int = field(default=0)

    @property
    def version(self) -> str:
        """Định danh phiên bản đồ thị, cùng công thức bên TS (`String(loadedAt.getTime())`)."""
        return str(self.loaded_at)


# --- dựng -------------------------------------------------------------------


def _text(value: Any) -> str | None:
    """Chuỗi đã trim, hoặc None nếu rỗng / không phải chuỗi."""
    if not isinstance(value, str):
        return None
    trimmed = js_trim(value)
    return trimmed or None


def _text_list(value: Any) -> tuple[str, ...]:
    """Danh sách chuỗi đã trim, bỏ rỗng, bỏ trùng, giữ thứ tự."""
    if not isinstance(value, list):
        return ()
    seen: dict[str, None] = {}
    for item in value:
        trimmed = _text(item)
        if trimmed:
            seen.setdefault(trimmed, None)
    return tuple(seen)


def build_snapshot(rows: Mapping[str, Any], loaded_at: int) -> Snapshot:
    """Dựng bản chụp từ các dòng thô Neo4j trả về (`KgSnapshotRows`, khoá camelCase).

    Lọc bỏ thứ không dùng được thay vì ném lỗi: một dòng hỏng không được làm
    sập cả Coach.
    """
    entities: dict[str, Entity] = {}
    for row in rows.get("entities") or []:
        id_ = _text(row.get("id"))
        name = _text(row.get("name"))
        type_ = row.get("type")
        if not id_ or not name or not is_kg_entity_type(type_):
            continue
        entities[id_] = Entity(
            id=id_,
            type=type_,
            name=name,
            description=_text(row.get("description")),
            note=_text(row.get("note")),
            date=_text(row.get("date")),
            aliases=_text_list(row.get("aliases")),
            period_id=_text(row.get("periodId")),
            source_ids=_text_list(row.get("sourceIds")),
        )

    periods: dict[str, Period] = {}
    for row in rows.get("periods") or []:
        id_ = _text(row.get("id"))
        if not id_:
            continue
        periods[id_] = Period(
            id=id_,
            name=_text(row.get("name")) or id_,
            start=_text(row.get("start")) or "",
            end=_text(row.get("end")) or "",
        )

    sources: dict[str, Source] = {}
    for row in rows.get("sources") or []:
        id_ = _text(row.get("id"))
        if not id_:
            continue
        sources[id_] = Source(id=id_, title=_text(row.get("title")) or id_, note=_text(row.get("note")))

    outgoing: dict[str, list[Relation]] = {id_: [] for id_ in entities}
    incoming: dict[str, list[Relation]] = {id_: [] for id_ in entities}
    claims: dict[str, list[Claim]] = {id_: [] for id_ in entities}

    seen_relations: set[tuple[str, str, str]] = set()
    relation_count = 0
    for row in rows.get("relations") or []:
        type_ = _text(row.get("type"))
        head, tail = row.get("head"), row.get("tail")
        if not type_ or head not in entities or tail not in entities:
            continue
        key = (head, type_, tail)
        if key in seen_relations:
            continue
        seen_relations.add(key)
        relation = Relation(
            head=head,
            type=type_,
            tail=tail,
            note=_text(row.get("note")),
            source_ids=_text_list(row.get("sourceIds")),
        )
        outgoing[head].append(relation)
        incoming[tail].append(relation)
        relation_count += 1

    for row in rows.get("claims") or []:
        id_ = _text(row.get("id"))
        topic = _text(row.get("topicEntityId"))
        description = _text(row.get("description"))
        if not id_ or not topic or not description or topic not in entities:
            continue
        positions = []
        for position in row.get("positions") or []:
            position = position or {}
            source_id, text = _text(position.get("sourceId")), _text(position.get("text"))
            if source_id and text:
                positions.append(ClaimPosition(source_id=source_id, text=text))
        claims[topic].append(
            Claim(id=id_, topic_entity_id=topic, description=description, positions=tuple(positions))
        )

    freeze = lambda d: MappingProxyType({k: tuple(v) for k, v in d.items()})  # noqa: E731
    return Snapshot(
        entities=MappingProxyType(entities),
        periods=MappingProxyType(periods),
        sources=MappingProxyType(sources),
        outgoing=freeze(outgoing),
        incoming=freeze(incoming),
        claims_by_entity=freeze(claims),
        loaded_at=loaded_at,
        relation_count=relation_count,
    )


# --- JSON (khoá camelCase, trùng interface TS; trường None bị bỏ như `undefined`) --


def _drop_none(d: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in d.items() if v is not None}


def entity_json(e: Entity) -> dict[str, Any]:
    return _drop_none({
        "id": e.id, "type": e.type, "name": e.name, "description": e.description,
        "note": e.note, "date": e.date, "aliases": list(e.aliases),
        "periodId": e.period_id, "sourceIds": list(e.source_ids),
    })


def relation_json(r: Relation) -> dict[str, Any]:
    return _drop_none({
        "head": r.head, "type": r.type, "tail": r.tail, "note": r.note,
        "sourceIds": list(r.source_ids),
    })


def claim_json(c: Claim) -> dict[str, Any]:
    return {
        "id": c.id, "topicEntityId": c.topic_entity_id, "description": c.description,
        "positions": [{"sourceId": p.source_id, "text": p.text} for p in c.positions],
    }


def snapshot_json(s: Snapshot) -> dict[str, Any]:
    """Cả bản chụp dạng JSON — dùng cho đối chiếu với TS và cho `GET /v1/snapshot`."""
    return {
        "version": s.version,
        "loadedAt": s.loaded_at,
        "entities": [entity_json(e) for e in s.entities.values()],
        "periods": [{"id": p.id, "name": p.name, "start": p.start, "end": p.end} for p in s.periods.values()],
        "sources": [_drop_none({"id": x.id, "title": x.title, "note": x.note}) for x in s.sources.values()],
        "outgoing": {k: [relation_json(r) for r in v] for k, v in s.outgoing.items()},
        "incoming": {k: [relation_json(r) for r in v] for k, v in s.incoming.items()},
        "claimsByEntity": {k: [claim_json(c) for c in v] for k, v in s.claims_by_entity.items()},
    }
