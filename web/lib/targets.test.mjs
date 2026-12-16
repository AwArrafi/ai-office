import { test } from "node:test";
import assert from "node:assert/strict";
import { roomPct, roomTargets, targetPct } from "./targets.ts";

const T = (id, department_id, start_date, end_date) => ({ id, department_id, start_date, end_date });
const targets = [T(1, 1, "2026-01-01", "2026-12-31"), T(2, 1, "2026-11-01", "2027-02-28"), T(3, 2, "2026-01-01", "2026-12-31"), T(4, null, "2026-01-01", "2026-12-31")];
const subs = [{ target_id: 1, progress: 70 }, { target_id: 1, progress: 80 }];

test("a target is the average of its sub tasks, a room the average of its targets", () => {
  assert.equal(targetPct(1, subs), 75);
  assert.equal(targetPct(2, subs), 0);
  assert.equal(roomPct(roomTargets(1, 2026, targets), subs), 38); // (75 + 0) / 2
  assert.equal(roomPct([], subs), null);
});

test("a room lists its own targets that touch the year", () => {
  const ids = (room, year) => roomTargets(room, year, targets).map((t) => t.id);
  assert.deepEqual(ids(1, 2026), [1, 2]);
  assert.deepEqual(ids(1, 2027), [2]);
  assert.deepEqual(ids("divisi", 2026), [4]);
});
