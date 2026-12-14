"""Port 1-1 `coach/retrieval/entity-linker.ts`: nhận diện thực thể đồ thị trong chữ.

Luật (xem bản TS cho phần giải thích đầy đủ):
- dạng bề mặt = tên đầy đủ, tên bỏ `( … )`, từng bí danh; mọi thứ không phải
  chữ/số/dấu (`\\p{L}\\p{N}\\p{M}`) coi như khoảng trắng;
- dạng ≥ 2 từ khớp khi gõ đúng dấu HOẶC hoàn toàn không dấu; dạng 1 từ chỉ
  khớp khi đúng dấu; dấu thanh dời về cuối âm tiết trước khi so;
- khớp theo ranh giới từ, dài nhất thắng, không chồng lấn, theo vị trí.

Chỗ phải giả JS: `tokenize` dùng lớp thuộc tính Unicode (`re` của Python
không có `\\p{…}`, thay bằng `unicodedata.category`); `Set<SurfaceForm>` của TS
so theo danh tính đối tượng — `SurfaceForm` ở đây là lớp thường (hash theo
danh tính), không phải dataclass.
"""

from __future__ import annotations

import re
import unicodedata
import weakref
from dataclasses import dataclass

from ...jstext import is_lnm, normalize_vietnamese
from ...snapshot import Snapshot
from .kg_graph import strip_parenthetical

DENYLISTED_SURFACE_FORMS: tuple[str, ...] = ("đổi mới",)

ACCENTED_ONLY_SURFACE_FORMS: tuple[str, ...] = (
    "to nhu",
    "de tham",
    "dang trong",
    "dang ngoai",
    "trieu dinh",
    "thuoc minh",
    "chong my",
    "chua tien",
    "dong da",
    "chiem thanh",
    "nha minh",
    "gia dinh",
    "my chau",
    "dong do",
    "dong quan",
)

NON_ENTITY_PHRASES: tuple[str, ...] = (
    "việt nam",
    "thành phố hồ chí minh",
    "tp hồ chí minh",
)


@dataclass(frozen=True)
class EntityMention:
    entity_id: str
    start: int  # chỉ số token đầu, tính cả
    end: int  # chỉ số token cuối, không tính
    text: str


@dataclass(frozen=True)
class EntityLinkResult:
    entity_ids: list[str]
    mentions: list[EntityMention]


# Dấu thanh (huyền, sắc, ngã, hỏi, nặng) ở dạng tổ hợp NFD — đúng 5 ký tự của TS.
_TONE_MARKS = re.compile("[̣̀́̃̉]")


# BƯỚC 1 của nhận diện: tách câu thành từ. Chữ thường, bỏ dấu câu.
# Ví dụ "Ai lãnh đạo trận Cầu Giấy năm 1873?" -> ["ai","lãnh","đạo","trận","cầu","giấy","năm","1873"].
def tokenize(text: str | None) -> list[str]:
    """Chữ thường NFC, mọi thứ không phải chữ/số/dấu thành khoảng trắng, tách từ.

    JS: `.normalize('NFC').toLowerCase().replace(/[^\\p{L}\\p{N}\\p{M}]+/gu, ' ')
    .trim().split(' ').filter(Boolean)` — sau bước thay, chuỗi chỉ còn ' ' là
    khoảng trắng, nên thay từng ký tự rồi tách theo ' ' cho cùng kết quả.
    """
    lowered = unicodedata.normalize("NFC", text or "").lower()
    spaced = "".join(ch if is_lnm(ch) else " " for ch in lowered)
    return [t for t in spaced.split(" ") if t]


# Hai cách so khớp một từ: có dấu (tone_key) và bỏ hết dấu (plain_key).
# Tone_key chuẩn hoá vị trí dấu thanh để "hòa"/"hoà" coi như một.
def tone_key(token: str) -> str:
    """Khoá so có dấu của một từ: dấu thanh dời về cuối, dấu mũ/móc/trăng giữ nguyên."""
    decomposed = unicodedata.normalize("NFD", token)
    # `Array.prototype.sort` mặc định so theo code unit UTF-16; 5 dấu đều thuộc BMP.
    tones = "".join(sorted(_TONE_MARKS.findall(decomposed)))
    return _TONE_MARKS.sub("", decomposed) + tones


def plain_key(token: str) -> str:
    return normalize_vietnamese(token)


