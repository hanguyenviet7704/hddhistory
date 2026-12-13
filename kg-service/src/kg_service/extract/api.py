"""POST /v1/extract/preview: đoạn văn → thực thể, quan hệ đề xuất (không ghi đồ thị).

Request:  {"text": str (≤ 6000 ký tự), "sourceId": str | null}
Response: {"entities": [...], "relations": [...], "rejected": [...], "summary": {...}}

Trạng thái thực thể: `new` | `existing` (đã có, trả `matchIds`) | `similar` (gần giống, cần
người chọn gộp hay tạo mới). Trạng thái quan hệ: `new` | `duplicate` | `inverse_duplicate` |
`needs_review` (một đầu còn `similar`). `rejected` ghi lý do từng mục bị loại.
"""

from __future__ import annotations

import json
import re
from typing import Any

from ..coach.retrieval.entity_linker import find_entity_mentions
from ..coach.retrieval.kg_graph import display_name
from ..jstext import js_trim
from ..snapshot import Snapshot
from .dedupe import EntityIndex, RelationIndex, exact_key, names_of, relation_key
from .llm import JsonLlm
from .prompt import SYSTEM, build_user_prompt
from .validate import check_entity, check_relation

MAX_TEXT = 6000
MAX_ITEMS = 60
MAX_KNOWN = 30
_FENCE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


def _str(value: Any) -> str:
    return js_trim(value) if isinstance(value, str) else ""


def _parse(raw: str) -> dict[str, Any]:
    try:
        data = json.loads(_FENCE.sub("", raw.strip()))
    except json.JSONDecodeError as exc:
        raise ValueError("LLM trả JSON không hợp lệ") from exc
    if not isinstance(data, dict):
        raise ValueError("LLM trả JSON không phải đối tượng")
    return data


def _clean_entity(item: Any) -> dict[str, Any]:
    item = item if isinstance(item, dict) else {}
    aliases = [a for a in (_str(x) for x in item.get("aliases") or []) if a] if isinstance(item.get("aliases"), list) else []
    return {
        "name": _str(item.get("name")),
        "type": _str(item.get("type")),
        "aliases": aliases,
        "description": _str(item.get("description")),
        "date": _str(item.get("date")),
        "quote": _str(item.get("quote")),
    }


