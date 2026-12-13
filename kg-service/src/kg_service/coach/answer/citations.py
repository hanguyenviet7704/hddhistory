"""Port 1-1 `coach/answer/citations.ts`: marker dẫn nguồn `[F{n}]` và đánh số lại."""

from __future__ import annotations

import re
from typing import Sequence

from ...jstext import JS_S_CLASS, js_ci, js_trim
from ..facts import CoachFact

_S = JS_S_CLASS
_F = js_ci("F")
# `/\[\s*F?\s*\d+(?:\s*[,;]\s*F?\s*\d+)*\s*\]/gi`
CITATION_GROUP_RE = re.compile(
    f"\\[{_S}*{_F}?{_S}*[0-9]+(?:{_S}*[,;]{_S}*{_F}?{_S}*[0-9]+)*{_S}*\\]"
)
_DIGITS = re.compile(r"[0-9]+")


def _numbers_in(group: str) -> list[int]:
    return [int(x) for x in _DIGITS.findall(group)]


def citation_numbers(answer: str) -> list[int]:
    return [n for g in CITATION_GROUP_RE.findall(answer) for n in _numbers_in(g)]


def strip_citations(answer: str) -> str:
    return CITATION_GROUP_RE.sub(" ", answer)


_SPACE_BEFORE_PUNCT = re.compile(r"[ \t]+([.,;:!?…)])")
_MULTI_SPACE = re.compile(r"[ \t]{2,}")
_SPACE_BEFORE_NL = re.compile(r"[ \t]+\n")


def _tidy(text: str) -> str:
    text = _SPACE_BEFORE_PUNCT.sub(r"\1", text)
    text = _MULTI_SPACE.sub(" ", text)
    text = _SPACE_BEFORE_NL.sub("\n", text)
    return js_trim(text)


def renumber_citations(answer: str, facts: Sequence[CoachFact]) -> tuple[str, list[int]]:
    """Đánh số lại theo thứ tự được dẫn LẦN ĐẦU: `[F7] … [F2] … [F7]` → `[1] … [2] … [1]`."""
    valid = {fact.n for fact in facts}
    order: list[int] = []

    def rewrite(match: re.Match[str]) -> str:
        markers: list[int] = []
        for n in _numbers_in(match.group(0)):
            if n not in valid:
                continue
            if n not in order:
                order.append(n)
            k = order.index(n) + 1
            if k not in markers:
                markers.append(k)
        return "".join(f"[{k}]" for k in markers)

    rewritten = CITATION_GROUP_RE.sub(rewrite, answer)
    return _tidy(rewritten), order
