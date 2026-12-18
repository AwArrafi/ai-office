"use client";

import { useState } from "react";
import { leads, type Person, today } from "@/lib/mock";
import { monthNames, parseRka, rkaPeriod, type RkaItem, rkaYear } from "@/lib/rka";
import type { Store } from "@/lib/store";
import { btnCls, btnGhostCls, Card, Chip, confirmSchedule, Empty, inputCls, selectCls } from "./ui";

// dept 0 = not chosen yet.
type Line = RkaItem & { on: boolean; dept: number };

// RKA workbook -> plans. The file is read in this browser only; nothing is saved before the leader confirms.
export function ImportRka({ store, viewer, onDone }: { store: Store; viewer: Person; onDone: () => void }) {
  const places = store.departments.filter((d) => viewer.role === "kadiv" || leads(viewer, d.id));
  const only = places.length === 1 ? places[0].id : 0;
  const [lines, setLines] = useState<Line[]>([]);
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!places.length) return <Empty>Buat departemen dulu di halaman Anggota.</Empty>;

  const exists = (l: RkaItem) => store.plans.some((p) => p.title === l.title && p.plan_start?.startsWith(String(year)));
  const chosen = lines.filter((l) => l.on && !exists(l));
  const missing = chosen.filter((l) => !l.dept).length;
  const set = (i: number, patch: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const options = places.map((d) => <option key={d.id} value={d.id}>{d.name}</option>);

  async function read(file: File) {
    setError("");
    setLines([]);
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const rows = (name: string) => XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1, defval: "" });
      const sheet = book.SheetNames.find((n) => /kertas kerja/i.test(n));
      const found = sheet ? parseRka(rows(sheet)) : [];
      if (!found.length) return setError("Tidak ada kegiatan yang terbaca. File harus punya sheet “Kertas Kerja” dengan kolom Uraian Kegiatan dan Januari–Desember.");
      setYear(rkaYear(book.SheetNames.map(rows)) ?? year);
      setLines(found.map((l) => ({ ...l, on: true, dept: only })));
    } catch {
      setError("File tidak bisa dibaca. Pastikan formatnya .xlsx dan tidak dikunci kata sandi.");
    }
  }

  async function save() {
    const dated = chosen.filter((l) => l.months.length).length;
    if (dated && !confirmSchedule(`${dated} RKA tahun ${year} sesuai bulan di file`)) return;
    setBusy(true);
    const err = await store.addPlans(
      chosen.map((l) => ({
        title: l.title, department_id: l.dept, ...rkaPeriod(l.months, year),
        description: `Kelompok RKA: ${l.group || "-"}. Bulan anggaran: ${monthNames(l.months)}.`,
      })),
    );
    setBusy(false);
    if (err) setError(err);
    else onDone();
  }

  return (
    <Card className="mb-5 space-y-4 p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 text-xs text-slate-600">
          File RKA (.xlsx, dibaca dari sheet Kertas Kerja)
          <input type="file" accept=".xlsx,.xls" onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} className={`${inputCls} mt-1`} />
        </label>
        {lines.length > 0 && (
          <>
            <label className="w-28 text-xs text-slate-600">
              Tahun
              <input type="number" min={2020} max={2100} value={year} onChange={(e) => setYear(Number(e.target.value))} className={`${inputCls} mt-1`} />
            </label>
            {places.length > 1 && (
              <label className="w-52 text-xs text-slate-600">
                Isi departemen semua baris
                <select value="" onChange={(e) => setLines(lines.map((l) => ({ ...l, dept: Number(e.target.value) })))} className={`${selectCls} mt-1`}>
                  <option value="" disabled>Pilih…</option>
                  {options}
                </select>
              </label>
            )}
          </>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {lines.length > 0 && (
        <>
          <div className="max-h-[28rem] overflow-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="sticky top-0 z-10 bg-slate-100 text-xs text-slate-700">
                <tr>
                  <th className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua"
                      className="accent-blue-600"
                      checked={lines.every((l) => l.on)}
                      onChange={(e) => setLines(lines.map((l) => ({ ...l, on: e.target.checked })))}
                    />
                  </th>
                  <th className="px-3 py-2">Uraian kegiatan</th>
                  <th className="px-3 py-2">Bulan anggaran</th>
                  <th className="w-48 px-3 py-2">Departemen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((l, i) => (
                  <tr key={i} className={l.on && !exists(l) ? "" : "text-slate-500"}>
                    <td className="px-3 py-2">
                      <input type="checkbox" aria-label={`Pilih ${l.title}`} className="accent-blue-600" disabled={exists(l)} checked={l.on && !exists(l)} onChange={(e) => set(i, { on: e.target.checked })} />
                    </td>
                    <td className="px-3 py-2">
                      <div className="wrap-anywhere">{l.title}</div>
                      <div className="text-xs text-slate-600">{l.group}</div>
                    </td>
                    <td className="px-3 py-2 text-xs">{monthNames(l.months)}</td>
                    <td className="px-3 py-2">
                      {exists(l) ? (
                        <Chip tone="gray">Sudah ada</Chip>
                      ) : (
                        <select value={l.dept || ""} disabled={!l.on} aria-label={`Departemen ${l.title}`} onChange={(e) => set(i, { dept: Number(e.target.value) })} className={selectCls}>
                          <option value="" disabled>Pilih…</option>
                          {options}
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button className={btnCls} disabled={busy || !chosen.length || missing > 0 || !(year >= 2020 && year <= 2100)} onClick={save}>
              {busy ? "Menyimpan…" : `Simpan ${chosen.length} acuan`}
            </button>
            <button className={btnGhostCls} onClick={onDone}>Batal</button>
            <span className="text-xs text-slate-600">
              {missing ? `${missing} baris belum dipilih departemennya.` : "Disimpan sebagai acuan saja, belum jadi tugas siapa pun. Nilai rupiah tidak ikut disimpan."}
            </span>
          </div>
        </>
      )}
    </Card>
  );
}
