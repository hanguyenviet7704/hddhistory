"""Port 1-1 `generated-question/util/question-validator.ts`.

`parse_question_json(raw)` — đọc câu LLM trả về; `validate_question(draft,
path, snapshot)` — bộ kiểm tra luật (cùng luật đã dùng khi đo).

Ngữ nghĩa JS được chép lại (chỗ Python mặc định khác):
- regex: `\\d` của JS chỉ là ASCII → `[0-9]`; `\\s` của JS → `JS_S` (Python
  `\\s` thêm \\x1c–\\x1f, \\x85 và thiếu \\ufeff); `.` của JS không khớp
  \\n \\r \\u2028 \\u2029; `$` không cờ `m` chỉ là cuối chuỗi → `\\Z` (Python
  `$` khớp cả trước \\n cuối); cờ `i` không `u` → `js_ci` (Python IGNORECASE
  coi `ſ` = `s`); `.replace(regex không g)` chỉ thay lần đầu → `count=1`;
- `trim()` → `js_trim`; `normalize('NFC').toLowerCase()` → NFC + `lower()`;
- `String.length` = số code unit UTF-16 → `utf16_len`;
- `JSON.parse` → `js_json_parse` (số là float, từ chối NaN/Infinity);
  `String(o)` → `js_string`; `Number(x)` + `Number.isFinite` → `js_to_number`;
- `Set`/`Map` giữ thứ tự chèn; `.sort()` = so code unit UTF-16.
"""

from __future__ import annotations

import math
import re
import unicodedata
from dataclasses import dataclass, field
from typing import Any, Iterable, Mapping, Sequence

from ..jstext import (
    JS_S,
    js_ci,
    js_collapse_spaces,
    js_json_parse,
    js_string,
    js_to_number,
    js_trim,
    utf16_key,
    utf16_len,
)
from ..snapshot import Snapshot

# Mã vi phạm/cảnh báo của bộ kiểm tra luật (`QuestionViolation`).
V_JSON = "json"
V_OPTIONS = "options"
V_ANSWER_NOT_IN_OPTIONS = "answer_not_in_options"
V_YEAR_OUTSIDE_PATH = "year_outside_path"
V_ENTITY_OUTSIDE_PATH = "entity_outside_path"
V_ANSWER_UNVERIFIED = "answer_unverified"
V_META_OPTION = "meta_option"
ALL_CODES = (
    V_JSON,
    V_OPTIONS,
    V_ANSWER_NOT_IN_OPTIONS,
    V_YEAR_OUTSIDE_PATH,
    V_ENTITY_OUTSIDE_PATH,
    V_ANSWER_UNVERIFIED,
    V_META_OPTION,
)

# /(?<!\d)(\d{3,4})(?!\d)/g — \d của JS chỉ là 0-9.
_YEAR = re.compile(r"(?<![0-9])[0-9]{3,4}(?![0-9])")
# `.` của JS (không cờ s).
_DOT = "[^\n\r  ]"


def norm(s: str) -> str:
    return unicodedata.normalize("NFC", s).lower()


def years_in(s: str) -> dict[str, None]:
    """`new Set(s.match(YEAR) ?? [])` — dict làm Set có thứ tự."""
    return dict.fromkeys(_YEAR.findall(s))


