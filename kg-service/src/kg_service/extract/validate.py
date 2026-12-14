"""Kiểm tra bằng mã (không LLM): mọi điều LLM đề xuất phải có trong đoạn văn."""

from __future__ import annotations

import re
import unicodedata

from ..coach.retrieval.entity_linker import tokenize, tone_key
from ..coach.retrieval.kg_graph import strip_parenthetical
from ..jstext import js_trim
from ..labels import KG_ENTITY_TYPE_LABELS, KG_RELATION_LABELS

MAX_NAME = 200
_YEAR = re.compile(r"(?<![0-9])[0-9]{3,4}(?![0-9])")


# Đại từ không phải tên riêng: câu chứa "Ông còn soạn…" qua được kiểm tra "tên nằm trong câu trích",
# nên phải chặn riêng.
PRONOUNS = frozenset({
    "ông", "bà", "nó", "họ", "ngài", "hắn", "anh", "chị", "y", "ta", "tôi", "chúng", "chúng ta", "chúng tôi",
    "ông ấy", "bà ấy", "ông ta", "bà ta", "anh ấy", "chị ấy", "vị này", "người này", "ông này", "bà này",
})


def norm_text(text: str) -> str:
    return " ".join(unicodedata.normalize("NFC", text or "").lower().split())


def quote_in(quote: str | None, passage: str) -> bool:
    q = norm_text(quote or "")
    return len(q) >= 8 and q in norm_text(passage)


def _keys(text: str) -> list[str]:
    return [tone_key(t) for t in tokenize(strip_parenthetical(text))]


def mentioned(names: list[str], text: str) -> bool:
    """Có tên nào trong `names` xuất hiện như một cụm từ nguyên vẹn trong `text` không."""
    hay = _keys(text)
    for name in names:
        needle = _keys(name)
        n = len(needle)
        if n and any(hay[i : i + n] == needle for i in range(len(hay) - n + 1)):
            return True
    return False


def years_in(text: str | None) -> set[str]:
    return set(_YEAR.findall(text or ""))


def check_entity(item: dict, passage: str) -> list[str]:
    problems: list[str] = []
    name = js_trim(str(item.get("name") or ""))
    if not name:
        return ["thiếu tên"]
    if len(name) > MAX_NAME:
        problems.append("tên quá dài")
    if norm_text(name) in PRONOUNS:
        problems.append("tên là đại từ, không phải tên riêng")
    if item.get("type") not in KG_ENTITY_TYPE_LABELS:
        problems.append(f"loại thực thể không hợp lệ: {item.get('type')}")
    quote = item.get("quote")
    if not quote_in(quote, passage):
        problems.append("câu trích không có nguyên văn trong đoạn")
    elif not mentioned([name, *item.get("aliases", [])], quote):
        problems.append("tên thực thể không nằm trong câu trích")
    stray = (years_in(item.get("description")) | years_in(item.get("date"))) - years_in(passage)
    if stray:
        problems.append("năm không có trong đoạn: " + ", ".join(sorted(stray)))
    return problems


def check_relation(item: dict, passage: str, head_names: list[str], tail_names: list[str]) -> list[str]:
    problems: list[str] = []
    if item.get("relation") not in KG_RELATION_LABELS:
        problems.append(f"loại quan hệ không có trong đồ thị: {item.get('relation')}")
    quote = item.get("quote")
    if not quote_in(quote, passage):
        return [*problems, "câu trích không có nguyên văn trong đoạn"]
    if not mentioned(head_names, quote):
        problems.append("đầu quan hệ không nằm trong câu trích (có thể là đại từ)")
    if not mentioned(tail_names, quote):
        problems.append("đuôi quan hệ không nằm trong câu trích (có thể là đại từ)")
    return problems
