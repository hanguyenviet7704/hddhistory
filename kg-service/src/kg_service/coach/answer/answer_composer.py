"""Port 1-1 `coach/answer/answer-composer.ts`: viết câu trả lời bằng luật + mẫu câu.

Thứ tự: tiền đề → nhận định tranh cãi → quan hệ giữa các thực thể → từng loại
câu hỏi → động từ → mặc định (hồ sơ + quan hệ).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Callable, Sequence

from ...snapshot import Snapshot
from ..facts import CoachFact
from ..retrieval.kg_graph import relations_of
from .answer_draft import AnswerDraft
from .citations import renumber_citations
from .fact_ledger import FactLedger
from .intent_sentences import (
    answer_capital,
    answer_how,
    answer_rank,
    answer_result,
    answer_verbs,
    answer_when,
    answer_where,
    answer_which_org,
    answer_who,
)
from .premise_check import check_premise
from .question_rules import QuestionIntent as Q
from .question_rules import content_tokens, detect_intents, padded, verb_relation_types
from .subject_rules import answer_relation, claims_for, promote_event, rank_seeds

_HAS_YEAR = re.compile(r"[0-9]{3,4}")

Step = Callable[[AnswerDraft, str], bool]


@dataclass
class ComposedAnswer:
    status: str  # 'answered' | 'insufficient'
    answer: str
    facts: list[CoachFact]
    cited_facts: list[int]
    subjects: list[str]


def _on_first(d: AnswerDraft, subjects: Sequence[str], step: Step) -> bool:
    """`subjects.some(id => step(d, id))`."""
    for id_ in subjects:
        if step(d, id_):
            return True
    return False


# Viết câu trả lời cho các thực thể hạt giống, KHÔNG dùng LLM.
# Cách làm: với mỗi ý định của câu hỏi, gọi một hàm "mẫu câu" (intent_sentences.py);
# hàm đó lấy dữ kiện từ đồ thị và ghi vào bản nháp `AnswerDraft` kèm số trích dẫn [n].
# Thứ tự xử lý:
#   1. Tìm chủ thể chính (promote_event / rank_seeds)
#   2. Kiểm tra tiền đề sai (premise_check): nếu câu hỏi ngầm khẳng định điều đồ thị không có
#   3. Thêm các nhận định (claim) liên quan
#   4. Theo từng ý định: so sánh quan hệ, đầu tiên/cuối cùng, ai, triều nào, khi nào, ở đâu, kết quả
#   5. Theo động từ trong câu hỏi, rồi diễn biến/giới thiệu nếu còn ít thông tin
#   6. Chưa có gì -> trả hồ sơ + 2 quan hệ đầu của chủ thể (mặc định)
# Không có câu nào được viết -> status "insufficient" (app báo chưa có tư liệu).
# Cuối cùng đánh số lại các trích dẫn cho liền mạch.
def compose_answer(question: str, seeds: Sequence[str], snapshot: Snapshot, base_facts: Sequence[CoachFact]) -> ComposedAnswer:
    intents = detect_intents(question)
    verbs = verb_relation_types(question)

    def has(intent: Q) -> bool:
        return intent in intents

    ledger = FactLedger(base_facts, snapshot)
    d = AnswerDraft(snapshot, ledger)
    promoted = promote_event(question, seeds, snapshot, intents)
    ranked = rank_seeds(question, seeds, snapshot)
    subjects = [promoted, *(i for i in ranked if i != promoted)] if promoted else ranked

    handled = check_premise(d, question, seeds, intents, verbs)
    for claim in claims_for(subjects, content_tokens(question), snapshot):
        d.claim(claim)

    if not handled:
        if has(Q.RELATION) and len(seeds) >= 2:
            answer_relation(d, seeds)
        ranked_answer = (
            has(Q.FIRST) and _on_first(d, subjects, lambda x, i: answer_rank(x, i, "first", padded(question)))
        ) or (has(Q.LAST) and _on_first(d, subjects, lambda x, i: answer_rank(x, i, "last", padded(question))))
        if has(Q.WHO) and not ranked_answer:
            _on_first(d, subjects, answer_who)
        if has(Q.WHICH_ORG):
            _on_first(d, subjects, answer_which_org)
        has_year = bool(_HAS_YEAR.search(d.text()))
        if has(Q.WHEN) and not has_year:
            _on_first(d, subjects, answer_when)
        if has(Q.WHERE):
            capital = "capital_at" in verbs and answer_capital(d, subjects)
            if not capital:
                _on_first(d, subjects, answer_where)
        if has(Q.RESULT):
            _on_first(d, subjects, answer_result)
        answer_verbs(d, subjects, seeds, verbs, has(Q.COUNT))
        relation_done = has(Q.RELATION) and len(seeds) >= 2
        wants_how = has(Q.HOW) or has(Q.WHAT) or has(Q.COUNT)
        if wants_how and not relation_done and d.count < 2:
            _on_first(d, subjects, answer_how)

    if not d.count:
        def default_step(x: AnswerDraft, id_: str) -> bool:
            profile = x.profile(id_)
            rels = False
            for r in relations_of(id_, snapshot)[:2]:
                rels = x.relation(r) or rels
            return profile or rels

        _on_first(d, subjects, default_step)

    if not d.count:
        return ComposedAnswer("insufficient", "", ledger.all, [], subjects)
    answer, cited_facts = renumber_citations(d.text(), ledger.all)
    return ComposedAnswer("answered", answer, ledger.all, cited_facts, subjects)
