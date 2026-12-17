"use client";

import { Fragment, useState } from "react";
import { leads, type Person, ROLE_LABEL } from "@/lib/mock";
import type { Plan } from "@/lib/plans";
import type { Store } from "@/lib/store";
import { ImportRka } from "./ImportRka";
import { Roadmap } from "./Roadmap";
import { TargetSelect } from "./Targets";
import { btnCls, btnGhostCls, Card, Chip, Empty, inputCls, selectCls } from "./ui";

// "Mar – Jun 2027", or one month; months are precise enough for a reference.
const month = (d: string, year = true) => new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { month: "short", ...(year && { year: "numeric" }) });
const period = (a: string, b: string) => (a.slice(0, 7) === b.slice(0, 7) ? month(a) : `${month(a, a.slice(0, 4) !== b.slice(0, 4))} – ${month(b)}`);

// The RKA as a reference: no person, no deadline, never late, not in any percentage. Work only starts when a leader
// makes a task from one and fills in who and when. One plan may be used again (RKA items often return in other months).
export function PlansPanel({ store, viewer, team }: { store: Store; viewer: Person; team: Person[] }) {
  const [adding, setAdding] = useState<"" | "one" | "file">("");
  const [roadmap, setRoadmap] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const used = (id: number) => store.tasks.filter((t) => t.plan === id).length;
  // One table per department; plans nobody used yet come first.
  const groups = store.departments
    .map((d) => ({ ...d, plans: store.plans.filter((p) => p.department_id === d.id).sort((a, b) => Number(used(a.id) > 0) - Number(used(b.id) > 0)) }))
    .filter((d) => d.plans.length);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-slate-700">
          Acuan untuk membuat tugas, <b className="font-semibold">tidak berjalan sendiri</b>: tidak dihitung telat dan tidak masuk persentase atau KPI. Klik Buat tugas untuk menentukan sendiri orang, tanggal mulai, dan tenggatnya.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className={btnGhostCls} onClick={() => setRoadmap(true)}>🗺 Lihat roadmap</button>
          <button className={btnGhostCls} onClick={() => setAdding(adding === "file" ? "" : "file")}>{adding === "file" ? "Tutup import" : "Import Excel"}</button>
          <button className={btnCls} onClick={() => setAdding(adding === "one" ? "" : "one")}>{adding === "one" ? "Tutup" : "+ Rencana baru"}</button>
        </div>
      </div>
      {adding === "one" && <NewPlan store={store} viewer={viewer} />}
      {adding === "file" && <ImportRka store={store} viewer={viewer} onDone={() => setAdding("")} />}
      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
      {store.plans.length === 0 ? (
        <Empty>Belum ada acuan RKA. Pakai Import Excel atau + Rencana baru.</Empty>
      ) : (
        <div className="space-y-6">
          {groups.map((d) => (
            <Card key={d.id} className="overflow-hidden">
              <div className="flex items-baseline justify-between gap-3 px-5 py-4">
                <h2 className="text-lg font-semibold text-blue-950">{d.name}</h2>
                <span className="text-xs text-slate-700">{d.plans.length} acuan · {d.plans.filter((p) => used(p.id)).length} sudah dibuat tugas</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="border-y border-slate-200 bg-slate-100/80 text-xs text-slate-700">
                    <tr>
                      <th className="w-12 px-5 py-2 font-semibold">No</th>
                      <th className="px-3 py-2 font-semibold">Uraian kegiatan</th>
                      <th className="w-40 px-3 py-2 font-semibold">Tugas inti</th>
                      <th className="w-36 px-3 py-2 font-semibold">Jadwal RKA</th>
                      <th className="w-32 px-3 py-2 font-semibold">Status</th>
                      <th className="w-52 px-5 py-2"><span className="sr-only">Aksi</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {d.plans.map((p, i) => {
                      const n = used(p.id);
                      const open = openId === p.id;
                      return (
                        <Fragment key={p.id}>
                          <tr className={`align-top ${open ? "bg-sky-50/80" : "hover:bg-sky-50/50"}`}>
                            <td className="px-5 py-3 tabular-nums text-slate-600">{i + 1}</td>
                            <td className="px-3 py-3">
                              <div className="font-medium text-blue-950 wrap-anywhere">{p.title}</div>
                              {p.description && <div className="mt-0.5 text-xs text-slate-600 wrap-anywhere">{p.description}</div>}
                            </td>
                            <td className="px-3 py-3 text-slate-700">{store.targets.find((t) => t.id === p.target_id)?.title ?? "–"}</td>
                            <td className="whitespace-nowrap px-3 py-3 text-slate-700">{p.plan_start ? period(p.plan_start, p.plan_end!) : "–"}</td>
                            <td className="whitespace-nowrap px-3 py-3"><Chip tone={n ? "green" : "gray"}>{n ? `Jadi ${n} tugas` : "Belum dibuat"}</Chip></td>
                            <td className="whitespace-nowrap px-5 py-2.5 text-right">
                              <button
                                className="mr-1 rounded-lg px-2 py-1.5 text-xs text-slate-600 hover:bg-red-50 hover:text-red-700"
                                onClick={async () => confirm(`Hapus rencana “${p.title}”?`) && setError((await store.removePlan(p.id)) ?? "")}
                              >
                                Hapus
                              </button>
                              <button className={`${open ? btnGhostCls : btnCls} !px-3 !py-1.5 text-xs`} aria-expanded={open} onClick={() => setOpenId(open ? null : p.id)}>
                                {open ? "Batal" : n ? "Buat lagi" : "Buat tugas"}
                              </button>
                            </td>
                          </tr>
                          {open && (
                            <tr className="bg-sky-50/80">
                              <td colSpan={6} className="px-5 pb-5"><StartPlan store={store} plan={p} team={team} onDone={() => setOpenId(null)} /></td>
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

// The plan only fills in the title and details; people and dates are the leader's own input, so they start empty.
function StartPlan({ store, plan, team, onDone }: { store: Store; plan: Plan; team: Person[]; onDone: () => void }) {
  const people = team.filter((p) => p.department_id === plan.department_id);
  const [who, setWho] = useState<string[]>([]);
  const [start, setStart] = useState("");
  const [due, setDue] = useState("");
  const [title, setTitle] = useState(plan.title);
  const [description, setDescription] = useState(plan.description);
  const [target, setTarget] = useState(plan.target_id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!people.length) return <p className="mt-3 text-sm text-slate-700">Belum ada anggota di departemen ini.</p>;
  return (
    <form
      className="space-y-3 border-t border-slate-900/10 pt-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !who.length || !title.trim()) return;
        setBusy(true);
        const err = await store.addPlanTasks({ plan_id: plan.id, title: title.trim(), description: description.trim(), target_id: target, start_date: start, due }, who);
        setBusy(false);
        if (err) setError(err);
        else onDone();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-slate-700">
          Judul tugas
          <input value={title} required maxLength={200} onChange={(e) => setTitle(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
        <label className="text-xs font-medium text-slate-700">
          Tugas inti (opsional)
          <div className="mt-1"><TargetSelect store={store} dept={plan.department_id} value={target} onChange={setTarget} /></div>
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
          <input type="date" value={start} required onChange={(e) => setStart(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
        <label className="w-44 text-xs font-medium text-slate-700">
          Tenggat
          <input type="date" value={due} min={start} required onChange={(e) => setDue(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
        <button className={btnCls} disabled={busy || !who.length}>{busy ? "Menyimpan…" : "Bagikan tugas"}</button>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
}

function NewPlan({ store, viewer }: { store: Store; viewer: Person }) {
  const places = store.departments.filter((d) => viewer.role === "kadiv" || leads(viewer, d.id));
  const empty = { title: "", description: "", plan_start: "", plan_end: "" };
  const [form, setForm] = useState(empty);
  const [dept, setDept] = useState(places[0]?.id ?? 0);
  const [target, setTarget] = useState<number | null>(null);
  const [error, setError] = useState("");
  const set = (patch: Partial<typeof empty>) => setForm((f) => ({ ...f, ...patch }));
  if (!places.length) return <Empty>Buat departemen dulu di halaman Anggota.</Empty>;
  return (
    <Card className="mb-5 p-4">
      <form
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const err = await store.addPlans([{
            title: form.title.trim(), description: form.description.trim(), department_id: dept, target_id: target,
            plan_start: form.plan_start || null, plan_end: form.plan_end || null,
          }]);
          setError(err ?? "");
          if (!err) setForm(empty); // stays open: an RKA has many lines
        }}
      >
        <label className="text-xs text-slate-600 sm:col-span-2">
          Judul rencana
          <input value={form.title} onChange={(e) => set({ title: e.target.value })} required maxLength={200} placeholder="cth: Pengadaan server" className={`${inputCls} mt-1`} autoFocus />
        </label>
        <label className="text-xs text-slate-600">
          Departemen
          <select value={dept} onChange={(e) => { setDept(Number(e.target.value)); setTarget(null); }} className={`${selectCls} mt-1`}>
            {places.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Tugas inti (opsional)
          <div className="mt-1"><TargetSelect store={store} dept={dept} value={target} onChange={setTarget} /></div>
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
          <button className={btnCls} disabled={!form.title.trim()}>Simpan rencana</button>
          <span className="text-xs text-slate-600">Belum perlu menentukan siapa dan kapan mulainya.</span>
        </div>
        {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 lg:col-span-4">{error}</p>}
      </form>
    </Card>
  );
}
