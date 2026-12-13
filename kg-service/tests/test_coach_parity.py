"""Coach Python phải trùng từng byte với Coach TS trên cùng bản chụp.

`fixtures/coach/*.json` sinh bằng `scripts/kg/kg-coach-fixtures.ts` bên
hddhistory-api (`linkQuestion` + `buildTurnOutcome` thật, và hợp đồng
`coach_refs` dựng trên `displayName` / `suggestionsForContext` / `existingIds`).
Mỗi tệp: `{kind: 'turn'|'refs', rows?: ..., cases: [{name, request, expected}]}`;
có `rows` thì dựng bản chụp riêng (đồ thị tổng hợp), không thì dùng
`snapshot-rows.json`.
"""

from __future__ import annotations

import json
from collections import Counter
from functools import lru_cache
from pathlib import Path
from typing import Any

import pytest

from kg_service.coach.answer.question_rules import QuestionIntent, detect_intents
from kg_service.coach.api import coach_refs, coach_turn
from kg_service.coach.enums import CoachLinkMethod, CoachTurnStatus
from kg_service.snapshot import Snapshot, build_snapshot

FIXTURES = Path(__file__).parent / "fixtures"
COACH = FIXTURES / "coach"
LOADED_AT = 1_700_000_000_000


@lru_cache(maxsize=1)
def real_snapshot() -> Snapshot:
    return build_snapshot(json.loads((FIXTURES / "snapshot-rows.json").read_text()), LOADED_AT)


@lru_cache(maxsize=None)
def load(name: str) -> tuple[str, Snapshot, list[dict[str, Any]]]:
    data = json.loads((COACH / name).read_text())
    snapshot = build_snapshot(data["rows"], LOADED_AT) if "rows" in data else real_snapshot()
    return data["kind"], snapshot, data["cases"]


FILES = sorted(p.name for p in COACH.glob("*.json"))


def _dump(value: Any) -> str:
    # So cả thứ tự khoá: ra JSON giống hệt `JSON.stringify` bên TS.
    return json.dumps(value, ensure_ascii=False)


@pytest.mark.parametrize("name", FILES)
def test_coach_matches_typescript(name: str) -> None:
    kind, snapshot, cases = load(name)
    assert cases, name
    mismatches = []
    for case in cases:
        if kind == "turn":
            actual = coach_turn(case["request"], snapshot)
            same = _dump(actual) == _dump(case["expected"])
        else:
            actual = coach_refs(case["request"], snapshot)
            # `entities` / `sources` là bảng tra theo id: so như mapping.
            same = actual == case["expected"]
        if not same:
            mismatches.append((case["name"], case["request"], case["expected"], actual))
    if mismatches:
        first = mismatches[0]
        pytest.fail(
            f"{len(mismatches)}/{len(cases)} ca lệch trong {name}; ca đầu {first[0]}:\n"
            f"request:  {_dump(first[1])}\nexpected: {_dump(first[2])}\nactual:   {_dump(first[3])}"
        )


def test_corpus_covers_every_branch_label() -> None:
    """Bộ câu hỏi chạm mọi cách nhận diện, mọi trạng thái, mọi loại câu hỏi."""
    methods: Counter[str] = Counter()
    statuses: Counter[str] = Counter()
    intents: Counter[str] = Counter()
    insufficient = carry_from_context = cited_extra_fact = 0
    refs_keys: Counter[str] = Counter()
    for name in FILES:
        kind, _, cases = load(name)
        for case in cases:
            if kind == "refs":
                refs_keys.update(case["expected"].keys())
                continue
            link, outcome = case["expected"]["link"], case["expected"]["outcome"]
            methods[link["method"]] += 1
            statuses[outcome["status"]] += 1
            intents.update(i.value for i in detect_intents(case["request"]["question"]))
            if outcome["status"] == "no_data" and outcome["facts"]:
                insufficient += 1  # nhánh `composed.status === 'insufficient'`
            conv = case["request"]["conversation"]
            if link["method"] == "carry" and not conv.get("lastEntityIds"):
                carry_from_context += 1
            if any(f["n"] > 40 for f in outcome["facts"]):
                cited_extra_fact += 1  # sổ dữ kiện thêm dữ kiện ngoài 40 dữ kiện gốc

    produced = {m.value for m in CoachLinkMethod} - {CoachLinkMethod.LLM.value}
    assert produced <= set(methods), methods
    assert {s.value for s in CoachTurnStatus} - {CoachTurnStatus.FALLBACK.value} <= set(statuses), statuses
    assert {i.value for i in QuestionIntent} <= set(intents), intents
    assert insufficient and carry_from_context and cited_extra_fact
    assert {"entities", "sources", "suggestions", "existing"} <= set(refs_keys)
