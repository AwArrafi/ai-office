"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { View } from "@/app/page";
import { ABSENCE_LABEL, type AbsenceKind, type DeskState, type Person, STATE_LABEL, deskState, reportLines, today, visiblePeople } from "@/lib/mock";
import type { Store } from "@/lib/store";
import { type Room, roomPct, roomTargets } from "@/lib/targets";
import { planRows } from "@/lib/plans";
import { Roadmap } from "./Roadmap";
import { canEnter, RoomDialog, roomName } from "./Rooms";
import { Avatar, ReportBody, DOT, Due, Progress, StateDot, StatusPill, UpdateBadge, btnGhostCls, fmtDate } from "./ui";

// WebGL only exists in the browser, so the 3D scene is never server-rendered.
const Office3D = dynamic(() => import("./Office3D"), {
  ssr: false,
  loading: () => <p className="p-6 text-sm text-slate-600">Memuat kantor…</p>,
});

type Props = { store: Store; viewer: Person; go: (v: View) => void };
const AWAY_ICON: Record<AbsenceKind, string> = { izin: "💤", sakit: "🤒", cuti: "🌴", dinas: "✈️" };

export default function OfficeView({ store, viewer }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  // One thing open at a time: a person or a room.
  const pick = (person: string | null, next: Room | null) => { setSelected(person); setRoom(next); };
  const rooms = store.departments.map((d) => ({
    id: d.id,
    name: d.name,
    pct: canEnter(viewer, d.id) ? roomPct(roomTargets(d.id, Number(today.slice(0, 4)), store.targets), store.targetTasks) : null,
  }));
  const [roadmap, setRoadmap] = useState(false);
  const year = Number(today.slice(0, 4));
  const person = store.people.find((p) => p.id === selected) ?? null;
  // Everyone's desk is shown (from the directory); tasks and reports only load for people RLS lets you see.
  const canSee = (p: Person) => visiblePeople(viewer, store.people).some((v) => v.id === p.id);
  // Approved leave today (RLS: only leave the viewer may see, so staff see only their own).
  const away = Object.fromEntries(
    store.off.absences.filter((a) => a.status === "disetujui" && a.start_date <= today && today <= a.end_date).map((a) => [a.person, `${AWAY_ICON[a.kind]} ${ABSENCE_LABEL[a.kind]}`]),
  );

  return (
    <div className="glass relative h-full min-h-[55vh] overflow-hidden rounded-3xl">
      <Office3D people={store.people} tasks={store.tasks} selectedId={selected} onSelect={(id) => pick(id, null)} away={away} rooms={rooms} room={room} onRoom={(r) => pick(null, r)} year={year} plans={planRows(store.plans, store.targetTasks, year, today)} onBoard={() => setRoadmap(true)} />
      {/* The buttons open the same things as clicking the rooms and the board in 3D. */}
      <div className="absolute left-3 top-3 flex max-w-[calc(100%-1.5rem)] flex-wrap gap-2">
        {(["divisi", ...store.departments.map((d) => d.id)] as Room[]).map((r) => (
          <button key={r} type="button" onClick={() => pick(null, r)} className={`${btnGhostCls} text-xs`}>{roomName(store, r)}</button>
        ))}
        <button type="button" className={`${btnGhostCls} text-xs`} onClick={() => setRoadmap(true)}>🗺 Roadmap RKA {year}</button>
      </div>
      <ul className="absolute bottom-3 right-3 space-y-1 rounded-xl border border-white/70 bg-white/60 p-3 text-xs shadow-lg shadow-blue-900/10 backdrop-blur-xl max-sm:hidden">
        {(Object.keys(STATE_LABEL) as DeskState[]).map((s) => (
          <li key={s} className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${DOT[s]}`} aria-hidden />
            {STATE_LABEL[s]}
          </li>
        ))}
      </ul>
      <p className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-white/70 bg-white/60 px-2.5 py-1 text-xs text-slate-700 backdrop-blur">
        Drag memutar · scroll zoom · klik kanan + drag geser · klik karyawan, ruangan, atau papan RKA
      </p>
      {person && (
        <aside className="absolute inset-y-0 right-0 w-96 max-w-full overflow-y-auto border-l border-white/70 bg-white/85 shadow-2xl shadow-blue-900/20 backdrop-blur-xl">
          <Detail store={store} person={person} full={canSee(person)} away={away[person.id]} onClose={() => pick(null, null)} />
        </aside>
      )}
      {room !== null && <RoomDialog store={store} viewer={viewer} room={room} onClose={() => pick(null, null)} />}
      {roadmap && <Roadmap store={store} viewer={viewer} onClose={() => setRoadmap(false)} />}
    </div>
  );
}

function Detail({ store, person, full, away, onClose }: { store: Store; person: Person; full: boolean; away?: string; onClose: () => void }) {
  const mine = store.tasks.filter((t) => t.assignee === person.id);
  const report = store.reports.filter((r) => r.person === person.id).sort((a, b) => b.date.localeCompare(a.date))[0];
  return (
    <div className="space-y-5 p-5">
      <div className="flex items-start gap-3">
        <Avatar person={person} />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{person.name}</h2>
          <p className="text-sm text-slate-600">{person.title}</p>
          {away && <p className="mt-1 text-xs font-medium text-slate-700">Hari ini: {away}</p>}
        </div>
        <button onClick={onClose} className="rounded-md px-2 py-0.5 text-slate-600 hover:bg-slate-100" aria-label="Tutup detail">✕</button>
      </div>

      {!full ? (
        <p className="rounded-xl bg-sky-50/70 p-3 text-sm text-slate-600">Detail tugas dan laporan hanya bisa dilihat oleh yang bersangkutan dan atasannya.</p>
      ) : (
        <>
          <p className="text-sm"><StateDot state={deskState(person.id, store.tasks)} label /></p>
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">Tugas</h3>
            {mine.length === 0 && <p className="text-sm text-slate-600">Tidak ada tugas.</p>}
            <ul className="space-y-2">
              {mine.map((t) => (
                <li key={t.id} className="space-y-1.5 rounded-xl border border-white/70 bg-white/60 p-3 text-sm">
                  <div className="font-medium">{t.title}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={t.status} />
                    <Due due={t.due} done={t.status === "Selesai"} />
                  </div>
                  <Progress value={t.progress} />
                  <UpdateBadge task={t} updates={store.updates} off={store.off} />
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">Laporan terakhir</h3>
            {report ? (
              <div className="rounded-xl bg-sky-50/70 p-3 text-sm">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs text-slate-600">
                  {fmtDate(report.date)}
                </div>
                <ReportBody lines={reportLines(report, store.updates, store.tasks)} />
              </div>
            ) : (
              <p className="text-sm text-slate-600">Belum ada laporan.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
