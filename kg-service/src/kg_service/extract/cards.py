"""Trích đồ thị từ Thẻ ý chính của giáo trình: mỗi thẻ là một đoạn văn đầu vào.

    uv run kg-extract-cards --limit 20                 # chỉ báo cáo, KHÔNG ghi đồ thị
    uv run kg-extract-cards --limit 20 --apply         # ghi các mục "new" (bỏ "similar"/"needs_review")

Gọi kg-service đang chạy qua HTTP (`/v1/extract/preview`, `/v1/admin/*`), nên dùng lại
đúng kiểm tra bịa/đại từ, chống trùng và bản chụp mới nhất sau mỗi lần ghi.
Mặc định chỉ sinh báo cáo JSON để giảng viên duyệt; `--apply` chỉ thêm, không sửa
hay xoá thứ đã có, và đánh dấu người ghi là `extract-cards`.

Mỗi thẻ có sẵn `entityIds` (gắn tay lúc soạn giáo trình), dùng làm đáp án để đo độ phủ:
trong số thực thể đã gắn cho thẻ, LLM nhận lại được bao nhiêu.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Iterator

DEFAULT_CURRICULUM = Path(__file__).resolve().parents[4] / "hddhistory-api" / "scripts" / "data" / "vn-history-curriculum.json"
ACTOR = "extract-cards"


def iter_cards(curriculum: dict[str, Any]) -> Iterator[dict[str, Any]]:
    """Mọi thẻ trong cây categories → courses → lessons → keypoints, kèm thời kỳ."""
    for category in curriculum.get("categories", []):
        period_id = category.get("periodId")
        for course in category.get("courses", []):
            for lesson in course.get("lessons", []):
                for card in lesson.get("keypoints", []):
                    text = f"{card.get('titleVi', '')}. {card.get('descriptionVi', '')}".strip(". ")
                    yield {
                        "lesson": lesson.get("titleVi", ""),
                        "title": card.get("titleVi", ""),
                        "text": text,
                        "entityIds": list(card.get("entityIds") or []),
                        "periodId": period_id,
                    }


def score_card(card: dict[str, Any], preview: dict[str, Any]) -> dict[str, Any]:
    """Độ phủ so với entityIds đã gắn tay: LLM nhận lại được bao nhiêu thực thể."""
    found: set[str] = set()
    for entity in preview.get("entities", []):
        if entity.get("status") == "existing":
            found.update(entity.get("matchIds") or [])
    gold = set(card["entityIds"])
    return {"gold": len(gold), "recalled": len(gold & found), "missed": sorted(gold - found)}


def plan_writes(preview: dict[str, Any]) -> dict[str, list[dict[str, Any]]]:
    """Chỉ lấy mục an toàn để ghi tự động: thực thể `new`, quan hệ `new`.

    `similar` (gần giống thực thể có sẵn) và `needs_review` luôn để người duyệt."""
    entities = [e for e in preview.get("entities", []) if e.get("status") == "new"]
    relations = [r for r in preview.get("relations", []) if r.get("status") == "new"]
    return {"entities": entities, "relations": relations}


class Client:
    def __init__(self, base: str, token: str) -> None:
        self.base, self.token = base.rstrip("/"), token

    def call(self, method: str, path: str, body: dict[str, Any] | None = None, timeout: int = 180) -> tuple[int, dict[str, Any]]:
        headers = {"content-type": "application/json", "x-kg-actor": ACTOR}
        if self.token:
            headers["authorization"] = f"Bearer {self.token}"
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.status, json.loads(resp.read() or b"{}")
        except urllib.error.HTTPError as err:
            try:
                return err.code, json.loads(err.read() or b"{}")
            except ValueError:
                return err.code, {}


def apply_writes(client: Client, plan: dict[str, list[dict[str, Any]]], card: dict[str, Any], source_id: str | None) -> dict[str, int]:
    done = {"entities": 0, "relations": 0, "skipped": 0, "failed": 0}
    ids: dict[str, str] = {}
    sources = [source_id] if source_id else []
    for e in plan["entities"]:
        body = {"name": e["name"], "type": e["type"], "aliases": e["aliases"], "description": e["description"],
                "date": e["date"] or None, "periodId": card["periodId"], "sourceIds": sources}
        status, data = client.call("POST", "/v1/admin/entities", body)
        if status == 201:
            ids[e["name"]] = data["id"]
            done["entities"] += 1
        elif status == 409:
            done["skipped"] += 1
        else:
            done["failed"] += 1
    for r in plan["relations"]:
        head = r["head"]["id"] or ids.get(r["head"]["name"])
        tail = r["tail"]["id"] or ids.get(r["tail"]["name"])
        if not head or not tail:
            done["skipped"] += 1
            continue
        body = {"head": head, "type": r["relation"], "tail": tail, "sourceIds": sources, "note": f"Trích: {r['quote']}"[:500]}
        status, _ = client.call("POST", "/v1/admin/relations", body)
        if status == 201:
            done["relations"] += 1
        elif status == 409:
            done["skipped"] += 1
        else:
            done["failed"] += 1
    return done


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--curriculum", type=Path, default=DEFAULT_CURRICULUM)
    ap.add_argument("--url", default=os.environ.get("KG_URL", "http://localhost:8200"))
    ap.add_argument("--offset", type=int, default=0)
    ap.add_argument("--limit", type=int, default=20, help="số thẻ chạy; 0 = tất cả")
    ap.add_argument("--source-id", default=None, help="gắn nguồn có sẵn trong đồ thị cho mục được ghi")
    ap.add_argument("--apply", action="store_true", help="ghi mục new vào đồ thị (mặc định chỉ báo cáo)")
    ap.add_argument("--sleep", type=float, default=0.5, help="nghỉ giữa hai thẻ (giây)")
    ap.add_argument("--out", type=Path, default=Path("extract-cards-report.json"))
    args = ap.parse_args(argv)

    cards = list(iter_cards(json.loads(args.curriculum.read_text(encoding="utf-8"))))
    cards = cards[args.offset:]
    if args.limit:
        cards = cards[: args.limit]
    client = Client(args.url, os.environ.get("KG_SERVICE_TOKEN", ""))

    report: list[dict[str, Any]] = []
    totals = {"gold": 0, "recalled": 0, "newEntities": 0, "similar": 0, "newRelations": 0, "needsReview": 0, "duplicates": 0,
              "rejected": 0, "errors": 0}
    for i, card in enumerate(cards, 1):
        body: dict[str, Any] = {"text": card["text"][:6000]}
        if args.source_id:
            body["sourceId"] = args.source_id
        status, preview = client.call("POST", "/v1/extract/preview", body)
        if status != 200:
            totals["errors"] += 1
            report.append({"card": card["title"], "lesson": card["lesson"], "error": preview.get("detail", status)})
            print(f"[{i}/{len(cards)}] {card['title'][:50]}: LỖI {status}", file=sys.stderr)
            continue
        score = score_card(card, preview)
        plan = plan_writes(preview)
        entry: dict[str, Any] = {"card": card["title"], "lesson": card["lesson"], "score": score, "preview": preview}
        if args.apply and (plan["entities"] or plan["relations"]):
            entry["written"] = apply_writes(client, plan, card, args.source_id)
        report.append(entry)
        totals["gold"] += score["gold"]
        totals["recalled"] += score["recalled"]
        totals["newEntities"] += len(plan["entities"])
        totals["newRelations"] += len(plan["relations"])
        totals["similar"] += sum(1 for e in preview["entities"] if e["status"] == "similar")
        totals["needsReview"] += sum(1 for r in preview["relations"] if r["status"] == "needs_review")
        totals["duplicates"] += sum(1 for r in preview["relations"] if r["status"] in ("duplicate", "inverse_duplicate"))
        totals["rejected"] += len(preview["rejected"])
        print(f"[{i}/{len(cards)}] {card['title'][:50]}: phủ {score['recalled']}/{score['gold']}, "
              f"mới {len(plan['entities'])} tt / {len(plan['relations'])} qh", file=sys.stderr)
        time.sleep(args.sleep)

    totals["recallRate"] = round(totals["recalled"] / totals["gold"], 3) if totals["gold"] else None
    args.out.write_text(json.dumps({"mode": "apply" if args.apply else "report", "totals": totals, "cards": report},
                                   ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(totals, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
