"""Điểm vào mức dây (JSON camelCase) cho phần sinh câu hỏi phụ thuộc đồ thị.

NestJS (`generated-question-generate.service.ts`, `generated-question.service.ts`)
gọi các hàm này qua HTTP thay cho `extractKgPaths`, `buildConstrainedPrompt`,
`parseQuestionJson`, `validateQuestion` và `snapshot.entities.has`. Phần còn
lại (keypoint qua Mongo, `pickKeypoint`, Gemini, lưu nháp) vẫn ở NestJS.

Mọi phản hồi trùng đúng `JSON.stringify` của đối tượng TS tương ứng (khoá
`undefined` bị bỏ, `null` giữ nguyên, số nguyên in không có `.0`) — đối chiếu
bằng `tests/fixtures/questions/*.json` (sinh bởi
`hddhistory-api/scripts/kg/kg-question-fixtures.ts`).

Hợp đồng
--------

`paths(body)` — thay `resolvePaths` → `extractKgPaths` + `exportPaths`:
    body:  {count: number,                 # DTO: số nguyên 1..20 (mặc định 5 do NestJS gắn)
            anchorEntityIds?: string[]|null,  # entityId và/hoặc entityIds của keypoint
            periodId?: string|null,        # vắng → khoá periodId vắng trong từng path;
                                           # null → "periodId": null (như TS)
            seed?: number|null}            # vắng/null → Date.now() (ms) như TS
    trả:   {promptVersion: string,         # GENERATED_QUESTION_PROMPT_VERSION
            seed: number,                  # seed THỰC SỰ đã dùng: body.seed, hoặc
                                           # Date.now() khi không gửi (TS không trả
                                           # trường này — thêm để /import tái lập được)
            paths: [{index: number,        # vị trí, = `pathIndex` khi /import
                     edges: [{head, relation, tail}],
                     facts: string[],      # "Đầu (ngày) — nhãn → Đuôi (ngày)"
                     entityIds: string[],  # đã sắp xếp (UTF-16)
                     periodId?: string|null,
                     prompt: string}]}     # buildConstrainedPrompt(facts)
    `paths.length` là `pathsFound`. `buildRow` lấy `entityIds`, `periodId ?? null`,
    `edges` (→ `kgPath`), `facts`; `promptVersion` lấy ở gốc.

`validate(body)` — thay `parseQuestionJson` + `validateQuestion` trong `buildRow`:
    body:  {raw: string, path: {facts: string[], entityIds: string[], ...}}
           (gửi nguyên một phần tử `paths` cũng được; chỉ đọc facts + entityIds)
    trả:   {draft: {question, options: string[], answer, explanation,
                    usedFacts: number[]} | null,   # null = JSON hỏng / thiếu question
            validation: {passed: bool, violations: string[], warnings: string[]}}

`validate_draft(body)` — thay `validateQuestion(next, next, snapshot)` ở
`generated-question.service.ts` `update()` (kiểm tra lại câu giáo viên vừa sửa
theo đường đi đã lưu của chính câu đó):
    body:  {draft: {question, options: string[], answer, explanation} | null,
            path: {facts: string[], entityIds: string[]}}
    trả:   {validation: {...như trên}}

`check_entities(body)` — thay `snapshot.entities.has(dto.entityId)` ở
`resolvePaths` (404 "Không có thực thể ..." khi `missing` khác rỗng):
    body:  {entityIds: string[]}
    trả:   {missing: string[]}   # theo thứ tự gửi, chỉ các id không có trong bản chụp

Đầu vào sai kiểu → `ValueError` (tầng HTTP đổi thành 400/422).
"""

from __future__ import annotations

import time
from typing import Any, Mapping

from ..snapshot import Snapshot
from .extractor import extract_kg_paths
from .prompt import GENERATED_QUESTION_PROMPT_VERSION, build_constrained_prompt
from .validator import QuestionDraft, parse_question_json, validate_question


def _is_number(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _str_list(v: Any, name: str) -> list[str]:
    if not isinstance(v, list) or not all(isinstance(x, str) for x in v):
        raise ValueError(f"{name} phải là mảng chuỗi")
    return v


def _path_parts(path: Any) -> tuple[list[str], list[str]]:
    if not isinstance(path, Mapping):
        raise ValueError("path phải là đối tượng")
    return _str_list(path.get("facts"), "path.facts"), _str_list(path.get("entityIds"), "path.entityIds")


def paths(body: Mapping[str, Any], snapshot: Snapshot, now_ms: int | None = None) -> dict[str, Any]:
    """`now_ms` chỉ để kiểm thử nhánh `Date.now()`; mặc định là đồng hồ thật."""
    count = body.get("count")
    if count is not None and not _is_number(count):
        raise ValueError("count phải là số")
    anchors = body.get("anchorEntityIds")
    if anchors is not None:
        _str_list(anchors, "anchorEntityIds")
    period_id = body.get("periodId")
    if period_id is not None and not isinstance(period_id, str):
        raise ValueError("periodId phải là chuỗi")
    seed = body.get("seed")
    if seed is None:  # `query.seed ?? Date.now()` — seed 0 vẫn là 0
        seed = now_ms if now_ms is not None else int(time.time() * 1000)
    elif not _is_number(seed):
        raise ValueError("seed phải là số")

    found = extract_kg_paths(snapshot, count, seed, anchors, period_id)
    out = []
    for index, p in enumerate(found):
        item: dict[str, Any] = {
            "index": index,
            "edges": [{"head": h, "relation": r, "tail": t} for h, r, t in p.edges],
            "facts": list(p.facts),
            "entityIds": list(p.entity_ids),
        }
        if "periodId" in body:  # `periodId: query.periodId` — undefined bị JSON bỏ, null thì giữ
            item["periodId"] = period_id
        item["prompt"] = build_constrained_prompt(p.facts)
        out.append(item)
    return {"promptVersion": GENERATED_QUESTION_PROMPT_VERSION, "seed": seed, "paths": out}


def validate(body: Mapping[str, Any], snapshot: Snapshot) -> dict[str, Any]:
    raw = body.get("raw")
    if not isinstance(raw, str):
        raise ValueError("raw phải là chuỗi")
    facts, entity_ids = _path_parts(body.get("path"))
    draft = parse_question_json(raw)
    validation = validate_question(draft, facts, entity_ids, snapshot)
    return {"draft": draft.to_json() if draft else None, "validation": validation.to_json()}


def validate_draft(body: Mapping[str, Any], snapshot: Snapshot) -> dict[str, Any]:
    facts, entity_ids = _path_parts(body.get("path"))
    d = body.get("draft")
    draft: QuestionDraft | None = None
    if d is not None:
        if not isinstance(d, Mapping):
            raise ValueError("draft phải là đối tượng")
        for key in ("question", "answer", "explanation"):
            if not isinstance(d.get(key), str):
                raise ValueError(f"draft.{key} phải là chuỗi")
        draft = QuestionDraft(
            question=d["question"],
            options=tuple(_str_list(d.get("options"), "draft.options")),
            answer=d["answer"],
            explanation=d["explanation"],
        )
    return {"validation": validate_question(draft, facts, entity_ids, snapshot).to_json()}


def check_entities(body: Mapping[str, Any], snapshot: Snapshot) -> dict[str, Any]:
    ids = _str_list(body.get("entityIds"), "entityIds")
    return {"missing": [i for i in ids if i not in snapshot.entities]}
