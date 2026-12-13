"""Bản chụp đồ thị trong bộ nhớ, port `KnowledgeGraphSnapshotService`
(hddhistory-api `knowledge-graph/knowledge-graph-snapshot.service.ts`).

- Nạp lười ở lần gọi đầu; các lần gọi đồng thời dùng chung một lượt nạp.
- Quá `STALE_AFTER_S` thì lần gọi kế tiếp vẫn nhận bản cũ ngay, bản mới nạp
  ở nền (stale-while-revalidate). Đồ thị chỉ đổi khi chạy seeder.
- Neo4j hỏng khi chưa có bản nào → `SnapshotUnavailable` (HTTP 503). Đã có bản
  thì giữ bản cũ; lần thử lại nền kế tiếp chờ ít nhất `RETRY_AFTER_FAILURE_S`.
- `refresh()` ép nạp lại ngay (seeder gọi sau khi nạp xong).
"""

from __future__ import annotations

import logging
import threading
import time
from typing import Any, Callable

from .snapshot import Snapshot, build_snapshot

log = logging.getLogger("kg_service.store")

KG_SNAPSHOT_UNAVAILABLE_MESSAGE = "Tư liệu lịch sử tạm thời chưa truy cập được"


class SnapshotUnavailable(RuntimeError):
    pass


class SnapshotStore:
    STALE_AFTER_S = 10 * 60
    RETRY_AFTER_FAILURE_S = 60

    def __init__(
        self,
        load_rows: Callable[[], dict[str, Any]],
        clock: Callable[[], float] = time.time,
    ) -> None:
        self._load_rows = load_rows
        self._clock = clock
        self._snapshot: Snapshot | None = None
        self._lock = threading.Lock()
        self._loading: threading.Event | None = None
        self._last_error: BaseException | None = None
        self._retry_not_before = 0.0

    @classmethod
    def fixed(cls, snapshot: Snapshot) -> "SnapshotStore":
        """Kho đứng yên quanh một bản chụp có sẵn (test, notebook)."""
        store = cls(load_rows=lambda: (_ for _ in ()).throw(RuntimeError("kho cố định")))
        store._snapshot = snapshot
        store._retry_not_before = float("inf")
        return store

    @property
    def current(self) -> Snapshot | None:
        return self._snapshot

    def get(self) -> Snapshot:
        current = self._snapshot
        if current is None:
            try:
                return self._load_blocking()
            except Exception as error:  # noqa: BLE001
                log.error("Không nạp được bản chụp đồ thị: %s", error)
                raise SnapshotUnavailable(KG_SNAPSHOT_UNAVAILABLE_MESSAGE) from error
        if self._should_refresh(current):
            threading.Thread(target=self._load_quietly, daemon=True).start()
        return current

    def refresh(self) -> Snapshot:
        return self._load_blocking()

    # --- nội bộ ----------------------------------------------------------------

    def _should_refresh(self, current: Snapshot) -> bool:
        if self._loading is not None:
            return False
        now = self._clock()
        if now < self._retry_not_before:
            return False
        return now * 1000 - current.loaded_at >= self.STALE_AFTER_S * 1000

    def _load_quietly(self) -> None:
        try:
            self._load_blocking()
        except Exception:  # noqa: BLE001 — đã ghi log trong _load_blocking
            pass

    def _load_blocking(self) -> Snapshot:
        """Một lượt nạp tại một thời điểm; người đến sau chờ lượt đang chạy và
        nhận đúng kết quả của lượt đó (với `refresh()` cũng vậy: dữ liệu vừa nạp)."""
        with self._lock:
            waiting = self._loading
            if waiting is None:
                self._loading = threading.Event()
                owner = True
            else:
                owner = False
        if not owner:
            waiting.wait()
            if self._snapshot is not None:
                return self._snapshot
            raise self._last_error or SnapshotUnavailable(KG_SNAPSHOT_UNAVAILABLE_MESSAGE)

        try:
            started = self._clock()
            rows = self._load_rows()
            snapshot = build_snapshot(rows, int(self._clock() * 1000))
            self._snapshot = snapshot
            self._last_error = None
            self._retry_not_before = 0.0
            log.info(
                "Đã nạp bản chụp đồ thị: %d thực thể, %d quan hệ, %d nhận định (%.0f ms)",
                len(snapshot.entities),
                snapshot.relation_count,
                sum(len(v) for v in snapshot.claims_by_entity.values()),
                (self._clock() - started) * 1000,
            )
            return snapshot
        except Exception as error:
            self._last_error = error
            self._retry_not_before = self._clock() + self.RETRY_AFTER_FAILURE_S
            log.error("Nạp bản chụp đồ thị lỗi: %s", error)
            raise
        finally:
            with self._lock:
                event, self._loading = self._loading, None
            if event is not None:
                event.set()