class SurfaceForm:
    """Một dạng bề mặt. Hash/eq theo danh tính, như đối tượng trong `Set` của JS."""

    __slots__ = ("entity_ids", "accented", "plain", "allow_plain", "blocker", "__weakref__")

    def __init__(self, entity_ids: list[str], accented: list[str], plain: list[str], allow_plain: bool, blocker: bool):
        self.entity_ids = entity_ids
        self.accented = accented
        self.plain = plain
        self.allow_plain = allow_plain
        self.blocker = blocker


class _LinkerIndex:
    __slots__ = ("by_accented", "by_plain", "mentions_cache")

    def __init__(self) -> None:
        self.by_accented: dict[str, list[SurfaceForm]] = {}
        self.by_plain: dict[str, list[SurfaceForm]] = {}
        # Hàm thuần theo (bản chụp, chữ): nhớ kết quả, dữ kiện lặp lại rất nhiều.
        self.mentions_cache: dict[str, tuple[EntityMention, ...]] = {}


_DENYLIST_KEYS = {" ".join(tone_key(t) for t in tokenize(form)) for form in DENYLISTED_SURFACE_FORMS}
_ACCENTED_ONLY_KEYS = {" ".join(plain_key(t) for t in tokenize(form)) for form in ACCENTED_ONLY_SURFACE_FORMS}


def is_denylisted_surface_form(text: str) -> bool:
    """Dạng bề mặt có bị loại khỏi việc khớp không (vd "Đổi Mới")."""
    return " ".join(tone_key(t) for t in tokenize(text)) in _DENYLIST_KEYS


# Thêm một "dạng bề mặt" (cách gọi) của thực thể vào danh sách dò.
# Mỗi thực thể có nhiều cách gọi: tên, tên bỏ phần trong ngoặc, các bí danh.
# - Cách gọi nằm trong DENYLIST (quá chung chung như "Đổi Mới") bị loại.
# - Cách gọi không có entity_id là "blocker": cụm không phải thực thể, dùng để chặn khớp nhầm.
# - allow_plain: chỉ cho khớp khi gõ không dấu nếu cụm >= 2 từ (tránh "ma" khớp nhầm).
def _add_form(forms: dict[str, SurfaceForm], surface: str, entity_id: str | None) -> None:
    tokens = tokenize(surface)
    if not tokens:
        return
    accented = [tone_key(t) for t in tokens]
    key = " ".join(accented)
    if entity_id and key in _DENYLIST_KEYS:
        return

    existing = forms.get(key)
    if existing is not None:
        if entity_id and entity_id not in existing.entity_ids:
            existing.entity_ids.append(entity_id)
            existing.blocker = False
        return

    plain = [plain_key(t) for t in tokens]
    forms[key] = SurfaceForm(
        entity_ids=[entity_id] if entity_id else [],
        accented=accented,
        plain=plain,
        allow_plain=len(tokens) >= 2 and " ".join(plain) not in _ACCENTED_ONLY_KEYS,
        blocker=not entity_id,
    )


# Dựng chỉ mục dò từ toàn bộ thực thể trong bản chụp đồ thị (một lần, rồi nhớ lại).
# Khoá tra nhanh theo TỪ ĐẦU TIÊN của mỗi cách gọi.
def _build_index(snapshot: Snapshot) -> _LinkerIndex:
    forms: dict[str, SurfaceForm] = {}
    for entity in snapshot.entities.values():
        _add_form(forms, entity.name, entity.id)
        _add_form(forms, strip_parenthetical(entity.name), entity.id)
        for alias in entity.aliases:
            _add_form(forms, alias, entity.id)
    for phrase in NON_ENTITY_PHRASES:
        _add_form(forms, phrase, None)

    index = _LinkerIndex()
    for form in forms.values():
        index.by_accented.setdefault(form.accented[0], []).append(form)
        if form.allow_plain:
            index.by_plain.setdefault(form.plain[0], []).append(form)
    return index


# Một chỉ mục cho mỗi bản chụp (WeakMap bên TS). `Snapshot` không hash được
# (dataclass frozen chứa mapping), nên khoá theo id() + weakref để tự dọn.
_INDEX_CACHE: dict[int, tuple[weakref.ref, _LinkerIndex]] = {}


