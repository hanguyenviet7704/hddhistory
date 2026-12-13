"""Chụp phản hồi các endpoint /api/v1/knowledge-graph của hddhistory-api bản TS
(trước khi chuyển sang kg-service), làm đáp án cho tests/test_http_parity.py.

    API=http://localhost:4000/api/v1 TOKEN_FILE=... uv run python tools/capture_http_goldens.py tests/fixtures/http

Chỉ đọc; token đọc từ tệp, không in ra.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

API = os.environ.get("API", "http://localhost:4000/api/v1")
TOKEN = Path(os.environ["TOKEN_FILE"]).read_text().strip()


def get(path: str, query: dict | None = None) -> dict:
    q = {k: v for k, v in (query or {}).items() if v is not None}
    url = f"{API}/knowledge-graph{path}" + (f"?{urllib.parse.urlencode(q)}" if q else "")
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {TOKEN}"})
    try:
        with urllib.request.urlopen(req) as res:
            body = json.load(res)
            return {"request": {"path": path, "query": q}, "status": res.status, "data": body.get("data")}
    except urllib.error.HTTPError as err:
        body = json.load(err)
        return {"request": {"path": path, "query": q}, "status": err.code, "message": body.get("message")}


def main(out_dir: str) -> None:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    rows = json.loads((Path(__file__).parent.parent / "tests/fixtures/snapshot-rows.json").read_text())
    entities = rows["entities"]
    periods = [p["id"] for p in rows["periods"]]

    overview = [get("/overview")]

    queries: list[str] = ["", "tran", "Trần", "TRAN HUNG", "  ly   thai  to ", "nguyen", "đà nẵng", "da nang", "bach dang",
                          "khoi nghia", "chiến", "1945", "zzzz-khong-co", "a", "e", "hai ba trung", "Hai Bà"]
    for e in entities:
        name = e["name"]
        queries += [name, name.split(" ")[0], name[: max(2, len(name) // 2)]]
        queries += (e.get("aliases") or [])[:2]
    seen: set[str] = set()
    search = []
    for i, q in enumerate(queries):
        if q in seen:
            continue
        seen.add(q)
        search.append(get("/entities", {"q": q, "limit": [20, 5, 300, 1][i % 4]}))
    for t in ["figure", "event", "organization", "place"]:
        search.append(get("/entities", {"type": t, "limit": 300}))
        search.append(get("/entities", {"q": "tran", "type": t}))
    for p in periods + ["p99_none"]:
        search.append(get("/entities", {"periodId": p, "limit": 300}))
        search.append(get("/entities", {"q": "nguyen", "periodId": p, "type": "figure"}))

    profile = [get(f"/entities/{e['id']}") for e in entities] + [get("/entities/khong-ton-tai")]
    related = []
    for i, e in enumerate(entities):
        related.append(get(f"/entities/{e['id']}/related", {"maxHops": [1, 2, 3][i % 3], "limit": [20, 50, 5][i % 3]}))
    related.append(get("/entities/khong-ton-tai/related"))

    for name, cases in [("overview", overview), ("search", search), ("profile", profile), ("related", related)]:
        (out / f"{name}.json").write_text(json.dumps(cases, ensure_ascii=False, indent=1))
        bad = sum(1 for c in cases if c["status"] >= 500)
        print(f"{name}: {len(cases)} ca, {bad} lỗi 5xx")


if __name__ == "__main__":
    main(sys.argv[1])
