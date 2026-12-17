"use client";

import { useEffect, useRef, useState } from "react";
import { leads, type Person, today } from "@/lib/mock";
import type { Store } from "@/lib/store";
import { type Room, roomPct, roomTargets, targetPct } from "@/lib/targets";
import { btnGhostCls, Due, fmtDate, Progress, StatusPill } from "./ui";

// Mirrors the database rule: division-wide targets are open to all, a department's only to its people, its leaders and the kadiv.
export const canEnter = (viewer: Person, room: Room) => room === "divisi" || viewer.role === "kadiv" || viewer.department_id === room || leads(viewer, room);

export const roomName = (store: Store, room: Room) =>
  room === "divisi" ? "Seluruh divisi" : store.departments.find((d) => d.id === room)?.name ?? "Departemen";

// The sub tasks of one tugas inti: who does what, how far, and when.
export function SubTasks({ store, target, wide = false }: { store: Store; target: number; wide?: boolean }) {
  const subs = store.targetTasks.filter((s) => s.target_id === target);
  if (!subs.length) return <p className="text-xs text-slate-700">Belum ada sub tugas.</p>;
  return (
    <ul className={wide ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3" : "divide-y divide-slate-900/5"}>
      {subs.map((s) => (
        <li key={s.id} className={`space-y-1.5 text-sm ${wide ? "rounded-xl border border-slate-200 bg-white p-4" : "py-2.5"}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-medium wrap-anywhere">{s.title ?? "Sub tugas departemen lain"}</div>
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

// A room's tugas inti in one year, with their percentages and sub tasks.
export function RoomBoard({ store, viewer, room, wide = false }: { store: Store; viewer: Person; room: Room; wide?: boolean }) {
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  if (!canEnter(viewer, room)) {
    return <p className="rounded-xl bg-sky-50/70 p-3 text-sm text-slate-600">Tugas departemen ini hanya bisa dilihat oleh anggotanya dan Kadiv.</p>;
  }
  const targets = roomTargets(room, year, store.targets);
  const pct = roomPct(targets, store.targetTasks);
  const step = "rounded-md px-2 py-0.5 text-slate-700 hover:bg-slate-100";
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm">
        <span className="text-slate-700">Tugas inti tahun</span>
        <span className="flex items-center gap-1">
          <button type="button" className={step} aria-label="Tahun sebelumnya" onClick={() => setYear(year - 1)}>‹</button>
          <b className="font-semibold tabular-nums text-blue-950">{year}</b>
          <button type="button" className={step} aria-label="Tahun berikutnya" onClick={() => setYear(year + 1)}>›</button>
        </span>
      </div>
      {pct === null ? (
        <p className="rounded-xl bg-sky-50/70 p-3 text-sm text-slate-600">Belum ada tugas inti di {year}. Kadep/Kadiv menambahkannya di Tugas Tim → Tugas inti.</p>
      ) : (
        <>
          <div>
            <div className="mb-1 text-3xl font-semibold tabular-nums text-blue-950">{pct}%</div>
            <p className="text-xs text-slate-700">Rata-rata dari {targets.length} tugas inti</p>
          </div>
          {targets.map((t) => (
            <details key={t.id} open className={`rounded-xl border p-3 ${wide ? "border-slate-200 bg-slate-100/70 sm:p-4" : "border-white/70 bg-white/60"}`}>
              <summary className={`cursor-pointer font-semibold text-blue-950 wrap-anywhere ${wide ? "text-base" : "text-sm"}`}>{t.title}</summary>
              <div className={wide ? "mb-4 mt-2" : "my-2"}><Progress value={targetPct(t.id, store.targetTasks)} /></div>
              <SubTasks store={store} target={t.id} wide={wide} />
            </details>
          ))}
        </>
      )}
    </div>
  );
}
