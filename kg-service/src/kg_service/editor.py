"""Ghi đồ thị tri thức: Neo4j là nguồn chuẩn, trang admin sửa trực tiếp qua đây.

Chỉ thêm/sửa thực thể và thêm/xoá quan hệ. Chưa có xoá thực thể: ý chính,
video và câu hỏi sinh tự động trong Mongo trỏ tới thực thể bằng id, mà
kg-service không thấy được các tham chiếu đó.

Mọi lần ghi:
- kiểm đầu vào trước khi chạm Neo4j (loại thực thể, loại quan hệ, thời kỳ,
  nguồn, thực thể hai đầu phải có thật) → `EditError` 400/404/409;
- chạy trong một transaction;
- ghi `createdAt/createdBy`, `updatedAt/updatedBy` lên nút hoặc cạnh. Bản chụp
  và tra cứu không đọc các thuộc tính này;
- `kg-export` xuất ngược Neo4j ra tệp JSON khi cần bản lưu trong git.
"""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

from neo4j.exceptions import ConstraintError

from .jstext import js_trim, normalize_vietnamese
from .labels import KG_ENTITY_TYPE_LABELS, KG_RELATION_LABELS
from .repository import Neo4jClient

ID_PATTERN = re.compile(r"^[a-z0-9][a-z0-9_]{0,79}$")
MAX_NAME = 200
MAX_TEXT = 4000
MAX_ALIASES = 30


class EditError(Exception):
    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def _bad(message: str) -> EditError:
    return EditError(400, "bad_request", message)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _text(body: dict[str, Any], key: str, *, required: bool = False, limit: int = MAX_TEXT) -> str | None:
    value = body.get(key)
    if value is None:
        if required:
            raise _bad(f"Thiếu trường '{key}'")
        return None
    if not isinstance(value, str):
        raise _bad(f"'{key}' phải là chuỗi")
    value = js_trim(value)
    if required and not value:
        raise _bad(f"'{key}' không được để trống")
    if len(value) > limit:
        raise _bad(f"'{key}' dài quá {limit} ký tự")
    return value or None


def _string_list(body: dict[str, Any], key: str, limit: int = MAX_ALIASES) -> list[str]:
    value = body.get(key)
    if value is None:
        return []
    if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
        raise _bad(f"'{key}' phải là danh sách chuỗi")
    out: list[str] = []
    for v in value:
        v = js_trim(v)
        if v and v not in out:
            out.append(v)
    if len(out) > limit:
        raise _bad(f"'{key}' có quá {limit} phần tử")
    return out


def slugify(name: str) -> str:
    """`Trận Cầu Giấy năm 1873` → `tran_cau_giay_nam_1873` (cùng kiểu id trong tệp nguồn)."""
    slug = re.sub(r"[^a-z0-9]+", "_", normalize_vietnamese(name)).strip("_")
    return slug[:60].rstrip("_") or "thuc_the"


