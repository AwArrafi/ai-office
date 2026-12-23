"use client";

import { Fragment, useState } from "react";
import { doneDate, jakartaDate } from "@/lib/kpi";
import { leads, type Person, ROLE_LABEL, today } from "@/lib/mock";
import { pastSchedule, type Plan } from "@/lib/plans";
import type { Store } from "@/lib/store";
import { CheckpointFields, ReasonInput, readySteps, type Step } from "./Checkpoints";
import { ImportRka } from "./ImportRka";
import { Roadmap } from "./Roadmap";
import { SubTasks } from "./Rooms";
import { btnCls, btnGhostCls, Card, Chip, confirmSchedule, Empty, fmtDate, inputCls, Progress, selectCls } from "./ui";

// "Mar – Jun 2027", or one month; months are precise enough for a reference.
const month = (d: string, year = true) => new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { month: "short", ...(year && { year: "numeric" }) });
const period = (a: string, b: string) => (a.slice(0, 7) === b.slice(0, 7) ? month(a) : `${month(a, a.slice(0, 4) !== b.slice(0, 4))} – ${month(b)}`);

// The RKA line a task belongs to; only lines of that department, a value set earlier stays visible.
export function PlanSelect({ store, dept, value, onChange }: { store: Store; dept: number | null; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={selectCls} aria-label="RKA">
      <option value="">Di luar RKA</option>
      {store.plans
        .filter((p) => p.department_id === dept || p.id === value)
        .map((p) => <option key={p.id} value={p.id}>{p.title}{p.plan_start && ` (${p.plan_start.slice(0, 4)})`}</option>)}
    </select>
  );
}

