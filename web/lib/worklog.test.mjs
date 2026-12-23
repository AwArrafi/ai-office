import { test } from "node:test";
import assert from "node:assert/strict";
import { activity, byDue, history, inPeriod, progressAt, workRows } from "./worklog.ts";
import { reportLines } from "./mock.ts";

const tasks = [{ id: 1, assignee: "a", title: "Cek iPad", side: false }, { id: 2, assignee: "b", title: "Belajar OMP", side: true }];
const updates = [
  { id: 1, task: 1, date: "2026-12-10", note: "mulai", status: "Dikerjakan" },
  { id: 2, task: 1, date: "2026-12-14", note: "baterai rusak", status: "Terkendala" },
  { id: 3, task: 2, date: "2026-12-14", note: "coba fitur", status: "Selesai" },
  { id: 4, task: 9, date: "2026-12-14", note: "tugas terhapus", status: "Selesai" },
];
const all = { from: "2026-12-10", to: "2026-12-14", who: "all", status: "all", kind: "all", q: "" };
const ids = (f) => workRows(tasks, updates, { ...all, ...f }).map((r) => r.u.id);

test("work recap filters combine, dates are inclusive, newest first", () => {
  assert.deepEqual(ids({}), [3, 2, 1]);
  assert.deepEqual(ids({ from: "2026-12-14" }), [3, 2]);
  assert.deepEqual(ids({ to: "2026-12-13" }), [1]);
  assert.deepEqual(ids({ who: "a", status: "Terkendala" }), [2]);
  assert.deepEqual(ids({ kind: "side" }), [3]);
  assert.deepEqual(ids({ kind: "main" }), [2, 1]);
  assert.deepEqual(ids({ q: " BATERAI " }), [2]);
  assert.deepEqual(ids({ q: "ipad" }), [2, 1]);
});

test("history: a sent update is locked, later files and ticks get their own entry", () => {
  const u = (id, time, date = "2026-12-23") => ({ id, date, createdAt: `2026-12-23T${time}:00Z` });
  const f = (id, time) => ({ id, created_at: `2026-12-23T${time}:00Z` });
  const c = (id, time) => ({ id, created_at: "2026-12-20T01:00:00Z", done_at: time && `2026-12-23T${time}:00Z` });
  const show = (...a) => history(...a).map((e) => [e.key, ...e.files.map((x) => `f${x.id}`), ...e.ticks.map((x) => `c${x.id}`)].join("+"));
  const files = [f(1, "07:11"), f(2, "07:24"), f(3, "03:00")];
  const ticks = [c(1, "07:12"), c(2, "07:25"), c(3, null)];
  assert.deepEqual(show([u(1, "07:12")], files, ticks), ["c2+c2", "f2+f2", "u1+f1+c1", "f3+f3"]);
  // A new update takes what was added just before it; the first one stays as it was.
  assert.deepEqual(show([u(1, "07:12"), u(2, "07:30")], files, ticks), ["u2+f2+c2", "u1+f1+c1", "f3+f3"]);
  // Entries added for another day (sample data) take nothing.
  assert.deepEqual(show([u(1, "07:12", "2026-12-21")], [f(1, "07:11")], []), ["f1+f1", "u1"]);
  assert.equal(progressAt("2026-12-23T07:12:00Z", ticks), 33);
  assert.equal(progressAt("2026-12-23T07:25:00Z", ticks), 66);
  assert.equal(progressAt("2026-12-19T07:25:00Z", ticks), undefined);
});

test("activity: updates plus the assignee's own files and ticks, not the leader's", () => {
  const tick = (id, by, at) => ({ id, task_id: 1, title: `C${id}`, created_at: "2026-12-01T00:00:00Z", done_by: by, done_at: at });
  const file = (id, by) => ({ id, task_id: 1, title: "foto.jpg", added_by: by, created_at: "2026-12-21T02:00:00Z" });
  const task = { id: 1, assignee: "a", title: "Cek iPad" };
  const got = activity([task], [{ id: 5, task: 1, date: "2026-12-20", createdAt: "2026-12-20T02:00:00Z", note: "mulai", progress: 0, status: "Terkendala" }],
    [file(1, "a"), file(2, "boss")],
    [tick(1, "boss", "2026-12-22T17:30:00Z"), tick(2, "a", "2026-12-22T18:00:00Z")]); // the 23rd in Jakarta
  assert.deepEqual(got.map((x) => [x.date, x.note, x.progress, x.status]), [
    ["2026-12-20", "mulai", 0, "Terkendala"],
    ["2026-12-21", "📎 foto.jpg", 0, "Terkendala"],
    ["2026-12-23", "✓ Checkpoint selesai: C2", 100, "Selesai"],
  ]);
  const day = (d) => reportLines("a", d, { activity: got, tasks: [task], reports: [{ person: "a", date: "2026-12-19", note: "" }] });
  assert.deepEqual(day("2026-12-23"), ["Cek iPad (100%, Selesai): ✓ Checkpoint selesai: C2"]);
  assert.deepEqual(day("2026-12-19"), []); // an empty report row is not work
});

test("tasks group by the month or week (Monday to Sunday) of their deadline", () => {
  const tasks = ["2026-12-20", "9999-12-31", "2026-11-30", "2027-01-03", "2026-12-21", "2026-12-01"].map((due) => ({ due }));
  const show = (by) => byDue(tasks, by).map((g) => [g.start, ...g.tasks.map((t) => t.due.slice(5))]);
  assert.deepEqual(show("month"), [["2027-01-01", "01-03"], ["2026-12-01", "12-01", "12-20", "12-21"], ["2026-11-01", "11-30"], ["9999-12-31", "12-31"]]);
  assert.deepEqual(show("week"), [["2026-12-28", "01-03"], ["2026-12-21", "12-21"], ["2026-12-14", "12-20"], ["2026-11-30", "11-30", "12-01"], ["9999-12-31", "12-31"]]);
});

test("a chosen year, month or week keeps only deadlines inside it", () => {
  const dues = ["2025-12-31", "2026-03-31", "2026-12-20", "2026-12-21", "9999-12-31"];
  const pick = (p) => dues.filter((d) => inPeriod(d, { year: "", month: "", week: "", ...p }));
  assert.deepEqual(pick({}), dues);
  assert.deepEqual(pick({ year: "2026" }), ["2026-03-31", "2026-12-20", "2026-12-21"]);
  assert.deepEqual(pick({ month: "12" }), ["2025-12-31", "2026-12-20", "2026-12-21"]); // not the one without a deadline
  assert.deepEqual(pick({ year: "2026", month: "12", week: "2026-12-21" }), ["2026-12-21"]);
});
