"""Các phép trên chuỗi chép đúng ngữ nghĩa JavaScript.

Bản TypeScript của hddhistory-api là chuẩn đối chiếu; Python có vài chỗ khác
JS đủ để lệch kết quả trên dữ liệu thật, nên gom về đây:

- `str.strip()` coi \\x1c–\\x1f là khoảng trắng, `String.prototype.trim` thì không;
- `String.prototype.toLowerCase` không đổi "İ" thành "i̇" theo cùng cách
  (Python `lower()` cũng ra "i̇", trùng — giữ một chỗ để sau này khỏi tìm).
"""

from __future__ import annotations

import re
import unicodedata

# WhiteSpace + LineTerminator của ECMAScript (đúng tập `trim()` cắt).
JS_WHITESPACE = (
    "\u0009\u000a\u000b\u000c\u000d   "
    "           "
    "    　﻿"
)
_JS_WS_RUN = re.compile(f"[{re.escape(JS_WHITESPACE)}]+")
_COMBINING = re.compile("[̀-ͯ]")


def js_trim(value: str) -> str:
    return value.strip(JS_WHITESPACE)


def js_collapse_spaces(value: str) -> str:
    """`.replace(/\\s+/g, ' ')` của JS (`\\s` của JS = đúng tập `trim()`)."""
    return _JS_WS_RUN.sub(" ", value)


def normalize_vietnamese(value: str) -> str:
    """Port 1-1 `normalizeVietnamese` (knowledge-graph/util/normalize-vietnamese.util.ts).

    Bỏ dấu, hạ chữ thường, gom khoảng trắng. đ/Đ thay riêng vì NFD không tách chúng.
    """
    out = value.replace("đ", "d").replace("Đ", "D")
    out = unicodedata.normalize("NFD", out)
    out = _COMBINING.sub("", out)
    return js_collapse_spaces(js_trim(out.lower()))


# --- thêm cho Coach (kg_service.coach) ----------------------------------------

# Nội dung lớp ký tự `\s` của JS, để ghép vào lớp khác: `[{JS_S}.;]`.
JS_S = re.escape(JS_WHITESPACE)
# `\s` của JS dạng một lớp hoàn chỉnh.
JS_S_CLASS = f"[{JS_S}]"

_CANON_GROUPS: dict[str, list[str]] | None = None


def _js_canonicalize(ch: str) -> str:
    """`Canonicalize` của RegExp JS khi có cờ `i` mà KHÔNG có cờ `u` (ES2023 §22.2.2.7.3).

    Chữ hoa một ký tự; nếu chữ hoa dài hơn một ký tự, hoặc ký tự ngoài ASCII
    mà chữ hoa lại là ASCII (ı → I, ſ → S), giữ nguyên.
    """
    upper = ch.upper()
    if len(upper) != 1:
        return ch
    if ord(ch) >= 128 and ord(upper) < 128:
        return ch
    return upper


def _canon_groups() -> dict[str, list[str]]:
    global _CANON_GROUPS
    if _CANON_GROUPS is None:
        groups: dict[str, list[str]] = {}
        for cp in range(0x10000):  # chế độ không `u` so từng code unit UTF-16
            if 0xD800 <= cp <= 0xDFFF:
                continue
            ch = chr(cp)
            groups.setdefault(_js_canonicalize(ch), []).append(ch)
        _CANON_GROUPS = groups
    return _CANON_GROUPS


def js_ci(literal: str) -> str:
    """Mẫu regex Python khớp `literal` như JS khớp nó dưới cờ `i` (không `u`).

    Không dùng `re.IGNORECASE` của Python: nó thêm các cặp JS không có
    (`i` ↔ `ı`/`İ`, `s` ↔ `ſ`, `k` ↔ dấu Kelvin…). Mỗi ký tự thành một lớp
    gồm đúng các ký tự JS coi là bằng nó.
    """
    out = []
    for ch in literal:
        group = _canon_groups().get(_js_canonicalize(ch), [ch]) if ord(ch) <= 0xFFFF else [ch]
        if len(group) == 1:
            out.append(re.escape(ch))
        else:
            out.append("[" + "".join(re.escape(c) for c in group) + "]")
    return "".join(out)


def js_capitalize(text: str) -> str:
    """`text.charAt(0).toLocaleUpperCase('vi') + text.slice(1)`.

    `charAt(0)` là một code unit UTF-16: ký tự ngoài BMP chỉ lấy được nửa
    cặp thay thế, viết hoa nửa đó là chính nó — nên chuỗi giữ nguyên.
    (ICU không có quy tắc riêng cho 'vi'; `str.upper()` trùng.)
    """
    if not text:
        return text
    if ord(text[0]) > 0xFFFF:
        return text
    return text[0].upper() + text[1:]


_LNM_CACHE: dict[str, bool] = {}


def is_lnm(ch: str) -> bool:
    """Ký tự thuộc `\\p{L}`, `\\p{N}` hoặc `\\p{M}` (regex JS cờ `u`)."""
    hit = _LNM_CACHE.get(ch)
    if hit is None:
        hit = unicodedata.category(ch)[0] in "LNM"
        _LNM_CACHE[ch] = hit
    return hit


