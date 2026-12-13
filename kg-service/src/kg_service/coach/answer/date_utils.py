"""Port 1-1 `coach/answer/date-utils.ts`: đọc mốc năm từ chữ ngày tháng của đồ thị.

Giả JS: `\\d` = `[0-9]`, `\\s` = `JS_S`, `\\b` ASCII (`re.ASCII`), cờ `i` qua
`js_ci`, `$` = `\\Z` / `fullmatch`.
"""

from __future__ import annotations

import re

from ...jstext import JS_S_CLASS, js_ci, js_trim

_YEAR_RE = re.compile(f"(?<![0-9])([0-9]{{1,4}})({JS_S_CLASS}*{js_ci('TCN')})?(?![0-9])")
_DAY_MONTH_PREFIX = re.compile(r"\b[0-9]{1,2}/([0-9]{1,2}/)?(?=[0-9]{3,4})", re.ASCII)
_REIGN = re.compile(
    f"({js_ci('trị vì')}|{js_ci('lên ngôi')}[^0-9]*|{js_ci('xưng vương')}[^0-9]*){JS_S_CLASS}*([0-9]{{1,4}})"
)
_RANGE = re.compile(f"([0-9]{{1,4}}){JS_S_CLASS}*[–-]{JS_S_CLASS}*([0-9]{{1,4}})")
_YEAR_ONLY = re.compile(f"[0-9]{{1,4}}({JS_S_CLASS}*{js_ci('TCN')})?")
_DMY_SLASH = re.compile(r"(?<![0-9])([0-9]{1,2})/([0-9]{1,2})/([0-9]{3,4})(?![0-9])")
_DMY_WORDS = re.compile(
    f"{js_ci('ngày')}{JS_S_CLASS}+([0-9]{{1,2}}){JS_S_CLASS}+{js_ci('tháng')}{JS_S_CLASS}+([0-9]{{1,2}})"
    f"{JS_S_CLASS}+{js_ci('năm')}{JS_S_CLASS}+([0-9]{{3,4}})"
)
_MONTH_YEAR = re.compile(r"(?<![0-9])([0-9]{1,2})/([0-9]{3,4})(?![0-9])")


def first_year(text: str | None) -> int | None:
    """Năm đầu tiên xuất hiện; không có thì None. Bỏ ngày/tháng "30/4/1975" → 1975. TCN → âm."""
    if not text:
        return None
    cleaned = _DAY_MONTH_PREFIX.sub("", text)
    match = _YEAR_RE.search(cleaned)
    if not match:
        return None
    value = int(match.group(1))
    return -value if match.group(2) else value


def reign_start(date: str | None) -> int | None:
    """Năm bắt đầu trị vì: số sau "trị vì" / "lên ngôi" / "xưng vương"."""
    if not date:
        return None
    match = _REIGN.search(date)
    return int(match.group(2)) if match else None


def when_phrase(date: str) -> str:
    """"1225–1400" → "từ năm 1225 đến năm 1400"; "542" → "năm 542"; còn lại giữ nguyên."""
    text = js_trim(date)
    range_ = _RANGE.fullmatch(text)
    if range_:
        return f"từ năm {range_.group(1)} đến năm {range_.group(2)}"
    if _YEAR_ONLY.fullmatch(text):
        return f"năm {text}"
    return text


def day_month_year(text: str) -> str | None:
    """"ngày 30 tháng 4 năm 1975", "30/4/1975" → "30/4/1975"; chỉ có năm → None."""
    slash = _DMY_SLASH.search(text)
    if slash:
        return f"{int(slash.group(1))}/{int(slash.group(2))}/{slash.group(3)}"
    words = _DMY_WORDS.search(text)
    return f"{int(words.group(1))}/{int(words.group(2))}/{words.group(3)}" if words else None


def date_key(text: str | None) -> int | None:
    """năm*10000 + tháng*100 + ngày (thiếu thì 0); không có năm → None."""
    if not text:
        return None
    full = _DMY_SLASH.search(text)
    if full:
        return int(full.group(3)) * 10000 + int(full.group(2)) * 100 + int(full.group(1))
    month_year = _MONTH_YEAR.search(text)
    if month_year:
        return int(month_year.group(2)) * 10000 + int(month_year.group(1)) * 100
    year = first_year(text)
    return None if year is None else year * 10000
