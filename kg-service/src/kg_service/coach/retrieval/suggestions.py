"""Port 1-1 `coach/retrieval/suggestions.ts`: câu hỏi gợi ý, thuần.

Tên trong câu là tên bỏ ngoặc (luôn là một dạng bề mặt linker khớp lại được),
trừ khi dạng đó bị denylist — lúc ấy dùng bí danh đầu tiên còn khớp được.
"""

from __future__ import annotations

from typing import Sequence

from ...jstext import js_capitalize
from ...snapshot import Entity, Snapshot
from .entity_linker import is_denylisted_surface_form
from .kg_graph import degree, display_name, existing_ids, other_end, relations_of, top_neighbours

MAX_SUGGESTIONS = 3


def question_name(entity: Entity, at_start: bool = False) -> str:
    name = display_name(entity)
    if not is_denylisted_surface_form(name):
        return name
    alias = next((a for a in entity.aliases if not is_denylisted_surface_form(a)), None)
    if alias is None:
        return name
    return js_capitalize(alias) if at_start else alias


def _related_event(entity: Entity, snapshot: Snapshot) -> Entity | None:
    for relation in relations_of(entity.id, snapshot):
        other = snapshot.entities.get(other_end(relation, entity.id))
        if other is not None and other.type == "event":
            return other
    return None


def _has_leader(entity: Entity, snapshot: Snapshot) -> bool:
    return any(r.type == "led" for r in snapshot.incoming.get(entity.id, ()))


def suggestions_for_entity(id_: str, snapshot: Snapshot) -> list[str]:
    entity = snapshot.entities.get(id_)
    if entity is None:
        return []
    lead = question_name(entity, True)
    inner = question_name(entity)
    if entity.type == "figure":
        out = [f"{lead} là ai?"]
        event = _related_event(entity, snapshot)
        if event is not None:
            out.append(f"{lead} có vai trò gì trong {question_name(event)}?")
        return out
    if entity.type == "event":
        out = [f"{lead} diễn ra thế nào?"]
        if _has_leader(entity, snapshot):
            out.append(f"Ai lãnh đạo {inner}?")
        return out
    if entity.type == "organization":
        return [f"{lead} được thành lập ra sao?"]
    if entity.type == "place":
        return [f"{lead} gắn với những sự kiện nào?"]
    return []


def suggestions_for_entities(ids: Sequence[str], snapshot: Snapshot, max_: int = MAX_SUGGESTIONS) -> list[str]:
    """Câu thứ nhất của mỗi thực thể, rồi câu thứ hai…"""
    per_entity = [suggestions_for_entity(id_, snapshot) for id_ in existing_ids(ids, snapshot)]
    out: list[str] = []
    longest = max([0, *(len(x) for x in per_entity)])
    i = 0
    while i < longest and len(out) < max_:
        for lst in per_entity:
            if len(out) >= max_:
                break
            if i < len(lst) and lst[i] not in out:
                out.append(lst[i])
        i += 1
    return out


OPENING_TYPES = ("figure", "organization", "event")


def opening_entity_ids(snapshot: Snapshot) -> list[str]:
    """Bậc cao nhất của mỗi loại nhân vật / triều đại–tổ chức / sự kiện; hoà giữ thứ tự đồ thị."""
    best: dict[str, tuple[str, int]] = {}
    for entity in snapshot.entities.values():
        if entity.type not in OPENING_TYPES:
            continue
        d = degree(entity.id, snapshot)
        current = best.get(entity.type)
        if current is None or d > current[1]:
            best[entity.type] = (entity.id, d)
    return [best[t][0] for t in OPENING_TYPES if t in best and best[t][0]]


def suggestions_for_context(context_entity_ids: Sequence[str], snapshot: Snapshot, max_: int = MAX_SUGGESTIONS) -> list[str]:
    """3 câu mở đầu: về thực thể ngữ cảnh, thiếu thì bù bằng láng giềng bậc cao."""
    context = existing_ids(context_entity_ids, snapshot)
    if not context:
        return suggestions_for_entities(opening_entity_ids(snapshot), snapshot, max_)
    out = suggestions_for_entities(context, snapshot, max_)
    if len(out) < max_:
        for question in suggestions_for_entities(top_neighbours(context, snapshot, max_), snapshot, max_):
            if len(out) >= max_:
                break
            if question not in out:
                out.append(question)
    return out
