"use client";

import { useState } from "react";
import { jakartaDate } from "@/lib/kpi";
import { NO_DUE, today } from "@/lib/mock";
import type { Store } from "@/lib/store";
import { btnCls, btnGhostCls, Chip, fmtDate, inputCls, Progress } from "./ui";

// Text box for the reason, shared by checkpoints and the final update.
export function ReasonInput({ value, onChange, what }: { value: string; onChange: (v: string) => void; what: string }) {
  return (
    <label className="block text-xs font-medium text-red-800">
      Justifikasi keterlambatan {what} (wajib, tidak bisa diubah setelah dikirim)
      <textarea rows={2} required minLength={5} maxLength={1000} value={value} onChange={(e) => onChange(e.target.value)} placeholder="cth: barang dari vendor baru datang 3 hari setelah jadwal" className={`${inputCls} mt-1`} />
    </label>
  );
}

// Checkpoints typed in while making a task (before it exists); each person gets their own copy.
export type Step = { title: string; due: string };
export function CheckpointFields({ steps, setSteps, due }: { steps: Step[]; setSteps: (s: Step[]) => void; due: string }) {
  return (
    <div className="space-y-2 text-xs text-slate-600">
      <div>Checkpoint <span className="text-slate-600">(opsional; kalau diisi, progres dihitung dari checkpoint yang dicentang)</span></div>
      {steps.map((c, i) => (
        <div key={i} className="flex gap-2">
          <input value={c.title} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} placeholder={`Checkpoint ${i + 1}`} aria-label={`Judul checkpoint ${i + 1}`} className={`${inputCls} min-w-0 flex-1`} />
          <input type="date" value={c.due} min={today} max={due || undefined} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, due: e.target.value } : x)))} aria-label={`Tanggal checkpoint ${i + 1}`} className={`${inputCls} !w-40 shrink-0`} />
          <button type="button" className="shrink-0 px-2 text-slate-600 hover:text-red-700" aria-label={`Hapus checkpoint ${i + 1}`} onClick={() => setSteps(steps.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      <button type="button" className={`${btnGhostCls} text-xs`} onClick={() => setSteps([...steps, { title: "", due }])}>+ Checkpoint</button>
    </div>
  );
}
// Filled-in steps, or what is wrong with them (min/max on the date input does not stop a typed date).
export function readySteps(steps: Step[], due: string): Step[] | string {
  const ready = steps.filter((c) => c.title.trim()).map((c) => ({ title: c.title.trim(), due: c.due }));
  const bad = ready.find((c) => !c.due || c.due > due || c.due < today);
  return bad ? `Tanggal checkpoint “${bad.title}” harus diisi, tidak sebelum hari ini, dan tidak lewat tenggat.` : ready;
}

// The task's own justification, shown in its detail.
export function TaskJustification({ store, task }: { store: Store; task: number }) {
  const j = store.justifications.find((x) => x.task_id === task && x.checkpoint_id === null);
  return j ? <p className="rounded-xl bg-red-50 p-3 text-xs text-red-900"><b className="font-semibold">Justifikasi keterlambatan</b> ({fmtDate(jakartaDate(j.created_at))}): {j.note}</p> : null;
}

// Checklist of a task. canPlan: may add/remove (leader, or the member on their own side task); canTick: may tick.
export function Checkpoints({ store, task, canPlan, canTick }: { store: Store; task: number; canPlan: boolean; canTick: boolean }) {
  const list = store.checkpoints.filter((c) => c.task_id === task);
  const [title, setTitle] = useState("");
  const [picked, setDue] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const limit = store.tasks.find((t) => t.id === task)?.due ?? NO_DUE;
  // A task past its deadline can still get a checkpoint, dated on that deadline.
  const first = today < limit ? today : limit;
  const due = picked ?? first;
  const add = async () => {
    if (!title.trim()) return;
    if (!due) return setError("Isi tanggal checkpoint dulu.");
    // min/max on the input only limit the picker; a typed date still gets here.
    if (due < first) return setError("Tanggal checkpoint tidak boleh sebelum hari ini.");
    if (due > limit) return setError(`Tanggal checkpoint maksimal ${fmtDate(limit)}, sesuai tenggat tugas.`);
    const err = await store.addCheckpoint(task, title.trim(), due);
    setError(err ?? "");
    if (!err) setTitle("");
  };

  const reasonOf = (id: number) => store.justifications.find((j) => j.checkpoint_id === id);
  const taskLate = today > limit && !store.justifications.some((j) => j.task_id === task && j.checkpoint_id === null);
  // A late checkpoint needs its reason; the last one of a late task also needs the task's (same text).
  const missing = (id: number) => ({
    checkpoint: today > list.find((x) => x.id === id)!.due && !reasonOf(id),
    task: taskLate && list.every((x) => x.id === id || x.done_at),
  });
  const tick = async (id: number, done: boolean) => {
    const m = missing(id);
    if (done && (m.checkpoint || m.task)) return setAsking(id);
    setError((await store.tickCheckpoint(id, done)) ?? "");
  };
  const justifyAndTick = async (id: number) => {
    const m = missing(id);
    const err = (m.checkpoint ? await store.justify(task, id, reason.trim()) : null) ?? (m.task ? await store.justify(task, null, reason.trim()) : null) ?? (await store.tickCheckpoint(id, true));
    setError(err ?? "");
    if (!err) { setAsking(null); setReason(""); }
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
          <div className="flex-1"><Progress value={Math.floor((list.filter((c) => c.done_at).length / list.length) * 100)} /></div>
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
                  onChange={(e) => tick(c.id, e.target.checked)}
                  aria-label={`Centang ${c.title}`}
                />
                <div className="min-w-0 flex-1">
                  <div className={c.done_at ? "text-slate-500 line-through" : "font-medium text-slate-900"}>{c.title}</div>
                  <div className={`text-xs ${late ? "font-medium text-red-700" : "text-slate-600"}`}>
                    {fmtDate(c.due)}
                    {late && " · terlewat"}
                    {c.done_at && ` · selesai ${fmtDate(jakartaDate(c.done_at))}`}
                  </div>
                  {reasonOf(c.id) && <div className="mt-0.5 text-xs text-red-800">Justifikasi: {reasonOf(c.id)!.note}</div>}
                  {asking === c.id && (
                    <form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); justifyAndTick(c.id); }}>
                      <ReasonInput value={reason} onChange={setReason} what={missing(c.id).checkpoint ? "checkpoint ini" : "tugas ini"} />
                      <div className="flex gap-2">
                        <button className={`${btnCls} px-3 py-1.5 text-xs`} disabled={reason.trim().length < 5}>Kirim & centang</button>
                        <button type="button" className={`${btnGhostCls} px-3 py-1.5 text-xs`} onClick={() => setAsking(null)}>Batal</button>
                      </div>
                    </form>
                  )}
                </div>
                {/* Past its date it stays: tick it with a justification. The database refuses the rest. */}
                {canPlan && !c.done_at && !late && (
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
              Target selesai{limit !== NO_DUE && ` (maks. ${fmtDate(limit)})`}
              <input type="date" value={due} min={first} max={limit} onChange={(e) => { setDue(e.target.value); setError(""); }} className={`${inputCls} mt-1`} />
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
