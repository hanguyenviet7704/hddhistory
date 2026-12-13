"""HTTP service đồ thị tri thức. Chạy: `uv run uvicorn kg_service.app:app --port 8200`.

Mọi endpoint /v1 cần `Authorization: Bearer $KG_SERVICE_TOKEN` khi biến này được đặt.

Tra cứu (thay `KnowledgeGraphRepository` của hddhistory-api; JSON y hệt `data` cũ):
- `GET  /v1/overview`
- `GET  /v1/entities?q=&type=&periodId=&limit=`
- `GET  /v1/entities/{id}`                         404 `{code: not_found}` nếu không có
- `GET  /v1/entities/{id}/related?maxHops=&limit=` 404 như trên

Bản chụp trong bộ nhớ:
- `GET  /v1/snapshot`        cả bản chụp (gỡ lỗi, đối chiếu)
- `POST /v1/snapshot/refresh` ép nạp lại (sau khi chạy seeder)

Sửa đồ thị (Neo4j là nguồn chuẩn; trang admin gọi qua hddhistory-api). Header
`X-Kg-Actor` ghi người sửa. Ghi xong thì nạp lại bản chụp ngay:
- `GET    /v1/admin/meta`                 loại thực thể, loại quan hệ, thời kỳ, nguồn
- `POST   /v1/admin/entities`             thêm thực thể → 201 hồ sơ
- `PUT    /v1/admin/entities/{id}`        sửa thực thể (trường vắng giữ nguyên) → hồ sơ
- `POST   /v1/admin/relations`            thêm quan hệ {head, type, tail, note?, sourceIds?}
- `DELETE /v1/admin/relations?head=&type=&tail=`
Sai đầu vào → 400, không có thực thể/quan hệ → 404, trùng → 409; cùng dạng
`{detail: {code, message}}`.

Coach lịch sử và sinh câu hỏi (logic thuần trên bản chụp, port từ TS):
- `POST /v1/coach/turn`, `POST /v1/coach/refs`
- `POST /v1/questions/paths`, `/validate`, `/validate-draft`, `/check-entities`
Đầu vào sai kiểu → 400 `{code: bad_request, message}`.

Neo4j chưa nạp được bản nào → 503 `{code: snapshot_unavailable, message}`.
Một worker: bản chụp nằm trong RAM của tiến trình.
"""

from __future__ import annotations

import hmac
import logging
import os
import time
from typing import Any, Callable

from fastapi import Body, Depends, FastAPI, Header, HTTPException, Query
from fastapi.responses import JSONResponse

from . import __version__
from .editor import EditError, GraphEditor
from .repository import KnowledgeGraphRepository, Neo4jClient, Neo4jNotConfigured, Neo4jSettings
from .snapshot import Snapshot, snapshot_json
from .store import SnapshotStore, SnapshotUnavailable

logger = logging.getLogger("kg_service")


