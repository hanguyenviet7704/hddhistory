"""Điểm vào mức HTTP của Coach lịch sử — hddhistory-api gọi qua HTTP, rồi tự lưu Mongo.

Hai hàm thuần, JSON vào / JSON ra (khoá camelCase, đúng như `JSON.stringify`
các đối tượng TS tương ứng). Bản TS (`coach.service.ts`, `coach-view.mapper.ts`,
`conversation-context.ts`) là chuẩn đối chiếu; `tests/test_coach_parity.py` so
từng byte với fixture sinh bởi `scripts/kg/kg-coach-fixtures.ts`.

Không có gì phụ thuộc thời điểm hiện tại: `linkQuestion` / `buildTurnOutcome`
không đọc đồng hồ (giới hạn câu hỏi theo ngày Việt Nam vẫn ở phía Nest).

coach_turn — một lượt hỏi (`linkQuestion` + `buildTurnOutcome`)
---------------------------------------------------------------

Request::

    {
      "question": str,                 # đã trim + kiểm độ dài bên Nest; dùng nguyên văn
      "conversation": {                # chỉ hai trường lượt hỏi đọc (schema
                                       # history-coach-conversation); thiếu = null
        "lastEntityIds": [str] | null,
        "contextEntityIds": [str] | null
      },
      "maxSeeds": int                  # tuỳ chọn, mặc định 3 (MAX_SEEDS)
    }

Phần tử không phải chuỗi / id không có trong đồ thị bị bỏ qua như `existingIds`.

Response::

    {
      "link": {
        "method": "match" | "carry" | "none",    # -> HistoryCoachTurn.linkMethod
        "seeds": [str],                          # -> seedEntityIds; và conversation.recordTurn
                                                 #    (seeds rỗng thì truyền null)
        "outOfScope": bool
      },
      "outcome": {
        "status": "answered" | "no_data" | "out_of_scope",   # -> status
        "answer": str,                                         # -> answer (marker [1]..[k])
        "facts": [{"n": int, "text": str,                      # -> facts (nguyên văn)
                   "entityIds": [str], "sourceIds": [str]}],
        "citedFacts": [int],                                   # -> citedFacts
        "followUpEntityIds": [str],                            # -> followUpEntityIds
        "suggestions": [str]                                   # -> suggestions
      }
    }

Các trường còn lại của `HistoryCoachTurn` (`validationErrors: []`,
`model: 'kg-rules'`, `latencyMs`, id cuộc trò chuyện / người dùng, câu hỏi) do
Nest tự điền như trước.

coach_refs — tra cứu cho view mapper / ngữ cảnh mở cuộc trò chuyện
------------------------------------------------------------------

Request::

    {
      "entityIds": [str],                    # tuỳ chọn; thiếu = []
      "sourceIds": [str],                    # tuỳ chọn; thiếu = []
      "contextEntityIds": [str] | null,      # tuỳ chọn
      "candidateEntityIds": [str] | null,    # tuỳ chọn
      "maxCandidates": int                   # tuỳ chọn, mặc định 5 (MAX_CONTEXT_ENTITIES)
    }

Response::

    {
      "entities": {id: {"id": str, "type": str, "name": str}},   # `entityRef`: mỗi id
                     # được hỏi mà đồ thị có (trùng thì một lần); name = displayName
      "sources": {id: title},                # mỗi id nguồn có trong đồ thị; thiếu → Nest dùng id
      "suggestions": [str],                  # chỉ khi contextEntityIds khác null:
                                             # suggestionsForContext(contextEntityIds)
      "existing": [str]                      # chỉ khi candidateEntityIds khác null:
                                             # existingIds(candidateEntityIds, maxCandidates)
    }
"""

from __future__ import annotations

from typing import Any

from ..snapshot import Snapshot
from .answer.link_question import LinkContext, link_question
from .answer.turn_outcomes import ConversationEntities, build_turn_outcome
from .retrieval.kg_graph import display_name, existing_ids
from .retrieval.suggestions import suggestions_for_context

DEFAULT_MAX_SEEDS = 3
DEFAULT_MAX_CANDIDATES = 5


def _id_list(value: Any) -> list[Any] | None:
    """Mảng id từ JSON; null / thiếu → None. Kiểu lạ coi như null."""
    return list(value) if isinstance(value, list) else None


# ĐIỂM VÀO của một lượt hỏi Coach (kg-service nhận từ API NestJS qua HTTP).
# Chạy hai bước, hoàn toàn bằng luật, không gọi LLM:
#   1. link_question   : câu hỏi -> danh sách thực thể "hạt giống" (seed) trong đồ thị
#   2. build_turn_outcome: từ seed -> câu trả lời + dữ kiện có nguồn + gợi ý hỏi tiếp
# `conversation` mang thực thể của lượt trước để hiểu câu nối tiếp ("ông ấy mất năm nào?").
def coach_turn(body: dict[str, Any], snapshot: Snapshot) -> dict[str, Any]:
    question = body.get("question")
    if not isinstance(question, str):
        raise ValueError("question phải là chuỗi")
    max_seeds = body.get("maxSeeds", DEFAULT_MAX_SEEDS)
    if max_seeds is None:
        max_seeds = DEFAULT_MAX_SEEDS
    if isinstance(max_seeds, bool) or not isinstance(max_seeds, int):
        raise ValueError("maxSeeds phải là số nguyên")
    conversation = body.get("conversation") or {}
    last_ids = _id_list(conversation.get("lastEntityIds"))
    context_ids = _id_list(conversation.get("contextEntityIds"))

    link = link_question(question, LinkContext(last_ids, context_ids), snapshot, max_seeds)
    outcome = build_turn_outcome(question, link, ConversationEntities(last_ids, context_ids), snapshot)
    return {"link": link.to_json(), "outcome": outcome.to_json()}


# Tra tên/nguồn cho các id mà lượt trước đã trích dẫn (để app hiển thị tên thật thay vì id).
# Không phân tích câu hỏi; chỉ tra bản chụp đồ thị trong RAM.
def coach_refs(body: dict[str, Any], snapshot: Snapshot) -> dict[str, Any]:
    entities: dict[str, dict[str, str]] = {}
    for id_ in _id_list(body.get("entityIds")) or []:
        entity = snapshot.entities.get(id_) if isinstance(id_, str) else None
        if entity is not None and id_ not in entities:
            entities[id_] = {"id": entity.id, "type": entity.type, "name": display_name(entity)}

    sources: dict[str, str] = {}
    for id_ in _id_list(body.get("sourceIds")) or []:
        source = snapshot.sources.get(id_) if isinstance(id_, str) else None
        if source is not None and id_ not in sources:
            sources[id_] = source.title

    out: dict[str, Any] = {"entities": entities, "sources": sources}
    context_ids = _id_list(body.get("contextEntityIds"))
    if context_ids is not None:
        out["suggestions"] = suggestions_for_context(context_ids, snapshot)
    candidate_ids = _id_list(body.get("candidateEntityIds"))
    if candidate_ids is not None:
        max_candidates = body.get("maxCandidates")
        if max_candidates is None:
            max_candidates = DEFAULT_MAX_CANDIDATES
        out["existing"] = existing_ids(candidate_ids, snapshot, max_candidates)
    return out
