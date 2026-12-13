"""Lớp DUY NHẤT chạm Neo4j. Port 1-1 `KnowledgeGraphRepository`
(hddhistory-api `knowledge-graph/repository/knowledge-graph.repository.ts`).

Các câu Cypher chép nguyên văn từ bản TS, để cùng một Neo4j cho ra cùng thứ tự
kết quả (`collect(DISTINCT …)`, `ORDER BY` …) — đối chiếu bằng
`tests/test_http_parity.py` với ảnh chụp phản hồi của API cũ.

Driver tạo lười: service vẫn boot khi chưa cấu hình Neo4j, chỉ endpoint đồ thị
trả 503 khi có người gọi.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Any

from neo4j import Driver, GraphDatabase, READ_ACCESS

from .jstext import normalize_vietnamese


class Neo4jNotConfigured(RuntimeError):
    pass


@dataclass(frozen=True)
class Neo4jSettings:
    uri: str | None
    user: str | None
    password: str | None

    @classmethod
    def from_env(cls) -> "Neo4jSettings":
        return cls(os.environ.get("NEO4J_URI"), os.environ.get("NEO4J_USER"), os.environ.get("NEO4J_PASSWORD"))

    @property
    def configured(self) -> bool:
        return bool(self.uri and self.user and self.password)


class Neo4jClient:
    def __init__(self, settings: Neo4jSettings) -> None:
        self._settings = settings
        self._driver: Driver | None = None

    def _get_driver(self) -> Driver:
        if not self._settings.configured:
            raise Neo4jNotConfigured("Chưa cấu hình Neo4j: cần đặt NEO4J_URI, NEO4J_USER và NEO4J_PASSWORD")
        if self._driver is None:
            s = self._settings
            self._driver = GraphDatabase.driver(s.uri, auth=(s.user, s.password))
        return self._driver

    def read(self, cypher: str, params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
        with self._get_driver().session(default_access_mode=READ_ACCESS) as session:
            return [record.data() for record in session.run(cypher, params or {})]

    def write(self, cypher: str, params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
        with self._get_driver().session() as session:
            return [record.data() for record in session.run(cypher, params or {})]

    def write_tx(self, statements: list[tuple[str, dict[str, Any]]]) -> list[dict[str, Any]]:
        """Chạy nhiều câu trong một transaction; trả kết quả của câu cuối.
        Một câu lỗi thì cả lượt không có hiệu lực."""

        def work(tx) -> list[dict[str, Any]]:
            rows: list[dict[str, Any]] = []
            for cypher, params in statements:
                rows = [record.data() for record in tx.run(cypher, params)]
            return rows

        with self._get_driver().session() as session:
            return session.execute_write(work)

    def close(self) -> None:
        if self._driver is not None:
            self._driver.close()
            self._driver = None


# --- ánh xạ ---------------------------------------------------------------------
# `record.data()` biến nút thành dict thuộc tính, nên `row["e"]` đã là
# properties (bên TS là `row.e.properties`).


def _summary(p: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {"id": p.get("id"), "type": p.get("type"), "name": p.get("name")}
    if p.get("description"):
        out["description"] = p["description"]
    if p.get("aliases"):
        out["aliases"] = p["aliases"]
    if p.get("date"):
        out["date"] = p["date"]
    return out


def _source(p: dict[str, Any]) -> dict[str, Any]:
    out = {"id": p.get("id"), "title": p.get("title")}
    if p.get("note"):
        out["note"] = p["note"]
    return out


def _relations(items: list[Any] | None, source_by_id: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    # Cypher trả một phần tử rỗng khi OPTIONAL MATCH không khớp gì.
    out = []
    for item in items or []:
        if not item or not item.get("entity"):
            continue
        sources = [source_by_id[sid] for sid in item.get("sourceIds") or [] if sid in source_by_id]
        rel: dict[str, Any] = {"relation": item.get("relation"), "entity": _summary(item["entity"])}
        if item.get("note"):
            rel["note"] = item["note"]
        if sources:
            rel["sources"] = sources
        out.append(rel)
    return out


def _claims(items: list[Any] | None) -> list[dict[str, Any]]:
    out = []
    for item in items or []:
        if not item or not item.get("claim"):
            continue
        positions = sorted(item.get("positions") or [], key=lambda p: p.get("order") or 0)
        out.append({
            "id": item["claim"].get("id"),
            "description": item["claim"].get("description"),
            "positions": [{"text": p.get("text"), "source": _source(p["source"])} for p in positions],
        })
    return out


class KnowledgeGraphRepository:
    def __init__(self, neo4j: Neo4jClient) -> None:
        self.neo4j = neo4j

    def search(self, query: str, limit: int, type_: str | None = None, period_id: str | None = None) -> list[dict]:
        rows = self.neo4j.read(
            """
      MATCH (e:Entity)
      WHERE ($type IS NULL OR e.type = $type)
        AND ($periodId IS NULL
             OR EXISTS { (e)-[:IN_PERIOD]->(:Period {id: $periodId}) })
      WITH e,
           CASE
             WHEN $q = '' THEN 0
             WHEN e.searchName STARTS WITH $q THEN 0
             WHEN e.searchName CONTAINS $q THEN 1
             WHEN any(a IN coalesce(e.searchAliases, []) WHERE a CONTAINS $q)
               THEN 2
             ELSE -1
           END AS rank
      WHERE rank >= 0
      RETURN e
      ORDER BY rank, size(e.name), e.name
      LIMIT toInteger($limit)
            """,
            {"q": normalize_vietnamese(query or ""), "limit": limit, "type": type_, "periodId": period_id},
        )
        return [_summary(row["e"]) for row in rows]

    def find_overview(self) -> dict[str, Any]:
        periods = self.neo4j.read(
            """
        MATCH (p:Period)
        OPTIONAL MATCH (e:Entity)-[:IN_PERIOD]->(p)
        RETURN p, count(e) AS entityCount
        ORDER BY p.id
            """
        )
        totals = self.neo4j.read(
            """
        MATCH (e:Entity)
        WITH count(e) AS entities, collect(e.type) AS types
        OPTIONAL MATCH ()-[r:RELATION]->()
        WITH entities, types, count(r) AS relations
        OPTIONAL MATCH (c:Claim)
        RETURN entities, types, relations, count(c) AS claims
            """
        )
        row = totals[0] if totals else {}
        by_type: dict[str, int] = {}
        for t in row.get("types") or []:
            by_type[t] = by_type.get(t, 0) + 1
        return {
            "periods": [{**r["p"], "entityCount": int(r["entityCount"])} for r in periods],
            "totals": {
                "entities": int(row.get("entities") or 0),
                "relations": int(row.get("relations") or 0),
                "claims": int(row.get("claims") or 0),
                "byType": by_type,
            },
        }

    def find_profile(self, id_: str) -> dict[str, Any] | None:
        rows = self.neo4j.read(
            """
      MATCH (e:Entity {id: $id})
      OPTIONAL MATCH (e)-[r:RELATION]->(target:Entity)
      WITH e, collect(DISTINCT {
        relation: r.type, note: r.note, entity: target,
        sourceIds: coalesce(r.sourceIds, [])
      }) AS outgoing
      OPTIONAL MATCH (source:Entity)-[r2:RELATION]->(e)
      WITH e, outgoing, collect(DISTINCT {
        relation: r2.type, note: r2.note, entity: source,
        sourceIds: coalesce(r2.sourceIds, [])
      }) AS incoming
      OPTIONAL MATCH (e)-[:IN_PERIOD]->(p:Period)
      OPTIONAL MATCH (peer:Entity)-[:IN_PERIOD]->(p)
      WHERE peer.id <> e.id
      WITH e, outgoing, incoming, p, collect(DISTINCT peer) AS samePeriod
      OPTIONAL MATCH (e)-[:CITED_BY]->(s:Source)
      WITH e, outgoing, incoming, p, samePeriod,
           collect(DISTINCT s) AS sources
      OPTIONAL MATCH (c:Claim)-[:ABOUT]->(e)
      WITH e, outgoing, incoming, p, samePeriod, sources,
           collect(DISTINCT {
             claim: c,
             positions: [(c)-[pos:POSITION]->(ps:Source) |
                         {text: pos.text, order: pos.order, source: ps}]
           }) AS claims
      RETURN e, p, outgoing, incoming, samePeriod, sources, claims
            """,
            {"id": id_},
        )
        if not rows:
            return None
        source_by_id = {s["id"]: s for s in (_source(r["s"]) for r in self.neo4j.read("MATCH (s:Source) RETURN s"))}
        row = rows[0]
        e = row["e"]
        profile = _summary(e)
        if e.get("note"):
            profile["note"] = e["note"]
        if row.get("p"):
            profile["period"] = row["p"]
        profile.update({
            "outgoing": _relations(row.get("outgoing"), source_by_id),
            "incoming": _relations(row.get("incoming"), source_by_id),
            "samePeriod": [_summary(n) for n in row.get("samePeriod") or []],
            "sources": [_source(n) for n in row.get("sources") or []],
            "claims": _claims(row.get("claims")),
        })
        return profile

    def exists(self, id_: str) -> bool:
        return bool(self.neo4j.read("MATCH (e:Entity {id: $id}) RETURN true AS found LIMIT 1", {"id": id_}))

    def find_related(self, id_: str, max_hops: int, limit: int) -> list[dict[str, Any]]:
        # Cypher không tham số hoá được độ dài đường đi; hops đã kẹp về 1–3.
        hops = min(max(int(max_hops), 1), 3)
        rows = self.neo4j.read(
            f"""
      MATCH path = shortestPath(
        (e:Entity {{id: $id}})-[:RELATION*1..{hops}]-(other:Entity)
      )
      WHERE other.id <> $id
      RETURN other,
             length(path) AS hops,
             [rel IN relationships(path) | rel.type] AS via
      ORDER BY hops, other.name
      LIMIT toInteger($limit)
            """,
            {"id": id_, "limit": limit},
        )
        return [{**_summary(r["other"]), "hops": int(r["hops"] or 0), "via": r.get("via") or []} for r in rows]

    def load_snapshot_rows(self) -> dict[str, Any]:
        """Cả đồ thị, cho bản chụp. Trả giá trị thuần, khoá camelCase như `KgSnapshotRows`."""
        entities = self.neo4j.read(
            """
        MATCH (e:Entity)
        OPTIONAL MATCH (e)-[:IN_PERIOD]->(p:Period)
        OPTIONAL MATCH (e)-[:CITED_BY]->(s:Source)
        WITH e, collect(DISTINCT p.id) AS periodIds,
             collect(DISTINCT s.id) AS sourceIds
        RETURN e.id AS id, e.type AS type, e.name AS name,
               e.description AS description, e.note AS note,
               e.date AS date, e.aliases AS aliases,
               head(periodIds) AS periodId, sourceIds
        ORDER BY id
            """
        )
        relations = self.neo4j.read(
            """
        MATCH (h:Entity)-[r:RELATION]->(t:Entity)
        RETURN h.id AS head, r.type AS type, t.id AS tail,
               r.note AS note, r.sourceIds AS sourceIds
        ORDER BY head, type, tail
            """
        )
        catalog = self.neo4j.read(
            """
        OPTIONAL MATCH (p:Period)
        WITH collect(p {.id, .name, .start, .end}) AS periods
        OPTIONAL MATCH (s:Source)
        RETURN periods, collect(s {.id, .title, .note}) AS sources
            """
        )
        claims = self.neo4j.read(
            """
        MATCH (c:Claim)-[:ABOUT]->(e:Entity)
        OPTIONAL MATCH (c)-[pos:POSITION]->(s:Source)
        WITH c, e, pos, s
        ORDER BY c.id, pos.order
        WITH c, e, collect(
          CASE WHEN s IS NULL THEN NULL
               ELSE {sourceId: s.id, text: pos.text} END
        ) AS positions
        RETURN c.id AS id, e.id AS topicEntityId,
               c.description AS description, positions
        ORDER BY id
            """
        )
        first = catalog[0] if catalog else {}
        return {
            "entities": entities,
            "relations": relations,
            "periods": first.get("periods") or [],
            "sources": first.get("sources") or [],
            "claims": claims,
        }
