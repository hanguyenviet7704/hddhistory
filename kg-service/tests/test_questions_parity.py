"""Phần sinh câu hỏi Python phải trùng TS từng byte ở mức dây.

`fixtures/questions/*.json` sinh bằng `scripts/kg/kg-question-fixtures.ts` bên
hddhistory-api (worktree feature/kg-service) từ cùng `snapshot-rows.json`.
So bằng `json.dumps` cả hai phía: thứ tự khoá, thứ tự phần tử và kiểu số
(`5` khác `5.0`) đều là một phần hợp đồng.
"""

from __future__ import annotations

import json
import math
import re
from functools import lru_cache
from pathlib import Path

import pytest

from kg_service.jstext import (
    js_json_parse,
    js_number_to_string,
    js_string_to_number,
    utf16_key,
    utf16_len,
)
from kg_service.questions import api
from kg_service.questions.extractor import js_to_uint32, seeded_random
from kg_service.questions.validator import ALL_CODES, is_meta_option, strip_letter
from kg_service.snapshot import build_snapshot

FIXTURES = Path(__file__).parent / "fixtures"
QUESTIONS = FIXTURES / "questions"
LOADED_AT = 1_700_000_000_000


@lru_cache(maxsize=1)
def snapshot():
    return build_snapshot(json.loads((FIXTURES / "snapshot-rows.json").read_text()), LOADED_AT)


def load(name: str) -> list[dict]:
    return json.loads((QUESTIONS / f"{name}.json").read_text())


def dumps(x: object) -> str:
    return json.dumps(x, ensure_ascii=False)


def assert_all_equal(name: str, run) -> int:
    cases = load(name)
    assert cases, name
    mismatches = []
    for i, case in enumerate(cases):
        actual = run(case)
        if dumps(actual) != dumps(case["expected"]):
            mismatches.append((i, case["request"], actual, case["expected"]))
    assert not mismatches, f"{name}: {len(mismatches)}/{len(cases)} lệch; đầu tiên: {mismatches[0]}"
    return len(cases)


PATH_FILES = ["paths-seeds", "paths-counts", "paths-periods", "paths-anchors", "paths-now"]


@pytest.mark.parametrize("name", PATH_FILES)
def test_paths_parity(name: str) -> None:
    assert_all_equal(name, lambda c: api.paths(c["request"], snapshot(), now_ms=c.get("now")))


def test_validate_parity() -> None:
    assert_all_equal("validate", lambda c: api.validate(c["request"], snapshot()))


def test_validate_draft_parity() -> None:
    assert_all_equal("validate-draft", lambda c: api.validate_draft(c["request"], snapshot()))


def test_meta_option_parity() -> None:
    assert_all_equal("meta-option", lambda c: {"meta": is_meta_option(c["request"]["option"])})


def test_strip_letter_parity() -> None:
    assert_all_equal("strip-letter", lambda c: {"out": strip_letter(c["request"]["s"])})


def test_check_entities_parity() -> None:
    assert_all_equal("check-entities", lambda c: api.check_entities(c["request"], snapshot()))


# --- độ phủ của bộ đối chiếu ---------------------------------------------------


def _codes(validation: dict) -> set[str]:
    return {v.split(":", 1)[0] for v in validation["violations"] + validation["warnings"]}


def test_corpus_hits_every_validator_rule() -> None:
    hit: set[str] = set()
    passed = failed = 0
    for name in ("validate", "validate-draft"):
        for case in load(name):
            v = case["expected"]["validation"]
            hit |= _codes(v)
            passed += v["passed"]
            failed += not v["passed"]
    assert hit == set(ALL_CODES), set(ALL_CODES) - hit
    assert passed > 50 and failed > 50
    # Cả câu đi qua mà không có cảnh báo nào.
    assert any(
        c["expected"]["validation"] == {"passed": True, "violations": [], "warnings": []} for c in load("validate")
    )
    # Có cả draft parse được và draft null.
    drafts = [c["expected"]["draft"] for c in load("validate")]
    assert any(d is None for d in drafts) and sum(d is not None for d in drafts) > 500


def test_corpus_covers_paths_space() -> None:
    periods = {c["request"].get("periodId") for c in load("paths-periods")}
    assert set(snapshot().periods) <= periods
    counts = {c["request"]["count"] for name in PATH_FILES for c in load(name)}
    assert set(range(1, 21)) <= counts
    seeds = [c["request"]["seed"] for c in load("paths-seeds")]
    assert len(seeds) >= 300 and 0 in seeds and any(s < 0 for s in seeds) and any(s >= 2**32 for s in seeds)
    two_hop = sum(len(p["edges"]) == 2 for c in load("paths-seeds") for p in c["expected"]["paths"])
    assert two_hop > 100
    assert any(not c["expected"]["paths"] for c in load("paths-anchors"))  # neo lạ / cô lập → rỗng
    meta = [c["expected"]["meta"] for c in load("meta-option")]
    assert any(meta) and not all(meta)


# --- kiểm tra riêng các phép mô phỏng JS --------------------------------------


def test_no_seed_draws_clock_and_reports_it() -> None:
    out = api.paths({"count": 3, "anchorEntityIds": []}, snapshot())
    assert isinstance(out["seed"], int) and out["seed"] > 1_700_000_000_000
    again = api.paths({"count": 3, "anchorEntityIds": [], "seed": out["seed"]}, snapshot())
    assert again["paths"] == out["paths"]


def test_mulberry32_known_values() -> None:
    # Giá trị tham chiếu của mulberry32 (seed 0 / 1), tính bằng Node.
    r = seeded_random(0)
    assert [r() for _ in range(3)] == [0.26642920868471265, 0.0003297457005828619, 0.2232720274478197]
    assert js_to_uint32(-1) == 4294967295 and js_to_uint32(-2.7) == 4294967294
    assert js_to_uint32(1e21) == int(1e21) % 2**32 and js_to_uint32(float("nan")) == 0


def test_js_number_semantics() -> None:
    assert js_number_to_string(1e21) == "1e+21"
    assert js_number_to_string(1e20) == "100000000000000000000"
    assert js_number_to_string(1e-7) == "1e-7"
    assert js_number_to_string(0.000001) == "0.000001"
    assert js_number_to_string(-0.0) == "0"
    assert js_number_to_string(5e-324) == "5e-324"
    assert js_string_to_number(" 0x10 ") == 16 and math.isnan(js_string_to_number("1_000"))
    assert math.isnan(js_string_to_number("inf")) and js_string_to_number("") == 0
    with pytest.raises(ValueError):
        js_json_parse('{"a": NaN}')
    assert utf16_len("𝔸bc") == 4 and sorted(["￿", "𝔸"], key=utf16_key) == ["𝔸", "￿"]


def test_python_regex_pitfalls_are_avoided() -> None:
    # Python `\s` coi \x1c là khoảng trắng, JS thì không; `$` của Python khớp trước \n.
    assert re.search(r"\s", "\x1c") and not is_meta_option("Tổ\x1cchức X")
    assert is_meta_option("Tổ chức X") and not is_meta_option("tổ chức x\x85")
