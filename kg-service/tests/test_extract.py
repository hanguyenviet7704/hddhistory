"""Trích đề xuất bằng LLM giả: kiểm tra phần mã (kiểm chứng + tránh trùng), không gọi mạng."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from kg_service.app import create_app
from kg_service.extract.api import extract_preview
from kg_service.extract.dedupe import RelationIndex
from kg_service.snapshot import build_snapshot
from kg_service.store import SnapshotStore

FIXTURES = Path(__file__).parent / "fixtures"
SNAP = build_snapshot(json.loads((FIXTURES / "snapshot-rows.json").read_text()), 1_700_000_000_000)

PASSAGE = (
    "Trận Cầu Giấy lần thứ nhất do Lưu Vĩnh Phúc lãnh đạo, diễn ra ngày 21/12/1873. "
    "Hưng Đạo là tướng nhà Trần. "
    "Nguyễn Văn Mới tham gia Trận Cầu Giấy lần thứ nhất cùng nghĩa quân. "
    "Ông ấy sau đó rút về Sơn Tây."
)


class FakeLlm:
    def __init__(self, payload: dict | str) -> None:
        self.payload = payload
        self.calls: list[tuple[str, str]] = []

    def generate_json(self, system: str, user: str) -> str:
        self.calls.append((system, user))
        return self.payload if isinstance(self.payload, str) else json.dumps(self.payload, ensure_ascii=False)


def ent(name, type_="figure", quote=None, **kw):
    return {"name": name, "type": type_, "aliases": [], "description": "", "date": "", "quote": quote or PASSAGE.split(". ")[0], **kw}


def run(payload, source_id=None):
    out = extract_preview({"text": PASSAGE, "sourceId": source_id}, SNAP, FakeLlm(payload))
    return out, {e["name"]: e for e in out["entities"]}


Q1 = "Trận Cầu Giấy lần thứ nhất do Lưu Vĩnh Phúc lãnh đạo"
Q2 = "Hưng Đạo là tướng nhà Trần"
Q3 = "Nguyễn Văn Mới tham gia Trận Cầu Giấy lần thứ nhất"


def test_entity_status_existing_similar_new_and_batch_merge() -> None:
    out, by = run({"entities": [
        ent("Trận Cầu Giấy lần thứ nhất", "event", Q1),     # bí danh có sẵn
        ent("Lưu Vĩnh Phúc", "figure", Q1),
        ent("Lưu Vĩnh Phúc", "figure", Q1, aliases=["Lưu Thành"]),  # lặp trong cùng lượt trích
        ent("Hưng Đạo", "figure", Q2),                       # gần giống Trần Hưng Đạo
        ent("Nguyễn Văn Mới", "figure", Q3),
    ]})
    assert by["Trận Cầu Giấy lần thứ nhất"]["status"] == "existing"
    assert by["Trận Cầu Giấy lần thứ nhất"]["matchIds"] == ["tran_cau_giay_1873"]
    assert by["Lưu Vĩnh Phúc"]["status"] == "existing" and by["Lưu Vĩnh Phúc"]["mergedFrom"] == 2
    assert by["Hưng Đạo"]["status"] == "similar" and by["Hưng Đạo"]["matchIds"] == ["tran_hung_dao"]
    assert by["Nguyễn Văn Mới"]["status"] == "new" and by["Nguyễn Văn Mới"]["matchIds"] == []
    assert len(out["entities"]) == 4


def test_same_name_other_type_is_not_silently_merged() -> None:
    _, by = run({"entities": [ent("Lưu Vĩnh Phúc", "place", Q1)]})
    assert by["Lưu Vĩnh Phúc"]["status"] == "similar"


def test_rejects_what_is_not_in_the_passage() -> None:
    out, by = run({"entities": [
        ent("Nguyễn Văn Mới", "figure", "Câu này không có trong đoạn văn đâu"),
        ent("Nguyễn Văn Mới", "figure", Q3, description="Sinh năm 1999"),
        ent("Lưu Vĩnh Phúc", "thing", Q1),
        ent("Hoàng Văn Nhân", "figure", Q3),                 # tên không nằm trong câu trích
    ]})
    assert by == {}
    reasons = [" ".join(r["reasons"]) for r in out["rejected"]]
    assert "nguyên văn" in reasons[0] and "1999" in reasons[1] and "loại thực thể" in reasons[2] and "tên thực thể" in reasons[3]


def test_relation_duplicate_new_and_batch_dedupe() -> None:
    ents = [ent("Trận Cầu Giấy lần thứ nhất", "event", Q1), ent("Lưu Vĩnh Phúc", "figure", Q1), ent("Nguyễn Văn Mới", "figure", Q3)]
    rel = lambda h, r, t, q: {"head": h, "relation": r, "tail": t, "quote": q}  # noqa: E731
    out, _ = run({"entities": ents, "relations": [
        rel("Lưu Vĩnh Phúc", "led", "Trận Cầu Giấy lần thứ nhất", Q1),                     # đã có trong đồ thị
        rel("Nguyễn Văn Mới", "participated_in", "Trận Cầu Giấy lần thứ nhất", Q3),         # mới
        rel("Nguyễn Văn Mới", "participated_in", "Trận Cầu Giấy lần thứ nhất", Q3),         # lặp
    ]}, source_id="s_sgk")
    first, second = out["relations"]
    assert first["status"] == "duplicate" and first["canAddSource"] is True  # s_sgk chưa gắn vào cạnh này
    assert second["status"] == "new" and second["head"]["id"] is None and second["mergedFrom"] == 2
    assert len(out["relations"]) == 2


def test_relation_rejections() -> None:
    ents = [ent("Trận Cầu Giấy lần thứ nhất", "event", Q1), ent("Lưu Vĩnh Phúc", "figure", Q1)]
    out, _ = run({"entities": ents, "relations": [
        {"head": "Lưu Vĩnh Phúc", "relation": "killed", "tail": "Trận Cầu Giấy lần thứ nhất", "quote": Q1},   # loại lạ
        {"head": "Ông ấy", "relation": "led", "tail": "Trận Cầu Giấy lần thứ nhất", "quote": "Ông ấy sau đó rút về Sơn Tây"},  # đại từ
        {"head": "Lưu Vĩnh Phúc", "relation": "led", "tail": "Lưu Vĩnh Phúc", "quote": Q1},                  # tự nối
        {"head": "Lưu Vĩnh Phúc", "relation": "led", "tail": "Trận Cầu Giấy lần thứ nhất", "quote": "Hưng Đạo là tướng nhà Trần"},  # trích sai chỗ
    ]})
    assert out["relations"] == []
    text = " | ".join(" ".join(r["reasons"]) for r in out["rejected"])
    for needle in ("loại quan hệ", "chưa có trong danh sách", "cùng một thực thể", "không nằm trong câu trích"):
        assert needle in text


def test_relation_with_similar_endpoint_needs_review() -> None:
    q = "Hưng Đạo là tướng nhà Trần"
    out, _ = run({"entities": [ent("Hưng Đạo", "figure", q), ent("Nhà Trần", "organization", q)],
                  "relations": [{"head": "Hưng Đạo", "relation": "served", "tail": "Nhà Trần", "quote": q}]})
    assert out["relations"][0]["status"] == "needs_review"


def test_symmetric_and_inverse_relations_found_in_reverse() -> None:
    idx = RelationIndex(SNAP)
    assert idx.status("chien_tranh_bien_gioi_1979", "contemporary_with", "chien_tranh_bien_gioi_tay_nam")[0] == "inverse_duplicate"
    assert idx.status("van_lang", "preceded", "au_lac")[0] == "inverse_duplicate"   # đã có au_lac followed van_lang
    assert idx.status("van_lang", "followed", "au_lac")[0] == "new"


def test_known_entities_are_given_to_the_llm_and_bad_json_is_an_error() -> None:
    llm = FakeLlm({"entities": [], "relations": []})
    extract_preview({"text": PASSAGE}, SNAP, llm)
    assert "Lưu Vĩnh Phúc" in llm.calls[0][1]
    for bad in ("không phải json", "[]"):
        try:
            extract_preview({"text": PASSAGE}, SNAP, FakeLlm(bad))
        except ValueError:
            pass
        else:
            raise AssertionError(bad)


def test_route_validates_input_and_maps_llm_errors(monkeypatch) -> None:
    c = TestClient(create_app(repository=object(), store=SnapshotStore.fixed(SNAP), token=""))  # type: ignore[arg-type]
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    assert c.post("/v1/extract/preview", json={"text": PASSAGE}).status_code == 502
    assert c.post("/v1/extract/preview", json={"text": ""}).status_code == 400
    assert c.post("/v1/extract/preview", json={"text": PASSAGE, "sourceId": "khong_co"}).status_code == 400
    import kg_service.extract.llm as llm_mod

    fake = FakeLlm({"entities": [ent("Lưu Vĩnh Phúc", "figure", Q1)]})
    monkeypatch.setattr(llm_mod, "GeminiClient", lambda: fake)
    res = c.post("/v1/extract/preview", json={"text": PASSAGE})
    assert res.status_code == 200 and res.json()["entities"][0]["status"] == "existing"


# --- extract/cards.py ---------------------------------------------------------

def test_cards_iter_score_and_plan():
    from kg_service.extract.cards import iter_cards, plan_writes, score_card

    curriculum = {"categories": [{"periodId": "p1", "courses": [{"lessons": [{"titleVi": "B", "keypoints": [
        {"titleVi": "T", "descriptionVi": "Mô tả.", "entityIds": ["a", "b"]}]}]}]}]}
    [card] = list(iter_cards(curriculum))
    assert card["periodId"] == "p1" and card["text"].startswith("T. Mô tả")
    preview = {
        "entities": [{"status": "existing", "matchIds": ["a"]}, {"status": "new", "name": "X"}, {"status": "similar", "name": "Y"}],
        "relations": [{"status": "new"}, {"status": "needs_review"}, {"status": "duplicate"}],
    }
    assert score_card(card, preview) == {"gold": 2, "recalled": 1, "missed": ["b"]}
    plan = plan_writes(preview)
    assert [e["name"] for e in plan["entities"]] == ["X"] and len(plan["relations"]) == 1


def test_cached_llm_records_then_replays(tmp_path):
    from kg_service.extract.cards import CachedLlm

    class Once:
        calls = 0

        def generate_json(self, system, user):
            Once.calls += 1
            return '{"entities":[],"relations":[]}'

    path = tmp_path / "raw.jsonl"
    rec = CachedLlm(path, Once())
    rec.current = 3
    assert rec.generate_json("s", "u") == '{"entities":[],"relations":[]}' and Once.calls == 1
    rec.generate_json("s", "u")
    assert Once.calls == 1  # lần hai lấy từ bộ nhớ
    replay = CachedLlm(path, None)  # tệp đã ghi: phát lại không cần LLM
    replay.current = 3
    assert replay.generate_json("s", "u") == '{"entities":[],"relations":[]}'
    replay.current = 4
    import pytest
    with pytest.raises(ValueError):
        replay.generate_json("s", "u")


def test_pronoun_entity_name_is_rejected():
    from kg_service.extract.validate import check_entity

    item = {"name": "Ông", "type": "figure", "aliases": [], "description": "", "date": "",
            "quote": "Ông còn soạn Hịch tướng sĩ."}
    assert "tên là đại từ, không phải tên riêng" in check_entity(item, "Ông còn soạn Hịch tướng sĩ.")
    item["name"] = "Trần Hưng Đạo"
    item["quote"] = "Trần Hưng Đạo còn soạn Hịch tướng sĩ."
    assert check_entity(item, item["quote"]) == []
