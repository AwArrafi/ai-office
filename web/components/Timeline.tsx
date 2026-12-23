"use client";

import { useEffect, useRef, useState } from "react";
import { jakartaDate } from "@/lib/kpi";
import { today } from "@/lib/mock";
import type { Store } from "@/lib/store";
import { type Entry, history, progressAt } from "@/lib/worklog";
import { Comments } from "./Comments";
import { isDirection, LinkCards } from "./TaskLinks";
import { AiBadge, btnCls, btnGhostCls, fmtDate, LongText, StatusPill } from "./ui";

const clock = (ts: string) => new Date(ts).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
// "Hari ini · 14.11 · 23 Des 2026". An entry added for another day (sample data) has no real time to show.
const when = (e: Entry) =>
  [
    e.day === today ? "Hari ini" : new Date(`${e.day}T00:00:00`).toLocaleDateString("id-ID", { weekday: "long" }),
    ...(jakartaDate(e.at) === e.day ? [clock(e.at)] : []),
    fmtDate(e.day),
  ].join(" · ");

// Everything that happened on a task, newest first; a click opens that entry. onAdd: starts a new update (assignee only).
// horizontal: oldest on the left, so progress grows to the right; opens scrolled to the newest.
export function Timeline({ store, task, me, onAdd, horizontal = false }: { store: Store; task: number; me: string; onAdd?: () => void; horizontal?: boolean }) {
  const [opened, setOpened] = useState<string | null>(null);
  const checkpoints = store.checkpoints.filter((c) => c.task_id === task);
  const list = useRef<HTMLOListElement>(null);
  const entries = history(store.updates.filter((u) => u.task === task), store.links.filter((l) => l.task_id === task && !isDirection(store, l)), checkpoints);
  const progress = (e: Entry) => (jakartaDate(e.at) === e.day ? progressAt(e.at, checkpoints) : undefined) ?? e.u?.progress;
  const head = (e: Entry) => (
    <>
      {e.u ? <StatusPill status={e.u.status} /> : e.ticks.length > 0 && progress(e) === 100 && <StatusPill status="Selesai" />}
      {progress(e) !== undefined && <span className="tabular-nums">{progress(e)}%</span>}
      {e.u?.aiAssisted && <AiBadge label="Kalimat dibantu AI" />}
    </>
  );
  if (horizontal) entries.reverse();
  useEffect(() => {
    if (horizontal && list.current) list.current.scrollLeft = list.current.scrollWidth;
  }, [horizontal, entries.length]);
  const open = entries.find((e) => e.key === opened);
  return (
    <>
      {onAdd && <button type="button" className={`${btnGhostCls} mb-3 text-xs`} onClick={onAdd}>+ Update baru</button>}
      {entries.length === 0 && <p className="text-sm text-slate-700">Belum ada update untuk tugas ini.</p>}
      <ol ref={list} className={!entries.length ? "hidden" : horizontal ? "flex overflow-x-auto px-2 pb-2 pt-2" : "relative space-y-3 border-l-2 border-sky-200 pl-4"}>
        {entries.map((e) => (
          <li key={e.key} className={horizontal ? "relative w-64 shrink-0 border-t-2 border-sky-200 pr-6 pt-4" : "relative"}>
            <span className={`absolute ${horizontal ? "-top-[7px] left-0" : "-left-[23px] top-1"} h-3 w-3 rounded-full border-2 border-white shadow ${e.u ? "bg-sky-500" : "bg-slate-400"}`} aria-hidden />
            {/* The button's after: covers the whole block, so a click anywhere on the entry opens it. */}
            <div className="relative -mx-2 -mt-1 rounded-lg px-2 py-1 transition hover:bg-sky-100/70">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                <button type="button" aria-haspopup="dialog" onClick={() => setOpened(e.key)} className="text-left font-semibold text-blue-950 after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-blue-600">{when(e)}</button>
                {head(e)}
              </div>
              {e.u && <div className="mt-0.5 text-sm text-slate-700 [&_button]:relative [&_button]:z-10"><LongText text={e.u.note} /></div>}
              {!e.u && e.files.map((f) => <div key={f.id} className="mt-0.5 text-sm text-slate-700 wrap-anywhere">📎 {f.file_path ? "Unggah file" : "Tambah link"}: {f.title}</div>)}
              {!e.u && e.ticks.map((c) => <div key={c.id} className="mt-0.5 text-sm text-slate-700 wrap-anywhere">✓ Checkpoint selesai: {c.title}</div>)}
              <div className="mt-1 text-xs text-slate-700">
                {e.u && e.files.length > 0 && `📎 ${e.files.length} lampiran · `}
                {e.u && e.ticks.length > 0 && `✓ ${e.ticks.length} checkpoint · `}
                <span className="font-semibold text-blue-700">Lihat isi update</span>
              </div>
            </div>
            {e.u && <Comments store={store} update={e.u.id} me={me} />}
          </li>
        ))}
      </ol>
      {open && (
        <UpdateDialog key={open.key} title={when(open)} onClose={() => setOpened(null)} onAdd={onAdd}>
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">{head(open)}</div>
          {open.u && <p className="whitespace-pre-wrap text-sm text-slate-900 wrap-anywhere">{open.u.note}</p>}
          {(open.u || open.files.length > 0) && (
            <section>
              <h3 className="mb-2 text-sm font-semibold text-blue-950">Lampiran ({open.files.length})</h3>
              {open.files.length ? <LinkCards store={store} links={open.files} /> : <p className="text-sm text-slate-700">Tidak ada lampiran di update ini.</p>}
            </section>
          )}
          {open.ticks.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold text-blue-950">Checkpoint dicentang ({open.ticks.length})</h3>
              <ul className="space-y-1 text-sm text-slate-800">
                {open.ticks.map((c) => <li key={c.id} className="wrap-anywhere">✓ {c.title} <span className="text-xs text-slate-600">({clock(c.done_at!)})</span></li>)}
              </ul>
            </section>
          )}
          {open.u && (
            <section>
              <h3 className="text-sm font-semibold text-blue-950">Komentar</h3>
              <Comments store={store} update={open.u.id} me={me} />
            </section>
          )}
        </UpdateDialog>
      )}
    </>
  );
}

function UpdateDialog({ title, onClose, onAdd, children }: { title: string; onClose: () => void; onAdd?: () => void; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    // React also passes on the close of the file preview inside, which must not close this one.
    <dialog ref={dialog} onClose={(e) => e.target === e.currentTarget && onClose()} aria-label={`Update ${title}`} className="m-auto max-h-[90vh] w-[min(760px,95vw)] flex-col overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 open:flex">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
        <h2 className="font-semibold text-blue-950">{title}</h2>
        <div className="flex shrink-0 gap-2">
          {onAdd && <button type="button" className={`${btnCls} px-3 py-1.5 text-xs`} onClick={() => { dialog.current?.close(); onAdd(); }}>+ Update baru</button>}
          <button type="button" className={`${btnGhostCls} text-xs`} onClick={() => dialog.current?.close()}>✕ Tutup</button>
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-auto p-5">{children}</div>
    </dialog>
  );
}
