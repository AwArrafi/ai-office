"use client";

import { useState } from "react";
import type { View } from "@/app/page";
import { type Person, STATUSES, type Task, type TaskStatus, dayOff, deskState, inDays, today, updatedToday } from "@/lib/mock";
import { type DailyEntry, type Store, normalize } from "@/lib/store";
import {
  Card, Chip, Due, Empty, PageHeader, Progress, Stat, StateDot, StatusPill, Tabs, UpdateBadge,
  btnCls, btnGhostCls, fmtDate, inputCls, selectCls,
} from "./ui";
import { isDirection, TaskLinks } from "./TaskLinks";
import { CheckpointChip, Checkpoints, ReasonInput, TaskJustification } from "./Checkpoints";
import { KindSelect, ofKind, PeriodFilter, PeriodHead, usePeriods } from "./Periods";
import { TaskCalendar } from "./TaskCalendar";
import { RoomBoard } from "./Rooms";
import { awaitsReply } from "./Comments";
import { Timeline } from "./Timeline";
import { AbsenceCard, HolidayCalendar } from "./DaysOff";

type Props = { store: Store; viewer: Person; go: (v: View) => void };

export function StaffHome({ store, viewer, go }: Props) {
  const mine = store.tasks.filter((t) => t.assignee === viewer.id);
  const open = mine.filter((t) => t.status !== "Selesai").sort((a, b) => a.due.localeCompare(b.due));
  const late = open.filter((t) => t.due < today).length;
  const soon = open.filter((t) => t.due >= today && t.due <= inDays(2)).length;
  const free = dayOff(viewer.id, today, store.off);

  return (
    <>
      <PageHeader title={`Halo, ${viewer.name} 👋`} desc={new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })} />

      {free && free !== "Akhir pekan" && (
        <Card className="mb-5 p-4">
          <div className="font-semibold text-blue-950">Hari ini: {free}</div>
        </Card>
      )}
      {late + soon > 0 && (
        <Card className="mb-5 flex flex-wrap items-center justify-between gap-3 border-amber-200/80 bg-amber-50/80! p-4">
          <div>
            <div className="font-semibold text-amber-900">
              {[late && `${late} tugas lewat tenggat`, soon && `${soon} tugas tenggatnya ≤2 hari`].filter(Boolean).join(" · ")}
            </div>
            <div className="text-sm text-amber-800">Yang penting tenggat terkejar. Update progres kapan saja supaya atasan bisa melihat riwayatnya.</div>
          </div>
          <button className={btnCls} onClick={() => go("mytasks")}>Lihat tugas</button>
        </Card>
      )}

      <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Tugas aktif" value={open.length} />
        <Stat label="Terlambat" value={late} tone={late ? "red" : "default"} hint={late ? <Chip tone="red">Segera dikejar</Chip> : <Chip tone="green">Aman</Chip>} />
        <Stat label="Selesai" value={mine.length - open.length} tone="green" />
        <Stat label="Tenggat ≤2 hari" value={soon} tone={soon ? "amber" : "default"} />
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
          <p className="mt-1 text-sm text-slate-700">Status di kantor</p>
          <p className="my-4 text-sm font-medium"><StateDot state={deskState(viewer.id, store.tasks)} label /></p>
          <button className={`${btnCls} mt-auto`} onClick={() => go("office")}>Masuk kantor →</button>
        </Card>
      </div>
      {viewer.department_id !== null && (
        <Card className="mt-4 p-5">
          <h2 className="mb-2 font-semibold text-blue-950">RKA departemen</h2>
          <RoomBoard store={store} viewer={viewer} room={viewer.department_id} />
        </Card>
      )}
    </>
  );
}

// Own leave requests (approved by the kadep/kadiv) and the office holiday list.
export function MyLeave({ store, viewer }: Props) {
  return (
    <>
      <PageHeader title="Izin & Libur" desc="Ajukan izin, sakit, cuti, atau dinas luar. Kadep/Kadiv yang menyetujui." />
      <div className="grid gap-4 lg:grid-cols-2">
        <AbsenceCard store={store} viewer={viewer} people={[viewer]} />
        <HolidayCalendar store={store} editable={false} />
      </div>
    </>
  );
}

