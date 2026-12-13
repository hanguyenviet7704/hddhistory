"""Bản chụp Python phải trùng bản chụp TS dựng từ cùng các dòng Neo4j.

`fixtures/snapshot-rows.json` + `fixtures/snapshot.json` sinh bằng
`scripts/kg/kg-snapshot-fixtures.ts` bên hddhistory-api.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from kg_service.jstext import js_trim, normalize_vietnamese
from kg_service.snapshot import build_snapshot, snapshot_json

FIXTURES = Path(__file__).parent / "fixtures"
LOADED_AT = 1_700_000_000_000


def load(name: str):
    return json.loads((FIXTURES / name).read_text())


def test_snapshot_matches_typescript_exactly() -> None:
    actual = snapshot_json(build_snapshot(load("snapshot-rows.json"), LOADED_AT))
    expected = load("snapshot.json")
    # So cả thứ tự (list) lẫn thứ tự khoá dict — thứ tự lặp là một phần hợp đồng.
    assert json.dumps(actual, ensure_ascii=False) == json.dumps(expected, ensure_ascii=False)


def test_builder_drops_broken_rows_instead_of_failing() -> None:
    s = build_snapshot(
        {
            "entities": [
                {"id": " a ", "type": "figure", "name": " A ", "aliases": [" x ", "x", "", None]},
                {"id": "b", "type": "spaceship", "name": "B"},
                {"id": "c", "type": "event", "name": "  "},
                {"id": "d", "type": "event", "name": "D"},
            ],
            "relations": [
                {"head": "a", "type": "led", "tail": "d"},
                {"head": "a", "type": "led", "tail": "d"},
                {"head": "a", "type": "led", "tail": "b"},
                {"head": "a", "type": " ", "tail": "d"},
            ],
            "claims": [{"id": "k", "topicEntityId": "zz", "description": "x"}],
        },
        LOADED_AT,
    )
    assert list(s.entities) == ["a", "d"]
    assert s.entities["a"].aliases == ("x",)
    assert len(s.outgoing["a"]) == 1 and s.incoming["d"] == s.outgoing["a"]
    assert s.claims_by_entity["a"] == () and s.relation_count == 1


@pytest.mark.parametrize(
    ("raw", "want"),
    [
        ("Trần Hưng Đạo", "tran hung dao"),
        ("  ĐẠI   Việt　sử ký ", "dai viet su ky"),
        ("Lý Thường Kiệt﻿", "ly thuong kiet"),
    ],
)
def test_normalize_vietnamese(raw: str, want: str) -> None:
    assert normalize_vietnamese(raw) == want


def test_js_trim_keeps_file_separator_like_js() -> None:
    assert js_trim("\x1cA\x1c") == "\x1cA\x1c"
    assert "\x1cA\x1c".strip() == "A"  # đúng chỗ Python khác JS
