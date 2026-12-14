"use client";

import { useState } from "react";
import { type Person, today } from "@/lib/mock";
import type { Store } from "@/lib/store";
import { btnCls, btnGhostCls, Card, Chip, Empty, fmtDate, inputCls, Progress, selectCls } from "./ui";

// Mirrors the database rule: kadiv any target, kadep their department's.
const canManage = (viewer: Person, department: number | null) =>
  viewer.role === "kadiv" || (viewer.role === "kadep" && department !== null && department === viewer.department_id);

// Checklist of a task. canPlan: may add/remove (leader, or the member on their own side task); canTick: may tick.
export function Checkpoints({ store, task, canPlan, canTick }: { store: Store; task: number; canPlan: boolean; canTick: boolean }) {
  const list = store.checkpoints.filter((c) => c.task_id === task);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState(today);
  const [error, setError] = useState("");
  const add = async () => {
    if (!title.trim()) return;
    const err = await store.addCheckpoint(task, title.trim(), due);
    setError(err ?? "");
    if (!err) setTitle("");
  };

  return (
    <div className="space-y-3 text-sm">
      {list.length === 0 ? (
        <p className="rounded-xl bg-sky-50/80 p-3 text-xs leading-relaxed text-slate-700">
          <b className="font-semibold text-blue-950">Checkpoint = langkah kecil bertanggal</b> di dalam tugas, misalnya “Gedung A selesai (15 Jan)”.
          Kalau ada, progres tugas dihitung otomatis dari yang dicentang (2 dari 4 = 50%), semua dicentang = Selesai,
          dan atasan langsung tahu checkpoint mana yang terlambat. Opsional; tanpa checkpoint, progres diisi manual.
        </p>
      ) : (
        <>
        <div className="flex items-center gap-3">
          <div className="flex-1"><Progress value={Math.round((list.filter((c) => c.done_at).length / list.length) * 100)} /></div>
          <span className="shrink-0 text-xs text-slate-700">{list.filter((c) => c.done_at).length} dari {list.length} checkpoint</span>
        </div>
        <ul className="space-y-1.5">
          {list.map((c) => {
            const late = !c.done_at && c.due < today;
            return (
              <li key={c.id} className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-blue-600"
                  checked={!!c.done_at}
                  disabled={!canTick}
                  onChange={async (e) => setError((await store.tickCheckpoint(c.id, e.target.checked)) ?? "")}
                  aria-label={`Centang ${c.title}`}
                />
                <div className="min-w-0 flex-1">
                  <div className={c.done_at ? "text-slate-500 line-through" : "font-medium text-slate-900"}>{c.title}</div>
                  <div className={`text-xs ${late ? "font-medium text-red-700" : "text-slate-600"}`}>
                    {fmtDate(c.due)}
                    {late && " · terlewat"}
                    {c.done_at && ` · selesai ${fmtDate(c.done_at.slice(0, 10))}`}
                  </div>
                </div>
                {canPlan && (
                  <button type="button" className="shrink-0 text-xs text-slate-600 hover:text-red-700" aria-label={`Hapus checkpoint ${c.title}`} onClick={async () => setError((await store.removeCheckpoint(c.id)) ?? "")}>
                    Hapus
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        </>
      )}
      {canPlan && (
        <div className="space-y-2 rounded-xl border border-dashed border-slate-300 p-3">
          <label className="block text-xs font-medium text-slate-700">
            Checkpoint baru
            <input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} placeholder="cth: Cek battery health semua unit" className={`${inputCls} mt-1`} />
          </label>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block min-w-36 flex-1 text-xs font-medium text-slate-700">
              Target selesai
              <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${inputCls} mt-1`} />
            </label>
            <button type="button" className={`${btnGhostCls} shrink-0 px-4 text-xs`} disabled={!title.trim()} onClick={add}>+ Tambah checkpoint</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

// "2/3 checkpoint", red when one is past its date and still open.
export function CheckpointChip({ store, task }: { store: Store; task: number }) {
  const list = store.checkpoints.filter((c) => c.task_id === task);
  if (!list.length) return null;
  const late = list.some((c) => !c.done_at && c.due < today);
  return <span className="ml-2"><Chip tone={late ? "red" : "gray"}>{list.filter((c) => c.done_at).length}/{list.length} checkpoint{late ? " · terlewat" : ""}</Chip></span>;
}

// Optional target of a task; saving happens on change (leaders only).
export function TargetSelect({ store, value, onChange, id }: { store: Store; value: number | null; onChange: (v: number | null) => void; id?: string }) {
  return (
    <select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={selectCls} aria-label="Target">
      <option value="">Tanpa target</option>
      {store.targets.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
    </select>
  );
}

const year = today.slice(0, 4);
const monthEnd = (d: string) => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0).toLocaleDateString("en-CA");

export function TargetsPanel({ store, viewer }: { store: Store; viewer: Person }) {
  const [showForm, setShowForm] = useState(false);
  const deptName = (id: number | null) => (id === null ? "Seluruh divisi" : store.departments.find((d) => d.id === id)?.name ?? "Departemen");
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-slate-700">Target tahunan/bulanan. Progres target = rata-rata progres tugas yang dikaitkan.</p>
        <button className={btnCls} onClick={() => setShowForm((v) => !v)}>{showForm ? "Tutup" : "+ Target baru"}</button>
      </div>
      {showForm && <NewTarget store={store} viewer={viewer} onDone={() => setShowForm(false)} />}
      {store.targets.length === 0 ? (
        <Empty>Belum ada target. Tugas tetap bisa jalan tanpa target.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {store.targets.map((t) => {
            const tasks = store.tasks.filter((x) => x.target === t.id);
            const avg = tasks.length ? Math.round(tasks.reduce((s, x) => s + x.progress, 0) / tasks.length) : 0;
            return (
              <Card key={t.id} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-blue-950">{t.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-700">
                      <Chip tone="gray">{t.period === "tahun" ? "Tahunan" : "Bulanan"}</Chip>
                      <span>{deptName(t.department_id)}</span>
                      <span>{fmtDate(t.start_date)} – {fmtDate(t.end_date)}</span>
                    </div>
                  </div>
                  {canManage(viewer, t.department_id) && (
                    <button
                      className="shrink-0 text-xs text-slate-600 hover:text-red-700"
                      onClick={() => confirm(`Hapus target “${t.title}”? Tugasnya tetap ada, hanya lepas dari target.`) && store.removeTarget(t.id)}
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <div className="mt-3"><Progress value={avg} /></div>
                <div className="mt-2 text-xs text-slate-700">
                  {tasks.length ? `${tasks.filter((x) => x.status === "Selesai").length} dari ${tasks.length} tugas selesai` : "Belum ada tugas yang dikaitkan."}
                </div>
                {tasks.length > 0 && (
                  <ul className="mt-2 space-y-1 text-sm">
                    {tasks.map((x) => (
                      <li key={x.id} className="flex justify-between gap-2">
                        <span className="truncate">{x.title} <span className="text-xs text-slate-600">· {store.people.find((p) => p.id === x.assignee)?.name ?? "?"}</span></span>
                        <span className="shrink-0 tabular-nums text-slate-700">{x.progress}%</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

function NewTarget({ store, viewer, onDone }: { store: Store; viewer: Person; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [period, setPeriod] = useState<"tahun" | "bulan">("tahun");
  const [start, setStart] = useState(`${year}-01-01`);
  const [end, setEnd] = useState(`${year}-12-31`);
  const [dept, setDept] = useState<number | null>(viewer.role === "kadiv" ? null : viewer.department_id);
  const [error, setError] = useState("");
  const pickPeriod = (p: "tahun" | "bulan") => {
    setPeriod(p);
    const first = p === "tahun" ? `${year}-01-01` : `${today.slice(0, 7)}-01`;
    setStart(first);
    setEnd(p === "tahun" ? `${year}-12-31` : monthEnd(first));
  };
  return (
    <Card className="mb-5 p-4">
      <form
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_130px_150px_150px_auto] lg:items-end"
        onSubmit={async (e) => {
          e.preventDefault();
          const err = await store.addTarget({ title: title.trim(), period, start_date: start, end_date: end, department_id: dept });
          if (err) setError(err);
          else onDone();
        }}
      >
        <label className="text-xs text-slate-600">
          Judul target
          <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="cth: Digitalisasi arsip 2027" className={`${inputCls} mt-1`} autoFocus />
        </label>
        <label className="text-xs text-slate-600">
          Jenis
          <select value={period} onChange={(e) => pickPeriod(e.target.value as "tahun" | "bulan")} className={`${selectCls} mt-1`}>
            <option value="tahun">Tahunan</option>
            <option value="bulan">Bulanan</option>
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Mulai
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} required className={`${inputCls} mt-1`} />
        </label>
        <label className="text-xs text-slate-600">
          Sampai
          <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} required className={`${inputCls} mt-1`} />
        </label>
        <button className={btnCls} disabled={!title.trim()}>Simpan</button>
        {viewer.role === "kadiv" && (
          <label className="text-xs text-slate-600 sm:col-span-2">
            Untuk
            <select value={dept ?? ""} onChange={(e) => setDept(e.target.value ? Number(e.target.value) : null)} className={`${selectCls} mt-1`}>
              <option value="">Seluruh divisi</option>
              {store.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
        )}
        {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 lg:col-span-5">{error}</p>}
      </form>
    </Card>
  );
}
