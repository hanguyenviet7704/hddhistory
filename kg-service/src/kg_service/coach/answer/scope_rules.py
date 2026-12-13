"""Port 1-1 `coach/answer/scope-rules.ts`: luật phạm vi khi câu hỏi không khớp tên nào."""

from __future__ import annotations

import re

from ...jstext import is_letter
from .question_rules import padded

# `/[fjwz]/i` (không cờ `u`): đúng 8 ký tự này — Python IGNORECASE không thêm gì ở đây
# nhưng viết tường minh cho chắc.
_FOREIGN_LETTERS = frozenset("fjwzFJWZ")


def _letter_runs(text: str) -> list[str]:
    """`text.split(/[^\\p{L}]+/u).filter(Boolean)`: các đoạn liên tiếp toàn chữ."""
    words: list[str] = []
    current: list[str] = []
    for ch in text:
        if is_letter(ch):
            current.append(ch)
        elif current:
            words.append("".join(current))
            current = []
    if current:
        words.append("".join(current))
    return words


def _starts_upper(word: str) -> bool:
    """`word[0] === word[0].toLocaleUpperCase('vi') && word[0] !== word[0].toLocaleLowerCase('vi')`.

    `word[0]` là code unit UTF-16: chữ ngoài BMP chỉ còn nửa cặp thay thế, hoa
    hay thường đều là chính nó → điều kiện sai.
    """
    first = word[0]
    if ord(first) > 0xFFFF:
        return False
    return first == first.upper() and first != first.lower()


def mentions_foreign_name(question: str | None) -> bool:
    """Câu hỏi nhắc một tên riêng ngoại (viết hoa, có f/j/w/z), vd "Waterloo"."""
    return any(_starts_upper(w) and any(c in _FOREIGN_LETTERS for c in w) for w in _letter_runs(question or ""))


HISTORY_CUES: tuple[str, ...] = (
    "lịch sử", "sử", "vua", "chúa", "hoàng đế", "triều", "triều đại", "nhà",
    "khởi nghĩa", "kháng chiến", "chiến tranh", "chiến dịch", "trận", "quân",
    "tướng", "hiệp định", "hòa ước", "cách mạng", "thế kỷ", "kinh đô", "đô",
    "xâm lược", "độc lập", "đại việt", "việt nam", "quốc hiệu", "sự kiện",
    "nhân vật", "lên ngôi", "dời đô", "bắc thuộc", "phong kiến", "đảng",
)

_YEAR = re.compile(r"(?<![0-9])[0-9]{3,4}(?![0-9])")


def has_history_cue(question: str | None) -> bool:
    """Câu có mùi lịch sử (để trả "tư liệu chưa có" thay vì "ngoài phạm vi")."""
    text = padded(question)
    if _YEAR.search(question or ""):
        return True
    return any(f" {cue} " in text for cue in HISTORY_CUES)


FOLLOW_UP_CUES: tuple[str, ...] = (
    "ông", "bà", "ông ấy", "bà ấy", "người này", "người đó", "nhân vật này",
    "sự kiện này", "sự kiện đó", "trận này", "trận đó", "triều đại này",
    "triều này", "nhà này", "nơi này", "nơi đó", "nó", "họ", "vị này", "ngài",
    "cuộc này", "khi đó", "lúc đó", "sau đó", "trước đó", "còn",
)


def is_follow_up(question: str | None) -> bool:
    """Câu hỏi nối tiếp lượt trước ("ông mất năm nào?") — mượn thực thể cũ."""
    text = padded(question)
    return any(f" {cue} " in text for cue in FOLLOW_UP_CUES)
