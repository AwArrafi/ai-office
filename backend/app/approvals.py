"""Human approval gate (PRD FR-08). Enforced here in the backend, never by prompt."""
import asyncio
import json
import os
from datetime import datetime, timedelta, timezone

from . import db

TTL_SECONDS = float(os.getenv("AI_OFFICE_APPROVAL_TTL", "1800"))  # 10 min proved too short in live use

# Workflows block on these events; decide() wakes them. Same single-worker assumption as agents._running.
_waiters: dict[int, asyncio.Event] = {}


class DecisionError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code


def _row(c, approval_id: int):
    row = c.execute("SELECT * FROM approvals WHERE id=?", (approval_id,)).fetchone()
    if row is None:
        raise DecisionError(404, f"Approval {approval_id} tidak ditemukan")
    return dict(row, action_payload=json.loads(row["action_payload"]))


def _close(c, approval_id: int, status: str, note: str):
    """Move a still-Pending approval to a final state. Returns False if it was already decided."""
    stamp = {"Approved": "approved_at", "Rejected": "rejected_at"}.get(status)
    sql = f"UPDATE approvals SET status=?, note=?{f', {stamp}=?' if stamp else ''} WHERE id=? AND status='Pending'"
    args = [status, note] + ([db.now()] if stamp else []) + [approval_id]
    changed = c.execute(sql, args).rowcount == 1
    if changed:
        db.log(c, "approval", f"Approval {approval_id} -> {status}: {note}", task_id=c.execute(
            "SELECT task_id FROM approvals WHERE id=?", (approval_id,)).fetchone()["task_id"])
    return changed


async def request(task_id: int, agent, action_type: str, payload: dict) -> bool:
    """Block until the CEO decides. True only for an explicit approval; reject, expiry and cancel all mean no."""
    expires = datetime.now(timezone.utc) + timedelta(seconds=TTL_SECONDS)
    with db.conn() as c:
        approval_id = c.execute(
            "INSERT INTO approvals (task_id, agent_id, action_type, action_payload, requested_at, expires_at) "
            "VALUES (?,?,?,?,?,?)",
            (task_id, agent["id"], action_type, json.dumps(payload), db.now(), expires.isoformat()),
        ).lastrowid
        db.log(c, "approval", f"Approval {approval_id} diminta: {action_type}", agent_id=agent["id"], task_id=task_id)
    event = _waiters[approval_id] = asyncio.Event()
    try:
        await asyncio.wait_for(event.wait(), TTL_SECONDS)
    except TimeoutError:
        with db.conn() as c:
            _close(c, approval_id, "Expired", f"Tidak ada keputusan dalam {TTL_SECONDS:.0f} detik")
    except asyncio.CancelledError:
        with db.conn() as c:
            _close(c, approval_id, "Expired", "Task dihentikan sebelum ada keputusan")
        raise
    finally:
        _waiters.pop(approval_id, None)
    with db.conn() as c:
        return _row(c, approval_id)["status"] == "Approved"


def decide(approval_id: int, approve: bool) -> dict:
    with db.conn() as c:
        row = _row(c, approval_id)
        if row["status"] != "Pending":
            # Recorded so a late click is distinguishable from no click at all.
            db.log(c, "approval_late", f"Keputusan untuk approval {approval_id} ditolak: sudah {row['status']}",
                   task_id=row["task_id"])
            c.commit()  # the raise below would otherwise roll this log back
            raise DecisionError(409, f"Approval sudah {row['status']}")
        if datetime.fromisoformat(row["expires_at"]) <= datetime.now(timezone.utc) or approval_id not in _waiters:
            _close(c, approval_id, "Expired", "Kedaluwarsa sebelum diputuskan")
            db.log(c, "approval_late", f"Keputusan untuk approval {approval_id} ditolak: sudah kedaluwarsa",
                   task_id=row["task_id"])
            c.commit()
            raise DecisionError(409, "Approval sudah kedaluwarsa")
        _close(c, approval_id, "Approved" if approve else "Rejected", "Disetujui CEO" if approve else "Ditolak CEO")
        row = _row(c, approval_id)
    _waiters[approval_id].set()
    return row


def list_approvals(status: str | None = None, limit: int = 100) -> list[dict]:
    with db.conn() as c:
        sql, args = "SELECT id FROM approvals", []
        if status:
            sql, args = sql + " WHERE status=?", [status]
        ids = [r["id"] for r in c.execute(sql + " ORDER BY id DESC LIMIT ?", args + [limit])]
        return [_row(c, i) for i in ids]
