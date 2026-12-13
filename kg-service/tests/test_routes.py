"""Các route Coach / sinh câu hỏi gọi đúng hàm thuần, lỗi đầu vào → 400."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from kg_service.app import create_app
from kg_service.snapshot import build_snapshot
from kg_service.store import SnapshotStore

FIXTURES = Path(__file__).parent / "fixtures"
SNAPSHOT = build_snapshot(json.loads((FIXTURES / "snapshot-rows.json").read_text()), 1_700_000_000_000)


def client() -> TestClient:
    return TestClient(create_app(repository=object(), store=SnapshotStore.fixed(SNAPSHOT), token=""))  # type: ignore[arg-type]


def test_question_routes_match_fixtures() -> None:
    c = client()
    case = json.loads((FIXTURES / "questions" / "paths-seeds.json").read_text())[0]
    res = c.post("/v1/questions/paths", json=case["request"]).json()
    res.pop("computeMs")
    assert res == case["expected"]
    path = res["paths"][0] if res["paths"] else {"facts": [], "entityIds": []}
    v = c.post("/v1/questions/validate", json={"raw": "khong phai json", "path": path}).json()
    assert v["draft"] is None and v["validation"]["passed"] is False
    assert c.post("/v1/questions/check-entities", json={"entityIds": ["khong-co"]}).json()["missing"] == ["khong-co"]


def test_bad_input_is_400() -> None:
    res = client().post("/v1/questions/paths", json={"count": "nhiều"})
    assert res.status_code == 400 and res.json()["detail"]["code"] == "bad_request"
