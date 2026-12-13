"""Xuất đồ thị từ Neo4j (nguồn chuẩn) ra tệp JSON cùng định dạng với tệp nạp.

Dùng để lưu một bản đồ thị vào git, để chép sang repo knowledge-graph và
hddhistory-api (seed chương trình học kiểm `entityIds` trên tệp này), hoặc để
dựng lại Neo4j bằng `kg-seed --reset`.

    uv run kg-export                         # ghi đè data/vn_history_seed.json
    uv run kg-export --out /tmp/kg.json
    uv run kg-export --base ../knowledge-graph/data/vn_history/vn_history_seed.json

Thứ tự thực thể, quan hệ và `_meta` lấy theo tệp `--base` (mặc định là chính
tệp đích), để diff trong git chỉ hiện chỗ thật sự đổi; phần mới thêm xếp cuối
theo id.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from .repository import Neo4jClient, Neo4jSettings
from .seed import DEFAULT_FILE


def read_graph(neo4j: Neo4jClient) -> dict[str, Any]:
    periods = neo4j.read("MATCH (p:Period) RETURN p {.id, .name, .start, .end} AS p ORDER BY p.id")
    sources = neo4j.read("MATCH (s:Source) RETURN s {.id, .title, .note} AS s ORDER BY s.id")
    entities = neo4j.read(
        """MATCH (e:Entity)
       OPTIONAL MATCH (e)-[:IN_PERIOD]->(p:Period)
       OPTIONAL MATCH (e)-[:CITED_BY]->(s:Source)
       WITH e, collect(DISTINCT p.id) AS periodIds, collect(DISTINCT s.id) AS sourceIds
       RETURN e.id AS id, e.type AS type, e.name AS name, e.aliases AS aliases,
              head(periodIds) AS periodId, e.date AS date,
              e.description AS description, e.note AS note, sourceIds
       ORDER BY id"""
    )
    relations = neo4j.read(
        """MATCH (h:Entity)-[r:RELATION]->(t:Entity)
       RETURN h.id AS head, r.type AS relation, t.id AS tail, r.note AS note,
              coalesce(r.sourceIds, []) AS sourceIds
       ORDER BY head, relation, tail"""
    )
    claims = neo4j.read(
        """MATCH (c:Claim)-[:ABOUT]->(e:Entity)
       OPTIONAL MATCH (c)-[pos:POSITION]->(s:Source)
       WITH c, e, pos, s ORDER BY c.id, pos.order
       WITH c, e, collect(CASE WHEN s IS NULL THEN NULL
                               ELSE {source_id: s.id, claim: pos.text} END) AS positions
       RETURN c.id AS id, e.id AS topicEntityId, c.description AS description, positions
       ORDER BY id"""
    )
    return {
        "periods": [r["p"] for r in periods],
        "sources": [{k: v for k, v in r["s"].items() if v is not None} for r in sources],
        "entities": [_entity(r) for r in entities],
        "relations": [_relation(r) for r in relations],
        "claims": [
            {"id": r["id"], "topic_entity_id": r["topicEntityId"], "description": r["description"],
             "positions": r["positions"] or []}
            for r in claims
        ],
    }


def _entity(r: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {"id": r["id"], "type": r["type"], "name": r["name"]}
    if r.get("aliases"):
        out["aliases"] = r["aliases"]
    out["period_id"] = r.get("periodId")
    for key in ("date", "description", "note"):
        if r.get(key):
            out[key] = r[key]
    out["source_ids"] = sorted(r.get("sourceIds") or [])
    return out


def _relation(r: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {"head": r["head"], "relation": r["relation"], "tail": r["tail"]}
    if r.get("note"):
        out["note"] = r["note"]
    out["source_ids"] = r.get("sourceIds") or []
    return out


def _ordered(items: list[dict[str, Any]], base: list[dict[str, Any]], key) -> list[dict[str, Any]]:
    """Giữ thứ tự của tệp cũ; phần tử mới xếp cuối theo thứ tự truy vấn."""
    rank = {}
    for i, item in enumerate(base):
        rank.setdefault(key(item), i)
    known = [x for x in items if key(x) in rank]
    new = [x for x in items if key(x) not in rank]
    return sorted(known, key=lambda x: rank[key(x)]) + new


def to_document(graph: dict[str, Any], base: dict[str, Any] | None) -> dict[str, Any]:
    base = base or {}
    rel_key = lambda r: (r["head"], r["relation"], r["tail"])  # noqa: E731
    meta = dict(base.get("_meta") or {})
    # `entity_count` giữ nhật ký soạn tay; số liệu hiện tại ghi ở khoá riêng.
    meta["exported"] = (
        f"Xuất từ Neo4j bằng kg-export: {len(graph['entities'])} thực thể, "
        f"{len(graph['relations'])} quan hệ ({len({r['relation'] for r in graph['relations']})} loại), "
        f"{len(graph['claims'])} nhận định, {len(graph['periods'])} thời kỳ, {len(graph['sources'])} nguồn."
    )
    return {
        "_meta": meta,
        "periods": _ordered(graph["periods"], base.get("periods") or [], lambda p: p["id"]),
        "sources": _ordered(graph["sources"], base.get("sources") or [], lambda s: s["id"]),
        "entities": _ordered(graph["entities"], base.get("entities") or [], lambda e: e["id"]),
        "relations": _ordered(graph["relations"], base.get("relations") or [], rel_key),
        "claims": _ordered(graph["claims"], base.get("claims") or [], lambda c: c["id"]),
    }


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Xuất đồ thị tri thức từ Neo4j ra tệp JSON")
    parser.add_argument("--out", type=Path, default=DEFAULT_FILE)
    parser.add_argument("--base", type=Path, help="Tệp lấy _meta và thứ tự (mặc định: tệp đích nếu đã có)")
    args = parser.parse_args(argv)

    settings = Neo4jSettings.from_env()
    if not settings.configured:
        sys.exit("Thiếu cấu hình Neo4j: cần NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD")
    base_path = args.base or (args.out if args.out.exists() else None)
    base = json.loads(base_path.read_text(encoding="utf-8")) if base_path else None
    neo4j = Neo4jClient(settings)
    try:
        graph = read_graph(neo4j)
    finally:
        neo4j.close()
    doc = to_document(graph, base)
    args.out.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        f"Đã xuất {len(doc['entities'])} thực thể, {len(doc['relations'])} quan hệ, "
        f"{len(doc['claims'])} nhận định → {args.out}"
    )


if __name__ == "__main__":
    main()
