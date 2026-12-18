"use client";

import { useEffect, useRef, useState } from "react";
import { leads, type Person, today } from "@/lib/mock";
import type { Store } from "@/lib/store";
import { planRows, rkaPct, type Room } from "@/lib/plans";
import { btnGhostCls, Due, fmtDate, Progress, StatusPill } from "./ui";

// Mirrors the database rule: a department's RKA is open to its people, its leaders and the kadiv; all of them together only to the kadiv.
export const canEnter = (viewer: Person, room: Room) => viewer.role === "kadiv" || (room !== "divisi" && (viewer.department_id === room || leads(viewer, room)));

export const roomName = (store: Store, room: Room) =>
  room === "divisi" ? "Seluruh divisi" : store.departments.find((d) => d.id === room)?.name ?? "Departemen";

// The members' tasks of one RKA line: who does what, how far, and when.
export function SubTasks({ store, plan, wide = false }: { store: Store; plan: number; wide?: boolean }) {
  const subs = store.planTasks.filter((s) => s.plan_id === plan);
  if (!subs.length) return <p className="text-xs text-slate-700">Belum ada tugas.</p>;
  return (
    <ul className={wide ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3" : "divide-y divide-slate-900/5"}>
      {subs.map((s) => (
        <li key={s.id} className={`space-y-1.5 text-sm ${wide ? "rounded-xl border border-slate-200 bg-white p-4" : "py-2.5"}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-medium wrap-anywhere">{s.title ?? "Tugas anggota departemen lain"}</div>
              {s.assignee && <div className="text-xs text-slate-700">{store.people.find((p) => p.id === s.assignee)?.name ?? "Anggota nonaktif"}</div>}
            </div>
            <StatusPill status={s.status} />
          </div>
          <Progress value={s.progress} />
          <div className="flex flex-wrap gap-x-2 text-xs text-slate-600">
            <span>Mulai {fmtDate(s.start_date)}</span>·<Due due={s.due} done={s.status === "Selesai"} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// The board of a room in a large dialog, opened from the office.
export function RoomDialog({ store, viewer, room, onClose }: { store: Store; viewer: Person; room: Room; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const name = roomName(store, room);
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label={`Tugas ${name}`}
      className="m-auto h-[90vh] w-[min(1200px,96vw)] flex-col overflow-hidden rounded-2xl bg-slate-50 p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 open:flex"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3">
        <h2 className="text-lg font-semibold text-blue-950">{name}</h2>
        <button className={`${btnGhostCls} text-xs`} onClick={() => dialog.current?.close()}>✕ Tutup</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <RoomBoard store={store} viewer={viewer} room={room} wide />
      </div>
    </dialog>
  );
}

// A department's RKA in one year ("divisi" = every department), with percentages and the members' tasks.
export function RoomBoard({ store, viewer, room, wide = false }: { store: Store; viewer: Person; room: Room; wide?: boolean }) {
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  if (!canEnter(viewer, room)) {
    return <p className="rounded-xl bg-sky-50/70 p-3 text-sm text-slate-600">Tugas di ruangan ini hanya bisa dilihat oleh anggotanya dan Kadiv.</p>;
  }
  const rows = planRows(store.plans, store.planTasks, year, today);
  const groups = store.departments
    .filter((d) => room === "divisi" || d.id === room)
    .map((d) => {
      const own = rows.filter((r) => r.plan.department_id === d.id);
      return { ...d, rows: own, started: own.filter((r) => r.start), idle: own.filter((r) => !r.start) };
    })
    .filter((g) => g.rows.length);
  const pct = rkaPct(groups.flatMap((g) => g.rows));
  const count = (key: "started" | "idle") => groups.reduce((n, g) => n + g[key].length, 0);
  const step = "rounded-md px-2 py-0.5 text-slate-700 hover:bg-slate-100";
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm">
        <span className="text-slate-700">RKA tahun</span>
        <span className="flex items-center gap-1">
          <button type="button" className={step} aria-label="Tahun sebelumnya" onClick={() => setYear(year - 1)}>‹</button>
          <b className="font-semibold tabular-nums text-blue-950">{year}</b>
          <button type="button" className={step} aria-label="Tahun berikutnya" onClick={() => setYear(year + 1)}>›</button>
        </span>
      </div>
      {groups.length === 0 ? (
        <p className="rounded-xl bg-sky-50/70 p-3 text-sm text-slate-600">Belum ada RKA di {year}. Kadep/Kadiv menambahkannya di Tugas Tim → RKA.</p>
      ) : (
        <>
          <div>
            {pct !== null && <div className="mb-1 text-3xl font-semibold tabular-nums text-blue-950">{pct}%</div>}
            <p className="text-xs text-slate-700">
              {pct === null ? "Belum ada RKA yang dibuat tugas" : `Rata-rata dari ${count("started")} RKA yang sudah dibuat tugas`}
              {count("idle") > 0 && ` · ${count("idle")} belum dibuat tugas`}
            </p>
          </div>
          {groups.map((g) => (
            <section key={g.id} className="space-y-3">
              {room === "divisi" && <h3 className="font-semibold text-blue-950">{g.name}{g.started.length > 0 && ` · ${rkaPct(g.rows)}%`}</h3>}
              {g.started.map((r) => (
                <details key={r.plan.id} open className={`rounded-xl border p-3 ${wide ? "border-slate-200 bg-slate-100/70 sm:p-4" : "border-white/70 bg-white/60"}`}>
                  <summary className={`cursor-pointer font-semibold text-blue-950 wrap-anywhere ${wide ? "text-base" : "text-sm"}`}>{r.plan.title}</summary>
                  <div className={wide ? "mb-4 mt-2" : "my-2"}><Progress value={r.progress} /></div>
                  <SubTasks store={store} plan={r.plan.id} wide={wide} />
                </details>
              ))}
              {g.idle.length > 0 && (
                <details className="rounded-xl border border-dashed border-slate-300 p-3 text-sm">
                  <summary className="cursor-pointer text-slate-700">{g.idle.length} RKA belum dibuat tugas</summary>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-700">
                    {g.idle.map((r) => <li key={r.plan.id} className="wrap-anywhere">{r.plan.title}</li>)}
                  </ul>
                </details>
              )}
            </section>
          ))}
        </>
      )}
    </div>
  );
}
