"""Tra cứu qua kg-service phải trả đúng `data` mà endpoint TS cũ trả.

`fixtures/http/*.json` chụp từ hddhistory-api bản TS (tools/capture_http_goldens.py)
trên cùng Neo4j. Cần Neo4j thật: đặt NEO4J_URI/NEO4J_USER/NEO4J_PASSWORD, không
thì bỏ qua.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from kg_service.app import create_app

FIXTURES = Path(__file__).parent / "fixtures" / "http"
pytestmark = [
    pytest.mark.neo4j,
    pytest.mark.skipif(not os.environ.get("NEO4J_PASSWORD"), reason="chưa cấu hình Neo4j"),
]


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(create_app(token=""))


def cases(name: str) -> list[dict]:
    return json.loads((FIXTURES / f"{name}.json").read_text())


@pytest.mark.parametrize("name", ["overview", "search", "profile", "related"])
def test_matches_typescript_endpoint(client: TestClient, name: str) -> None:
    mismatches = []
    for case in cases(name):
        req = case["request"]
        res = client.get(f"/v1{req['path']}", params=req["query"])
        if res.status_code != case["status"]:
            mismatches.append((req, f"status {res.status_code} != {case['status']}"))
        elif case["status"] == 200 and res.json() != case["data"]:
            mismatches.append((req, "data khác"))
    assert not mismatches, f"{len(mismatches)} ca lệch, vd {mismatches[:3]}"
