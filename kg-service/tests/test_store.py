from __future__ import annotations

import json
import threading
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from kg_service.app import create_app
from kg_service.snapshot import build_snapshot
from kg_service.store import SnapshotStore, SnapshotUnavailable

ROWS = json.loads((Path(__file__).parent / "fixtures" / "snapshot-rows.json").read_text())


class Clock:
    def __init__(self) -> None:
        self.t = 1_000.0

    def __call__(self) -> float:
        return self.t


def test_lazy_load_once_then_serves_cached() -> None:
    calls = []
    store = SnapshotStore(lambda: calls.append(1) or ROWS, clock=Clock())
    assert store.current is None
    a = store.get()
    b = store.get()
    assert a is b and len(calls) == 1 and len(a.entities) == 350


def test_concurrent_first_calls_share_one_load() -> None:
    gate = threading.Event()
    calls = []

    def slow():
        calls.append(1)
        gate.wait(2)
        return ROWS

    store = SnapshotStore(slow, clock=Clock())
    got = []
    threads = [threading.Thread(target=lambda: got.append(store.get())) for _ in range(5)]
    for t in threads:
        t.start()
    gate.set()
    for t in threads:
        t.join()
    assert len(calls) == 1 and len({id(s) for s in got}) == 1


def test_failure_without_snapshot_is_unavailable_and_backs_off() -> None:
    clock = Clock()
    attempts = []

    def broken():
        attempts.append(1)
        raise ConnectionError("neo4j chết")

    store = SnapshotStore(broken, clock=clock)
    with pytest.raises(SnapshotUnavailable):
        store.get()
    assert len(attempts) == 1


def test_stale_snapshot_served_while_refreshing_and_kept_on_failure() -> None:
    clock = Clock()
    state = {"fail": False, "n": 0}

    def load():
        state["n"] += 1
        if state["fail"]:
            raise ConnectionError("x")
        return ROWS

    store = SnapshotStore(load, clock=clock)
    first = store.get()
    clock.t += SnapshotStore.STALE_AFTER_S + 1
    state["fail"] = True
    assert store.get() is first  # bản cũ trả ngay, nạp lại ở nền (và hỏng)
    for _ in range(100):
        if store._loading is None and state["n"] >= 2:
            break
        threading.Event().wait(0.01)
    assert store.get() is first and state["n"] == 2  # đang trong thời gian chờ sau lỗi


def test_token_and_snapshot_endpoints() -> None:
    store = SnapshotStore.fixed(build_snapshot(ROWS, 1_700_000_000_000))
    c = TestClient(create_app(repository=object(), store=store, token="t"))  # type: ignore[arg-type]
    assert c.get("/health").json()["graphVersion"] == "1700000000000"
    assert c.get("/v1/snapshot").status_code == 401
    c.headers["Authorization"] = "Bearer t"
    assert c.get("/v1/snapshot").json()["version"] == "1700000000000"
    assert c.get("/v1/graph").status_code == 404


def test_unavailable_snapshot_is_503() -> None:
    def broken():
        raise ConnectionError("x")

    c = TestClient(create_app(repository=object(), store=SnapshotStore(broken), token=""))  # type: ignore[arg-type]
    res = c.get("/v1/snapshot")
    assert res.status_code == 503 and res.json()["detail"]["code"] == "snapshot_unavailable"
