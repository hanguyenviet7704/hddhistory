"""Port 1-1 `coach/answer/link-question.ts`: câu hỏi → seed, chỉ bằng luật."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Sequence

from ...snapshot import Snapshot
from ..enums import CoachLinkMethod
from ..retrieval.entity_linker import link_entities
from ..retrieval.kg_graph import degree, existing_ids
from .date_utils import day_month_year, first_year
from .question_rules import years_in
from .scope_rules import has_history_cue, is_follow_up, mentions_foreign_name


@dataclass(frozen=True)
class LinkOutcome:
    method: CoachLinkMethod
    seeds: list[str]
    out_of_scope: bool

    def to_json(self) -> dict[str, Any]:
        return {"method": self.method.value, "seeds": list(self.seeds), "outOfScope": self.out_of_scope}


@dataclass(frozen=True)
class LinkContext:
    last_entity_ids: Sequence[Any] | None = None
    context_entity_ids: Sequence[Any] | None = None


# Câu hỏi chỉ có ngày/năm, không có tên: tìm sự kiện có mốc đó.
# Khớp đủ ngày-tháng-năm thì ưu tiên; chỉ có năm thì lấy sự kiện BẮT ĐẦU năm đó, sự kiện
# nhiều quan hệ (bậc cao) xếp trước.
def link_by_date(question: str, snapshot: Snapshot, max_: int) -> list[str]:
    """Sự kiện theo ngày: khớp đúng ngày trước; chỉ có năm thì sự kiện bắt đầu năm đó, bậc cao trước."""
    events = [e for e in snapshot.entities.values() if e.type == "event" and e.date]
    exact = day_month_year(question)
    if exact:
        hits = [e.id for e in events if exact in e.date]
        if hits:
            return hits[:max_]
    years = [int(y) for y in years_in(question)]
    if not years:
        return []
    matched = []
    for e in events:
        fy = first_year(e.date)
        if fy is not None and fy in years:
            matched.append(e)
    matched.sort(key=lambda e: -degree(e.id, snapshot))  # sort ổn định như JS
    return [e.id for e in matched[:max_]]


# Quyết định câu hỏi "nói về thực thể nào" theo thứ tự ưu tiên (dừng ngay khi có kết quả):
#   1. Nhắc đích danh tên/bí danh trong đồ thị           -> method=match
#   2. Có tên riêng nước ngoài (Waterloo...)             -> ngoài phạm vi
#   3. Hỏi theo ngày/năm ("ngày 25/8/1883", "năm 1873")  -> method=match
#   4. Câu nối tiếp/đại từ ("ông ấy", "còn...") hoặc có mùi lịch sử
#      -> mượn thực thể của lượt trước                    -> method=carry
#   5. Còn lại                                           -> method=none (ngoài phạm vi nếu không có mùi lịch sử)
def link_question(question: str, context: LinkContext, snapshot: Snapshot, max_seeds: int) -> LinkOutcome:
    """tên/bí danh → tên ngoại (ngoài phạm vi) → ngày tháng → câu nối tiếp (carry) → none."""
    matched = link_entities(question, snapshot, max_seeds).entity_ids
    if matched:
        return LinkOutcome(CoachLinkMethod.MATCH, matched, False)
    if mentions_foreign_name(question):
        return LinkOutcome(CoachLinkMethod.NONE, [], True)
    by_date = link_by_date(question, snapshot, max_seeds)
    if by_date:
        return LinkOutcome(CoachLinkMethod.MATCH, by_date, False)

    history = has_history_cue(question)
    if is_follow_up(question) or history:
        last = existing_ids(context.last_entity_ids, snapshot, max_seeds)
        seeds = last if last else existing_ids(context.context_entity_ids, snapshot, max_seeds)
        if seeds:
            return LinkOutcome(CoachLinkMethod.CARRY, seeds, False)
    return LinkOutcome(CoachLinkMethod.NONE, [], not history)
