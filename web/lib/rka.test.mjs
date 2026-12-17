import { test } from "node:test";
import assert from "node:assert/strict";
import { monthNames, parseRka, rkaPeriod, rkaYear } from "./rka.ts";

// Same layout as the real sheet, made-up content: no. | uraian | kegiatan | (volume, amount) x 12
const M = ["JANUARI", "FEBRUARI", "MARET", "APRIL", "MEI", "JUNI", "JULI", "AGUSTUS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DESEMBER"];
const row = (no, group, title, amounts = {}) => [no, group, title, ...M.flatMap((_, i) => [amounts[i + 1] ? 1 : "", amounts[i + 1] ?? 0])];
const all = Object.fromEntries(M.map((_, i) => [i + 1, 5]));
const sheet = [
  ["", "", "TAHUN ANGGARAN :", 2026],
  ["No.", "Uraian", "", ...M.flatMap((m) => ["", m])],
  ["", "Kegiatan", "", ...M.flatMap(() => ["Volume", "Jumlah (Rp)"])],
  row("", "Aset", ""),
  row(1, "Komputer", ""), // numbered heading: not a new group
  row("", "", "Laptop  staf\n16GB", { 3: 100, 6: 50 }),
  row(2, "", "Server", { 6: 10 }),
  row("", "Jumlah Aset", "", { 3: 100, 6: 60 }),
  row("", "Software", ""),
  row(1, "", "Lisensi"), // sub heading without months
  row("", "", "Webmail", all),
  row("", "Aset", "", { 3: 100, 6: 60 }), // recap at the bottom
];

test("takes the activities with their group and months, skips headings, totals and the recap", () => {
  assert.deepEqual(parseRka(sheet), [
    { title: "Laptop staf 16GB", group: "Aset", months: [3, 6] },
    { title: "Server", group: "Aset", months: [6] },
    { title: "Webmail", group: "Software", months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  ]);
  assert.deepEqual(parseRka([["apa", "saja"]]), []);
});

test("year, month names and period", () => {
  assert.equal(rkaYear([[["Tahun Anggaran", "2027"]], sheet]), 2027); // first sheet wins
  assert.equal(rkaYear([sheet]), 2026);
  assert.equal(rkaYear([[["x"]]]), null);
  assert.equal(monthNames([3, 6]), "Mar, Jun");
  assert.deepEqual(rkaPeriod([2], 2028), { plan_start: "2028-02-01", plan_end: "2028-02-29" });
  assert.deepEqual(rkaPeriod([3, 12], 2027), { plan_start: "2027-03-01", plan_end: "2027-12-31" });
});
