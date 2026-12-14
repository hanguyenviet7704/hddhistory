"""Port 1-1 `coach/answer/question-rules.ts`: loại câu hỏi bằng luật cụm từ.

Câu hỏi được tách từ (chữ thường, giữ dấu) rồi dò từng cụm theo ranh giới từ
(" ai " khớp "Ai là vua…" nhưng không khớp "hai").
"""

from __future__ import annotations

import re
from enum import Enum

from ..retrieval.entity_linker import tokenize


class QuestionIntent(str, Enum):
    WHO = "who"
    WHEN = "when"
    WHERE = "where"
    FIRST = "first"
    LAST = "last"
    WHAT = "what"
    HOW = "how"
    RESULT = "result"
    RELATION = "relation"
    YES_NO = "yes_no"
    COUNT = "count"
    WHICH_ORG = "which_org"


# BƯỚC 2 của nhận diện: Ý ĐỊNH câu hỏi (ai / khi nào / ở đâu / vì sao...).
# Mỗi ý định là một nhóm cụm từ khoá; câu hỏi chứa cụm nào thì mang ý định đó.
# Một câu có thể mang nhiều ý định ("Ai chỉ huy và năm nào?" -> WHO + WHEN).
# Đây là luật cụm từ, không phải mô hình học máy: dễ đọc, dễ sửa, kết quả luôn như nhau.
INTENT_CUES: tuple[tuple[QuestionIntent, tuple[str, ...]], ...] = (
    (QuestionIntent.YES_NO, ("đúng không", "phải không", "có phải", "đúng chứ", "có đúng", "đúng hay sai", "chăng")),
    (QuestionIntent.FIRST, ("đầu tiên", "thứ nhất", "khai sáng")),
    (QuestionIntent.LAST, ("cuối cùng", "sau cùng")),
    (QuestionIntent.WHO, ("ai", "người nào", "vị nào", "tướng nào", "vua nào")),
    (QuestionIntent.WHICH_ORG, ("triều đại nào", "triều nào", "nhà nào", "nước nào")),
    (
        QuestionIntent.WHEN,
        (
            "năm nào", "khi nào", "bao giờ", "ngày nào", "tháng nào", "lúc nào", "thời gian nào",
            "thời điểm nào", "năm bao nhiêu", "thế kỷ nào", "vào năm",
        ),
    ),
    (QuestionIntent.WHERE, ("ở đâu", "tại đâu", "nơi nào", "chỗ nào", "vùng nào", "đâu")),
    (QuestionIntent.RESULT, ("kết quả", "kết thúc", "ý nghĩa", "dẫn đến", "hệ quả", "chấm dứt")),
    (QuestionIntent.HOW, ("thế nào", "ra sao", "diễn ra", "diễn biến")),
    (QuestionIntent.RELATION, ("quan hệ", "liên quan", "mối liên hệ", "với nhau", "giữa")),
    (QuestionIntent.COUNT, ("mấy", "bao nhiêu")),
    (QuestionIntent.WHAT, ("là gì", "gì", "là ai", "nói về", "giới thiệu", "kể về")),
)

