import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRecap } from "./recap.ts";

test("splits sections and points", () => {
  const r = parseRecap("Selesai:\n- Laporan JSON — selesai 9 Des\nBerjalan:\n- Belajar OMP — 65%\nKendala:\n- Tidak ada\nTidak lapor:\n- 2026-12-08\nIzin/libur:\n- 2026-12-09 (Sakit)");
  assert.deepEqual(r, [
    { title: "Selesai", items: ["Laporan JSON — selesai 9 Des"] },
    { title: "Berjalan", items: ["Belajar OMP — 65%"] },
    { title: "Kendala", items: [] },
    { title: "Tidak lapor", items: ["2026-12-08"] },
    { title: "Izin/libur", items: ["2026-12-09 (Sakit)"] },
  ]);
});

test("tolerates case, missing colon and other bullets", () => {
  assert.deepEqual(parseRecap("SELESAI\n• A\nberjalan :\n* B"), [
    { title: "Selesai", items: ["A"] },
    { title: "Berjalan", items: ["B"] },
  ]);
});

test("text without sections falls back to null", () => {
  assert.equal(parseRecap("Ringkasan bebas tanpa judul."), null);
});
