import { test } from "node:test";
import assert from "node:assert/strict";
import { inYear, pastSchedule, planRows, rkaPct } from "./plans.ts";

const P = (id, plan_start = null, plan_end = null) => ({ id, title: `P${id}`, description: "", department_id: 1, plan_start, plan_end });
const S = (plan_id, status, progress, start_date, due) => ({ id: 1, plan_id, title: "x", assignee: "a", status, progress, start_date, due });
const today = "2026-12-16";

test("state comes from the real deadline, never from the RKA schedule", () => {
  const plans = [P(1, "2026-01-01", "2026-03-31"), P(2, "2026-01-01", "2026-03-31"), P(3, "2026-02-01", "2026-03-31"), P(4, "2026-03-01", "2026-04-30")];
  const subs = [
    S(2, "Dikerjakan", 40, "2026-12-01", "2026-12-31"), // started far after the RKA: running
    S(3, "Dikerjakan", 70, "2026-11-20", "2026-12-13"),
    S(4, "Selesai", 100, "2026-04-01", "2026-05-30"),
  ];
  assert.deepEqual(planRows(plans, subs, 2026, today).map((r) => [r.plan.id, r.state, r.progress]), [
    // No task yet and the RKA months long past: still not late.
    [1, "Belum dikerjakan", 0], [2, "Berjalan", 40], [3, "Lewat tenggat", 70], [4, "Selesai", 100],
  ]);
});

test("a plan for several people shows their average, first start and last deadline", () => {
  const [r] = planRows([P(1)], [S(1, "Selesai", 100, "2026-02-01", "2026-03-01"), S(1, "Dikerjakan", 50, "2026-01-15", "2026-12-31")], 2026, today);
  assert.deepEqual([r.progress, r.start, r.due, r.state], [75, "2026-01-15", "2026-12-31", "Berjalan"]);
});

test("the RKA percentage is the average of the lines that have tasks", () => {
  const rows = (subs) => planRows([P(1), P(2), P(3)], subs, 2026, today);
  // Line 1 averages 75, line 2 is 25, line 3 has no task and does not count.
  assert.equal(rkaPct(rows([S(1, "Selesai", 100, "2026-02-01", "2026-03-01"), S(1, "Dikerjakan", 50, "2026-02-01", "2026-12-31"), S(2, "Dikerjakan", 25, "2026-02-01", "2026-12-31")])), 50);
  assert.equal(rkaPct(rows([S(2, "Belum mulai", 0, "2026-02-01", "2026-12-31")])), 0);
  assert.equal(rkaPct(rows([])), null);
});

test("a line past its schedule needs a justification, also when finished late", () => {
  const line = P(1, "2026-01-01", "2026-03-31");
  const late = (plan, statuses, done, day = today) => pastSchedule(plan, statuses.map((status, id) => ({ id, status })), (id) => done?.[id], day);
  assert.equal(late(line, []), true);
  assert.equal(late(line, [], null, "2026-03-31"), false); // the last day still counts
  assert.equal(late(line, ["Selesai", "Dikerjakan"], ["2026-02-01"]), true);
  assert.equal(late(line, ["Selesai", "Selesai"], ["2026-02-01", "2026-03-31"]), false);
  assert.equal(late(line, ["Selesai", "Selesai"], ["2026-02-01", "2026-04-02"]), true);
  assert.equal(late(P(2), []), false); // no schedule yet
});

test("only plans that touch the year, and those without dates", () => {
  const ids = (y) => planRows([P(1, "2026-11-01", "2027-01-31"), P(2, "2025-01-01", "2025-02-01"), P(3)], [], y, today).map((r) => r.plan.id);
  assert.deepEqual(ids(2026), [1, 3]);
  assert.deepEqual(ids(2025), [2, 3]);
});

test("bars are cut to the year", () => {
  assert.deepEqual(inYear("2026-01-01", "2026-12-31", 2026), { left: 0, width: 1 });
  assert.deepEqual(inYear("2025-01-01", "2027-12-31", 2026), { left: 0, width: 1 });
  assert.equal(inYear("2025-01-01", "2025-12-31", 2026), null);
  assert.equal(inYear("2027-01-01", "2027-03-31", 2026), null);
  assert.equal(inYear(null, null, 2026), null);
  // Whole months line up with the month columns, however many days they have.
  assert.deepEqual(inYear("2026-04-01", "2026-06-30", 2026), { left: 3 / 12, width: 3 / 12 });
});