def is_letter(ch: str) -> bool:
    """Ký tự thuộc `\\p{L}`."""
    return unicodedata.category(ch)[0] == "L"


# --- thêm cho sinh câu hỏi (kg_service.questions) ----------------------------


def utf16_key(value: str) -> bytes:
    """Khoá sắp xếp trùng `Array.prototype.sort()` mặc định của JS.

    JS so chuỗi theo từng code unit UTF-16; Python so theo code point — lệch
    khi có ký tự ngoài BMP (U+10000+ đứng SAU U+E000–U+FFFF bên JS). So byte
    UTF-16 big-endian đúng bằng so code unit.
    """
    return value.encode("utf-16-be", "surrogatepass")


def utf16_len(value: str) -> int:
    """`String.prototype.length`: số code unit UTF-16, không phải số code point."""
    return len(value.encode("utf-16-le", "surrogatepass")) // 2


def js_number_to_string(x: float) -> str:
    """`Number.prototype.toString()` (ECMAScript Number::toString, cơ số 10).

    `repr` của Python cũng cho dãy chữ số ngắn nhất mà đọc lại ra đúng số đó,
    chỉ khác cách trình bày (mũ, `.0`); ở đây trình bày lại theo luật JS.
    """
    import math
    from decimal import Decimal

    if math.isnan(x):
        return "NaN"
    if x == 0:
        return "0"  # cả -0
    if math.isinf(x):
        return "Infinity" if x > 0 else "-Infinity"
    if x < 0:
        return "-" + js_number_to_string(-x)
    _, digits_t, exp = Decimal(repr(float(x))).as_tuple()
    digits = "".join(map(str, digits_t)).rstrip("0")
    exp += len(digits_t) - len(digits)
    k = len(digits)
    n = exp + k  # vị trí dấu thập phân
    if k <= n <= 21:
        return digits + "0" * (n - k)
    if 0 < n <= 21:
        return digits[:n] + "." + digits[n:]
    if -6 < n <= 0:
        return "0." + "0" * (-n) + digits
    e = n - 1
    sign = "+" if e >= 0 else "-"
    mantissa = digits if k == 1 else digits[0] + "." + digits[1:]
    return f"{mantissa}e{sign}{abs(e)}"


def js_string(value: object) -> str:
    """`String(v)` cho giá trị đọc từ JSON (`js_json_parse`: số là float)."""
    if value is None:
        return "null"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, str):
        return value
    if isinstance(value, (int, float)):
        return js_number_to_string(float(value))
    if isinstance(value, list):
        # Array.prototype.join: null/undefined thành chuỗi rỗng.
        return ",".join("" if v is None else js_string(v) for v in value)
    return "[object Object]"


_JS_DECIMAL = re.compile(
    r"[+-]?(?:Infinity|[0-9]+(?:\.[0-9]*)?(?:[eE][+-]?[0-9]+)?|\.[0-9]+(?:[eE][+-]?[0-9]+)?)"
)
_JS_RADIX = re.compile(r"0(?:([xX])[0-9a-fA-F]+|([oO])[0-7]+|([bB])[01]+)")


def js_string_to_number(value: str) -> float:
    """`Number(chuỗi)` (StringToNumber). Khác `float()` của Python: không nhận
    `inf`/`nan`/`1_000`, nhận `0x..`/`0o..`/`0b..`, chuỗi trắng = 0, sai = NaN."""
    text = js_trim(value)
    if not text:
        return 0.0
    if _JS_DECIMAL.fullmatch(text):
        if text.lstrip("+-") == "Infinity":
            return float("-inf") if text[0] == "-" else float("inf")
        return float(text)
    m = _JS_RADIX.fullmatch(text)
    if m:
        base = 16 if m.group(1) else 8 if m.group(2) else 2
        try:
            return float(int(text[2:], base))
        except OverflowError:
            return float("inf")
    return float("nan")


def js_to_number(value: object) -> float:
    """`Number(v)` cho giá trị đọc từ JSON."""
    if value is None:
        return 0.0
    if value is True:
        return 1.0
    if value is False:
        return 0.0
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        return js_string_to_number(value)
    if isinstance(value, list):
        return js_string_to_number(js_string(value))  # ToPrimitive(mảng) = join(',')
    return float("nan")


def _reject_constant(name: str) -> None:
    raise ValueError(f"JSON.parse không nhận {name}")


def js_json_parse(text: str) -> object:
    """`JSON.parse(text)`: mọi số đọc thành float (Number của JS), từ chối
    `NaN`/`Infinity` (Python mặc định nhận). Khoá trùng giữ giá trị cuối ở vị
    trí đầu — trùng JS. Lỗi cú pháp → `ValueError`.
    """
    import json

    return json.loads(text, parse_int=float, parse_constant=_reject_constant)


def js_json_value(value: object) -> object:
    """Giá trị Python → đúng số `JSON.stringify` sẽ in: float nguyên (< 1e21)
    thành int (`5` chứ không `5.0`, `-0` thành `0`)."""
    if isinstance(value, float) and value.is_integer() and abs(value) < 1e21:
        return int(value)
    if isinstance(value, list):
        return [js_json_value(v) for v in value]
    if isinstance(value, dict):
        return {k: js_json_value(v) for k, v in value.items()}
    return value
