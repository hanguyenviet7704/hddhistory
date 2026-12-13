"""Port 1-1 `generated-question/util/kg-path.extractor.ts`.

Lấy đường đi 1–2 bước trên bản chụp đồ thị để soạn câu hỏi. Cùng seed + cùng
đồ thị → cùng tập đường đi, BIT-EXACT với bản TS: admin xuất đường đi kèm seed
rồi nhập câu lại theo seed, nên PRNG, xáo trộn, thứ tự lặp và thứ tự sắp xếp
đều phải trùng JS.

Ngữ nghĩa JS được chép lại:
- `seed >>> 0` (ToUint32: cắt phần lẻ về 0, lấy dư 2^32; NaN/±∞ → 0);
- mulberry32 với `Math.imul`, `^`, `|`, `>>>` — làm hết trên số không dấu
  32 bit (`& 0xFFFFFFFF`): các phép bit và nhân/cộng mod 2^32 cho cùng dãy bit
  dù JS xem là có dấu hay không dấu, nên kết quả `>>> 0` cuối cùng trùng;
- `Math.floor(random() * (i + 1))`: cùng phép nhân float IEEE-754;
- `Array.prototype.sort()` mặc định = so code unit UTF-16 (`utf16_key`);
- thứ tự lặp `Map`/`Set` = thứ tự chèn (`dict`).
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Callable, Iterable, Sequence

from ..jstext import utf16_key
from ..labels import relation_label
from ..snapshot import Relation, Snapshot

# Quan hệ nhân quả / thời gian / tham gia — loại cạnh hỏi được thành câu có
# một đáp án đúng. Quan hệ kiểu `contemporary_with`, `married` bị bỏ vì sinh
# ra câu đố vặt chứ không kiểm tra hiểu diễn biến.
QG_FOCUS_RELATIONS: frozenset[str] = frozenset(
    {
        "led_to",
        "resulted_in",
        "preceded",
        "followed",
        "part_of",
        "participated_in",
        "initiated",
        "ended",
        "led",
        "occurred_at",
    }
)

_U32 = 0xFFFFFFFF


def js_to_uint32(value: float | int) -> int:
    """`value >>> 0` của JS (ToUint32)."""
    if isinstance(value, float):
        if math.isnan(value) or math.isinf(value):
            return 0
        value = int(value)  # cắt về phía 0, chính xác với mọi double
    return value % 0x100000000


def _imul(a: int, b: int) -> int:
    """`Math.imul` trên dãy bit không dấu 32 bit."""
    return (a * b) & _U32


def seeded_random(seed: float | int) -> Callable[[], float]:
    """PRNG mulberry32 — nhỏ, đủ đều, tái lập được theo seed."""
    a = js_to_uint32(seed)

    def rnd() -> float:
        nonlocal a
        a = (a + 0x6D2B79F5) & _U32
        t = a
        t = _imul(t ^ (t >> 15), t | 1)
        t ^= (t + _imul(t ^ (t >> 7), t | 61)) & _U32
        return ((t ^ (t >> 14)) & _U32) / 4294967296

    return rnd


def fact_text(snapshot: Snapshot, r: Relation) -> str:
    """"Đầu (ngày) — nhãn quan hệ → Đuôi (ngày)", đúng dạng đã đo ở thực nghiệm."""

    def label(id_: str) -> str:
        e = snapshot.entities.get(id_)
        if e is None:
            return id_
        return f"{e.name} ({e.date})" if e.date else e.name

    return f"{label(r.head)} — {relation_label(r.type)} → {label(r.tail)}"


def _edge_key(r: Relation) -> str:
    return f"{r.head}|{r.type}|{r.tail}"


def _shuffle(items: Sequence[Any], random: Callable[[], float]) -> list[Any]:
    out = list(items)
    for i in range(len(out) - 1, 0, -1):
        j = math.floor(random() * (i + 1))
        out[i], out[j] = out[j], out[i]
    return out


def candidate_paths(
    snapshot: Snapshot,
    anchor_entity_ids: Iterable[str] | None = None,
    period_id: str | None = None,
) -> list[list[Relation]]:
    """Mọi đường đi ứng viên 1–2 bước thỏa bộ lọc, không trùng (theo tập cạnh)."""
    relations: list[Relation] = [
        r for lst in snapshot.outgoing.values() for r in lst if r.type in QG_FOCUS_RELATIONS
    ]

    by_node: dict[str, list[Relation]] = {}
    for r in relations:
        for id_ in (r.head, r.tail):  # vòng tự thân (head == tail) vào danh sách hai lần, như TS
            by_node.setdefault(id_, []).append(r)

    anchors = set(anchor_entity_ids or [])

    # Một đầu thuộc thời kỳ, và không có SỰ KIỆN nào của thời kỳ khác: "Pháp"
    # thuộc Pháp thuộc nhưng cạnh "Pháp — tham gia → Chiến dịch Biên giới 1950"
    # vẫn là chuyện năm 1950. Nhân vật/tổ chức/địa danh thì sống qua nhiều thời kỳ.
    def in_period(r: Relation) -> bool:
        if not period_id:  # `!periodId`: undefined, null, '' đều là không lọc
            return True
        ends = [snapshot.entities.get(r.head), snapshot.entities.get(r.tail)]
        return any(e is not None and e.period_id == period_id for e in ends) and all(
            e is None or e.type != "event" or e.period_id == period_id for e in ends
        )

    def touches_anchor(r: Relation) -> bool:
        return not anchors or r.head in anchors or r.tail in anchors

    seen: set[str] = set()
    out: list[list[Relation]] = []

    def push(path: list[Relation]) -> None:
        key = "#".join(sorted((_edge_key(r) for r in path), key=utf16_key))
        if key in seen:
            return
        seen.add(key)
        out.append(path)

    for r in relations:
        if not in_period(r) or not touches_anchor(r):
            continue
        push([r])
        for r2 in [*by_node.get(r.tail, []), *by_node.get(r.head, [])]:
            if r2 is not r and in_period(r2):  # `!==` của TS: so danh tính
                push([r, r2])

    return out


@dataclass(frozen=True)
class KgPath:
    """`IKgPath`: đường đi 1–2 bước + dữ kiện đã diễn đạt thành câu."""

    edges: tuple[tuple[str, str, str], ...]  # (head, relation, tail)
    facts: tuple[str, ...]
    entity_ids: tuple[str, ...]  # đã sắp xếp theo UTF-16


def extract_kg_paths(
    snapshot: Snapshot,
    count: float | int | None,
    seed: float | int,
    anchor_entity_ids: Iterable[str] | None = None,
    period_id: str | None = None,
) -> list[KgPath]:
    """Lấy `count` đường đi, xen kẽ 1 bước và 2 bước (thiếu loại nào thì bù bằng
    loại kia). Thuần: chỉ đọc bản chụp đồ thị trong bộ nhớ.

    `seed` ở đây đã được chọn sẵn (bên TS là `query.seed ?? Date.now()`; việc
    chọn nằm ở `api.paths`). `periodId` của từng đường đi do `api` gắn, vì
    phân biệt "không có khoá" với `null` là chuyện của JSON.
    """
    random = seeded_random(seed)
    all_paths = _shuffle(candidate_paths(snapshot, anchor_entity_ids, period_id), random)
    one_hop = [p for p in all_paths if len(p) == 1]
    two_hop = [p for p in all_paths if len(p) == 2]

    picked: list[list[Relation]] = []
    # `picked.length < query.count`: so với undefined/null của JS luôn sai / như 0.
    limit = 0 if count is None else count
    while len(picked) < limit and (one_hop or two_hop):
        prefer_two = len(picked) % 2 == 1
        first, second = (two_hop, one_hop) if prefer_two else (one_hop, two_hop)
        nxt = first.pop(0) if first else second.pop(0) if second else None
        if nxt:
            picked.append(nxt)

    result: list[KgPath] = []
    for edges in picked:
        ids: dict[str, None] = {}
        for r in edges:
            ids.setdefault(r.head, None)
            ids.setdefault(r.tail, None)
        result.append(
            KgPath(
                edges=tuple((r.head, r.type, r.tail) for r in edges),
                facts=tuple(fact_text(snapshot, r) for r in edges),
                entity_ids=tuple(sorted(ids, key=utf16_key)),
            )
        )
    return result