# Phương án "độn" không kiểm tra kiến thức: "Cả hai sự kiện trên", "Không có
# sự kiện nào", "Không có ai", "Tất cả các đáp án trên", "Không phải các đáp
# án trên", "Một nhân vật khác…", "Tổ chức X". Chạy trên chữ đã chuẩn hoá
# (NFC, thường). Không dùng `\b` vì JS coi chữ có dấu là ngoài từ.
KINDS = (
    "sự kiện|nhân vật|tổ chức|địa danh|địa điểm|người|triều đại|triều|trận|"
    "hòa ước|hiệp ước|hiệp định|nước|quốc gia|phong trào|đảng|mặt trận|"
    "cuộc khởi nghĩa|khởi nghĩa|chiến dịch|thời kỳ"
)
KIND = f"(?:{KINDS})"
_S = f"[{JS_S}]"
END = rf"(?=\Z|[{JS_S}.,;:!?)])"
META_OPTION_PATTERNS: tuple[re.Pattern[str], ...] = (
    # "Cả hai sự kiện trên", "Cả ba phương án đều đúng", "Cả A và B đều sai"
    re.compile(rf"(?:^|{_S})cả{_S}+(?:hai|ba|bốn|[234]){END}{_DOT}*(?:trên|đều){END}"),
    re.compile(rf"(?:^|{_S})đều{_S}+(?:đúng|sai){END}"),
    # "Tất cả các đáp án trên", "Tất cả đều đúng"
    re.compile(
        rf"(?:^|{_S})tất cả{_S}+(?:(?:các|những){_S}+)?"
        rf"(?:(?:phương án|đáp án|ý|câu|{KINDS}){_S}*)?(?:trên|đều|đã nêu){END}"
    ),
    # "Không có sự kiện nào", "Không có ai", "Không phải các đáp án trên", "Không có đáp án đúng"
    re.compile(
        rf"(?:^|{_S})(?:không|chẳng){_S}+(?:có|phải){_S}+(?:(?:các|những){_S}+)?"
        rf"(?:ai|phương án|đáp án|ý|câu|{KINDS}){END}"
    ),
    # "Một nhân vật khác", "do một tổ chức khác lãnh đạo"
    re.compile(rf"(?:^|{_S})một{_S}+{KIND}{_S}+khác{END}"),
    # Tên giữ chỗ: "Tổ chức X", "Hòa ước Y", "Sự kiện Z"
    re.compile(rf"^{KIND}{_S}+[xyz]\Z"),
)


def is_meta_option(option: str) -> bool:
    text = js_collapse_spaces(js_trim(norm(option)))
    return any(p.search(text) for p in META_OPTION_PATTERNS)


_LETTER = re.compile(rf"^[A-D][.)]{_S}+")


def strip_letter(s: str) -> str:
    """Bỏ nhãn "A. ", "B) " mô hình hay tự thêm: app tự xáo và tự gắn nhãn phương
    án, giữ lại thì người học thấy "A. C. Cao Thắng". Chỉ bỏ khi là đúng một
    chữ A–D đứng đầu kèm dấu chấm/ngoặc và khoảng trắng."""
    return _LETTER.sub("", js_trim(s), count=1)


_FENCE_OPEN = re.compile(rf"^```(?:{js_ci('json')})?{_S}*")
_FENCE_CLOSE = re.compile(r"```\Z")


@dataclass(frozen=True)
class QuestionDraft:
    """`IQuestionDraft`: câu hỏi LLM trả về, sau khi parse."""

    question: str
    options: tuple[str, ...]
    answer: str
    explanation: str
    used_facts: tuple[float, ...] = field(default=())

    def to_json(self) -> dict[str, Any]:
        from ..jstext import js_json_value

        return {
            "question": self.question,
            "options": list(self.options),
            "answer": self.answer,
            "explanation": self.explanation,
            "usedFacts": [js_json_value(x) for x in self.used_facts],
        }


def parse_question_json(raw: str) -> QuestionDraft | None:
    """Parse câu trả lời của LLM; bỏ rào ```json nếu có. Sai định dạng → None."""
    text = js_trim(_FENCE_CLOSE.sub("", _FENCE_OPEN.sub("", js_trim(raw), count=1), count=1))
    try:
        data = js_json_parse(text)
    except (ValueError, RecursionError):
        return None
    # `!data || typeof data !== 'object'`; mảng không có `.question` nên cũng null.
    if not isinstance(data, dict) or not isinstance(data.get("question"), str):
        return None

    used = data.get("used_facts")
    if used is None:  # `??`: chỉ null/undefined mới rơi sang vế sau
        used = data.get("usedFacts")
    if used is None:
        used = []
    options = data.get("options")
    answer = data.get("answer")
    explanation = data.get("explanation")
    nums = [js_to_number(x) for x in used] if isinstance(used, list) else []
    return QuestionDraft(
        question=js_trim(data["question"]),
        options=tuple(strip_letter(js_string(o)) for o in options) if isinstance(options, list) else (),
        answer=strip_letter(answer) if isinstance(answer, str) else "",
        explanation=js_trim(explanation) if isinstance(explanation, str) else "",
        used_facts=tuple(x for x in nums if math.isfinite(x)),
    )


