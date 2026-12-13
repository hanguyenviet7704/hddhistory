"""Nạp đồ thị tri thức lịch sử Việt Nam vào Neo4j từ tệp JSON. Port 1-1
`scripts/seed-knowledge-graph.ts` của hddhistory-api (Cypher chép nguyên văn).

**Neo4j là nguồn chuẩn.** Trang admin sửa đồ thị thẳng trên Neo4j (qua
`/v1/admin/*`), nên nạp tệp lên một đồ thị đã có dữ liệu sẽ ghi đè các chỉnh
sửa đó. Vì vậy seeder chỉ tự chạy khi Neo4j còn trống (dựng lần đầu, máy mới);
đồ thị đã có dữ liệu thì phải nói rõ ý định:

    uv run kg-seed                  # Neo4j trống: nạp data/vn_history_seed.json
    uv run kg-seed --force          # MERGE theo id, ghi đè thuộc tính bằng giá trị trong tệp
    uv run kg-seed --reset          # xoá sạch đồ thị cũ rồi nạp lại từ tệp
    uv run kg-seed --file ../knowledge-graph/data/vn_history/vn_history_seed.json

Muốn lấy chỉnh sửa trên Neo4j về tệp thì chạy `uv run kg-export` trước.
    uv run kg-seed --refresh-url http://localhost:8200   # báo kg-service nạp lại bản chụp

Đọc NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD (và KG_SERVICE_TOKEN cho --refresh-url) từ env.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.request
from pathlib import Path
from typing import Any

from .jstext import js_trim, normalize_vietnamese
from .repository import Neo4jClient, Neo4jSettings

DEFAULT_FILE = Path(__file__).resolve().parents[2] / "data" / "vn_history_seed.json"


def entity_rows(entities: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    for e in entities:
        aliases = [js_trim(a) for a in e.get("aliases") or []]
        aliases = [a for a in aliases if a]
        date = e.get("date")
        rows.append({
            "id": e["id"],
            "type": e["type"],
            "name": e["name"],
            "searchName": normalize_vietnamese(e["name"]),
            # Mảng rỗng chứ không null: bên đọc luôn nhận về một danh sách.
            "aliases": aliases,
            "searchAliases": [normalize_vietnamese(a) for a in aliases],
            "date": (js_trim(date) if isinstance(date, str) else "") or None,
            "description": e.get("description"),
            "note": e.get("note"),
        })
    return rows


def seed(neo4j: Neo4jClient, data: dict[str, Any], reset: bool = False) -> dict[str, Any]:
    claims = data.get("claims") or []
    if reset:
        neo4j.write("MATCH (n) WHERE n:Entity OR n:Period OR n:Source OR n:Claim DETACH DELETE n")
        print("Đã xoá đồ thị cũ (--reset)")

    # Ràng buộc duy nhất kiêm chỉ mục — tra theo id là truy vấn nóng nhất.
    for label in ["Entity", "Period", "Source", "Claim"]:
        neo4j.write(
            f"CREATE CONSTRAINT {label.lower()}_id_unique IF NOT EXISTS FOR (n:{label}) REQUIRE n.id IS UNIQUE"
        )
    neo4j.write("CREATE INDEX entity_search_name IF NOT EXISTS FOR (e:Entity) ON (e.searchName)")

    neo4j.write(
        """UNWIND $rows AS row
       MERGE (p:Period {id: row.id})
       SET p.name = row.name, p.start = row.start, p.end = row.end""",
        {"rows": data["periods"]},
    )
    neo4j.write(
        """UNWIND $rows AS row
       MERGE (s:Source {id: row.id})
       SET s.title = row.title, s.note = row.note""",
        {"rows": [{**s, "note": s.get("note")} for s in data["sources"]]},
    )
    neo4j.write(
        """UNWIND $rows AS row
       MERGE (e:Entity {id: row.id})
       SET e.type = row.type, e.name = row.name,
           e.searchName = row.searchName,
           e.aliases = row.aliases, e.searchAliases = row.searchAliases,
           e.date = row.date,
           e.description = row.description, e.note = row.note""",
        {"rows": entity_rows(data["entities"])},
    )
    neo4j.write(
        """UNWIND $rows AS row
       MATCH (e:Entity {id: row.entityId}), (p:Period {id: row.periodId})
       MERGE (e)-[:IN_PERIOD]->(p)""",
        {"rows": [{"entityId": e["id"], "periodId": e["period_id"]} for e in data["entities"] if e.get("period_id")]},
    )
    neo4j.write(
        """UNWIND $rows AS row
       MATCH (e:Entity {id: row.entityId}), (s:Source {id: row.sourceId})
       MERGE (e)-[:CITED_BY]->(s)""",
        {"rows": [{"entityId": e["id"], "sourceId": sid} for e in data["entities"] for sid in e.get("source_ids") or []]},
    )
    # `type` nằm trong mẫu MERGE: hai quan hệ khác loại giữa cùng cặp thực thể
    # không bị gộp thành một cạnh.
    neo4j.write(
        """UNWIND $rows AS row
       MATCH (h:Entity {id: row.head}), (t:Entity {id: row.tail})
       MERGE (h)-[r:RELATION {type: row.relation}]->(t)
       SET r.note = row.note, r.sourceIds = row.sourceIds""",
        {"rows": [
            {"head": r["head"], "tail": r["tail"], "relation": r["relation"],
             "note": r.get("note"), "sourceIds": r.get("source_ids") or []}
            for r in data["relations"]
        ]},
    )
    # Cạnh của claim xoá rồi dựng lại mỗi lần chạy (hai lập trường có thể cùng
    # nguồn; lập trường bị bỏ khỏi tệp phải biến mất). `order` giữ thứ tự tệp.
    neo4j.write(
        """UNWIND $rows AS row
       MERGE (c:Claim {id: row.id})
       SET c.description = row.description
       WITH c
       OPTIONAL MATCH (c)-[old:ABOUT|POSITION]->()
       DELETE old""",
        {"rows": [{"id": c["id"], "description": c["description"]} for c in claims]},
    )
    neo4j.write(
        """UNWIND $rows AS row
       MATCH (c:Claim {id: row.claimId}), (e:Entity {id: row.entityId})
       MERGE (c)-[:ABOUT]->(e)""",
        {"rows": [{"claimId": c["id"], "entityId": c["topic_entity_id"]} for c in claims]},
    )
    neo4j.write(
        """UNWIND $rows AS row
       MATCH (c:Claim {id: row.claimId}), (s:Source {id: row.sourceId})
       CREATE (c)-[:POSITION {text: row.text, order: row.order}]->(s)""",
        {"rows": [
            # float: driver JS gửi mọi số dạng Float, nên đồ thị nạp bằng seeder TS
            # lưu `order` là 0.0, 1.0… — giữ y như vậy.
            {"claimId": c["id"], "sourceId": p["source_id"], "text": p["claim"], "order": float(order)}
            for c in claims
            for order, p in enumerate(c.get("positions") or [])
        ]},
    )

    counts = neo4j.read(
        """MATCH (e:Entity) WITH count(e) AS entities
       MATCH (p:Period) WITH entities, count(p) AS periods
       MATCH (s:Source) WITH entities, periods, count(s) AS sources
       MATCH ()-[r:RELATION]->() WITH entities, periods, sources, count(r) AS relations
       OPTIONAL MATCH (cl:Claim)
       RETURN entities, periods, sources, relations, count(cl) AS claims"""
    )
    return counts[0] if counts else {}


def notify_refresh(url: str) -> None:
    req = urllib.request.Request(f"{url.rstrip('/')}/v1/snapshot/refresh", method="POST")
    token = os.environ.get("KG_SERVICE_TOKEN")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=60) as res:
        print("kg-service nạp lại bản chụp:", res.read().decode())


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Nạp đồ thị tri thức vào Neo4j")
    parser.add_argument("--file", type=Path, default=DEFAULT_FILE)
    parser.add_argument("--reset", action="store_true", help="Xoá sạch đồ thị cũ rồi nạp lại từ tệp")
    parser.add_argument("--force", action="store_true", help="Nạp đè lên đồ thị đã có dữ liệu")
    parser.add_argument("--refresh-url", help="URL kg-service để báo nạp lại bản chụp sau khi nạp")
    args = parser.parse_args(argv)

    settings = Neo4jSettings.from_env()
    if not settings.configured:
        sys.exit("Thiếu cấu hình Neo4j: cần NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD")
    data = json.loads(args.file.read_text(encoding="utf-8"))
    print(
        f"Nguồn: {args.file}\n  {len(data['periods'])} thời kỳ, {len(data['sources'])} nguồn, "
        f"{len(data['entities'])} thực thể, {len(data['relations'])} quan hệ, {len(data.get('claims') or [])} nhận định"
    )
    neo4j = Neo4jClient(settings)
    try:
        existing = neo4j.read("MATCH (e:Entity) RETURN count(e) AS n")[0]["n"]
        if existing and not (args.force or args.reset):
            sys.exit(
                f"Neo4j đang có {existing} thực thể và là nguồn chuẩn: nạp tệp sẽ ghi đè chỉnh sửa trên admin.\n"
                "Chạy `uv run kg-export` để lấy dữ liệu hiện tại về tệp, hoặc thêm --force (nạp đè) / --reset (xoá rồi nạp)."
            )
        counts = seed(neo4j, data, reset=args.reset)
    finally:
        neo4j.close()
    print("Đồ thị sau khi nạp:", ", ".join(f"{v} {k}" for k, v in counts.items()))
    if args.refresh_url:
        notify_refresh(args.refresh_url)


if __name__ == "__main__":
    main()
