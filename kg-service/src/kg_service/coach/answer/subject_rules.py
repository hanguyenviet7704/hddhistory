"""Port 1-1 `coach/answer/subject-rules.ts`: chủ đề chính, nhận định tranh cãi, quan hệ A–B."""

from __future__ import annotations

from typing import Sequence

from ...snapshot import Claim, Snapshot
from ..retrieval.entity_linker import tokenize
from ..retrieval.kg_graph import neighbour_ids, other_end, relations_of
from .answer_draft import AnswerDraft
from .question_rules import QuestionIntent, content_tokens, without_cues, years_in
from .sentence_templates import name_of

PROMOTE_MIN_OVERLAP = 2
CLAIM_MIN_OVERLAP = 2
RERANK_MARGIN = 2


def _surface_tokens(id_: str, snapshot: Snapshot) -> set[str]:
    entity = snapshot.entities.get(id_)
    if entity is None:
        return set()
    return {t for text in (entity.name, *entity.aliases) for t in tokenize(text)}


def promote_event(
    question: str, seeds: Sequence[str], snapshot: Snapshot, intents: Sequence[QuestionIntent]
) -> str | None:
    """Sự kiện láng giềng có ≥ 2 từ (ngoài tên seed) trùng câu hỏi → chủ đề chính."""
    types = [snapshot.entities[i].type if i in snapshot.entities else None for i in seeds]
    if "place" in types and QuestionIntent.WHERE in intents:
        return None
    seed_words = {w for id_ in seeds for w in _surface_tokens(id_, snapshot)}
    words = {w for w in content_tokens(without_cues(question)) if w not in seed_words}
    years = years_in(question)
    year_only = "event" not in types

    best: tuple[str, int] | None = None
    for id_ in neighbour_ids(seeds, snapshot):
        entity = snapshot.entities.get(id_)
        if entity is None or entity.type != "event":
            continue
        own = _surface_tokens(id_, snapshot)
        score = sum(1 for w in words if w in own)
        if any(y in (entity.date or "") for y in years):
            score += 2 if year_only else 1
        if score < PROMOTE_MIN_OVERLAP:
            continue
        if best is None or score > best[1]:
            best = (id_, score)
    return best[0] if best is not None else None


def rank_seeds(question: str, seeds: Sequence[str], snapshot: Snapshot) -> list[str]:
    """Seed đứng trước là chủ đề, trừ khi seed khác trùng câu hỏi hơn ≥ 2 từ."""
    if len(seeds) < 2:
        return list(seeds)
    words = set(content_tokens(without_cues(question)))

    def score(id_: str) -> int:
        entity = snapshot.entities.get(id_)
        if entity is None:
            return 0
        text = " ".join([entity.name, *entity.aliases, entity.description or ""])
        return len({w for w in tokenize(text) if w in words})

    first = score(seeds[0])
    best_id, best_score = "", -1
    for id_ in seeds[1:]:
        if score(id_) >= first + RERANK_MARGIN and score(id_) > best_score:
            best_id, best_score = id_, score(id_)
    return [best_id, *(i for i in seeds if i != best_id)] if best_id else list(seeds)


def claims_for(subjects: Sequence[str], question_words: Sequence[str], snapshot: Snapshot) -> list[Claim]:
    """Nhận định về chủ đề mà câu hỏi chạm tới (≥ 2 từ chung, không tính tên chủ đề)."""
    out: list[Claim] = []
    for id_ in subjects:
        name = _surface_tokens(id_, snapshot)
        words = {w for w in question_words if w not in name}
        for claim in snapshot.claims_by_entity.get(id_, ()):
            if any(c is claim for c in out):  # `includes` theo danh tính
                continue
            overlap = {w for w in content_tokens(claim.description) if w in words}
            if len(overlap) >= CLAIM_MIN_OVERLAP:
                out.append(claim)
    return out


def answer_relation(d: AnswerDraft, seeds: Sequence[str]) -> bool:
    """Quan hệ trực tiếp; không có thì thực thể chung; không nữa thì nói thẳng + hồ sơ từng bên."""
    s = d.snapshot
    a, b = seeds[0], seeds[1]
    direct = [r for r in relations_of(a, s) if other_end(r, a) in seeds]
    if direct:
        for r in direct[:3]:
            d.relation(r)
        return True

    from_b = set(neighbour_ids([b], s))
    common = next((i for i in neighbour_ids([a], s) if i in from_b), None)
    d.note(f"Tư liệu không ghi quan hệ trực tiếp giữa {name_of(a, s)} và {name_of(b, s)}.")
    if common is not None:
        d.note(f"Cả hai cùng gắn với {name_of(common, s)}:")
        for id_ in (a, b):
            rel = next((r for r in relations_of(id_, s) if other_end(r, id_) == common), None)
            if rel is not None:
                d.relation(rel)
    d.profile(a)
    d.profile(b)
    return True