def create_app(
    repository: KnowledgeGraphRepository | None = None,
    store: SnapshotStore | None = None,
    token: str | None = None,
    editor: GraphEditor | None = None,
) -> FastAPI:
    if repository is None:
        repository = KnowledgeGraphRepository(Neo4jClient(Neo4jSettings.from_env()))
    if editor is None and isinstance(repository, KnowledgeGraphRepository):
        editor = GraphEditor(repository.neo4j)
    store = store or SnapshotStore(repository.load_snapshot_rows)
    token = token if token is not None else os.environ.get("KG_SERVICE_TOKEN", "")
    if not token:
        logger.warning("KG_SERVICE_TOKEN chưa đặt: /v1 không kiểm tra token (chỉ dùng ở local)")

    app = FastAPI(title="kg-service", version=__version__)
    app.state.store = store
    app.state.repository = repository

    @app.exception_handler(SnapshotUnavailable)
    def _snapshot_unavailable(_, exc: SnapshotUnavailable):
        return JSONResponse(status_code=503, content={"detail": {"code": "snapshot_unavailable", "message": str(exc)}})

    @app.exception_handler(EditError)
    def _edit_error(_, exc: EditError):
        return JSONResponse(status_code=exc.status, content={"detail": {"code": exc.code, "message": exc.message}})

    @app.exception_handler(ValueError)
    def _bad_request(_, exc: ValueError):
        return JSONResponse(status_code=400, content={"detail": {"code": "bad_request", "message": str(exc)}})

    @app.exception_handler(Neo4jNotConfigured)
    def _neo4j_not_configured(_, exc: Neo4jNotConfigured):
        return JSONResponse(status_code=503, content={"detail": {"code": "neo4j_not_configured", "message": str(exc)}})

    def authorize(authorization: str | None = Header(default=None)) -> None:
        if not token:
            return
        if not authorization or not hmac.compare_digest(authorization, f"Bearer {token}"):
            raise HTTPException(status_code=401, detail="invalid token")

    def timed(fn: Callable[[], dict[str, Any]]) -> dict[str, Any]:
        started = time.perf_counter()
        out = fn()
        out["computeMs"] = round((time.perf_counter() - started) * 1000, 3)
        return out

    auth = [Depends(authorize)]

    @app.get("/health")
    def health() -> dict:
        current = store.current
        return {"status": "ok", "version": __version__, "graphVersion": current.version if current else None}

    # --- tra cứu ---------------------------------------------------------------

    @app.get("/v1/overview", dependencies=auth)
    def overview() -> dict:
        return repository.find_overview()

    @app.get("/v1/entities", dependencies=auth)
    def search(
        q: str = "",
        type: str | None = None,  # noqa: A002 — tên tham số query của API
        periodId: str | None = None,
        limit: int = Query(default=20, ge=1, le=300),
    ) -> list[dict]:
        return repository.search(q, limit, type_=type, period_id=periodId)

    @app.get("/v1/entities/{entity_id}", dependencies=auth)
    def profile(entity_id: str) -> dict:
        found = repository.find_profile(entity_id)
        if found is None:
            raise HTTPException(status_code=404, detail={"code": "not_found", "id": entity_id})
        return found

    @app.get("/v1/entities/{entity_id}/related", dependencies=auth)
    def related(
        entity_id: str,
        maxHops: int = Query(default=2, ge=1, le=3),
        limit: int = Query(default=20, ge=1, le=300),
    ) -> list[dict]:
        # 404 khi thực thể không tồn tại; tồn tại mà chưa nối gì → [] (200).
        if not repository.exists(entity_id):
            raise HTTPException(status_code=404, detail={"code": "not_found", "id": entity_id})
        return repository.find_related(entity_id, maxHops, limit)

    # --- bản chụp ----------------------------------------------------------------

    @app.get("/v1/snapshot", dependencies=auth)
    def snapshot() -> dict:
        return snapshot_json(store.get())

    @app.post("/v1/snapshot/refresh", dependencies=auth)
    def refresh() -> dict:
        s = store.refresh()
        return {"version": s.version, "entities": len(s.entities), "relations": s.relation_count}

    # --- sửa đồ thị --------------------------------------------------------------

    def require_editor() -> GraphEditor:
        if editor is None:
            raise HTTPException(status_code=503, detail={"code": "editor_unavailable", "message": "Không sửa được đồ thị"})
        return editor

    def after_write() -> str | None:
        """Nạp lại bản chụp; lần ghi đã thành công nên lỗi nạp chỉ ghi log
        (bản chụp sẽ tự nạp lại sau tối đa 10 phút)."""
        try:
            return store.refresh().version
        except Exception as error:  # noqa: BLE001
            logger.error("Ghi đồ thị xong nhưng nạp lại bản chụp lỗi: %s", error)
            return None

    def written_profile(entity_id: str) -> dict:
        version = after_write()
        found = repository.find_profile(entity_id) or {"id": entity_id}
        return {**found, "graphVersion": version}

    @app.get("/v1/admin/meta", dependencies=auth)
    def admin_meta() -> dict:
        return require_editor().meta()

    @app.post("/v1/admin/entities", dependencies=auth, status_code=201)
    def admin_create_entity(body: dict = Body(...), x_kg_actor: str | None = Header(default=None)) -> dict:
        entity_id = require_editor().create_entity(body, x_kg_actor)
        return written_profile(entity_id)

    @app.put("/v1/admin/entities/{entity_id}", dependencies=auth)
    def admin_update_entity(
        entity_id: str, body: dict = Body(...), x_kg_actor: str | None = Header(default=None)
    ) -> dict:
        require_editor().update_entity(entity_id, body, x_kg_actor)
        return written_profile(entity_id)

    @app.post("/v1/admin/relations", dependencies=auth, status_code=201)
    def admin_create_relation(body: dict = Body(...), x_kg_actor: str | None = Header(default=None)) -> dict:
        key = require_editor().create_relation(body, x_kg_actor)
        return {**key, "graphVersion": after_write()}

    @app.delete("/v1/admin/relations", dependencies=auth)
    def admin_delete_relation(
        head: str = "", type: str = "", tail: str = "", x_kg_actor: str | None = Header(default=None)  # noqa: A002
    ) -> dict:
        key = require_editor().delete_relation({"head": head, "type": type, "tail": tail})
        # Cạnh đã xoá không còn chỗ ghi người sửa, nên ghi vào log.
        logger.info("Xoá quan hệ %s —%s→ %s (người sửa: %s)", head, type, tail, x_kg_actor or "?")
        return {**key, "graphVersion": after_write()}

    # --- Coach + sinh câu hỏi ----------------------------------------------------
    # Import muộn: hai gói này lớn, và lỗi trong một gói không được chặn tra cứu.

    def with_snapshot(fn: Callable[[dict, Snapshot], dict], body: dict) -> dict:
        return timed(lambda: fn(body, store.get()))

    @app.post("/v1/coach/turn", dependencies=auth)
    def coach_turn(body: dict = Body(...)) -> dict:
        from .coach.api import coach_turn as run
        return with_snapshot(run, body)

    @app.post("/v1/coach/refs", dependencies=auth)
    def coach_refs(body: dict = Body(...)) -> dict:
        from .coach.api import coach_refs as run
        return with_snapshot(run, body)

    @app.post("/v1/questions/paths", dependencies=auth)
    def question_paths(body: dict = Body(...)) -> dict:
        from .questions.api import paths as run
        return with_snapshot(run, body)

    @app.post("/v1/questions/validate", dependencies=auth)
    def question_validate(body: dict = Body(...)) -> dict:
        from .questions.api import validate as run
        return with_snapshot(run, body)

    @app.post("/v1/questions/validate-draft", dependencies=auth)
    def question_validate_draft(body: dict = Body(...)) -> dict:
        from .questions.api import validate_draft as run
        return with_snapshot(run, body)

    @app.post("/v1/questions/check-entities", dependencies=auth)
    def question_check_entities(body: dict = Body(...)) -> dict:
        from .questions.api import check_entities as run
        return with_snapshot(run, body)

    @app.post("/v1/extract/preview", dependencies=auth)
    def extract_preview(body: dict = Body(...)) -> dict:
        from .extract.api import extract_preview as run
        from .extract.llm import LazyGemini, LlmError

        try:
            return with_snapshot(lambda b, snap: run(b, snap, LazyGemini()), body)
        except LlmError as exc:
            raise HTTPException(status_code=502, detail={"code": "llm_error", "message": str(exc)}) from exc

    return app


app = create_app()
