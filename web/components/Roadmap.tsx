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
  const rows = planRows(store.plans, store.targetTasks, year, today);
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
      className="m-auto h-[90vh] w-[min(1200px,96vw)] flex-col overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 open:flex"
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
      <div className="min-h-0 flex-1 overflow-auto p-4">
        {groups.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-700">Belum ada rencana RKA di {year}. Kadep/Kadiv menambahkannya di Tugas Tim → Rencana RKA.</p>
        ) : view === "map" ? (
          <Gantt store={store} groups={groups} year={year} />
        ) : (
          <Sheet store={store} groups={groups} />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 px-4 py-2.5 text-xs text-slate-700">
        <span className="flex items-center gap-1.5"><span className="h-1.5 w-5 rounded-full bg-slate-300" aria-hidden />Jadwal RKA</span>
        {(["Berjalan", "Lewat tenggat", "Selesai"] as PlanState[]).map((s) => (
          <span key={s} className="flex items-center gap-1.5"><span className="h-3 w-5 rounded" style={{ background: STATE_HEX[s] }} aria-hidden />{s}</span>
        ))}
        <span>Jadwal RKA hanya pedoman. Telat dinilai dari tenggat pelaksanaan.</span>
      </div>
    </dialog>
  );
}

type Group = { id: number; name: string; rows: PlanRow[] };
const names = (store: Store, r: PlanRow) => r.assignees.map((id) => store.people.find((p) => p.id === id)?.name ?? "?").join(", ");

function Gantt({ store, groups, year }: { store: Store; groups: Group[]; year: number }) {
  const now = inYear(today, today, year);
  const at = (p: { left: number; width: number }) => ({ left: `${p.left * 100}%`, width: `${p.width * 100}%` });
  return (
    <div className="grid min-w-[860px] grid-cols-[250px_1fr] text-sm">
      <div />
      <div className="grid grid-cols-12 border-b border-slate-200 pb-1.5 text-xs font-medium text-slate-600">
        {MONTHS.map((m) => <span key={m} className="pl-1">{m}</span>)}
      </div>
      {groups.map((g) => (
        <Fragment key={g.id}>
          <h3 className="col-span-2 mt-4 rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-slate-700">{g.name}</h3>
          {g.rows.map((r) => {
            const plan = inYear(r.plan.plan_start, r.plan.plan_end, year);
            const real = inYear(r.start, r.due, year);
            const atEnd = !!real && real.left + real.width > 0.93; // no room right of the bar
            return (
              <Fragment key={r.plan.id}>
                <div className="border-b border-slate-100 py-2 pr-3">
                  <div className="font-medium text-blue-950 wrap-anywhere">{r.plan.title}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                    <Chip tone={TONE[r.state]}>{r.state}</Chip>{names(store, r)}
                  </div>
                </div>
                <div
                  className="relative min-h-14 border-b border-slate-100"
                  style={{ backgroundImage: "linear-gradient(to right, #eef2f7 1px, transparent 1px)", backgroundSize: "calc(100% / 12) 100%" }}
                >
                  {plan && (
                    <div
                      className="absolute top-2.5 h-1.5 rounded-full bg-slate-300"
                      style={at(plan)}
                      title={`Jadwal RKA ${fmtDate(r.plan.plan_start!)} – ${fmtDate(r.plan.plan_end!)}`}
                    />
                  )}
                  {real && (
                    <>
                      <div
                        className="absolute top-6 h-5 min-w-1 overflow-hidden rounded-md"
                        style={{ ...at(real), background: `${STATE_HEX[r.state]}33` }}
                        title={`Pelaksanaan ${fmtDate(r.start!)} – ${r.due ? fmtDate(r.due) : "tanpa tenggat"}, ${r.progress}%`}
                      >
                        <div className="h-full" style={{ width: `${r.progress}%`, background: STATE_HEX[r.state] }} />
                      </div>
                      <span
                        className={`absolute top-6.5 text-xs font-medium tabular-nums text-slate-700 ${atEnd ? "-translate-x-full pr-1.5" : "pl-1.5"}`}
                        style={{ left: `${(atEnd ? real.left : real.left + real.width) * 100}%` }}
                      >
                        {r.progress}%
                      </span>
                    </>
                  )}
                  {now && <div className="absolute inset-y-0 w-px bg-amber-500" style={{ left: `${now.left * 100}%` }} title="Hari ini" />}
                </div>
              </Fragment>
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}

function Sheet({ store, groups }: { store: Store; groups: Group[] }) {
  const cell = "border border-slate-200 px-2.5 py-1.5 align-top";
  const span = (a: string | null, b: string | null) => (a ? `${fmtDate(a)} – ${b ? fmtDate(b) : "tanpa tenggat"}` : "–");
  const lines = groups.flatMap((g) => g.rows.map((r) => ({ r, dept: g.name })));
  return (
    <table className="w-full min-w-[1060px] border-collapse text-left text-sm">
      <thead className="bg-emerald-50 text-xs text-emerald-950">
        <tr>
          {["No", "Departemen", "Tugas inti", "Kegiatan", "Jadwal RKA", "Pelaksana", "Pelaksanaan", "Progres", "Status"].map((h) => (
            <th key={h} className={`${cell} font-semibold`}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lines.map(({ r, dept }, i) => (
          <tr key={r.plan.id} className="even:bg-slate-50/70">
            <td className={`${cell} tabular-nums`}>{i + 1}</td>
            <td className={cell}>{dept}</td>
            <td className={cell}>{store.targets.find((t) => t.id === r.plan.target_id)?.title ?? "–"}</td>
            <td className={`${cell} font-medium`}>{r.plan.title}</td>
            <td className={cell}>{span(r.plan.plan_start, r.plan.plan_end)}</td>
            <td className={cell}>{names(store, r) || "–"}</td>
            <td className={cell}>{span(r.start, r.due)}</td>
            <td className={`${cell} w-32`}><Progress value={r.progress} /></td>
            <td className={`${cell} whitespace-nowrap`}><Chip tone={TONE[r.state]}>{r.state}</Chip></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