class GraphEditor:
    def __init__(self, neo4j: Neo4jClient) -> None:
        self.neo4j = neo4j

    # --- danh mục cho form -------------------------------------------------------

    def meta(self) -> dict[str, Any]:
        periods = self.neo4j.read("MATCH (p:Period) RETURN p {.id, .name, .start, .end} AS p ORDER BY p.id")
        sources = self.neo4j.read("MATCH (s:Source) RETURN s {.id, .title, .note} AS s ORDER BY s.id")
        return {
            "entityTypes": [{"id": k, "label": v} for k, v in KG_ENTITY_TYPE_LABELS.items()],
            "relationTypes": [{"id": k, "label": v} for k, v in KG_RELATION_LABELS.items()],
            "periods": [r["p"] for r in periods],
            "sources": [r["s"] for r in sources],
        }

    # --- thực thể ----------------------------------------------------------------

    def create_entity(self, body: dict[str, Any], actor: str | None) -> str:
        name = _text(body, "name", required=True, limit=MAX_NAME)
        type_ = self._entity_type(body.get("type"))
        aliases = _string_list(body, "aliases")
        period_id = self._period(body.get("periodId"))
        source_ids = self._sources(body.get("sourceIds"))

        explicit = body.get("id")
        if explicit is not None:
            if not isinstance(explicit, str) or not ID_PATTERN.match(explicit):
                raise _bad("id chỉ gồm chữ thường không dấu, số và '_' (tối đa 80 ký tự)")
            if self._exists(explicit):
                raise EditError(409, "conflict", f"Đã có thực thể id '{explicit}'")
            id_ = explicit
        else:
            id_ = self._free_id(slugify(name))

        now = _now()
        props = {
            "id": id_,
            "type": type_,
            "name": name,
            "searchName": normalize_vietnamese(name),
            "aliases": aliases,
            "searchAliases": [normalize_vietnamese(a) for a in aliases],
            "date": _text(body, "date", limit=MAX_NAME),
            "description": _text(body, "description"),
            "note": _text(body, "note"),
            "createdAt": now,
            "createdBy": actor,
            "updatedAt": now,
            "updatedBy": actor,
        }
        statements: list[tuple[str, dict[str, Any]]] = [("CREATE (e:Entity) SET e = $props", {"props": props})]
        statements += self._link_statements(id_, period_id, source_ids)
        try:
            self.neo4j.write_tx(statements)
        except ConstraintError as error:
            raise EditError(409, "conflict", f"Đã có thực thể id '{id_}'") from error
        return id_

    def update_entity(self, id_: str, body: dict[str, Any], actor: str | None) -> None:
        if not self._exists(id_):
            raise EditError(404, "not_found", f"Không có thực thể id '{id_}'")
        props: dict[str, Any] = {"updatedAt": _now(), "updatedBy": actor}
        if "name" in body:
            name = _text(body, "name", required=True, limit=MAX_NAME)
            props.update(name=name, searchName=normalize_vietnamese(name))
        if "type" in body:
            props["type"] = self._entity_type(body.get("type"))
        if "aliases" in body:
            aliases = _string_list(body, "aliases")
            props.update(aliases=aliases, searchAliases=[normalize_vietnamese(a) for a in aliases])
        for key, limit in (("date", MAX_NAME), ("description", MAX_TEXT), ("note", MAX_TEXT)):
            if key in body:
                props[key] = _text(body, key, limit=limit)

        statements: list[tuple[str, dict[str, Any]]] = [
            ("MATCH (e:Entity {id: $id}) SET e += $props", {"id": id_, "props": props})
        ]
        if "periodId" in body:
            period_id = self._period(body.get("periodId"))
            statements.append(("MATCH (e:Entity {id: $id})-[old:IN_PERIOD]->() DELETE old", {"id": id_}))
            statements += self._link_statements(id_, period_id, [])
        if "sourceIds" in body:
            source_ids = self._sources(body.get("sourceIds"))
            statements.append(("MATCH (e:Entity {id: $id})-[old:CITED_BY]->() DELETE old", {"id": id_}))
            statements += self._link_statements(id_, None, source_ids)
        self.neo4j.write_tx(statements)

    # --- quan hệ -----------------------------------------------------------------

    def create_relation(self, body: dict[str, Any], actor: str | None) -> dict[str, str]:
        head, type_, tail = self._relation_key(body)
        for id_ in (head, tail):
            if not self._exists(id_):
                raise EditError(404, "not_found", f"Không có thực thể id '{id_}'")
        if self._relation_exists(head, type_, tail):
            raise EditError(409, "conflict", "Quan hệ này đã có")
        source_ids = self._sources(body.get("sourceIds"))
        now = _now()
        self.neo4j.write_tx([(
            """MATCH (h:Entity {id: $head}), (t:Entity {id: $tail})
       CREATE (h)-[r:RELATION {type: $type}]->(t)
       SET r.note = $note, r.sourceIds = $sourceIds,
           r.createdAt = $now, r.createdBy = $actor""",
            {"head": head, "tail": tail, "type": type_, "note": _text(body, "note"),
             "sourceIds": source_ids, "now": now, "actor": actor},
        )])
        return {"head": head, "type": type_, "tail": tail}

    def delete_relation(self, body: dict[str, Any]) -> dict[str, str]:
        head, type_, tail = self._relation_key(body, check_type=False)
        rows = self.neo4j.write_tx([(
            """MATCH (:Entity {id: $head})-[r:RELATION {type: $type}]->(:Entity {id: $tail})
       DELETE r RETURN count(*) AS deleted""",
            {"head": head, "type": type_, "tail": tail},
        )])
        if not rows or not rows[0].get("deleted"):
            raise EditError(404, "not_found", "Không có quan hệ này")
        return {"head": head, "type": type_, "tail": tail}

    # --- kiểm đầu vào -------------------------------------------------------------

    def _entity_type(self, value: Any) -> str:
        if value not in KG_ENTITY_TYPE_LABELS:
            raise _bad(f"Loại thực thể phải là một trong: {', '.join(KG_ENTITY_TYPE_LABELS)}")
        return value

    def _period(self, value: Any) -> str | None:
        if value is None or value == "":
            return None
        if not isinstance(value, str) or not self.neo4j.read(
            "MATCH (p:Period {id: $id}) RETURN true AS found", {"id": value}
        ):
            raise _bad(f"Không có thời kỳ '{value}'")
        return value

    def _sources(self, value: Any) -> list[str]:
        ids = _string_list({"sourceIds": value}, "sourceIds", limit=20)
        if not ids:
            return []
        found = {r["id"] for r in self.neo4j.read("MATCH (s:Source) WHERE s.id IN $ids RETURN s.id AS id", {"ids": ids})}
        missing = [i for i in ids if i not in found]
        if missing:
            raise _bad(f"Không có nguồn: {', '.join(missing)}")
        return ids

    def _relation_key(self, body: dict[str, Any], check_type: bool = True) -> tuple[str, str, str]:
        head = _text(body, "head", required=True, limit=80)
        tail = _text(body, "tail", required=True, limit=80)
        type_ = _text(body, "type", required=True, limit=80)
        if check_type and type_ not in KG_RELATION_LABELS:
            raise _bad(f"Không có loại quan hệ '{type_}'")
        if head == tail:
            raise _bad("Hai đầu quan hệ phải là hai thực thể khác nhau")
        return head, type_, tail  # type: ignore[return-value]

    def _exists(self, id_: str) -> bool:
        return bool(self.neo4j.read("MATCH (e:Entity {id: $id}) RETURN true AS found LIMIT 1", {"id": id_}))

    def _relation_exists(self, head: str, type_: str, tail: str) -> bool:
        return bool(self.neo4j.read(
            "MATCH (:Entity {id: $head})-[r:RELATION {type: $type}]->(:Entity {id: $tail}) RETURN true AS found LIMIT 1",
            {"head": head, "type": type_, "tail": tail},
        ))

    def _free_id(self, base: str) -> str:
        taken = {r["id"] for r in self.neo4j.read(
            "MATCH (e:Entity) WHERE e.id = $base OR e.id STARTS WITH $prefix RETURN e.id AS id",
            {"base": base, "prefix": f"{base}_"},
        )}
        if base not in taken:
            return base
        n = 2
        while f"{base}_{n}" in taken:
            n += 1
        return f"{base}_{n}"

    @staticmethod
    def _link_statements(
        id_: str, period_id: str | None, source_ids: list[str]
    ) -> list[tuple[str, dict[str, Any]]]:
        out: list[tuple[str, dict[str, Any]]] = []
        if period_id:
            out.append((
                "MATCH (e:Entity {id: $id}), (p:Period {id: $periodId}) MERGE (e)-[:IN_PERIOD]->(p)",
                {"id": id_, "periodId": period_id},
            ))
        if source_ids:
            out.append((
                """UNWIND $sourceIds AS sid
       MATCH (e:Entity {id: $id}), (s:Source {id: sid}) MERGE (e)-[:CITED_BY]->(s)""",
                {"id": id_, "sourceIds": source_ids},
            ))
        return out
