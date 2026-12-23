import { test } from "node:test";
import assert from "node:assert/strict";
import { doneDate, kpi, lateTasks } from "./kpi.ts";
import { quietDays } from "./mock.ts";

// 2026-12-07 is a Monday. Period Mon 7 – Fri 11 Dec, "today" = Mon 14 Dec.
const t = (id, created, due, status = "Dikerjakan", side = false) => ({ id, assignee: "a", title: `T${id}`, description: "", created, due, status, progress: 0, side });
let seq = 0;
const u = (task, date, status = "Dikerjakan") => ({ id: ++seq, task, date, note: "x", progress: 50, status, aiAssisted: false });
const none = { holidays: [], absences: [] };

test("on time, late, updates and blocked come from data", () => {
  const tasks = [
    t(1, "2026-12-07", "2026-12-09", "Selesai"), // done 8 Dec: on time
    t(2, "2026-12-07", "2026-12-08", "Selesai"), // done 10 Dec: 2 days late
    t(3, "2026-12-07", "9999-12-31", "Dikerjakan", true), // side task, still open
  ];
  const updates = [
    u(1, "2026-12-08", "Selesai"),
    u(2, "2026-12-07"), u(2, "2026-12-10", "Selesai"),
    u(3, "2026-12-09", "Terkendala"),
  ];
  const k = kpi("a", tasks, updates, "2026-12-07", "2026-12-14");
  assert.equal(k.done, 2);
  assert.equal(k.onTime, 50);
  assert.equal(k.avgLate, 2);
  assert.equal(k.updates, 4);
  assert.equal(k.blocked, 1);
  assert.equal(k.side, 1);
  assert.equal(k.active, 1);
});

test("no tasks means no percentages, not 0%", () => {
  const k = kpi("a", [], [], "2026-12-07", "2026-12-14");
  assert.equal(k.onTime, null);
  assert.equal(k.done, 0);
  assert.equal(k.updates, 0);
});

test("quiet days count workdays since the last update, minus holidays and approved leave", () => {
  const task = t(1, "2026-12-01", "2026-12-31");
  // Last update Mon 7; Tue 8 – Fri 11 are 4 workdays before Mon 14, the weekend does not count.
  assert.equal(quietDays(task, [u(1, "2026-12-07")], none, "2026-12-14"), 4);
  const off = {
    holidays: [{ date: "2026-12-08", name: "Libur" }],
    absences: [{ id: 1, person: "a", start_date: "2026-12-09", end_date: "2026-12-10", kind: "sakit", note: "", added_by: "a", status: "disetujui", decided_by: "k" }],
  };
  assert.equal(quietDays(task, [u(1, "2026-12-07")], off, "2026-12-14"), 1);
  // A request still waiting for approval does not count as leave.
  const pending = { holidays: [], absences: [{ ...off.absences[0], status: "diajukan" }] };
  assert.equal(quietDays(task, [u(1, "2026-12-07")], pending, "2026-12-14"), 4);
  // No update yet: counted from the task's start; done tasks are never quiet.
  assert.equal(quietDays(t(2, "2026-12-10", "2026-12-31"), [], none, "2026-12-14"), 2);
  assert.equal(quietDays(t(3, "2026-12-01", "2026-12-31", "Selesai"), [], none, "2026-12-14"), 0);
});

test("checkpoints on time: ticked by their date; open past-due ones are missed; future ones wait", () => {
  const cp = (id, due, done_at = null) => ({ id, task_id: 1, title: `C${id}`, due, done_at, done_by: null });
  const checkpoints = [
    cp(1, "2026-12-08", "2026-12-08T09:00:00Z"), // on time
    cp(2, "2026-12-09", "2026-12-10T02:00:00Z"), // a day late
    cp(3, "2026-12-10"), // never ticked: missed
    cp(4, "2026-12-14"), // due today, still open: not counted yet
  ];
  const k = kpi("a", [t(1, "2026-12-07", "2026-12-31")], [], "2026-12-07", "2026-12-14", checkpoints);
  assert.equal(k.checkpointOnTime, 33);
  assert.equal(kpi("a", [t(1, "2026-12-07", "2026-12-31")], [], "2026-12-07", "2026-12-14").checkpointOnTime, null);
});

test("late tasks: open past the deadline, or finished late in the period", () => {
  const tasks = [t(1, "2026-12-01", "2026-12-10"), t(2, "2026-12-01", "2026-12-05", "Selesai"), t(3, "2026-12-01", "2026-12-14"), t(4, "2026-12-01", "2026-12-12", "Selesai")];
  const ups = [{ ...u(2, "2026-12-08"), status: "Selesai" }, { ...u(4, "2026-12-12"), status: "Selesai" }];
  const late = (from) => lateTasks(tasks, ups, from, "2026-12-14").map((x) => [x.due, x.done, x.days]);
  assert.deepEqual(late("2026-12-07"), [["2026-12-10", undefined, 4], ["2026-12-05", "2026-12-08", 3]]);
  assert.deepEqual(late("2026-12-09"), [["2026-12-10", undefined, 4]]);
  assert.equal(kpi("a", tasks, ups, "2026-12-07", "2026-12-14").overdue, 1);
});

test("an update sent after the last checkpoint does not move the finish date", () => {
  const cps = [{ task_id: 1, done_at: "2026-12-09T02:00:00Z" }, { task_id: 1, done_at: "2026-12-10T02:00:00Z" }];
  const ups = [{ ...u(1, "2026-12-13"), status: "Selesai" }];
  assert.equal(doneDate(1, ups, cps), "2026-12-10");
  assert.equal(doneDate(1, ups, []), "2026-12-13");
  assert.equal(doneDate(1, ups, [...cps, { task_id: 1, done_at: null }]), undefined);
  assert.deepEqual(lateTasks([t(1, "2026-12-01", "2026-12-11", "Selesai")], ups, "2026-12-07", "2026-12-14", cps), []);
});

test("a reopened task is no longer finished; finishing it again counts from then", () => {
  const ups = [u(1, "2026-12-10", "Selesai"), u(1, "2026-12-11")];
  assert.equal(doneDate(1, ups, []), undefined);
  assert.equal(kpi("a", [t(1, "2026-12-01", "2026-12-10")], ups, "2026-12-01", "2026-12-14").onTime, null);
  const again = [...ups, u(1, "2026-12-13", "Selesai"), u(1, "2026-12-14", "Selesai")];
  assert.equal(doneDate(1, again, []), "2026-12-13");
  assert.equal(kpi("a", [t(1, "2026-12-01", "2026-12-10", "Selesai")], again, "2026-12-01", "2026-12-14").avgLate, 3);
  // Reopened and finished again on the same day.
  assert.equal(doneDate(1, [...ups, u(1, "2026-12-11", "Selesai")], []), "2026-12-11");
});
