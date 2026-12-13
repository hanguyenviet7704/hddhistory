"""Port 1-1 `coach/retrieval/fact-builder.ts`: dữ kiện đánh số cho một lượt hỏi."""

from __future__ import annotations

from typing import Sequence, TypeVar

from ...snapshot import Relation, Snapshot
from ..facts import CoachFact, FactDraft
from .fact_text import claim_text, draft, profile_text, relation_text
from .kg_graph import existing_ids, other_end, relations_of

DEFAULT_MAX_FACTS = 40

T = TypeVar("T")


def _relation_key(relation: Relation) -> str:
    return f"{relation.head}|{relation.type}|{relation.tail}"


def _interleave(lists: list[list[T]]) -> list[T]:
    """Phần tử 1 của mỗi danh sách, rồi phần tử 2…"""
    out: list[T] = []
    longest = max([0, *(len(x) for x in lists)])
    for i in range(longest):
        for lst in lists:
            if i < len(lst):
                out.append(lst[i])
    return out


def build_facts(seed_ids: Sequence[str], snapshot: Snapshot, max_facts: int | None = None) -> list[CoachFact]:
    """Hồ sơ seed → quan hệ 1 bước (xen kẽ) → nhận định → hồ sơ láng giềng → quan hệ 2 bước."""
    max_facts = max(1, DEFAULT_MAX_FACTS if max_facts is None else max_facts)
    seeds = existing_ids(seed_ids, snapshot)
    seed_set = set(seeds)

    profiles: list[FactDraft] = []
    for id_ in seeds:
        entity = snapshot.entities[id_]
        profiles.append(draft(profile_text(entity, snapshot), [id_], entity.source_ids, snapshot))

    seen_claims: set[str] = set()
    claims: list[FactDraft] = []
    for id_ in seeds:
        for claim in snapshot.claims_by_entity.get(id_, ()):
            if claim.id in seen_claims:
                continue
            seen_claims.add(claim.id)
            claims.append(
                draft(claim_text(claim, snapshot), [claim.topic_entity_id], [p.source_id for p in claim.positions], snapshot)
            )

    used_relations: set[str] = set()
    one_hop: list[Relation] = []
    for relation in _interleave([relations_of(id_, snapshot) for id_ in seeds]):
        key = _relation_key(relation)
        if key in used_relations:
            continue
        used_relations.add(key)
        one_hop.append(relation)

    relation_budget = max(0, max_facts - len(profiles) - len(claims))
    relations = [
        draft(relation_text(r, snapshot), [r.head, r.tail], r.source_ids, snapshot) for r in one_hop[:relation_budget]
    ]

    facts: list[FactDraft] = [*profiles, *relations, *claims][:max_facts]

    neighbours: list[str] = []
    for relation in one_hop:
        seed = relation.head if relation.head in seed_set else relation.tail
        other = other_end(relation, seed)
        if other not in seed_set and other not in neighbours:
            neighbours.append(other)

    for id_ in neighbours:
        if len(facts) >= max_facts:
            break
        entity = snapshot.entities.get(id_)
        if entity is None or not entity.description:
            continue
        facts.append(draft(f"{entity.name}: {entity.description}", [id_], entity.source_ids, snapshot))

    for id_ in neighbours:
        if len(facts) >= max_facts:
            break
        for relation in relations_of(id_, snapshot):
            if len(facts) >= max_facts:
                break
            key = _relation_key(relation)
            if key in used_relations:
                continue
            used_relations.add(key)
            facts.append(draft(relation_text(relation, snapshot), [relation.head, relation.tail], relation.source_ids, snapshot))

    return [CoachFact.of(i + 1, f) for i, f in enumerate(facts)]
