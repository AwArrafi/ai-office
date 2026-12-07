"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { View } from "@/app/page";
import { type DeskState, type Person, STATE_LABEL, deskState, reportLines, visiblePeople } from "@/lib/mock";
import type { Store } from "@/lib/store";
import { AiQueued, Avatar, DOT, Due, Progress, StateDot, StatusPill, UpdateBadge, btnGhostCls, fmtDate } from "./ui";

// WebGL only exists in the browser, so the 3D scene is never server-rendered.
const Office3D = dynamic(() => import("./Office3D"), {
  ssr: false,
  loading: () => <p className="p-6 text-sm text-slate-500">Memuat kantor 3D…</p>,
});

type Props = { store: Store; viewer: Person; go: (v: View) => void };

export default function OfficeView({ store, viewer }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const person = store.people.find((p) => p.id === selected) ?? null;
  // Everyone's desk is shown (from the directory); tasks and reports only load for people RLS lets you see.
  const canSee = (p: Person) => visiblePeople(viewer, store.people).some((v) => v.id === p.id);

  return (
    <div className="glass flex h-full flex-col overflow-hidden rounded-3xl md:flex-row">
      <div className="relative min-h-[55vh] flex-1">
        <Office3D people={store.people} tasks={store.tasks} selectedId={selected} onSelect={setSelected} />
        <ul className="absolute right-3 top-3 space-y-1 rounded-xl border border-white/70 bg-white/60 p-3 text-xs shadow-lg shadow-blue-900/10 backdrop-blur-xl">
          {(Object.keys(STATE_LABEL) as DeskState[]).map((s) => (
            <li key={s} className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${DOT[s]}`} aria-hidden />
              {STATE_LABEL[s]}
            </li>
          ))}
        </ul>
        <p className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-white/70 bg-white/60 px-2.5 py-1 text-xs text-slate-600 backdrop-blur">
          Drag memutar · scroll zoom · klik kanan + drag geser · klik meja untuk detail
        </p>
      </div>
      <aside className="w-full shrink-0 overflow-y-auto border-t border-white/70 bg-white/45 md:w-80 md:border-l md:border-t-0">
        {person ? (
          <Detail store={store} person={person} full={canSee(person)} onClose={() => setSelected(null)} />
        ) : (
          <p className="p-5 text-sm text-slate-500">Klik meja seseorang untuk melihat tugas dan laporannya.</p>
        )}
      </aside>
    </div>
  );
}

function Detail({ store, person, full, onClose }: { store: Store; person: Person; full: boolean; onClose: () => void }) {
  const mine = store.tasks.filter((t) => t.assignee === person.id);
  const report = store.reports.filter((r) => r.person === person.id).sort((a, b) => b.date.localeCompare(a.date))[0];
  return (
    <div className="space-y-5 p-5">
      <div className="flex items-start gap-3">
        <Avatar person={person} />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{person.name}</h2>
          <p className="text-sm text-slate-500">{person.title}</p>
        </div>
        <button onClick={onClose} className="rounded-md px-2 py-0.5 text-slate-500 hover:bg-slate-100" aria-label="Tutup detail">✕</button>
      </div>

      {!full ? (
        <p className="rounded-xl bg-sky-50/70 p-3 text-sm text-slate-500">Detail tugas dan laporan hanya bisa dilihat oleh yang bersangkutan dan atasannya.</p>
      ) : (
        <>
          <p className="text-sm"><StateDot state={deskState(person.id, store.tasks)} label /></p>
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Tugas</h3>
            {mine.length === 0 && <p className="text-sm text-slate-500">Tidak ada tugas.</p>}
            <ul className="space-y-2">
              {mine.map((t) => (
                <li key={t.id} className="space-y-1.5 rounded-xl border border-white/70 bg-white/60 p-3 text-sm">
                  <div className="font-medium">{t.title}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={t.status} />
                    <Due due={t.due} done={t.status === "Selesai"} />
                  </div>
                  <Progress value={t.progress} />
                  <UpdateBadge task={t} updates={store.updates} />
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Laporan terakhir</h3>
            {report ? (
              <div className="rounded-xl bg-sky-50/70 p-3 text-sm">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs text-slate-500">
                  {fmtDate(report.date)}
                  {report.aiQueued && <AiQueued />}
                </div>
                <ul className="list-disc space-y-0.5 pl-4 text-slate-700">
                  {reportLines(report, store.updates, store.tasks).map((l, i) => <li key={i}>{l}</li>)}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Belum ada laporan.</p>
            )}
          </section>
          <button disabled className={`${btnGhostCls} w-full`} title="Tersedia setelah AI worker dibuat (Phase 3)">
            ✦ Minta rekap AI (segera)
          </button>
        </>
      )}
    </div>
  );
}
