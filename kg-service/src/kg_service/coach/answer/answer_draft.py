"""Port 1-1 `coach/answer/answer-draft.ts`: câu trả lời đang dựng."""

from __future__ import annotations

from ...snapshot import Claim, Relation, Snapshot
from .fact_ledger import FactLedger
from .sentence_templates import cited, claim_sentences, profile_sentence, relation_sentence, when_sentence

MAX_ANSWER_SENTENCES = 5


class AnswerDraft:
    """Mỗi câu dẫn một dữ kiện; một dữ kiện chỉ được nói một lần. `note` = câu không dẫn nguồn."""

    def __init__(self, snapshot: Snapshot, ledger: FactLedger, max_: int = MAX_ANSWER_SENTENCES) -> None:
        self.snapshot = snapshot
        self.ledger = ledger
        self.sentences: list[str] = []
        self._used: set[int] = set()
        self._fact_sentences = 0
        self._max = max_

    @property
    def full(self) -> bool:
        return self._fact_sentences >= self._max

    @property
    def count(self) -> int:
        return self._fact_sentences

    def note(self, text: str) -> None:
        self.sentences.append(text)

    def relation(self, relation: Relation) -> bool:
        if self.full:
            return False
        return self._push(relation_sentence(relation, self.snapshot), self.ledger.relation(relation))

    def profile(self, id_: str) -> bool:
        entity = self.snapshot.entities.get(id_)
        if entity is None or self.full:
            return False
        if not entity.description and not entity.date:
            return False
        return self._push(profile_sentence(entity), self.ledger.profile(id_))

    def when(self, id_: str) -> bool:
        entity = self.snapshot.entities.get(id_)
        text = when_sentence(entity) if entity is not None else None
        if not text or self.full:
            return False
        return self._push(text, self.ledger.profile(id_))

    def claim(self, claim: Claim) -> bool:
        """Mọi nguồn của nhận định, cùng dẫn một dữ kiện — không cắt nguồn nào."""
        n = self.ledger.claim(claim)
        if n in self._used:
            return False
        self._used.add(n)
        self._fact_sentences += 1
        for line in claim_sentences(claim, self.snapshot):
            self.sentences.append(cited(line, n))
        return True

    def custom(self, core: str, n: int) -> bool:
        if self.full:
            return False
        return self._push(core, n, True)

    def text(self) -> str:
        return " ".join(self.sentences)

    def _push(self, core: str, n: int, allow_repeat: bool = False) -> bool:
        if n in self._used and not allow_repeat:
            return False
        self._used.add(n)
        self._fact_sentences += 1
        self.sentences.append(cited(core, n))
        return True
