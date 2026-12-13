"""Port 1-1 `coach/answer/premise-check.ts`: tiền đề của câu hỏi so với đồ thị."""

from __future__ import annotations

from typing import Sequence

from ...snapshot import Relation
from ..retrieval.fact_text import profile_text, relation_text
from ..retrieval.kg_graph import other_end, relations_of
from .answer_draft import AnswerDraft
from .question_rules import QuestionIntent, years_in
from .sentence_templates import label_of, name_of


def _between(a: str, others: set[str], d: AnswerDraft) -> list[Relation]:
    return [r for r in relations_of(a, d.snapshot) if other_end(r, a) in others]


def _missing_years(question: str, ids: Sequence[str], d: AnswerDraft) -> list[str]:
    """Năm của câu hỏi không nằm trong chữ dữ kiện quanh các seed."""
    s = d.snapshot
    texts: list[str] = []
    for id_ in ids:
        entity = s.entities.get(id_)
        if entity is not None:
            texts.append(profile_text(entity, s))
        for r in relations_of(id_, s):
            other = s.entities.get(other_end(r, id_))
            date = (other.date or "") if other is not None else ""
            desc = (other.description or "") if other is not None else ""
            texts.append(f"{relation_text(r, s)} {date} {desc}")
    all_text = " ".join(texts)
    return [y for y in years_in(question) if y not in all_text]


def check_premise(
    d: AnswerDraft,
    question: str,
    seeds: Sequence[str],
    intents: Sequence[QuestionIntent],
    verb_types: Sequence[str],
) -> bool:
    """Trả `handled` (đã trả lời xong phần đúng/sai — bộ ghép chỉ bổ sung)."""
    yes_no = QuestionIntent.YES_NO in intents
    if not seeds or not seeds[0]:
        return False
    a, rest = seeds[0], list(seeds[1:])
    others = set(rest)
    missing = _missing_years(question, seeds, d) if yes_no else []

    if rest:
        pair = _between(a, others, d)
        matching = [r for r in pair if r.type in verb_types] if verb_types else pair
        years = years_in(question)

        def mentions_year(r: Relation) -> bool:
            return any(y in relation_text(r, d.snapshot) for y in years)

        alternatives: list[Relation] = []
        if verb_types:
            alternatives = [
                r for r in relations_of(a, d.snapshot) if r.type in verb_types and other_end(r, a) not in seeds
            ]
            alternatives.sort(key=lambda r: -int(mentions_year(r)))  # ổn định như JS
        verb = label_of(verb_types[0]) if verb_types else "có quan hệ với"
        claim = f"{name_of(a, d.snapshot)} {verb} {', '.join(name_of(i, d.snapshot) for i in rest)}"

        if matching:
            if yes_no:
                d.note("Đúng một phần theo tư liệu." if missing else "Đúng theo tư liệu.")
            for r in matching:
                d.relation(r)
            if missing:
                d.note(f"Tư liệu không ghi mốc năm {', '.join(missing)} cho điều này.")
            return yes_no
        if alternatives:
            d.note(
                f"Không đúng theo tư liệu: tư liệu không ghi {claim}." if yes_no else f"Lưu ý: tư liệu không ghi {claim}."
            )
            for r in alternatives[:2]:
                d.relation(r)
            return yes_no
        if yes_no:
            d.note(f"Tư liệu không ghi nhận {claim}, nên không khẳng định được.")
            if missing:
                d.note(f"Tư liệu cũng không ghi mốc năm {', '.join(missing)}.")
            return False
        return False

    if yes_no:
        d.note(
            f"Tư liệu không ghi mốc năm {', '.join(missing)} gắn với {name_of(a, d.snapshot)}."
            if missing
            else "Tư liệu không có câu khẳng định trực tiếp; đây là những gì tư liệu ghi:"
        )
    return False
