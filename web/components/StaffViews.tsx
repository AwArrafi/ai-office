"use client";

import { useState } from "react";
import type { View } from "@/app/page";
import { type Person, STATUSES, type Task, type TaskStatus, deskState, latestUpdate, today, updatedToday } from "@/lib/mock";
import { type DailyEntry, type Store, normalize } from "@/lib/store";
import {
  AiBadge, Card, Chip, Due, Empty, PageHeader, Progress, Stat, StateDot, StatusPill, Tabs, Timeline, UpdateBadge,
  btnCls, btnGhostCls, fmtDate, inputCls, selectCls,
} from "./ui";
import { TaskLinks } from "./TaskLinks";

type Props = { store: Store; viewer: Person; go: (v: View) => void };

export function StaffHome({ store, viewer, go }: Props) {
  const mine = store.tasks.filter((t) => t.assignee === viewer.id);
  const open = mine.filter((t) => t.status !== "Selesai").sort((a, b) => a.due.localeCompare(b.due));
  const late = open.filter((t) => t.due < today).length;
  const pending = open.filter((t) => !updatedToday(t.id, store.updates)).length;

  return (
    <>
      <PageHeader title={`Halo, ${viewer.name} 👋`} desc={new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })} />

      {pending > 0 && (
        <Card className="mb-5 flex flex-wrap items-center justify-between gap-3 border-amber-200/80 bg-amber-50/80! p-4">
          <div>
            <div className="font-semibold text-amber-900">{pending} tugas belum dilaporkan hari ini</div>
            <div className="text-sm text-amber-800">Tiap tugas aktif perlu catatan progres harian, walau belum selesai.</div>
          </div>
          <button className={btnCls} onClick={() => go("mytasks")}>Lapor sekarang</button>
        </Card>
      )}

      <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Tugas aktif" value={open.length} />
        <Stat label="Terlambat" value={late} tone={late ? "red" : "default"} hint={late ? <Chip tone="red">Segera dikejar</Chip> : <Chip tone="green">Aman</Chip>} />
        <Stat label="Selesai" value={mine.length - open.length} tone="green" />
        <Stat label="Dilaporkan hari ini" value={`${open.length - pending}/${open.length}`} tone={pending ? "amber" : "green"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-semibold text-blue-950">Tenggat terdekat</h2>
            <button className="text-sm font-semibold text-blue-700 hover:underline" onClick={() => go("mytasks")}>Lihat semua →</button>
          </div>
          {open.length === 0 ? (
            <p className="py-4 text-sm text-slate-700">Tidak ada tugas aktif. Mantap! 🎉</p>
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
          <p className="mt-1 text-sm text-slate-700">Status di kantor 3D</p>
          <p className="my-4 text-sm font-medium"><StateDot state={deskState(viewer.id, store.tasks)} label /></p>
          <button className={`${btnCls} mt-auto`} onClick={() => go("office")}>Masuk kantor →</button>
        </Card>
      </div>
    </>
  );
}

// Read-only: progress changes only through the daily report, deadlines only by the kadep/kadiv.
export function MyTasks({ store, viewer }: Props) {
  const [tab, setTab] = useState<"open" | "done">("open");
  const [openId, setOpenId] = useState<number | null>(null);
  const [reporting, setReporting] = useState<number | null>(null);
  const mine = store.tasks.filter((t) => t.assignee === viewer.id);
  const shown = mine.filter((t) => (tab === "done") === (t.status === "Selesai")).sort((a, b) => a.due.localeCompare(b.due));
  const report = (id: number | null) => {
    setReporting(id);
    window.scrollTo({ top: 0 });
  };

  const task = mine.find((t) => t.id === reporting);
  if (task) return <TaskReport store={store} task={task} onDone={() => report(null)} />;

  return (
    <>
      <PageHeader title="Tugas Saya" desc="Tugas boleh lebih dari sehari, tapi progresnya dilaporkan tiap hari kerja. Tenggat diatur Kadep.">
        <Tabs value={tab} onChange={setTab} items={[["open", `Aktif (${mine.filter((t) => t.status !== "Selesai").length})`], ["done", "Selesai"]]} />
      </PageHeader>

      {tab === "open" && (
        <Card className="mb-3 p-5">
          <SideTaskAdder store={store} viewer={viewer} hint="Kerjaan di luar tugas dari pimpinan. Setelah ditambah, langsung isi laporannya." onAdded={report} />
        </Card>
      )}

      {shown.length === 0 ? (
        <Empty>{tab === "open" ? "Tidak ada tugas aktif." : "Belum ada tugas selesai."}</Empty>
      ) : (
        <div className="space-y-3">
          {shown.map((t) => (
            <Card key={t.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-blue-950">{t.title}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
                    {t.side && <Chip tone="gray">Sampingan</Chip>}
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
                  {(t.status !== "Selesai" || updatedToday(t.id, store.updates)) && (
                    <button className={btnCls} onClick={() => report(t.id)}>{updatedToday(t.id, store.updates) ? "Ubah laporan" : "Lapor progres"}</button>
                  )}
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

// Work nobody assigned: the member adds it for themself (no deadline; a leader may set one later).
function SideTaskAdder({ store, viewer, hint, onAdded }: { store: Store; viewer: Person; hint: string; onAdded?: (id: number) => void }) {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const add = async () => {
    if (!title.trim() || busy) return;
    setBusy(true);
    const r = await store.addSideTask(title.trim(), viewer.id);
    setBusy(false);
    setError(r.error ?? "");
    if (r.error) return;
    setTitle("");
    onAdded?.(r.id!);
  };
  return (
    <>
      <label htmlFor="side" className="block text-sm font-medium">
        Tugas sampingan <span className="font-normal text-slate-700">(di luar tugas dari pimpinan)</span>
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="side"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault(); // inside the daily report this would submit the whole report
              add();
            }
          }}
          maxLength={200}
          placeholder="cth: bantu Rina pasang printer"
          className={inputCls}
        />
        <button type="button" className={`${btnGhostCls} shrink-0`} disabled={!title.trim() || busy} onClick={add}>{busy ? "Menambah…" : "+ Tambah"}</button>
      </div>
      {error ? <p role="alert" className="mt-1.5 text-sm text-red-700">{error}</p> : <p className="mt-1.5 text-xs text-slate-700">{hint}</p>}
    </>
  );
}

// Today's report for one task, opened from Tugas Saya. Saving again the same day replaces today's entry.
function TaskReport({ store, task: t, onDone }: { store: Store; task: Task; onDone: () => void }) {
  const last = latestUpdate(t.id, store.updates);
  const [entry, setEntry] = useState<DailyEntry>({
    task: t.id,
    note: last?.date === today ? last.note : "",
    aiAssisted: last?.date === today && last.aiAssisted,
    progress: t.progress,
    status: t.status === "Belum mulai" ? "Dikerjakan" : t.status,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [polishing, setPolishing] = useState(false);
  const set = (patch: Partial<DailyEntry>) => setEntry((e) => normalize({ ...e, ...patch }));
  const polish = async () => {
    setPolishing(true);
    const r = await store.polish(t.id, entry.note.trim());
    setPolishing(false);
    setError(r.error ?? "");
    setSuggestion(r.text ?? "");
  };

  return (
    <>
      <button className="mb-3 text-sm font-semibold text-blue-700 hover:underline" onClick={onDone}>← Tugas Saya</button>
      <PageHeader title="Lapor progres" desc={`${fmtDate(today)} · tulis apa adanya, nanti AI yang merapikan (hasilnya tetap bisa kamu edit).`} />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card className="p-5">
          <div className="mb-4">
            <div className="text-lg font-semibold text-blue-950">{t.title}</div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-700">
              {t.side && <Chip tone="gray">Sampingan</Chip>}
              <Due due={t.due} done={false} />
              <span>Mulai {fmtDate(t.created)}</span>
            </div>
            {t.description && <p className="mt-2 text-sm text-slate-700">{t.description}</p>}
          </div>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!entry.note.trim() || busy) return;
              setBusy(true);
              const err = await store.saveUpdate({ ...entry, note: entry.note.trim() });
              setBusy(false);
              if (err) setError(err);
              else onDone();
            }}
          >
            <label className="block text-sm font-medium" htmlFor="note">
              Apa yang dikerjakan hari ini?
              <textarea
                id="note"
                rows={4}
                required
                autoFocus
                value={entry.note}
                onChange={(e) => set({ note: e.target.value })}
                placeholder="cth: cek 2 AP, satu rusak, sudah ajukan ganti. Kalau belum sempat, tulis alasannya."
                className={`${inputCls} mt-1`}
              />
            </label>
            <div className="-mt-2 flex flex-wrap items-center gap-2">
              <button type="button" className={`${btnGhostCls} px-2.5 py-1 text-xs`} disabled={!entry.note.trim() || polishing} onClick={polish}>
                {polishing ? "AI sedang menulis…" : "✦ Perbaiki kalimat"}
              </button>
              {entry.aiAssisted && <AiBadge label="Kalimat dibantu AI" />}
            </div>
            {suggestion && (
              <div className="space-y-2 rounded-2xl bg-violet-50/80 p-4">
                <AiBadge label="Saran AI" />
                <p className="whitespace-pre-line text-sm text-slate-800">{suggestion}</p>
                <div className="flex gap-2">
                  <button type="button" className={`${btnCls} px-3 py-1.5 text-xs`} onClick={() => { set({ note: suggestion, aiAssisted: true }); setSuggestion(""); }}>
                    Pakai ini
                  </button>
                  <button type="button" className={`${btnGhostCls} px-3 py-1.5 text-xs`} onClick={() => setSuggestion("")}>Abaikan</button>
                </div>
                <p className="text-xs text-slate-700">Cek dulu: AI bisa salah tangkap. Setelah dipakai, kamu masih bisa mengeditnya.</p>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-[180px_1fr] sm:items-end">
              <label className="text-sm font-medium">
                Status
                <select value={entry.status} onChange={(e) => set({ status: e.target.value as TaskStatus })} className={`${selectCls} mt-1`}>
                  {STATUSES.filter((s) => s !== "Belum mulai").map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">
                Progres
                <div className="mt-1 flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={entry.progress}
                    onChange={(e) => set({ progress: Number(e.target.value), status: entry.status === "Selesai" ? "Dikerjakan" : entry.status })}
                    className="flex-1 accent-blue-600"
                    aria-label={`Progres ${t.title}`}
                  />
                  <span className="w-12 text-right tabular-nums text-slate-800">{entry.progress}%</span>
                </div>
              </label>
            </div>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <div className="flex gap-2">
              <button className={btnCls} disabled={!entry.note.trim() || busy}>{busy ? "Menyimpan…" : "Simpan laporan"}</button>
              <button type="button" className={btnGhostCls} onClick={onDone}>Batal</button>
            </div>
          </form>
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-blue-950">Lampiran</h2>
            <TaskLinks store={store} task={t.id} me={t.assignee} />
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-blue-950">Riwayat tugas ini</h2>
            <Timeline taskId={t.id} updates={store.updates} />
          </Card>
        </div>
      </div>
    </>
  );
}
