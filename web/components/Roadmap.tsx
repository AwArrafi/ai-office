"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { type Person, today } from "@/lib/mock";
import { inYear, type PlanRow, planRows, type PlanState } from "@/lib/plans";
import type { Store } from "@/lib/store";
import { canEnter } from "./Rooms";
import { btnGhostCls, Chip, fmtDate, Progress, selectCls, Tabs } from "./ui";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
export const STATE_HEX: Record<PlanState, string> = { "Belum dikerjakan": "#94a3b8", Berjalan: "#2563eb", "Lewat tenggat": "#dc2626", Selesai: "#059669" };
const TONE = { "Belum dikerjakan": "gray", Berjalan: "blue", "Lewat tenggat": "red", Selesai: "green" } as const;

// The RKA of a year in a dialog: as a roadmap (plan above, reality below) or as a spreadsheet-like table.
export function Roadmap({ store, viewer, onClose }: { store: Store; viewer: Person; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [dept, setDept] = useState<number | "all">("all");
  const [view, setView] = useState<"map" | "table">("map");
  useEffect(() => dialog.current?.showModal(), []);
  const places = store.departments.filter((d) => canEnter(viewer, d.id));
  const rows = planRows(store.plans, store.planTasks, year, today);
  const groups = places
    .filter((d) => dept === "all" || d.id === dept)
    .map((d) => ({ ...d, rows: rows.filter((r) => r.plan.department_id === d.id) }))
    .filter((g) => g.rows.length);
  const step = "rounded-md px-2 py-0.5 text-slate-700 hover:bg-slate-100";
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label={`Roadmap RKA ${year}`}
      className="m-auto h-[90vh] w-[min(1400px,96vw)] flex-col overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 open:flex"
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
        <h2 className="font-semibold text-blue-950">Roadmap RKA</h2>
        <span className="flex items-center gap-1 text-sm">
          <button type="button" className={step} aria-label="Tahun sebelumnya" onClick={() => setYear(year - 1)}>‹</button>
          <b className="font-semibold tabular-nums text-blue-950">{year}</b>
          <button type="button" className={step} aria-label="Tahun berikutnya" onClick={() => setYear(year + 1)}>›</button>
        </span>
        <Tabs value={view} onChange={setView} items={[["map", "Roadmap"], ["table", "Tabel"]]} />
        {places.length > 1 && (
          <select value={dept} onChange={(e) => setDept(e.target.value === "all" ? "all" : Number(e.target.value))} aria-label="Departemen" className={`${selectCls} !w-auto`}>
            <option value="all">Semua departemen</option>
            {places.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
        <button className={`${btnGhostCls} ml-auto text-xs`} onClick={() => dialog.current?.close()}>✕ Tutup</button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {groups.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-700">Belum ada RKA di {year}. Kadep/Kadiv menambahkannya di Tugas Tim → RKA.</p>
        ) : view === "map" ? (
          <Gantt store={store} groups={groups} year={year} />
        ) : (
          <Sheet store={store} groups={groups} />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 px-4 py-2.5 text-xs text-slate-700">
        <span className="flex items-center gap-1.5"><span className="h-1.5 w-5 rounded-full bg-slate-400" aria-hidden />Jadwal RKA</span>
        {(["Berjalan", "Lewat tenggat", "Selesai"] as PlanState[]).map((s) => (
          <span key={s} className="flex items-center gap-1.5"><span className="h-3 w-5 rounded" style={{ background: STATE_HEX[s] }} aria-hidden />{s}</span>
        ))}
        <span className="flex items-center gap-1.5"><span className="h-3.5 w-0.5 bg-amber-500" aria-hidden />Hari ini</span>
        <span>Jadwal RKA hanya pedoman. Telat dinilai dari tenggat pelaksanaan.</span>
      </div>
    </dialog>
  );
}

type Group = { id: number; name: string; rows: PlanRow[] };
const names = (store: Store, r: PlanRow) => r.assignees.map((id) => store.people.find((p) => p.id === id)?.name ?? "?").join(", ");

// border-separate: collapsed borders scroll away from a sticky header.
const gridCls = "w-full border-separate border-spacing-0 border-l border-slate-300 text-left text-sm";
const cellCls = "border-b border-r border-slate-300 px-2.5 py-1.5 align-top";
const headCls = "sticky top-0 z-20 border-b border-r border-t border-slate-300 bg-emerald-100 px-2.5 py-2 text-xs font-semibold text-emerald-950";

function Gantt({ store, groups, year }: { store: Store; groups: Group[]; year: number }) {
  const now = inYear(today, today, year);
  const at = (p: { left: number; width: number }) => ({ left: `${p.left * 100}%`, width: `${p.width * 100}%` });
  return (
    <table className={`${gridCls} min-w-[1080px] table-fixed`}>
      <colgroup>
        <col className="w-11" /><col className="w-56" /><col className="w-28" /><col className="w-36" /><col className="w-16" />
        {MONTHS.map((m) => <col key={m} />)}
      </colgroup>
      <thead>
        <tr>
          {["No", "Uraian kegiatan", "Pelaksana", "Status", "Progres"].map((h) => <th key={h} className={`${headCls} ${h === "Progres" ? "!px-1.5 text-center" : ""}`}>{h}</th>)}
          {MONTHS.map((m) => <th key={m} className={`${headCls} !px-0 text-center`}>{m}</th>)}
        </tr>
      </thead>
      <tbody>
        {groups.map((g) => (
          <Fragment key={g.id}>
            <tr>
              <th colSpan={17} scope="rowgroup" className={`${cellCls} bg-slate-200 font-semibold text-blue-950`}>{g.name}</th>
            </tr>
            {g.rows.map((r, i) => {
              const plan = inYear(r.plan.plan_start, r.plan.plan_end, year);
              const real = inYear(r.start, r.due, year);
              return (
                <tr key={r.plan.id}>
                  <td className={`${cellCls} tabular-nums`}>{i + 1}</td>
                  <td className={`${cellCls} font-medium text-blue-950 wrap-anywhere`}>{r.plan.title}</td>
                  <td className={`${cellCls} wrap-anywhere`}>{names(store, r) || "–"}</td>
                  <td className={`${cellCls} whitespace-nowrap`}><Chip tone={TONE[r.state]}>{r.state}</Chip></td>
                  <td className={`${cellCls} !px-1.5 text-center tabular-nums`}>{r.start ? `${r.progress}%` : "–"}</td>
                  <td
                    colSpan={12}
                    className="relative h-12 border-b border-slate-300 p-0"
                    style={{ backgroundImage: "linear-gradient(to left, #cbd5e1 1px, transparent 1px)", backgroundSize: "calc(100% / 12) 100%" }}
                  >
                    {plan && (
                      <div
                        className="absolute top-2 h-2 rounded-sm bg-slate-400"
                        style={at(plan)}
                        title={`Jadwal RKA ${fmtDate(r.plan.plan_start!)} – ${fmtDate(r.plan.plan_end!)}`}
                      />
                    )}
                    {real && (
                      <div
                        className="absolute top-5.5 h-4.5 min-w-1 overflow-hidden rounded-sm"
                        style={{ ...at(real), background: `${STATE_HEX[r.state]}40` }}
                        title={`Pelaksanaan ${fmtDate(r.start!)} – ${r.due ? fmtDate(r.due) : "tanpa tenggat"}, ${r.progress}%`}
                      >
                        <div className="h-full" style={{ width: `${r.progress}%`, background: STATE_HEX[r.state] }} />
                      </div>
                    )}
                    {now && <div className="absolute inset-y-0 w-0.5 bg-amber-500" style={{ left: `${now.left * 100}%` }} title="Hari ini" />}
                  </td>
                </tr>
              );
            })}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}

function Sheet({ store, groups }: { store: Store; groups: Group[] }) {
  const span = (a: string | null, b: string | null) => (a ? `${fmtDate(a)} – ${b ? fmtDate(b) : "tanpa tenggat"}` : "–");
  const lines = groups.flatMap((g) => g.rows.map((r) => ({ r, dept: g.name })));
  return (
    <table className={`${gridCls} min-w-[1100px]`}>
      <thead>
        <tr>
          {["No", "Departemen", "Uraian kegiatan", "Jadwal RKA", "Pelaksana", "Pelaksanaan", "Progres", "Status", "Justifikasi"].map((h) => (
            <th key={h} className={headCls}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lines.map(({ r, dept }, i) => (
          <tr key={r.plan.id} className="even:bg-slate-50/70">
            <td className={`${cellCls} tabular-nums`}>{i + 1}</td>
            <td className={cellCls}>{dept}</td>
            <td className={`${cellCls} font-medium`}>{r.plan.title}</td>
            <td className={cellCls}>{span(r.plan.plan_start, r.plan.plan_end)}</td>
            <td className={cellCls}>{names(store, r) || "–"}</td>
            <td className={cellCls}>{span(r.start, r.due)}</td>
            <td className={`${cellCls} w-32`}><Progress value={r.progress} /></td>
            <td className={`${cellCls} whitespace-nowrap`}><Chip tone={TONE[r.state]}>{r.state}</Chip></td>
            <td className={`${cellCls} min-w-48 wrap-anywhere`}>{store.justifications.find((j) => j.plan_id === r.plan.id)?.note ?? "–"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
