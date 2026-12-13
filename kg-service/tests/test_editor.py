"""Sửa đồ thị qua /v1/admin/* trên một Neo4j thật nhưng DÙNG XONG BỎ.

Test này xoá sạch đồ thị rồi nạp lại, nên chỉ chạy khi đặt biến riêng
`KG_TEST_NEO4J_URI` (+ `KG_TEST_NEO4J_USER`, `KG_TEST_NEO4J_PASSWORD`), không
bao giờ đọc NEO4J_URI của đồ thị thật. Ví dụ:

    docker run -d --rm --name kg-neo4j-test -p 17687:7687 -e NEO4J_AUTH=neo4j/testpass123 neo4j:5-community
    KG_TEST_NEO4J_URI=bolt://localhost:17687 KG_TEST_NEO4J_USER=neo4j KG_TEST_NEO4J_PASSWORD=testpass123 \\
      uv run pytest -q tests/test_editor.py
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from kg_service.app import create_app
from kg_service.export import read_graph, to_document
from kg_service.repository import KnowledgeGraphRepository, Neo4jClient, Neo4jSettings
from kg_service.seed import DEFAULT_FILE, main as seed_main, seed

SETTINGS = Neo4jSettings(
    os.environ.get("KG_TEST_NEO4J_URI"),
    os.environ.get("KG_TEST_NEO4J_USER"),
    os.environ.get("KG_TEST_NEO4J_PASSWORD"),
)
pytestmark = [
    pytest.mark.neo4j,
    pytest.mark.skipif(not SETTINGS.configured, reason="cần KG_TEST_NEO4J_URI (Neo4j dùng xong bỏ)"),
]
DATA = json.loads(Path(DEFAULT_FILE).read_text(encoding="utf-8"))


@pytest.fixture()
def neo4j():
    client = Neo4jClient(SETTINGS)
    seed(client, DATA, reset=True)
    yield client
    client.close()


@pytest.fixture()
def api(neo4j):
    return TestClient(create_app(repository=KnowledgeGraphRepository(neo4j), token=""))


def test_meta_lists_form_choices(api) -> None:
    meta = api.get("/v1/admin/meta").json()
    assert len(meta["entityTypes"]) == 4
    assert {"id": "tien_de_cua", "label": "là tiền đề của"} in meta["relationTypes"]
    assert len(meta["periods"]) == len(DATA["periods"])
    assert len(meta["sources"]) == len(DATA["sources"])


def test_create_and_update_entity(api) -> None:
    before = api.get("/v1/snapshot").json()["version"]
    body = {"name": "Trận Thử Nghiệm", "type": "event", "periodId": "p11_phapthuoc",
            "sourceIds": ["s_dvsktt"], "aliases": ["Trận TN", " "], "date": " năm 1880 "}
    res = api.post("/v1/admin/entities", json=body, headers={"X-Kg-Actor": "admin-1"})
    assert res.status_code == 201, res.text
    created = res.json()
    assert created["id"] == "tran_thu_nghiem"
    assert created["period"]["id"] == "p11_phapthuoc"
    assert [s["id"] for s in created["sources"]] == ["s_dvsktt"]
    assert created["aliases"] == ["Trận TN"] and created["date"] == "năm 1880"
    assert created["graphVersion"] and created["graphVersion"] != before

    # Trùng tên → id tự thêm hậu tố; trùng id đặt tay → 409.
    assert api.post("/v1/admin/entities", json=body).json()["id"] == "tran_thu_nghiem_2"
    assert api.post("/v1/admin/entities", json={**body, "id": "tran_thu_nghiem"}).status_code == 409
    assert api.post("/v1/admin/entities", json={**body, "type": "nguoi"}).status_code == 400
    assert api.post("/v1/admin/entities", json={**body, "periodId": "p99"}).status_code == 400
    assert api.post("/v1/admin/entities", json={**body, "sourceIds": ["s_khong_co"]}).status_code == 400
    assert api.post("/v1/admin/entities", json={**body, "name": "  "}).status_code == 400

    res = api.put("/v1/admin/entities/tran_thu_nghiem",
                  json={"name": "Trận Thử Lại", "aliases": ["Thử Lại 1880"], "periodId": None, "sourceIds": []})
    assert res.status_code == 200, res.text
    updated = res.json()
    assert updated["name"] == "Trận Thử Lại" and "period" not in updated and updated["sources"] == []
    assert updated["date"] == "năm 1880"  # trường vắng giữ nguyên
    hits = api.get("/v1/entities", params={"q": "thu lai 1880"}).json()
    assert [h["id"] for h in hits] == ["tran_thu_nghiem"]
    assert api.put("/v1/admin/entities/khong_co", json={"name": "x"}).status_code == 404


def out_edges(api, head: str) -> list[dict]:
    """Cạnh đi ra của `head` trong bản chụp, chỉ giữ head/type/tail."""
    rels = api.get("/v1/snapshot").json()["outgoing"].get(head, [])
    return [{k: r[k] for k in ("head", "type", "tail")} for r in rels]


def test_relations(api) -> None:
    api.post("/v1/admin/entities", json={"name": "Nhân vật thử", "type": "figure"})
    rel = {"head": "nhan_vat_thu", "type": "participated_in", "tail": "tran_cau_giay_1873", "note": "thử"}
    res = api.post("/v1/admin/relations", json=rel)
    assert res.status_code == 201, res.text
    assert api.post("/v1/admin/relations", json=rel).status_code == 409
    assert api.post("/v1/admin/relations", json={**rel, "type": "quen_biet"}).status_code == 400
    assert api.post("/v1/admin/relations", json={**rel, "tail": "khong_co"}).status_code == 404
    assert api.post("/v1/admin/relations", json={**rel, "tail": "nhan_vat_thu"}).status_code == 400

    profile = api.get("/v1/entities/tran_cau_giay_1873").json()
    assert any(r["entity"]["id"] == "nhan_vat_thu" and r["note"] == "thử" for r in profile["incoming"])
    key = {"head": "nhan_vat_thu", "type": "participated_in", "tail": "tran_cau_giay_1873"}
    assert key in out_edges(api, "nhan_vat_thu")

    assert api.delete("/v1/admin/relations", params=key).status_code == 200
    assert api.delete("/v1/admin/relations", params=key).status_code == 404
    assert key not in out_edges(api, "nhan_vat_thu")


def test_export_round_trips(api, neo4j) -> None:
    api.post("/v1/admin/entities", json={"name": "Thực thể xuất", "type": "place", "periodId": "p10_nguyen"})
    doc = to_document(read_graph(neo4j), DATA)
    assert doc["entities"][: len(DATA["entities"])] == [
        e for e in doc["entities"] if e["id"] in {x["id"] for x in DATA["entities"]}
    ]
    assert doc["entities"][-1] == {"id": "thuc_the_xuat", "type": "place", "name": "Thực thể xuất",
                                   "period_id": "p10_nguyen", "source_ids": []}
    # Nạp lại đúng bản xuất ra cùng một đồ thị.
    before = read_graph(neo4j)
    seed(neo4j, doc, reset=True)
    assert read_graph(neo4j) == before


def test_seed_refuses_to_overwrite(neo4j, monkeypatch) -> None:
    for key, value in (("NEO4J_URI", SETTINGS.uri), ("NEO4J_USER", SETTINGS.user), ("NEO4J_PASSWORD", SETTINGS.password)):
        monkeypatch.setenv(key, value)
    with pytest.raises(SystemExit) as exc:
        seed_main([])
    assert "nguồn chuẩn" in str(exc.value)
