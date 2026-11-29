import asyncio
import json
import shutil
import subprocess
import time

import pytest

from app import approvals, ollama, orchestrator, sandbox
from tests.test_orchestrator import CLEAN, scripted, start, wait_done

ONE = json.dumps({"tasks": [{"title": "Fungsi tambah", "description": ""}]})
CODE = "```python\ndef add(a, b):\n    return a + b\n\ndef test_add():\n    assert add(1, 2) == 3\n```"


@pytest.fixture
def box(monkeypatch):
    """Sandbox reported available; run_tests replays scripted results and records the code it got."""
    results, seen = [], []

    async def ok():
        return {"ok": True, "image": sandbox.IMAGE, "error": None}

    async def run(code):
        seen.append(code)
        return results.pop(0)

    monkeypatch.setattr(sandbox, "status", ok)
    monkeypatch.setattr(sandbox, "run_tests", run)
    return results, seen


def pending(client, timeout=5):
    end = time.time() + timeout
    while time.time() < end:
        rows = client.get("/approvals?status=Pending").json()
        if rows:
            return rows[0]
        time.sleep(0.05)
    raise AssertionError("no pending approval")


def test_approved_tests_run_and_are_reported(client, monkeypatch, box):
    results, seen = box
    results.append({"passed": True, "exit_code": 0, "output": "1 passed"})
    monkeypatch.setattr(ollama, "generate", scripted(manager=[ONE, "Laporan"], developer=[CODE], qa=[CLEAN]))
    tid = start(client)
    a = pending(client)
    assert a["action_type"] == "run_tests" and "def test_add" in a["action_payload"]["code"]
    assert client.get("/health").json()["pending_approvals"] == 1
    assert {x["name"]: x["status"] for x in client.get("/agents").json()}["QA"] == "Waiting Approval"
    assert client.post(f"/approvals/{a['id']}/approve").json()["status"] == "Approved"
    data = wait_done(client, tid)
    assert data["status"] == "Completed", data["error"]
    steps = data["subtasks"][0]["executions"]
    assert [e["step"] for e in steps] == ["work", "test", "review"]
    assert steps[1]["provider"] == "sandbox" and steps[1]["status"] == "Completed" and steps[1]["output"] == "1 passed"
    assert data["tested"] is True and "LULUS" in data["report"] and orchestrator.UNTESTED_NOTE not in data["report"]
    assert seen == [sandbox.extract_code(CODE)]
    # a decided approval cannot be decided again
    assert client.post(f"/approvals/{a['id']}/reject").status_code == 409
    assert client.post("/approvals/999/approve").status_code == 404


def test_rejected_means_nothing_runs(client, monkeypatch, box):
    results, seen = box
    monkeypatch.setattr(ollama, "generate", scripted(manager=[ONE, "Laporan"], developer=[CODE], qa=[CLEAN]))
    tid = start(client)
    assert client.post(f"/approvals/{pending(client)['id']}/reject").json()["status"] == "Rejected"
    data = wait_done(client, tid)
    assert data["status"] == "Completed"
    assert [e["step"] for e in data["subtasks"][0]["executions"]] == ["work", "review"]
    assert seen == [] and data["tested"] is False and orchestrator.UNTESTED_NOTE in data["report"]


def test_failing_test_forces_revision_and_retest(client, monkeypatch, box):
    results, seen = box
    results += [{"passed": False, "exit_code": 1, "output": "1 failed"},
                {"passed": True, "exit_code": 0, "output": "1 passed"}]
    fixed = CODE.replace("add(1, 2) == 3", "add(2, 2) == 4")
    # QA misses the failure; the backend must still send it back to Developer.
    monkeypatch.setattr(ollama, "generate", scripted(manager=[ONE, "Laporan"], developer=[CODE, fixed],
                                                     qa=[CLEAN, CLEAN]))
    tid = start(client)
    client.post(f"/approvals/{pending(client)['id']}/approve")
    client.post(f"/approvals/{pending(client)['id']}/approve")
    data = wait_done(client, tid)
    steps = data["subtasks"][0]["executions"]
    assert [e["step"] for e in steps] == ["work", "test", "review", "revise", "test", "review"]
    assert [e["status"] for e in steps if e["step"] == "test"] == ["Failed", "Completed"]
    assert data["tested"] is True and "LULUS" in data["report"]