@dataclass(frozen=True)
class QuestionValidation:
    """`IQuestionValidation`."""

    passed: bool
    violations: tuple[str, ...]
    warnings: tuple[str, ...]

    def to_json(self) -> dict[str, Any]:
        return {"passed": self.passed, "violations": list(self.violations), "warnings": list(self.warnings)}


def surfaces(snapshot: Snapshot) -> dict[str, list[str]]:
    """Tên + bí danh (≥ 4 ký tự UTF-16, đã chuẩn hoá) của mọi thực thể trong đồ thị."""
    return {
        e.id: [norm(s) for s in (e.name, *e.aliases) if utf16_len(s) >= 4]
        for e in snapshot.entities.values()
    }


def mentioned_in(text: str, all_: Mapping[str, list[str]]) -> dict[str, None]:
    return {id_: None for id_, lst in all_.items() if any(s in text for s in lst)}


def validate_question(
    draft: QuestionDraft | None,
    facts: Sequence[str],
    entity_ids: Sequence[str],
    snapshot: Snapshot,
) -> QuestionValidation:
    """Bộ kiểm tra luật:
    - định dạng: có câu hỏi, đúng 4 phương án khác nhau, đáp án ∈ phương án;
    - mọi năm (3–4 chữ số) trong câu hỏi/đáp án/giải thích phải có trong dữ kiện;
    - mọi thực thể của đồ thị được nhắc tới phải nằm trên đường đi.
    Cảnh báo (không chặn): phương án "độn"; đáp án không kiểm chứng được bằng
    một cạnh của đồ thị.
    """
    if draft is None or not draft.question:
        return QuestionValidation(False, (V_JSON,), ())

    violations: list[str] = []
    warnings: list[str] = []
    options = [js_trim(o) for o in draft.options]
    if len(options) != 4 or len(set(options)) != 4 or any(not o for o in options):
        violations.append(V_OPTIONS)
    if js_trim(draft.answer) not in options:
        violations.append(V_ANSWER_NOT_IN_OPTIONS)

    qa = norm(f"{draft.question} {draft.answer} {draft.explanation}")
    allowed_years = years_in(" ".join(facts))
    bad_years = sorted((y for y in years_in(qa) if y not in allowed_years), key=utf16_key)
    if bad_years:
        violations.append(f"{V_YEAR_OUTSIDE_PATH}:{','.join(bad_years)}")

    all_ = surfaces(snapshot)
    on_path = set(entity_ids)
    path_strings = [s for id_ in entity_ids for s in all_.get(id_, [])]
    bad_entities = sorted(
        (
            id_
            for id_ in mentioned_in(qa, all_)
            if id_ not in on_path
            # "Pháp" khớp trong "Thực dân Pháp" của đường đi thì không tính là ngoài.
            and not any(any(s in p for p in path_strings) for s in all_.get(id_, []))
        ),
        key=utf16_key,
    )
    if bad_entities:
        violations.append(f"{V_ENTITY_OUTSIDE_PATH}:{','.join(bad_entities)}")

    if any(is_meta_option(o) for o in options):
        warnings.append(V_META_OPTION)
    if not _answer_supported(draft, entity_ids, snapshot, all_):
        warnings.append(V_ANSWER_UNVERIFIED)

    return QuestionValidation(not violations, tuple(violations), tuple(warnings))


def _answer_supported(
    draft: QuestionDraft,
    entity_ids: Iterable[str],
    snapshot: Snapshot,
    all_: Mapping[str, list[str]],
) -> bool:
    """Đáp án gọi tên thực thể nối bằng một cạnh tới thực thể trong câu hỏi,
    hoặc là năm của thực thể trong câu/đường đi."""
    answer_entities = mentioned_in(norm(draft.answer), all_)
    question_entities = mentioned_in(norm(draft.question), all_)

    for a in answer_entities:
        linked = [r.tail for r in snapshot.outgoing.get(a, ())] + [
            r.head for r in snapshot.incoming.get(a, ())
        ]
        if any(id_ != a and id_ in question_entities for id_ in linked):
            return True

    answer_years = years_in(draft.answer)
    if not answer_years:
        return False
    for id_ in dict.fromkeys([*question_entities, *entity_ids]):
        e = snapshot.entities.get(id_)
        date = (e.date if e is not None else None) or ""
        if any(y in answer_years for y in years_in(date)):
            return True
    return False
