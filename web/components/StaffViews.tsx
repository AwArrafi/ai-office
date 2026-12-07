"use client";

import { useState } from "react";
import type { View } from "@/app/page";
import { type Person, STATUSES, type TaskStatus, deskState, latestUpdate, reportLines, today } from "@/lib/mock";
import { type DailyEntry, type Store, normalize } from "@/lib/store";
import {
  AiQueued, Card, Chip, Due, Empty, PageHeader, Progress, Stat, StateDot, StatusPill, Tabs, Timeline, UpdateBadge,
  btnCls, btnGhostCls, fmtDate, inputCls, selectCls,
} from "./ui";

type Props = { store: Store; viewer: Person; go: (v: View) => void };

export function StaffHome({ store, viewer, go }: Props) {
  const mine = store.tasks.filter((t) => t.assignee === viewer.id);
  const open = mine.filter((t) => t.status !== "Selesai").sort((a, b) => a.due.localeCompare(b.due));
  const late = open.filter((t) => t.due < today).length;
  const reported = store.reports.some((r) => r.person === viewer.id && r.date === today);

  return (
    <>
      <PageHeader title={`Halo, ${viewer.name} 👋`} desc={new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })} />

      {!reported && open.length > 0 && (
        <Card className="mb-5 flex flex-wrap items-center justify-between gap-3 border-amber-200/80 bg-amber-50/80! p-4">
          <div>
            <div className="font-semibold text-amber-900">Laporan hari ini belum diisi</div>
            <div className="text-sm text-amber-800">Tiap tugas aktif perlu catatan progres harian, walau belum selesai.</div>
          </div>
          <button className={btnCls} onClick={() => go("report")}>Isi laporan</button>
        </Card>
      )}

      <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Tugas aktif" value={open.length} />
        <Stat label="Terlambat" value={late} tone={late ? "red" : "default"} hint={late ? <Chip tone="red">Segera dikejar</Chip> : <Chip tone="green">Aman</Chip>} />
        <Stat label="Selesai" value={mine.length - open.length} tone="green" />
        <Stat label="Laporan hari ini" value={reported ? "Sudah" : "Belum"} tone={reported ? "green" : "amber"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-semibold text-blue-950">Tenggat terdekat</h2>
            <button className="text-sm font-semibold text-blue-700 hover:underline" onClick={() => go("mytasks")}>Lihat semua →</button>
          </div>
          {open.length === 0 ? (
            <p className="py-4 text-sm text-slate-600">Tidak ada tugas aktif. Mantap! 🎉</p>
          ) : (
            <ul className="divide-y divide-slate-900/5">
              {open.slice(0, 4).map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">{t.title}</div>
                    <Due due={t.due} done={false} />
                  </div>
                  <StatusPill status={t.status} />
                  <div className="w-full sm:w-36"><Progress value={t.progress} /></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="flex flex-col p-5">
          <h2 className="font-semibold text-blue-950">Meja kamu</h2>
          <p className="mt-1 text-sm text-slate-600">Status di kantor 3D</p>
          <p className="my-4 text-sm font-medium"><StateDot state={deskState(viewer.id, store.tasks)} label /></p>
          <button className={`${btnCls} mt-auto`} onClick={() => go("office")}>Masuk kantor →</button>
        </Card>
      </div>
    </>
  );
}

// Read-only: progress changes only through the daily report, deadlines only by the kadep/kadiv.
export function MyTasks({ store, viewer, go }: Props) {
  const [tab, setTab] = useState<"open" | "done">("open");
  const [openId, setOpenId] = useState<number | null>(null);
  const mine = store.tasks.filter((t) => t.assignee === viewer.id);
  const shown = mine.filter((t) => (tab === "done") === (t.status === "Selesai")).sort((a, b) => a.due.localeCompare(b.due));

  return (
    <>
      <PageHeader title="Tugas Saya" desc="Tugas boleh lebih dari sehari, tapi progresnya dilaporkan tiap hari kerja. Tenggat diatur Kadep.">
        <Tabs value={tab} onChange={setTab} items={[["open", `Aktif (${mine.filter((t) => t.status !== "Selesai").length})`], ["done", "Selesai"]]} />
      </PageHeader>

      {shown.length === 0 ? (
        <Empty>{tab === "open" ? "Tidak ada tugas aktif." : "Belum ada tugas selesai."}</Empty>
      ) : (
        <div className="space-y-3">
          {shown.map((t) => (
            <Card key={t.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-blue-950">{t.title}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <Due due={t.due} done={t.status === "Selesai"} />
                    <span>Mulai {fmtDate(t.created)}</span>
                  </div>
                  {t.description && <p className="mt-2 text-sm text-slate-700">{t.description}</p>}
                </div>
                <StatusPill status={t.status} />
              </div>
              <div className="mt-3 max-w-md"><Progress value={t.progress} /></div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <UpdateBadge task={t} updates={store.updates} />
                <div className="flex gap-2">
                  <button className={btnGhostCls} aria-expanded={openId === t.id} onClick={() => setOpenId(openId === t.id ? null : t.id)}>
                    {openId === t.id ? "Tutup riwayat" : "Riwayat"}
                  </button>
                  {t.status !== "Selesai" && <button className={btnCls} onClick={() => go("report")}>Lapor progres</button>}
                </div>
              </div>
              {openId === t.id && <div className="mt-4 border-t border-slate-900/5 pt-4"><Timeline taskId={t.id} updates={store.updates} /></div>}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

export function DailyReport({ store, viewer }: Props) {
  // Tasks still open, plus any finished today so today's report can still be edited.
  const tasks = store.tasks.filter(
    (t) => t.assignee === viewer.id && (t.status !== "Selesai" || store.updates.some((u) => u.task === t.id && u.date === today)),
  );
  const todays = store.reports.find((r) => r.person === viewer.id && r.date === today);
  const [entries, setEntries] = useState<DailyEntry[]>(() =>
    tasks.map((t) => {
      const last = latestUpdate(t.id, store.updates);
      const isToday = last?.date === today;
      return { task: t.id, note: isToday ? last.note : "", progress: t.progress, status: t.status === "Belum mulai" ? "Dikerjakan" : t.status };
    }),
  );
  const [note, setNote] = useState(todays?.note ?? "");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (task: number, patch: Partial<DailyEntry>) => {
    setEntries((xs) => xs.map((e) => (e.task === task ? normalize({ ...e, ...patch }) : e)));
    setSaved(false);
  };
  const missing = entries.filter((e) => !e.note.trim()).length;
  const history = store.reports.filter((r) => r.person === viewer.id).sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <PageHeader title="Laporan Harian" desc={`${fmtDate(today)} · satu catatan per tugas. Tulis apa adanya, AI yang merapikan (hasilnya tetap bisa kamu edit).`} />

      {tasks.length === 0 ? (
        <Empty>Tidak ada tugas aktif, jadi tidak ada yang perlu dilaporkan hari ini.</Empty>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (missing || busy) return;
            setBusy(true);
            const err = await store.saveDaily(entries.map((x) => ({ ...x, note: x.note.trim() })), note.trim());
            setBusy(false);
            setError(err ?? "");
            setSaved(!err);
          }}
          className="mb-8 space-y-3"
        >
          {entries.map((e) => {
            const t = store.tasks.find((x) => x.id === e.task)!;
            return (
              <Card key={e.task} className="p-5">
                <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-blue-950">{t.title}</div>
                    <Due due={t.due} done={false} />
                  </div>
                  <UpdateBadge task={t} updates={store.updates} />
                </div>
                <label className="block text-sm font-medium" htmlFor={`note-${e.task}`}>Apa yang dikerjakan hari ini?</label>
                <textarea
                  id={`note-${e.task}`}
                  rows={2}
                  required
                  value={e.note}
                  onChange={(ev) => set(e.task, { note: ev.target.value })}
                  placeholder="cth: cek 2 AP, satu rusak, sudah ajukan ganti. Kalau belum sempat, tulis alasannya."
                  className={`${inputCls} mt-1`}
                />
                <div className="mt-3 grid gap-3 sm:grid-cols-[180px_1fr] sm:items-end">
                  <label className="text-xs font-medium text-slate-600">
                    Status
                    <select value={e.status} onChange={(ev) => set(e.task, { status: ev.target.value as TaskStatus })} className={`${selectCls} mt-1`}>
                      {STATUSES.filter((s) => s !== "Belum mulai").map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-slate-600">
                    Progres
                    <div className="mt-1 flex items-center gap-3">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={e.progress}
                        onChange={(ev) => set(e.task, { progress: Number(ev.target.value), status: e.status === "Selesai" ? "Dikerjakan" : e.status })}
                        className="flex-1 accent-blue-600"
                        aria-label={`Progres ${t.title}`}
                      />
                      <span className="w-10 text-right text-sm tabular-nums text-slate-700">{e.progress}%</span>
                    </div>
                  </label>
                </div>
              </Card>
            );
          })}

          <Card className="p-5">
            <label htmlFor="general" className="block text-sm font-medium">Catatan lain <span className="font-normal text-slate-500">(opsional)</span></label>
            <textarea
              id="general"
              rows={2}
              value={note}
              onChange={(ev) => {
                setNote(ev.target.value);
                setSaved(false);
              }}
              placeholder="cth: rapat koordinasi jam 10, bantu Rina pasang printer"
              className={`${inputCls} mt-1`}
            />
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button className={btnCls} disabled={missing > 0 || busy}>{busy ? "Menyimpan…" : todays ? "Perbarui laporan" : "Kirim laporan"}</button>
              {missing > 0 && <span className="text-sm text-amber-800">{missing} tugas belum diisi catatannya</span>}
              {saved && <span className="text-sm font-medium text-emerald-700">Tersimpan ✓</span>}
              {error && <span role="alert" className="text-sm font-medium text-red-700">{error}</span>}
            </div>
            <p className="mt-2 text-xs text-slate-600">Fitur rapikan AI menyusul (Phase 3). Laporanmu sudah tersimpan dan bisa dibaca atasan.</p>
          </Card>
        </form>
      )}

      <h2 className="mb-3 font-semibold text-blue-950">Riwayat</h2>
      {history.length === 0 ? (
        <Empty>Belum ada laporan.</Empty>
      ) : (
        <div className="space-y-3">
          {history.map((r) => (
            <Card key={r.id} className="p-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{r.date === today ? "Hari ini" : fmtDate(r.date)}</span>
                {r.aiQueued && <AiQueued />}
              </div>
              <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-700">
                {reportLines(r, store.updates, store.tasks).map((l, i) => <li key={i}>{l}</li>)}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