def test_revised_code_without_new_run_is_untested(client, monkeypatch, box):
    results, _ = box
    results.append({"passed": False, "exit_code": 1, "output": "1 failed"})
    monkeypatch.setattr(ollama, "generate", scripted(manager=[ONE, "Laporan"], developer=[CODE, CODE],
                                                     qa=[CLEAN, CLEAN]))
    tid = start(client)
    client.post(f"/approvals/{pending(client)['id']}/approve")
    client.post(f"/approvals/{pending(client)['id']}/reject")
    data = wait_done(client, tid)
    # the revised code never ran, so the earlier result must not be shown as its result
    assert data["tested"] is False and orchestrator.UNTESTED_NOTE in data["report"]


def test_approval_expires(client, monkeypatch, box):
    monkeypatch.setattr(approvals, "TTL_SECONDS", 0.2)
    monkeypatch.setattr(ollama, "generate", scripted(manager=[ONE, "Laporan"], developer=[CODE], qa=[CLEAN]))
    data = wait_done(client, start(client))
    assert data["status"] == "Completed" and data["tested"] is False
    a = client.get("/approvals").json()[0]
    assert a["status"] == "Expired"
    assert client.post(f"/approvals/{a['id']}/approve").status_code == 409
    events = [e["event_type"] for e in client.get(f"/activity?task_id={a['task_id']}").json()]
    assert "approval_late" in events  # the late click is on record


def test_expired_but_unclosed_approval_is_closed_on_decide(client):
    from app import db
    with db.conn() as c:  # Pending row whose deadline passed and nobody waits on it
        c.execute("INSERT INTO approvals (action_type, action_payload, requested_at, expires_at) "
                  "VALUES ('run_tests', '{}', '2026-01-01T00:00:00+00:00', '2026-01-01T00:10:00+00:00')")
    assert client.post("/approvals/1/approve").status_code == 409
    assert client.get("/approvals").json()[0]["status"] == "Expired"


def test_cancel_while_waiting_expires_approval(client, monkeypatch, box):
    monkeypatch.setattr(ollama, "generate", scripted(manager=[ONE], developer=[CODE]))
    tid = start(client)
    a = pending(client)
    client.post(f"/tasks/{tid}/cancel")
    assert wait_done(client, tid)["status"] == "Cancelled"
    assert client.get("/approvals").json()[0]["status"] == "Expired"
    assert client.post(f"/approvals/{a['id']}/approve").status_code == 409


def test_no_sandbox_means_no_approval(client, monkeypatch):
    monkeypatch.setattr(ollama, "generate", scripted(manager=[ONE, "Laporan"], developer=[CODE], qa=[CLEAN]))
    data = wait_done(client, start(client))
    assert data["status"] == "Completed" and client.get("/approvals").json() == []
    events = [a["event_type"] for a in client.get(f"/activity?task_id={data['subtasks'][0]['id']}").json()]
    assert "sandbox_unavailable" in events


def test_usage(client, monkeypatch):
    monkeypatch.setattr(ollama, "generate", scripted(manager=[ONE, "Laporan"], developer=["teks"], qa=[CLEAN]))
    wait_done(client, start(client))
    u = client.get("/usage").json()
    assert {r["agent"]: r["executions"] for r in u["rows"]} == {"Manager": 2, "Developer": 1, "QA": 1}
    assert u["total_cost"] == 0 and u["cloud_cost"] == 0


def _docker_ready():
    if not shutil.which("docker"):
        return False
    return subprocess.run(["docker", "image", "inspect", sandbox.IMAGE], capture_output=True).returncode == 0


@pytest.mark.skipif(not _docker_ready(), reason="Docker atau image sandbox tidak tersedia")
def test_real_sandbox():
    run = lambda code: asyncio.run(sandbox.run_tests(code))
    ok = run(sandbox.extract_code(CODE))
    assert ok["passed"] is True, ok["output"]
    assert run("def test_x():\n    assert 1 == 2\n")["passed"] is False
    assert run("x = 1\n")["passed"] is None  # ran, but no tests collected
    # --network none
    assert run("import socket\n\ndef test_net():\n    socket.create_connection(('1.1.1.1', 53), timeout=2)\n")["passed"] is False
    # read-only mount
    assert run("def test_w():\n    open('/work/x', 'w')\n")["passed"] is False
