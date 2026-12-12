import { test } from "node:test";
import assert from "node:assert/strict";
import { kpi } from "./kpi.ts";

// 2026-12-07 is a Monday. Period Mon 7 – Fri 11 Dec, "today" = Mon 14 Dec.
const t = (id, created, due, status = "Dikerjakan", side = false) => ({ id, assignee: "a", title: `T${id}`, description: "", created, due, status, progress: 0, side });
const none = { holidays: [], absences: [] };
const u = (task, date, status = "Dikerjakan") => ({ id: Math.random(), task, date, note: "x", progress: 50, status, aiAssisted: false });

test("on time, late, report rate and blocked come from data", () => {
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
  // Reported on 7, 8, 9, 10; nothing on Fri 11 or Mon 14 (today, not counted); weekend skipped.
  const k = kpi("a", tasks, updates, "2026-12-07", "2026-12-14", none);
  assert.equal(k.done, 2);
  assert.equal(k.onTime, 50);
  assert.equal(k.avgLate, 2);
  assert.equal(k.reportRate, 80);
  assert.equal(k.missed, 1);
  assert.equal(k.blocked, 1);
  assert.equal(k.side, 1);
  assert.equal(k.active, 1);
});

test("no tasks means no percentages, not 0%", () => {
  const k = kpi("a", [], [], "2026-12-07", "2026-12-14", none);
  assert.equal(k.onTime, null);
  assert.equal(k.reportRate, null);
  assert.equal(k.done, 0);
});

test("days before a task starts or after it is done are not counted", () => {
  const tasks = [t(1, "2026-12-09", "2026-12-20", "Selesai")];
  const k = kpi("a", tasks, [u(1, "2026-12-09"), u(1, "2026-12-10", "Selesai")], "2026-12-07", "2026-12-14", none);
  assert.equal(k.reportRate, 100);
  assert.equal(k.missed, 0);
});

test("holidays and leave are not missed days", () => {
  const tasks = [t(1, "2026-12-07", "2026-12-20")];
  // Reported Mon 7 only. Tue 8 is a holiday, Wed 9–Thu 10 sick leave, Fri 11 missed.
  const off = {
    holidays: [{ date: "2026-12-08", name: "Libur" }],
    absences: [{ id: 1, person: "a", start_date: "2026-12-09", end_date: "2026-12-10", kind: "sakit", note: "", added_by: "a", status: "disetujui", decided_by: "k" }],
  };
  const k = kpi("a", tasks, [u(1, "2026-12-07")], "2026-12-07", "2026-12-14", off);
  assert.equal(k.missed, 1);
  assert.equal(k.reportRate, 50);
  // Someone else's leave does not count for "a".
  const other = { holidays: [], absences: [{ ...off.absences[0], person: "b" }] };
  assert.equal(kpi("a", tasks, [u(1, "2026-12-07")], "2026-12-07", "2026-12-14", other).missed, 4);
  // A request still waiting for approval is not a day off yet.
  const pending = { holidays: [], absences: [{ ...off.absences[0], status: "diajukan" }] };
  assert.equal(kpi("a", tasks, [u(1, "2026-12-07")], "2026-12-07", "2026-12-14", pending).missed, 4);
});