def _index_for(snapshot: Snapshot) -> _LinkerIndex:
    key = id(snapshot)
    hit = _INDEX_CACHE.get(key)
    if hit is not None and hit[0]() is snapshot:
        return hit[1]
    index = _build_index(snapshot)
    _INDEX_CACHE[key] = (weakref.ref(snapshot, lambda _ref, k=key: _INDEX_CACHE.pop(k, None)), index)
    return index


def _same_at(keys: list[str], at: int, form: list[str]) -> bool:
    if at + len(form) > len(keys):
        return False
    for i, part in enumerate(form):
        if keys[at + i] != part:
            return False
    return True


_MENTIONS_CACHE_MAX = 200_000


def find_entity_mentions(text: str | None, snapshot: Snapshot) -> list[EntityMention]:
    """Mọi thực thể được nhắc tới trong `text`, theo vị trí, không chồng lấn."""
    index = _index_for(snapshot)
    cache_key = text or ""
    cached = index.mentions_cache.get(cache_key)
    if cached is not None:
        return list(cached)
    result = _find_entity_mentions(cache_key, index)
    if len(index.mentions_cache) >= _MENTIONS_CACHE_MAX:
        index.mentions_cache.clear()
    index.mentions_cache[cache_key] = tuple(result)
    return result


# Thuật toán dò thực thể trong câu (khớp cụm dài nhất trước):
#   1. Với mỗi vị trí từ trong câu, tìm mọi cách gọi bắt đầu ở đó (khớp có dấu; hoặc
#      khớp không dấu nhưng chỉ khi cả cụm được gõ không dấu).
#   2. Sắp ứng viên: cụm DÀI hơn trước, blocker trước, rồi theo vị trí.
#   3. Duyệt lần lượt, lấy ứng viên nếu các từ của nó chưa bị ứng viên khác chiếm
#      (nên "Nhà Trần" thắng "Trần", "Chiến thắng Bạch Đằng" thắng "Bạch Đằng").
#   4. Bỏ blocker, trả về theo thứ tự xuất hiện trong câu.
def _find_entity_mentions(text: str, index: _LinkerIndex) -> list[EntityMention]:
    tokens = tokenize(text)
    if not tokens:
        return []

    accented = [tone_key(t) for t in tokens]
    plain = [plain_key(t) for t in tokens]
    unaccented = [plain[i] == token for i, token in enumerate(tokens)]

    candidates: list[tuple[SurfaceForm, int, int]] = []
    for start in range(len(tokens)):
        seen: set[SurfaceForm] = set()
        for form in index.by_accented.get(accented[start], ()):
            if _same_at(accented, start, form.accented):
                seen.add(form)
                candidates.append((form, start, start + len(form.accented)))
        for form in index.by_plain.get(plain[start], ()):
            if form in seen or not _same_at(plain, start, form.plain):
                continue
            end = start + len(form.plain)
            # Chỉ nhận dạng bỏ dấu khi cả đoạn được gõ không dấu.
            if all(unaccented[start:end]):
                candidates.append((form, start, end))

    # `Array.prototype.sort` ổn định; khoá dưới đây cho đúng thứ tự của comparator TS.
    candidates.sort(key=lambda c: (-(c[2] - c[1]), -int(c[0].blocker), c[1]))

    taken = [False] * len(tokens)
    picked: list[tuple[SurfaceForm, int, int]] = []
    for candidate in candidates:
        _, start, end = candidate
        if any(taken[start:end]):
            continue
        for i in range(start, end):
            taken[i] = True
        picked.append(candidate)

    kept = sorted((c for c in picked if not c[0].blocker), key=lambda c: c[1])
    return [
        EntityMention(entity_id=entity_id, start=start, end=end, text=" ".join(tokens[start:end]))
        for form, start, end in kept
        for entity_id in form.entity_ids
    ]


# Lấy tối đa `max_` thực thể đầu tiên (không trùng) làm hạt giống của câu hỏi.
def link_entities(text: str | None, snapshot: Snapshot, max_: int = 3) -> EntityLinkResult:
    """Seed của một câu hỏi: tối đa `max_` thực thể, theo vị trí xuất hiện."""
    mentions = find_entity_mentions(text, snapshot)
    entity_ids: list[str] = []
    for mention in mentions:
        if len(entity_ids) >= max_:
            break
        if mention.entity_id not in entity_ids:
            entity_ids.append(mention.entity_id)
    return EntityLinkResult(entity_ids=entity_ids, mentions=mentions)