# Động từ trong câu hỏi -> LOẠI QUAN HỆ cần tìm trong đồ thị.
# Ví dụ "Ai đánh thắng quân Mông?" có "đánh thắng" -> tìm quan hệ `defeated`.
# Tên loại quan hệ lấy từ 39 loại của đồ thị.
VERB_CUES: tuple[tuple[tuple[str, ...], tuple[str, ...]], ...] = (
    (("chỉ huy", "lãnh đạo", "cầm quân", "thống lĩnh"), ("led",)),
    (("đánh thắng", "đánh bại", "đại phá", "đánh tan", "chiến thắng", "thắng"), ("defeated",)),
    (("chống lại", "chống", "kháng chiến"), ("opposed",)),
    (("viết", "soạn", "sáng tác", "tác giả"), ("authored",)),
    (("thành lập", "sáng lập", "lập ra", "lập nhà", "lập nước", "dựng nước"), ("founded",)),
    (("dời đô",), ("moved_capital_to", "capital_at")),
    (("đóng đô", "kinh đô", "kinh thành", "thủ đô"), ("capital_at",)),
    (("kết thúc", "chấm dứt"), ("ended", "resulted_in")),
    (("kết quả", "dẫn đến", "hệ quả"), ("resulted_in", "led_to")),
    (("xây", "xây dựng", "đắp"), ("built",)),
    (("ban hành",), ("enacted",)),
    (("kế vị", "nối ngôi", "kế tục"), ("succeeded",)),
    (("con của", "con trai", "con gái", "cha", "mẹ"), ("child_of",)),
    (("vợ", "chồng", "kết hôn"), ("married",)),
    (("quê",), ("native_of",)),
    (("tham gia",), ("participated_in",)),
    (("thôn tính", "chinh phục", "đánh chiếm"), ("conquered",)),
    (("tuyên bố", "quốc hiệu"), ("declared",)),
    (("khởi xướng",), ("initiated",)),
    (("thờ",), ("worships",)),
)


def padded(question: str | None) -> str:
    """Câu hỏi dạng " tok tok tok " để dò cụm theo ranh giới từ."""
    return f" {' '.join(tokenize(question))} "


def _has_cue(text: str, cue: str) -> bool:
    return f" {cue} " in text


# Trả về danh sách ý định của câu hỏi, theo thứ tự trong INTENT_CUES.
def detect_intents(question: str) -> list[QuestionIntent]:
    text = padded(question)
    return [intent for intent, cues in INTENT_CUES if any(_has_cue(text, c) for c in cues)]


# Trả về các loại quan hệ ứng với động từ xuất hiện trong câu hỏi.
def verb_relation_types(question: str) -> list[str]:
    text = padded(question)
    out: list[str] = []
    for cues, types in VERB_CUES:
        if not any(_has_cue(text, c) for c in cues):
            continue
        for type_ in types:
            if type_ not in out:
                out.append(type_)
    return out


def without_cues(question: str) -> str:
    """Câu hỏi đã bỏ mọi cụm hỏi — chỉ còn phần nội dung.

    `text.split(' cue ').join('  ')` của JS = `str.replace` (mọi lần, không chồng lấn, trái → phải).
    Kết quả chỉ có ' ' là khoảng trắng nên `.trim()` = `.strip(' ')`.
    """
    text = padded(question)
    for _, cues in INTENT_CUES:
        for cue in cues:
            text = text.replace(f" {cue} ", "  ")
    return text.strip(" ")


STOPWORDS = frozenset(
    (
        "ai là gì nào năm khi bao giờ đâu ở tại của và với có không phải đúng "
        "thế như ra sao the do bởi được bị đã cho trong vào lần mấy nhiêu những "
        "các một này đó ấy về từ đến hay hoặc thì mà người vị nhau giữa chứ nhé "
        "ngày tháng thời gian điểm lúc kỳ gì"
    ).split(" ")
)


# Từ mang nghĩa của câu hỏi sau khi bỏ từ hư (STOPWORDS): dùng để chấm điểm
# xem nhận định/quan hệ nào "khớp" nội dung câu hỏi.
def content_tokens(text: str) -> list[str]:
    """Từ mang nghĩa của câu hỏi (bỏ từ hư), dạng tách từ có dấu."""
    return [t for t in tokenize(text) if t not in STOPWORDS]


_YEARS = re.compile(r"(?<![0-9])[0-9]{3,4}(?![0-9])")


def years_in(text: str | None) -> list[str]:
    """Năm (3–4 chữ số ASCII) nhắc trong câu, không trùng, theo thứ tự."""
    return list(dict.fromkeys(_YEARS.findall(text or "")))
