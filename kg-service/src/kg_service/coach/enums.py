"""Port `coach/enum/coach.enum.ts` (chỉ phần lượt hỏi dùng)."""

from __future__ import annotations

from enum import Enum


class CoachTurnStatus(str, Enum):
    ANSWERED = "answered"
    NO_DATA = "no_data"
    OUT_OF_SCOPE = "out_of_scope"
    # Chỉ còn ở lượt cũ: Gemini hỏng, đọc nguyên văn dữ kiện. Port này không sinh ra.
    FALLBACK = "fallback"


class CoachLinkMethod(str, Enum):
    MATCH = "match"
    # Chỉ còn ở lượt cũ (trước khi bỏ Gemini). Port này không sinh ra.
    LLM = "llm"
    CARRY = "carry"
    NONE = "none"


COACH_ENGINE = "kg-rules"