def extract_preview(body: dict[str, Any], snapshot: Snapshot, llm: JsonLlm) -> dict[str, Any]:
    text = _str(body.get("text"))
    if not text:
        raise ValueError("text không được để trống")
    if len(text) > MAX_TEXT:
        raise ValueError(f"text dài quá {MAX_TEXT} ký tự")
    source_id = body.get("sourceId") or None
    if source_id is not None and source_id not in snapshot.sources:
        raise ValueError(f"sourceId không có trong đồ thị: {source_id}")

    # Đưa sẵn tên các thực thể đã có trong đoạn để LLM dùng đúng tên, bớt sinh bản trùng.
    known_ids: list[str] = []
    for mention in find_entity_mentions(text, snapshot):
        if mention.entity_id not in known_ids:
            known_ids.append(mention.entity_id)
    known = [(display_name(snapshot.entities[i]), snapshot.entities[i].type) for i in known_ids[:MAX_KNOWN]]

    data = _parse(llm.generate_json(SYSTEM, build_user_prompt(text, known)))
    raw_entities = data.get("entities") if isinstance(data.get("entities"), list) else []
    raw_relations = data.get("relations") if isinstance(data.get("relations"), list) else []

    eindex, rindex = EntityIndex(snapshot), RelationIndex(snapshot)
    rejected: list[dict[str, Any]] = []
    entities: list[dict[str, Any]] = []
    by_key: dict[str, dict[str, Any]] = {}  # khoá tên/bí danh → thực thể đề xuất

    for raw in raw_entities[:MAX_ITEMS]:
        item = _clean_entity(raw)
        problems = check_entity(item, text)
        if problems:
            rejected.append({"kind": "entity", "item": item, "reasons": problems})
            continue
        twin = next((by_key[exact_key(n)] for n in names_of(item["name"], item["aliases"]) if exact_key(n) in by_key), None)
        if twin is not None:  # cùng một thực thể xuất hiện hai lần trong lượt trích
            twin["aliases"] = [a for a in {*twin["aliases"], *item["aliases"], item["name"]} if exact_key(a) != exact_key(twin["name"])]
            twin["mergedFrom"] = twin.get("mergedFrom", 1) + 1
            continue
        res = eindex.resolve(item["name"], item["type"], item["aliases"])
        entry = {**item, "status": res.status, "matchIds": list(res.ids)}
        if res.note:
            entry["note"] = res.note
        if res.status == "existing":
            have = snapshot.entities[res.ids[0]]
            known_keys = {exact_key(n) for n in names_of(have.name, have.aliases)}
            entry["newAliases"] = [n for n in names_of(item["name"], item["aliases"]) if exact_key(n) not in known_keys]
        entities.append(entry)
        for n in names_of(item["name"], item["aliases"]):
            by_key[exact_key(n)] = entry

    def endpoint(name: str) -> dict[str, Any] | None:
        entry = by_key.get(exact_key(name))
        if entry is not None:
            ref = entry["matchIds"][0] if entry["status"] == "existing" else "new:" + exact_key(entry["name"])
            return {"name": entry["name"], "ref": ref, "status": entry["status"], "names": names_of(entry["name"], entry["aliases"]),
                    "matchIds": entry["matchIds"]}
        ids = eindex.exact.get(exact_key(name), [])
        if len(ids) == 1:
            e = snapshot.entities[ids[0]]
            return {"name": display_name(e), "ref": e.id, "status": "existing", "names": names_of(e.name, e.aliases), "matchIds": [e.id]}
        return None

    relations: list[dict[str, Any]] = []
    seen: dict[tuple[str, str, str], dict[str, Any]] = {}
    for raw in raw_relations[:MAX_ITEMS]:
        raw = raw if isinstance(raw, dict) else {}
        item = {"head": _str(raw.get("head")), "relation": _str(raw.get("relation")), "tail": _str(raw.get("tail")), "quote": _str(raw.get("quote"))}
        head, tail = endpoint(item["head"]), endpoint(item["tail"])
        if head is None or tail is None:
            missing = [n for n, e in ((item["head"], head), (item["tail"], tail)) if e is None]
            rejected.append({"kind": "relation", "item": item, "reasons": [f"thực thể chưa có trong danh sách trích hoặc đồ thị: {', '.join(missing)}"]})
            continue
        problems = check_relation(item, text, head["names"], tail["names"])
        if head["ref"] == tail["ref"]:
            problems.append("hai đầu là cùng một thực thể")
        if problems:
            rejected.append({"kind": "relation", "item": item, "reasons": problems})
            continue
        key = relation_key(head["ref"], item["relation"], tail["ref"])
        if key in seen:  # lặp trong cùng lượt trích
            seen[key]["mergedFrom"] = seen[key].get("mergedFrom", 1) + 1
            continue
        status, _ = rindex.status(head["ref"], item["relation"], tail["ref"])
        entry = {"head": {"name": head["name"], "id": head["ref"] if not head["ref"].startswith("new:") else None, "status": head["status"]},
                 "relation": item["relation"],
                 "tail": {"name": tail["name"], "id": tail["ref"] if not tail["ref"].startswith("new:") else None, "status": tail["status"]},
                 "quote": item["quote"], "status": status}
        if "similar" in (head["status"], tail["status"]) and status == "new":
            entry["status"] = "needs_review"
        if status == "duplicate" and source_id:
            have = rindex.by_triple[(head["ref"], item["relation"], tail["ref"])]
            entry["canAddSource"] = source_id not in have.source_ids
        if head["status"] == "existing" and tail["status"] == "existing":
            other = rindex.other_types(head["ref"], tail["ref"], item["relation"])
            if other:
                entry["otherRelationsBetween"] = other
        seen[key] = entry
        relations.append(entry)

    def count(rows: list[dict[str, Any]]) -> dict[str, int]:
        out: dict[str, int] = {}
        for r in rows:
            out[r["status"]] = out.get(r["status"], 0) + 1
        return out

    return {
        "entities": entities,
        "relations": relations,
        "rejected": rejected,
        "summary": {"entities": count(entities), "relations": count(relations), "rejected": len(rejected), "knownInText": len(known)},
    }
