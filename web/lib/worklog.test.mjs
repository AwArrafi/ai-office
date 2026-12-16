import { test } from "node:test";
import assert from "node:assert/strict";
import { workRows } from "./worklog.ts";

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