// Read-only: progress changes only through the daily report, deadlines only by the kadep/kadiv.
export function MyTasks({ store, viewer }: Props) {
  const [tab, setTab] = useState<"open" | "done">("open");
  const [openId, setOpenId] = useState<number | null>(null);
  const [reporting, setReporting] = useState<number | null>(null);
  const [layout, setLayout] = useState<"list" | "calendar">("list");
  const mine = store.tasks.filter((t) => t.assignee === viewer.id);
  const shown = mine.filter((t) => (tab === "done") === (t.status === "Selesai"));
  const { by, periods, total, toggle, filter } = usePeriods(shown, mine, tab === "open");
  const report = (id: number | null) => {
    setReporting(id);
    window.scrollTo({ top: 0 });
  };

  const task = mine.find((t) => t.id === reporting);
  if (task) return <TaskReport store={store} task={task} onDone={() => report(null)} />;

  return (
    <>
      <PageHeader title="Tugas Saya" desc={`Yang penting tenggat terkejar. Update progres kapan saja: jadi riwayat pengerjaan yang bisa dilihat atasan. Tenggat diatur ${viewer.role === "kadep" ? "Kadiv" : "Kadep"}.`}>
        <Tabs value={tab} onChange={setTab} items={[["open", `Aktif (${mine.filter((t) => t.status !== "Selesai").length})`], ["done", "Selesai"]]} />
      </PageHeader>

      {tab === "open" && (
        <Card className="mb-3 p-5">
          <SideTaskAdder store={store} viewer={viewer} hint="Kerjaan di luar tugas dari pimpinan. Setelah ditambah, langsung isi progresnya." onAdded={report} />
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2 [&>select]:w-full sm:[&>select]:w-44">
        <Tabs value={layout} onChange={setLayout} items={[["list", "Daftar"], ["calendar", "Kalender"]]} />
        {layout === "list" && <PeriodFilter {...filter} />}
      </div>

      {layout === "calendar" ? (
        <TaskCalendar
          store={store}
          tasks={shown.filter((t) => ofKind(t, filter.kind))}
          filters={<KindSelect kind={filter.kind} setKind={filter.setKind} />}
          detail={(t) => (
            <div className="space-y-4">
              {t.description && <p className="text-sm text-slate-700">{t.description}</p>}
              <div className="max-w-md"><Progress value={t.progress} /></div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <UpdateBadge task={t} updates={store.activity} off={store.off} />
                <button className={btnCls} onClick={() => report(t.id)}>{t.status === "Selesai" || updatedToday(t.id, store.activity) ? "+ Update baru" : "Update progres"}</button>
              </div>
              <div className="border-t border-slate-900/5 pt-4"><Timeline store={store} task={t.id} me={t.assignee} /></div>
            </div>
          )}
        />
      ) : periods.length === 0 ? (
        <Empty>
          {tab === "open" ? "Tidak ada tugas aktif" : "Belum ada tugas selesai"}{shown.length > 0 && " di periode ini"}.
          {total > 0 && <> Ada {total} di tab {tab === "open" ? "Selesai" : "Aktif"}.</>}
        </Empty>
      ) : (
        <div className="space-y-3">
          {periods.map((g) => (
            <section key={g.start} className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-sky-200/70"><PeriodHead period={g} by={by} onToggle={() => toggle(g)} /></div>
          {g.open && g.tasks.map((t) => (
            <Card key={t.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-blue-950">{t.title}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
                    {t.side && <Chip tone="gray">Sampingan</Chip>}
                    <Due due={t.due} done={t.status === "Selesai"} />
                    <span>Mulai {fmtDate(t.created)}</span>
                    <CheckpointChip store={store} task={t.id} />
                    {store.links.some((l) => l.task_id === t.id && isDirection(store, l)) && <Chip>📌 Ada arahan pimpinan</Chip>}
                    {awaitsReply(store, t.id, t.assignee) && <Chip tone="amber">💬 Ada komentar, buka Riwayat</Chip>}
                  </div>
                  {t.description && <p className="mt-2 text-sm text-slate-700">{t.description}</p>}
                </div>
                <StatusPill status={t.status} />
              </div>
              <div className="mt-3 max-w-md"><Progress value={t.progress} /></div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <UpdateBadge task={t} updates={store.activity} off={store.off} />
                <div className="flex gap-2">
                  <button className={btnGhostCls} aria-expanded={openId === t.id} onClick={() => setOpenId(openId === t.id ? null : t.id)}>
                    {openId === t.id ? "Tutup riwayat" : "Riwayat"}
                  </button>
                  <button className={btnCls} onClick={() => report(t.id)}>{t.status === "Selesai" || updatedToday(t.id, store.activity) ? "+ Update baru" : "Update progres"}</button>
                </div>
              </div>
              {openId === t.id && <div className="mt-4 border-t border-slate-900/5 pt-4"><Timeline store={store} task={t.id} me={t.assignee} onAdd={() => report(t.id)} /></div>}
            </Card>
          ))}
            </section>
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

// A new progress update for one task, opened from Tugas Saya. Each save adds an entry to the history.
function TaskReport({ store, task: t, onDone }: { store: Store; task: Task; onDone: () => void }) {
  const [entry, setEntry] = useState<DailyEntry>({
    task: t.id,
    note: "",
    progress: t.progress,
    status: t.status === "Belum mulai" ? "Dikerjakan" : t.status,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch: Partial<DailyEntry>) => setEntry((e) => normalize({ ...e, ...patch }));
  // With checkpoints, progress and "Selesai" come from the ticks (the database recalculates them).
  const ticked = store.checkpoints.some((c) => c.task_id === t.id);
  const allTicked = ticked && t.status === "Selesai";
  const sent: DailyEntry = ticked ? { ...entry, progress: t.progress, status: allTicked ? "Selesai" : entry.status === "Selesai" ? "Dikerjakan" : entry.status } : entry;
  const [saved, setSaved] = useState(false);
  const [reason, setReason] = useState("");
  // A task that is already done was judged when it was finished.
  const needReason = t.status !== "Selesai" && sent.status === "Selesai" && today > t.due && !store.justifications.some((j) => j.task_id === t.id && j.checkpoint_id === null);

  return (
    <>
      <button className="mb-3 text-sm font-semibold text-blue-700 hover:underline" onClick={onDone}>← Tugas Saya</button>
      <PageHeader title="Update progres" desc={`${fmtDate(today)} · tulis singkat apa yang dikerjakan. Tiap simpan masuk riwayat sebagai update baru dan tidak bisa diubah. Centang checkpoint dan lampiran langsung tersimpan tanpa menekan “Simpan update”.`} />
      <div className={`grid items-start gap-4 ${ticked || t.side ? "lg:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
        <div className="min-w-0 space-y-4">
        <Card className="p-5">
          <div className="mb-4">
            <div className="text-lg font-semibold text-blue-950">{t.title}</div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-700">
              {t.side && <Chip tone="gray">Sampingan</Chip>}
              <Due due={t.due} done={t.status === "Selesai"} />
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
              const err = (needReason ? await store.justify(t.id, null, reason.trim()) : null) ?? (await store.saveUpdate({ ...sent, note: entry.note.trim() }));
              setBusy(false);
              setError(err ?? "");
              if (err) return;
              setSaved(true);
              set({ note: "" });
            }}
          >
            <label className="block text-sm font-medium" htmlFor="note">
              Apa yang dikerjakan?
              <textarea
                id="note"
                rows={4}
                required
                autoFocus
                value={entry.note}
                onChange={(e) => { setSaved(false); set({ note: e.target.value }); }}
                placeholder="cth: cek 2 AP, satu rusak, sudah ajukan ganti. Kalau belum sempat, tulis alasannya."
                className={`${inputCls} mt-1`}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-[180px_1fr] sm:items-end">
              {allTicked ? <div><StatusPill status="Selesai" /></div> : <label className="text-sm font-medium">
                Status
                <select value={sent.status} onChange={(e) => set({ status: e.target.value as TaskStatus })} className={`${selectCls} mt-1`}>
                  {STATUSES.filter((s) => s !== "Belum mulai" && !(ticked && s === "Selesai")).map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>}
              {ticked ? (
                <p className="text-sm text-slate-700">Progres {t.progress}%, dihitung dari checkpoint. Centang di samping saat checkpoint-nya beres.</p>
              ) : (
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
              )}
            </div>
            {needReason && <ReasonInput value={reason} onChange={setReason} what="tugas ini" />}
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            {saved && <p role="status" className="text-sm font-medium text-green-800">✓ Update tersimpan dan masuk riwayat. Bisa langsung tulis update berikutnya.</p>}
            <div className="flex gap-2">
              <button className={btnCls} disabled={!entry.note.trim() || busy || (needReason && reason.trim().length < 5)}>{busy ? "Menyimpan…" : "Simpan update"}</button>
              <button type="button" className={btnGhostCls} onClick={onDone}>{saved ? "Kembali" : "Batal"}</button>
            </div>
          </form>
        </Card>
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-blue-950">Riwayat tugas ini</h2>
            <div className="mb-3"><TaskJustification store={store} task={t.id} /></div>
            <Timeline store={store} task={t.id} me={t.assignee} onAdd={() => document.getElementById("note")?.focus()} horizontal />
          </Card>
          <Card className="p-5">
            <h2 className="mb-1 text-sm font-semibold text-blue-950">Lampiran</h2>
            <p className="mb-3 text-xs text-slate-700">Arahan dari pimpinan dan bukti kerjamu (link Drive atau file). File dicek dulu di layar sebelum diunggah, dan atasan bisa membukanya tanpa mengunduh. Semua file tetap tersimpan (tidak tertimpa saat update berikutnya), terbaru di atas.</p>
            <TaskLinks store={store} task={t.id} me={t.assignee} />
          </Card>
        </div>
        {(ticked || t.side) && (
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-blue-950">Checkpoint</h2>
            <Checkpoints store={store} task={t.id} canPlan={t.side} canTick />
          </Card>
        )}
      </div>
    </>
  );
}