// The RKA is the department's core work. A line itself has no person or deadline and is never late: a leader makes tasks
// from it and fills in who and when, and the members' progress fills the line. One line may be used again in other months.
export function PlansPanel({ store, viewer, team }: { store: Store; viewer: Person; team: Person[] }) {
  const [adding, setAdding] = useState<"" | "one" | "file">("");
  const [roadmap, setRoadmap] = useState(false);
  const [opened, setOpened] = useState<{ id: number; form: "task" | "edit" | "reason" } | null>(null);
  const [error, setError] = useState("");
  const tasksOf = (id: number) => store.planTasks.filter((t) => t.plan_id === id);
  const used = (id: number) => tasksOf(id).length;
  const doneOn = (task: number) => doneDate(task, store.updates, store.checkpoints);
  // One table per department; plans nobody used yet come first.
  const groups = store.departments
    .map((d) => ({ ...d, plans: store.plans.filter((p) => p.department_id === d.id).sort((a, b) => Number(used(a.id) > 0) - Number(used(b.id) > 0)) }))
    .filter((d) => d.plans.length);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-slate-700">
          Tiap uraian RKA adalah tugas inti departemen. Klik <b className="font-semibold">Buat tugas</b> untuk membaginya ke anggota; persentasenya terisi dari progres tugas mereka. Yang belum dibuat tugas tidak dihitung.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className={btnGhostCls} onClick={() => setRoadmap(true)}>🗺 Lihat roadmap</button>
          <button className={btnGhostCls} onClick={() => setAdding(adding === "file" ? "" : "file")}>{adding === "file" ? "Tutup import" : "Import Excel"}</button>
          <button className={btnCls} onClick={() => setAdding(adding === "one" ? "" : "one")}>{adding === "one" ? "Tutup" : "+ RKA baru"}</button>
        </div>
      </div>
      {adding === "one" && <NewPlan store={store} viewer={viewer} />}
      {adding === "file" && <ImportRka store={store} viewer={viewer} onDone={() => setAdding("")} />}
      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
      {store.plans.length === 0 ? (
        <Empty>Belum ada RKA. Pakai Import Excel atau + RKA baru.</Empty>
      ) : (
        <div className="space-y-6">
          {groups.map((d) => (
            <Card key={d.id} className="overflow-hidden">
              <div className="flex items-baseline justify-between gap-3 px-5 py-4">
                <h2 className="text-lg font-semibold text-blue-950">{d.name}</h2>
                <span className="text-xs text-slate-700">{d.plans.length} RKA · {d.plans.filter((p) => used(p.id)).length} sudah dibuat tugas</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1000px] text-left text-sm">
                  <thead className="border-y border-slate-200 bg-slate-100/80 text-xs text-slate-700">
                    <tr>
                      <th className="w-12 px-5 py-2 font-semibold">No</th>
                      <th className="px-3 py-2 font-semibold">Uraian kegiatan</th>
                      <th className="w-36 px-3 py-2 font-semibold">Jadwal RKA</th>
                      <th className="w-44 px-3 py-2 font-semibold">Progres</th>
                      <th className="w-60 px-3 py-2 font-semibold">Justifikasi</th>
                      <th className="w-52 px-5 py-2"><span className="sr-only">Aksi</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {d.plans.map((p, i) => {
                      const n = used(p.id);
                      const open = opened?.id === p.id ? opened.form : null;
                      const reason = store.justifications.find((j) => j.plan_id === p.id);
                      return (
                        <Fragment key={p.id}>
                          <tr className={`align-top ${open ? "bg-sky-50/80" : "hover:bg-sky-50/50"}`}>
                            <td className="px-5 py-3 tabular-nums text-slate-600">{i + 1}</td>
                            <td className="px-3 py-3">
                              <div className="font-medium text-blue-950 wrap-anywhere">{p.title}</div>
                              {p.description && <div className="mt-0.5 text-xs text-slate-600 wrap-anywhere">{p.description}</div>}
                              {n > 0 && (
                                <details className="mt-1.5">
                                  <summary className="cursor-pointer text-xs font-medium text-blue-700">{n} tugas anggota</summary>
                                  <SubTasks store={store} plan={p.id} />
                                </details>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-slate-700">{p.plan_start ? period(p.plan_start, p.plan_end!) : <button className="text-xs font-medium text-blue-700 hover:underline" onClick={() => setOpened({ id: p.id, form: "edit" })}>+ Isi jadwal</button>}</td>
                            <td className="whitespace-nowrap px-3 py-3">{n ? <Progress value={Math.round(tasksOf(p.id).reduce((sum, t) => sum + t.progress, 0) / n)} /> : <Chip tone="gray">Belum dibuat tugas</Chip>}</td>
                            <td className="px-3 py-3 text-xs text-slate-700">
                              {reason ? (
                                <><span className="wrap-anywhere">{reason.note}</span> <span className="whitespace-nowrap text-slate-600">({fmtDate(jakartaDate(reason.created_at))})</span></>
                              ) : pastSchedule(p, tasksOf(p.id), doneOn, today) ? (
                                <><Chip tone="red">Lewat jadwal</Chip><button className="mt-1.5 block font-medium text-blue-700 hover:underline" onClick={() => setOpened({ id: p.id, form: "reason" })}>+ Tulis justifikasi</button></>
                              ) : "–"}
                            </td>
                            <td className="whitespace-nowrap px-5 py-2.5 text-right">
                              {/* With tasks it is part of the work history; the database refuses to delete it. */}
                              {n === 0 && !reason && (
                                <button
                                  className="mr-1 rounded-lg px-2 py-1.5 text-xs text-slate-600 hover:bg-red-50 hover:text-red-700"
                                  onClick={async () => confirm(`Hapus RKA “${p.title}”?`) && setError((await store.removePlan(p.id)) ?? "")}
                                >
                                  Hapus
                                </button>
                              )}
                              <button className={`${open ? btnGhostCls : btnCls} !px-3 !py-1.5 text-xs`} aria-expanded={!!open} onClick={() => setOpened(open ? null : { id: p.id, form: "task" })}>
                                {open ? "Batal" : n ? "Buat lagi" : "Buat tugas"}
                              </button>
                            </td>
                          </tr>
                          {open && (
                            <tr className="bg-sky-50/80">
                              <td colSpan={6} className="px-5 pb-5">
                                {/* No schedule yet: that comes first, then the task form takes its place. */}
                                {open === "reason" ? <JustifyPlan store={store} plan={p} onDone={() => setOpened(null)} />
                                  : open === "edit" || !p.plan_start
                                  ? <EditPlan store={store} plan={p} first={open === "task"} onDone={() => open === "edit" && setOpened(null)} />
                                  : <StartPlan store={store} plan={p} team={team} onDone={() => setOpened(null)} />}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}
      {roadmap && <Roadmap store={store} viewer={viewer} onClose={() => setRoadmap(false)} />}
    </>
  );
}

function JustifyPlan({ store, plan, onDone }: { store: Store; plan: Plan; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-3 border-t border-slate-900/10 pt-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        const err = await store.justifyPlan(plan.id, note.trim());
        setBusy(false);
        if (err) setError(err);
        else onDone();
      }}
    >
      <p className="text-sm text-slate-700">Jadwal RKA berakhir <b className="font-semibold">{fmtDate(plan.plan_end!)}</b>.</p>
      <ReasonInput value={note} onChange={setNote} what="RKA ini" />
      <button className={btnCls} disabled={busy || note.trim().length < 5}>{busy ? "Menyimpan…" : "Kirim justifikasi"}</button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
}

// Fills in the schedule of a line that has none yet; title and details can still be corrected here.
function EditPlan({ store, plan, first, onDone }: { store: Store; plan: Plan; first: boolean; onDone: () => void }) {
  const [form, setForm] = useState({ title: plan.title, description: plan.description, plan_start: plan.plan_start ?? "", plan_end: plan.plan_end ?? "" });
  const [error, setError] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  return (
    <form
      className="grid gap-3 border-t border-slate-900/10 pt-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!confirmSchedule(`RKA “${form.title.trim()}”: ${fmtDate(form.plan_start)} – ${fmtDate(form.plan_end)}`)) return;
        const err = await store.editPlan(plan.id, { ...form, title: form.title.trim(), description: form.description.trim() });
        if (err) setError(err);
        else onDone();
      }}
    >
      {first && <p className="text-sm text-slate-700 sm:col-span-2">RKA ini belum punya jadwal. Isi dulu jadwalnya, lalu lanjut membuat tugas.</p>}
      <label className="text-xs font-medium text-slate-700">
        Uraian kegiatan
        <input value={form.title} required pattern=".*\S.*" maxLength={200} onChange={(e) => set({ title: e.target.value })} className={`${inputCls} mt-1`} />
      </label>
      <label className="text-xs font-medium text-slate-700">
        Rincian (opsional)
        <input value={form.description} maxLength={2000} onChange={(e) => set({ description: e.target.value })} className={`${inputCls} mt-1`} />
      </label>
      <div className="flex flex-wrap items-end gap-3 sm:col-span-2">
        <label className="w-44 text-xs font-medium text-slate-700">
          Jadwal RKA dari
          <input type="date" value={form.plan_start} required onChange={(e) => set({ plan_start: e.target.value })} className={`${inputCls} mt-1`} />
        </label>
        <label className="w-44 text-xs font-medium text-slate-700">
          Sampai
          <input type="date" value={form.plan_end} min={form.plan_start || undefined} required onChange={(e) => set({ plan_end: e.target.value })} className={`${inputCls} mt-1`} />
        </label>
        <button className={btnCls}>{first ? "Tetapkan & lanjut" : "Tetapkan jadwal"}</button>
      </div>
      {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
    </form>
  );
}

// The plan only fills in the title and details; people and dates are the leader's own input, so they start empty.
function StartPlan({ store, plan, team, onDone }: { store: Store; plan: Plan; team: Person[]; onDone: () => void }) {
  const people = team.filter((p) => p.department_id === plan.department_id);
  const [who, setWho] = useState<string[]>([]);
  const [start, setStart] = useState("");
  const [due, setDue] = useState("");
  const [title, setTitle] = useState(plan.title);
  const [description, setDescription] = useState(plan.description);
  const [steps, setSteps] = useState<Step[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!people.length) return <p className="mt-3 text-sm text-slate-700">Belum ada anggota di departemen ini.</p>;
  return (
    <form
      className="space-y-3 border-t border-slate-900/10 pt-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !who.length || !title.trim()) return;
        const ready = readySteps(steps, due);
        if (typeof ready === "string") return setError(ready);
        // min only limits the picker; a typed date still gets here.
        if (plan.plan_start && start < plan.plan_start) return setError(`Tanggal mulai tidak boleh sebelum jadwal RKA (${fmtDate(plan.plan_start)}).`);
        if (!confirmSchedule(`tugas “${title.trim()}”: ${fmtDate(start)} – ${fmtDate(due)}`)) return;
        setBusy(true);
        const err = await store.addTasks(who, { plan_id: plan.id, title: title.trim(), description: description.trim(), start_date: start, due }, ready);
        setBusy(false);
        if (err) setError(err);
        else onDone();
      }}
    >
      <p className="text-sm text-slate-700">Jadwal RKA: <b className="font-semibold">{period(plan.plan_start!, plan.plan_end!)}</b></p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-slate-700 sm:col-span-2">
          Judul tugas
          <input value={title} required maxLength={200} onChange={(e) => setTitle(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
        <label className="text-xs font-medium text-slate-700 sm:col-span-2">
          Rincian (opsional)
          <textarea value={description} rows={2} maxLength={2000} onChange={(e) => setDescription(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
      </div>
      <fieldset>
        <legend className="text-xs font-medium text-slate-700">Dikerjakan oleh (bisa lebih dari satu, masing-masing dapat tugasnya sendiri)</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {people.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm">
              <input
                type="checkbox"
                className="accent-blue-600"
                checked={who.includes(p.id)}
                onChange={(e) => setWho(e.target.checked ? [...who, p.id] : who.filter((x) => x !== p.id))}
              />
              {p.name}{p.role !== "staff" && ` · ${ROLE_LABEL[p.role]}`}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end gap-3">
        <label className="w-44 text-xs font-medium text-slate-700">
          Mulai
          <input type="date" value={start} min={plan.plan_start ?? undefined} required onChange={(e) => setStart(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
        <label className="w-44 text-xs font-medium text-slate-700">
          Tenggat
          <input type="date" value={due} min={start > today ? start : today} required onChange={(e) => setDue(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
      </div>
      <CheckpointFields steps={steps} setSteps={setSteps} due={due} />
      <button className={btnCls} disabled={busy || !who.length}>{busy ? "Menyimpan…" : "Bagikan tugas"}</button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
}

function NewPlan({ store, viewer }: { store: Store; viewer: Person }) {
  const places = store.departments.filter((d) => viewer.role === "kadiv" || leads(viewer, d.id));
  const empty = { title: "", description: "", plan_start: "", plan_end: "" };
  const [form, setForm] = useState(empty);
  const [dept, setDept] = useState(places[0]?.id ?? 0);
  const [error, setError] = useState("");
  const set = (patch: Partial<typeof empty>) => setForm((f) => ({ ...f, ...patch }));
  if (!places.length) return <Empty>Buat departemen dulu di halaman Anggota.</Empty>;
  return (
    <Card className="mb-5 p-4">
      <form
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (form.plan_start && !confirmSchedule(`RKA “${form.title.trim()}”: ${fmtDate(form.plan_start)} – ${fmtDate(form.plan_end)}`)) return;
          const err = await store.addPlans([{
            title: form.title.trim(), description: form.description.trim(), department_id: dept,
            plan_start: form.plan_start || null, plan_end: form.plan_end || null,
          }]);
          setError(err ?? "");
          if (!err) setForm(empty); // stays open: an RKA has many lines
        }}
      >
        <label className="text-xs text-slate-600 sm:col-span-2 lg:col-span-3">
          Uraian kegiatan
          <input value={form.title} onChange={(e) => set({ title: e.target.value })} required maxLength={200} placeholder="cth: Pengadaan server" className={`${inputCls} mt-1`} autoFocus />
        </label>
        <label className="text-xs text-slate-600">
          Departemen
          <select value={dept} onChange={(e) => setDept(Number(e.target.value))} className={`${selectCls} mt-1`}>
            {places.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Jadwal RKA dari (opsional)
          <input type="date" value={form.plan_start} required={!!form.plan_end} onChange={(e) => set({ plan_start: e.target.value })} className={`${inputCls} mt-1`} />
        </label>
        <label className="text-xs text-slate-600">
          Sampai
          <input type="date" value={form.plan_end} min={form.plan_start || undefined} required={!!form.plan_start} onChange={(e) => set({ plan_end: e.target.value })} className={`${inputCls} mt-1`} />
        </label>
        <label className="text-xs text-slate-600 sm:col-span-2">
          Rincian (opsional)
          <input value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={2000} className={`${inputCls} mt-1`} />
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
          <button className={btnCls} disabled={!form.title.trim()}>Simpan RKA</button>
          <span className="text-xs text-slate-600">Jadwal boleh menyusul. Sekali diisi, jadwalnya terkunci.</span>
        </div>
        {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 lg:col-span-4">{error}</p>}
      </form>
    </Card>
  );
}
