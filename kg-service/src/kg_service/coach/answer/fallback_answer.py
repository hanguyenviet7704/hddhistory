"""Port 1-1 `coach/answer/fallback-answer.ts`: câu cố định của coach (giữ đúng chữ)."""

from __future__ import annotations

from typing import Sequence

COACH_OUT_OF_SCOPE_ANSWER = (
    "Mình chỉ trò chuyện được về lịch sử Việt Nam thôi. Bạn muốn tìm hiểu nhân vật, sự kiện hay triều đại nào?"
)

COACH_NO_SEED_ANSWER = (
    "Tư liệu của app chưa có thông tin về điều bạn hỏi. Bạn thử hỏi về một nhân vật, sự kiện hay triều đại cụ thể nhé."
)


def join_vietnamese_list(items: Sequence[str]) -> str:
    """"A", "A và B", "A, B và C"."""
    if len(items) <= 1:
        return items[0] if items else ""
    return f"{', '.join(items[:-1])} và {items[-1]}"


def insufficient_answer(follow_up_names: Sequence[str]) -> str:
    if not follow_up_names:
        return COACH_NO_SEED_ANSWER
    return (
        "Tư liệu của app chưa có đủ thông tin để trả lời câu này. "
        f"Bạn thử hỏi về {join_vietnamese_list(follow_up_names)} nhé."
    )
