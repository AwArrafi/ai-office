"use client";

// Menus for leaders. Kadep and Kadiv share them; visiblePeople() narrows what each one sees.
import { Fragment, useState } from "react";
import type { View } from "@/app/page";
import { leads, ABSENCE_LABEL, type AbsenceKind, NO_DUE, type Person, addDays, ROLE_LABEL, type Role, STATUSES, type Task, type TaskStatus, dayOff, deskState, inDays, lastUpdateOf, QUIET_LIMIT, quietDays, reportLines, today, visiblePeople } from "@/lib/mock";
import { daysBetween, doneDate, kpi } from "@/lib/kpi";
import { parseRecap } from "@/lib/recap";
import type { LogEntry, RecapDays, Store } from "@/lib/store";
import { confirmSchedule, AiBadge, Avatar, Card, Chip, DOT, Due, Empty, PageHeader, Progress, Stat, StateDot, StatusPill, Tabs, UpdateBadge, btnCls, btnGhostCls, fmtDate, inputCls, selectCls, ReportBody, TOOL_LABEL } from "./ui";
import { TaskLinks } from "./TaskLinks";
import { KindSelect, ofKind, PeriodFilter, PeriodHead, usePeriods } from "./Periods";
import { TaskCalendar } from "./TaskCalendar";
import { PlanSelect, PlansPanel } from "./Plans";
import { CheckpointChip, CheckpointFields, Checkpoints, readySteps, type Step, TaskJustification } from "./Checkpoints";
import { Timeline } from "./Timeline";
import { WorkRecap } from "./WorkRecap";
import { MonthlyReport } from "./MonthlyReport";
import { AbsenceCard, AbsenceRequests, HolidayCalendar } from "./DaysOff";

type Props = { store: Store; viewer: Person; go: (v: View) => void };

// Members a leader manages (everyone visible except themself).
const teamOf = (store: Store, viewer: Person) => visiblePeople(viewer, store.people).filter((p) => p.id !== viewer.id);
const nameOf = (store: Store, id: string | null) => {
  const old = store.former.find((p) => p.id === id);
  return old ? `${old.name} (nonaktif)` : store.people.find((p) => p.id === id)?.name ?? "?";
};

export function LeadHome({ store, viewer, go }: Props) {
  const team = teamOf(store, viewer);
  const ids = new Set(team.map((p) => p.id));
  const open = store.tasks.filter((t) => ids.has(t.assignee) && t.status !== "Selesai");
  const late = open.filter((t) => t.due < today);
  const stuck = open.filter((t) => t.status === "Terkendala");
  const attention = open.filter((t) => t.due < today || t.status === "Terkendala" || quietDays(t, store.activity, store.off) >= QUIET_LIMIT);
  const staff = team.filter((p) => p.role === "staff");
  const reports = staff.map((p) => ({ p, lines: reportLines(p.id, today, store) })).filter((r) => r.lines.length);
  const load = team.map((p) => ({ p, n: open.filter((t) => t.assignee === p.id).length })).sort((a, b) => b.n - a.n);
  const maxLoad = Math.max(1, ...load.map((l) => l.n));
  const states = team.map((p) => deskState(p.id, store.tasks));
  const leads = team.length - staff.length;

  return (
    <>
      <PageHeader
        title="Ringkasan"
        desc={`${viewer.role === "kadiv" ? "Seluruh divisi" : `Tim ${viewer.title.replace("Kepala ", "")}`} · ${new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`}
      >
        <button className={btnCls} onClick={() => go("tasks")}>+ Beri tugas</button>
      </PageHeader>
      <div className="mb-4 empty:hidden"><AbsenceRequests store={store} viewer={viewer} /></div>

      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Anggota" value={team.length} hint={<Chip>{staff.length} staff{leads ? ` · ${leads} kadep` : ""}</Chip>} />
        <Stat label="Tugas aktif" value={open.length} hint={<Chip tone="gray">{open.filter((t) => t.status === "Dikerjakan").length} dikerjakan</Chip>} />
        <Stat
          label="Lewat tenggat"
          value={late.length}
          tone={late.length ? "red" : "default"}
          hint={late.length ? <Chip tone="red">Terlama {Math.max(...late.map((t) => daysBetween(t.due, today)))} hari</Chip> : <Chip tone="green">Sesuai jadwal</Chip>}
        />
        <Stat
          label="Terkendala"
          value={stuck.length}
          tone={stuck.length ? "amber" : "default"}
          hint={stuck.length ? <Chip tone="amber">{new Set(stuck.map((t) => t.assignee)).size} orang</Chip> : <Chip tone="green">Tidak ada kendala</Chip>}
        />
        <Stat
          label="Update hari ini"
          value={<>{reports.length}<span className="text-lg text-slate-600"> orang</span></>}
          hint={<Chip tone="gray">dari {staff.length} staff</Chip>}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TeamProgress store={store} ids={ids} className="sm:col-span-2 lg:col-span-3" />

        <Card className="p-5">
          <h2 className="font-semibold text-blue-950">Beban per anggota</h2>
          <p className="mb-2 text-xs text-slate-700">Jumlah tugas aktif</p>
          <ul className="divide-y divide-slate-900/5">
            {load.map(({ p, n }) => (
              <li key={p.id} className="flex items-center gap-2.5 py-2 text-sm">
                <Avatar person={p} size="sm" />
                <span className="w-14 truncate">{p.name}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-blue-700/10">
                  <span className="block h-full rounded-full bg-linear-to-r from-sky-400 to-blue-700" style={{ width: `${(n / maxLoad) * 100}%` }} />
                </span>
                <span className="w-4 text-right font-semibold tabular-nums">{n}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-5 sm:col-span-2">
          <h2 className="mb-2 font-semibold text-blue-950">Perlu perhatian</h2>
          {attention.length === 0 ? (
            <p className="py-4 text-sm text-slate-700">Semua tugas aman.</p>
          ) : (
            <ul className="divide-y divide-slate-900/5">
              {attention.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2.5">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${t.due < today ? "bg-red-500" : "bg-amber-500"}`} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{t.title}</div>
                    <div className="text-xs text-slate-700">{nameOf(store, t.assignee)} · <Due due={t.due} done={false} /></div>
                  </div>
                  {quietDays(t, store.activity, store.off) >= QUIET_LIMIT && <Chip tone="amber">{quietDays(t, store.activity, store.off)} hari tanpa update</Chip>}
                  <StatusPill status={t.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5 sm:col-span-2">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-blue-950">Update hari ini</h2>
          </div>
          {reports.length === 0 && <p className="py-2 text-sm text-slate-700">Belum ada update hari ini.</p>}
          <ul className="divide-y divide-slate-900/5">
            {reports.map(({ p, lines }) => (
              <li key={p.id} className="flex gap-2.5 py-2.5 text-sm">
                <Avatar person={p} size="sm" />
                <div className="min-w-0">
                  <div className="font-semibold">{p.name}</div>
                  <p className="line-clamp-2 text-slate-700">{lines.join(" · ")}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex border-t border-slate-900/5 pt-3">
            <button className="ml-auto text-sm font-semibold text-blue-700 hover:underline" onClick={() => go("reports")}>Laporan tim →</button>
          </div>
        </Card>

        <Card className="flex flex-wrap items-center gap-4 p-5 sm:col-span-2 lg:col-span-4">
          <div className="flex gap-1.5" aria-hidden>
            {states.map((st, i) => <span key={i} className={`h-3 w-3 rounded-full ring-2 ring-white ${DOT[st]}`} />)}
          </div>
          <div>
            <h2 className="font-semibold text-blue-950">Kantor</h2>
            <p className="text-sm text-slate-700">
              {team.length} meja · {states.filter((x) => x === "late").length} merah · {states.filter((x) => x === "soon").length} kuning · {states.filter((x) => x === "ok").length} aman
            </p>
          </div>
          <button className={`${btnCls} ml-auto`} onClick={() => go("office")}>Masuk kantor →</button>
        </Card>
      </div>
    </>
  );
}

function TeamProgress({ store, ids, className }: { store: Store; ids: Set<string>; className: string }) {
  const [range, setRange] = useState<"7" | "14" | "30">("14");
  const doneOn = store.tasks.filter((t) => ids.has(t.assignee)).map((t) => doneDate(t.id, store.updates, store.checkpoints));
  const days = Array.from({ length: Number(range) }, (_, i) => {
    const date = inDays(i + 1 - Number(range));
    return { date, done: doneOn.filter((d) => d === date).length };
  });
  const total = days.reduce((a, d) => a + d.done, 0);
  const max = Math.max(1, ...days.map((d) => d.done));
  const open = store.tasks.filter((t) => ids.has(t.assignee) && t.status !== "Selesai");
  const avg = open.length ? Math.round(open.reduce((a, t) => a + t.progress, 0) / open.length) : 0;
  const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short" });

  return (
    <Card className={`p-5 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-blue-950">Progres tim</h2>
          <p className="text-xs text-slate-700">Tugas selesai per hari (dari update progres)</p>
        </div>
        <Tabs value={range} onChange={setRange} items={[["7", "7 hari"], ["14", "14 hari"], ["30", "30 hari"]]} />
      </div>
      <dl className="my-4 flex flex-wrap gap-x-8 gap-y-2">
        <div><dt className="text-xs text-slate-700">Selesai</dt><dd className="text-2xl font-bold tabular-nums text-blue-950">{total}</dd></div>
        <div><dt className="text-xs text-slate-700">Tugas aktif</dt><dd className="text-2xl font-bold tabular-nums text-blue-950">{open.length}</dd></div>
        <div><dt className="text-xs text-slate-700">Rata-rata progres</dt><dd className="text-2xl font-bold tabular-nums text-blue-950">{avg}%</dd></div>
      </dl>
      <div
        className="flex h-40 items-end gap-1 border-b border-slate-900/10 sm:gap-1.5"
        role="img"
        aria-label={`Tugas selesai ${range} hari terakhir: total ${total}`}
      >
        {days.map((d, i) => (
          <div
            key={d.date}
            title={`${short(d.date)}: ${d.done} selesai`}
            className={`flex-1 rounded-t-md ${i === days.length - 1 ? "bg-linear-to-b from-sky-400 to-sky-700 ring-2 ring-white" : "bg-linear-to-b from-blue-400 to-blue-700 opacity-85"}`}
            style={{ height: `${6 + (d.done / max) * 94}%` }}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-slate-700">
        <span>{short(days[0].date)}</span>
        <span>{short(days[Math.floor(days.length / 2)].date)}</span>
        <span>Hari ini</span>
      </div>
    </Card>
  );
}

export function TeamTasks({ store, viewer }: Props) {
  const team = teamOf(store, viewer);
  // Tasks of deactivated members stay listed; only the kadiv can still change them (the database decides).
  const members = [...team, ...store.former];
  const locked = (t: Task) => viewer.role !== "kadiv" && store.former.some((p) => p.id === t.assignee);
  const ids = new Set(members.map((p) => p.id));
  const [who, setWho] = useState<string>("all");
  const [status, setStatus] = useState<TaskStatus | "open" | "all">("open");
  const [showForm, setShowForm] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [view, setView] = useState<"plans" | "tasks">("tasks");
  const [layout, setLayout] = useState<"list" | "calendar">("list");
  const [newDue, setNewDue] = useState<string | undefined>();
  const all = store.tasks.filter((t) => ids.has(t.assignee) && (who === "all" || t.assignee === who));
  const shown = all.filter((t) => (status === "all" ? true : status === "open" ? t.status !== "Selesai" : t.status === status));
  const { by, periods, total, toggle, filter } = usePeriods(shown, all);
  // Shared by the list's filter row and the calendar's toolbar.
  const pickMember = (
    <select value={who} onChange={(e) => setWho(e.target.value)} className={selectCls} aria-label="Filter anggota">
      <option value="all">Semua anggota</option>
      {members.map((p) => <option key={p.id} value={p.id}>{nameOf(store, p.id)}</option>)}
    </select>
  );
  const pickStatus = (
    <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={selectCls} aria-label="Filter status">
      <option value="open">Belum selesai</option>
      <option value="all">Semua status</option>
      {STATUSES.map((s) => <option key={s}>{s}</option>)}
    </select>
  );

  return (
    <>
      <PageHeader title="Tugas Tim" desc="Yang dipantau tenggat; update progres dari anggota jadi riwayat pengerjaan. Klik baris untuk detailnya.">
        <div className="flex flex-wrap items-center gap-3">
          <Tabs value={view} onChange={setView} items={[["plans", `RKA (${store.plans.length})`], ["tasks", "Tugas"]]} />
          {view === "tasks" && (layout === "list" || showForm) && <button className={btnCls} onClick={() => { setNewDue(undefined); setShowForm((v) => !v); }}>{showForm ? "Tutup" : "+ Tugas baru"}</button>}
        </div>
      </PageHeader>

      {view === "plans" ? <PlansPanel store={store} viewer={viewer} team={team} /> : <>
      {showForm && <NewTask key={newDue} store={store} team={team} due={newDue} onDone={() => setShowForm(false)} />}

      <div className="mb-4 flex flex-wrap items-center gap-2 [&>select]:w-full sm:[&>select]:w-44">
        <Tabs value={layout} onChange={setLayout} items={[["list", "Daftar"], ["calendar", "Kalender"]]} />
        {layout === "list" && <>{pickMember}{pickStatus}<PeriodFilter {...filter} /></>}
      </div>
      {layout === "calendar" ? (
        <TaskCalendar
          store={store}
          tasks={shown.filter((t) => ofKind(t, filter.kind))}
          who
          onAdd={(due) => { setNewDue(due); setShowForm(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          filters={<>{pickMember}{pickStatus}<KindSelect kind={filter.kind} setKind={filter.setKind} /></>}
          detail={(t) => <TeamTaskDetail store={store} viewer={viewer} task={t} members={members} locked={locked(t)} />}
        />
      ) : periods.length === 0 ? (
        <Empty>
          Tidak ada tugas yang cocok.
          {total > 0 && <> Ada {total} tugas dengan status lain. <button type="button" className="font-semibold text-blue-700 hover:underline" onClick={() => setStatus("all")}>Tampilkan semua status</button></>}
        </Empty>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-white/70 bg-white/40 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-medium">Tugas</th>
                <th className="px-4 py-2.5 font-medium">Anggota</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="w-40 px-4 py-2.5 font-medium">Progres</th>
                <th className="px-4 py-2.5 font-medium">Update</th>
                <th className="px-4 py-2.5 font-medium">Tenggat</th>
              </tr>
            </thead>
            {periods.map((g) => (
            <tbody key={g.start} className="divide-y divide-slate-200/60 border-b border-slate-200">
              <tr>
                <th colSpan={6} scope="colgroup" className="p-0 font-normal">
                  <PeriodHead period={g} by={by} onToggle={() => toggle(g)} />
                </th>
              </tr>
              {g.open && g.tasks.map((t) => (
                <Fragment key={t.id}>
                  <tr className="cursor-pointer transition hover:bg-white/40" onClick={() => setOpenId(openId === t.id ? null : t.id)}>
                    <td className="px-4 py-3 font-medium">
                      <button className="text-left hover:text-blue-700" aria-expanded={openId === t.id}>
                        <span aria-hidden className="mr-1.5 inline-block text-xs text-slate-400 transition" style={{ transform: openId === t.id ? "rotate(90deg)" : "" }}>▶</span>
                        {t.title}
                      </button>
                      {t.side && <span className="ml-2"><Chip tone="gray">Sampingan</Chip></span>}
                      <CheckpointChip store={store} task={t.id} />
                    </td>
                    <td className="px-4 py-3 text-slate-700">{nameOf(store, t.assignee)}</td>
                    <td className="px-4 py-3"><StatusPill status={t.status} /></td>
                    <td className="px-4 py-3"><Progress value={t.progress} /></td>
                    <td className="px-4 py-3"><UpdateBadge task={t} updates={store.activity} off={store.off} /></td>
                    <td className="px-4 py-3"><Due due={t.due} done={t.status === "Selesai"} /></td>
                  </tr>
                  {openId === t.id && (
                    <tr className="bg-white/30">
                      <td colSpan={6} className="px-4 py-4">
                        <TeamTaskDetail store={store} viewer={viewer} task={t} members={members} locked={locked(t)} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
            ))}
          </table>
        </Card>
      )}
      </>}
    </>
  );
}

// What a leader sees and changes on one task: schedule, RKA, checkpoints, history, attachments.
function TeamTaskDetail({ store, viewer, task: t, members, locked }: { store: Store; viewer: Person; task: Task; members: Person[]; locked: boolean }) {
  return (
    <div className="space-y-4">
      {/* settings in one row: schedule, RKA */}
      <fieldset disabled={locked} className="grid gap-4 rounded-xl border border-slate-200/70 bg-slate-50/80 p-4 sm:grid-cols-[2fr_1fr]">
        {t.description && <p className="text-sm text-slate-700 sm:col-span-2">{t.description}</p>}
        <ScheduleEditor store={store} id={t.id} start={t.created} due={t.due} />
        <label className="block text-xs font-medium text-slate-700">
          RKA
          <div className="mt-1"><PlanSelect store={store} dept={members.find((p) => p.id === t.assignee)?.department_id ?? null} value={t.plan} onChange={(v) => store.setTaskPlan(t.id, v)} /></div>
        </label>
      </fieldset>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200/70 bg-slate-50/80 p-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-700">Checkpoint</h3>
          <Checkpoints store={store} task={t.id} canPlan={!locked} canTick={!locked} />
        </section>
        <section className="rounded-xl border border-slate-200/70 bg-slate-50/80 p-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-700">Riwayat update</h3>
          <div className="mb-3"><TaskJustification store={store} task={t.id} /></div>
          <Timeline store={store} task={t.id} me={viewer.id} />
        </section>
      </div>
      <section className="rounded-xl border border-slate-200/70 bg-slate-50/80 p-4">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-700">Lampiran</h3>
        <TaskLinks store={store} task={t.id} me={viewer.id} leader />
      </section>
    </div>
  );
}

// Dates of a task: fixed once the deadline is set (the database refuses changes). Only a side task still waits for one.
function ScheduleEditor({ store, id, start, due }: { store: Store; id: number; start: string; due: string }) {
  const [from, setFrom] = useState(start);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  if (due !== NO_DUE) {
    return (
      <div className="space-y-1">
        <div className="text-xs font-medium text-slate-700">Mulai – tenggat</div>
        <div className="text-sm font-semibold text-blue-950">{fmtDate(start)} – {fmtDate(due)}</div>
        <p className="text-xs text-slate-600">🔒 Terkunci. Ketepatan waktu dinilai dari tenggat ini.</p>
      </div>
    );
  }
  return (
    <form
      className="space-y-1"
      onSubmit={async (e) => {
        e.preventDefault();
        if (confirmSchedule(`tugas ini: ${fmtDate(from)} – ${fmtDate(value)}`)) setError((await store.setSchedule(id, from, value)) ?? "");
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-36 flex-1 text-xs font-medium text-slate-700">
          Mulai
          <input type="date" value={from} required onChange={(e) => setFrom(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
        <label className="min-w-36 flex-1 text-xs font-medium text-slate-700">
          Tenggat
          <input type="date" value={value} min={from > today ? from : today} required onChange={(e) => setValue(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
        <button className={`${btnGhostCls} shrink-0`} disabled={!from || !value}>Tetapkan</button>
      </div>
      <p className="text-xs text-slate-600">Ketepatan waktu dinilai dari tenggat ini, bukan jadwal RKA.</p>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </form>
  );
}

function NewTask({ store, team, due: dueOn, onDone }: { store: Store; team: Person[]; due?: string; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [assignee, setAssignee] = useState(team[0]?.id ?? "");
  const [start, setStart] = useState(today);
  const [due, setDue] = useState(dueOn ?? inDays(7));
  const [description, setDescription] = useState("");
  const [plan, setPlan] = useState<number | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const deptOf = (id: string) => team.find((p) => p.id === id)?.department_id ?? null;
  const planStart = store.plans.find((p) => p.id === plan)?.plan_start ?? undefined;
  if (team.length === 0) return <Empty>Belum ada anggota untuk diberi tugas.</Empty>;
  return (
    <Card className="mb-5 p-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim() || !assignee || busy) return;
          const ready = readySteps(steps, due);
          if (typeof ready === "string") return setError(ready);
          if (planStart && start < planStart) return setError(`Tanggal mulai tidak boleh sebelum jadwal RKA (${fmtDate(planStart)}).`);
          if (!confirmSchedule(`tugas “${title.trim()}”: ${fmtDate(start)} – ${fmtDate(due)}`)) return;
          setBusy(true);
          const err = await store.addTasks([assignee], { title: title.trim(), description: description.trim(), start_date: start, due, plan_id: plan }, ready);
          setBusy(false);
          if (err) setError(err);
          else onDone();
        }}
        className="grid gap-3 sm:grid-cols-2 sm:items-end lg:grid-cols-[1fr_180px_150px_150px_auto]"
      >
        <label className="text-xs text-slate-600">
          Judul tugas
          <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="cth: Ganti access point lantai 2" className={`${inputCls} mt-1`} autoFocus />
        </label>
        <label className="text-xs text-slate-600">
          Untuk
          <select value={assignee} onChange={(e) => {
            if (deptOf(e.target.value) !== deptOf(assignee)) setPlan(null);
            setAssignee(e.target.value);
          }} className={`${selectCls} mt-1`}>
            {team.map((p) => <option key={p.id} value={p.id}>{p.name} · {ROLE_LABEL[p.role]}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Mulai
          <input type="date" value={start} min={planStart} onChange={(e) => setStart(e.target.value)} required className={`${inputCls} mt-1`} />
        </label>
        <label className="text-xs text-slate-600">
          Tenggat
          <input type="date" value={due} min={start > today ? start : today} onChange={(e) => setDue(e.target.value)} required className={`${inputCls} mt-1`} />
        </label>
        <button className={btnCls} disabled={!title.trim() || busy}>{busy ? "Menyimpan…" : "Simpan"}</button>
        <label className="text-xs text-slate-600 sm:col-span-2 lg:col-span-5">
          Rincian <span className="text-slate-600">(opsional)</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Apa yang diharapkan, batasan, kontak terkait" className={`${inputCls} mt-1`} />
        </label>
        <label className="text-xs text-slate-600 sm:col-span-2">
          RKA <span className="text-slate-600">(opsional; progres tugas ini ikut mengisi persentasenya)</span>
          <div className="mt-1"><PlanSelect store={store} dept={deptOf(assignee)} value={plan} onChange={setPlan} /></div>
        </label>
        <div className="sm:col-span-2 lg:col-span-5"><CheckpointFields steps={steps} setSteps={setSteps} due={due} /></div>
        <p className="text-xs text-slate-600 sm:col-span-2 lg:col-span-5">Belum tahu siapa yang mengerjakan atau kapan mulainya? Simpan di tab <b className="font-semibold">RKA</b> dulu, supaya tidak terhitung telat.</p>
        {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 lg:col-span-5">{error}</p>}
      </form>
    </Card>
  );
}

// Laporan Tim: one ID-style card per member; a card opens that member's page (PRD v2 §12.6).
export function TeamReports({ store, viewer }: Props) {
  const team = teamOf(store, viewer).filter((p) => p.role === "staff" || viewer.role === "kadiv");
  const [date, setDate] = useState(today);
  const [open, setOpen] = useState<string | null>(null);
  const person = team.find((p) => p.id === open);
  if (person) return <MemberPage store={store} person={person} viewer={viewer} date={date} onBack={() => setOpen(null)} />;

  const reported = new Set(team.filter((p) => reportLines(p.id, date, store).length).map((p) => p.id));
  const done = team.filter((p) => reported.has(p.id)).length;
  // The cards stand as of the chosen day: its updates, and the 30 days up to it.
  const from = addDays(date, -29);
  const upTo = store.activity.filter((u) => u.date <= date);
  return (
    <>
      <PageHeader title="Laporan Tim" desc={`${done} dari ${team.length} anggota update pada ${fmtDate(date)} · klik kartu untuk detail`} />
      {/* Toolbar: each group is a label over one row of controls, so the rows line up whatever text sits below. */}
      <Card className="mb-6 flex flex-wrap items-start gap-x-8 gap-y-5 p-4">
        <label className="block">
          <span className={TOOL_LABEL}>Kartu per tanggal</span>
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} className={`${inputCls} sm:w-44`} />
        </label>
        <div className="hidden self-stretch border-l border-slate-900/10 sm:block" aria-hidden />
        <MonthlyReport store={store} viewer={viewer} />
      </Card>
      {team.length === 0 ? (
        <Empty>Belum ada anggota.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {team.map((p) => {
            const k = kpi(p.id, store.tasks, upTo, from, date, store.checkpoints);
            const last = lastUpdateOf(p.id, store.tasks, upTo);
            const off = dayOff(p.id, date, store.off);
            const dept = store.departments.find((d) => d.id === p.department_id)?.name;
            return (
              <button
                key={p.id}
                onClick={() => setOpen(p.id)}
                className="rounded-3xl border border-white/80 bg-white/70 p-5 text-center shadow-lg shadow-blue-900/5 backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/90 hover:shadow-blue-900/10 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <span className="mx-auto mb-4 block h-1.5 w-10 rounded-full bg-slate-300/80" aria-hidden />
                <Avatar person={p} size="lg" />
                <div className="mt-3 text-lg font-semibold text-blue-950">{p.name}</div>
                <div className="text-xs text-slate-700">{p.title}{dept ? ` · ${dept}` : ""}</div>
                <div className="mt-3 flex flex-wrap justify-center gap-1">
                  {reported.has(p.id) ? <Chip tone="green">Update {date === today ? "hari ini" : fmtDate(date)}</Chip>
                    : date !== today ? <Chip tone="gray">Tidak ada update {fmtDate(date)}</Chip>
                    : <Chip tone="gray">{last ? `Update terakhir ${fmtDate(last)}` : "Belum ada update"}</Chip>}
                  {off && off !== "Akhir pekan" && <Chip tone="gray">{off}</Chip>}
                  {k.overdue > 0 && <Chip tone="red">{k.overdue} lewat tenggat</Chip>}
                </div>
                <div className="mt-4 grid grid-cols-3 border-t border-slate-900/10 pt-3 text-xs text-slate-700">
                  <div><div className="text-lg font-bold tabular-nums text-blue-950">{k.active}</div>aktif</div>
                  <div><div className="text-lg font-bold tabular-nums text-blue-950">{k.onTime ?? "–"}{k.onTime !== null && "%"}</div>tepat waktu</div>
                  <div><div className="text-lg font-bold tabular-nums text-blue-950">{k.updates}</div>update</div>
                </div>
              </button>
            );
          })}
        </div>
      )}
      <p className="mt-4 text-xs text-slate-700">Angka di kartu: 30 hari sampai {date === today ? "hari ini" : fmtDate(date)}, dihitung dari data tugas dan update (bukan AI).</p>
    </>
  );
}

type MemberTab = "day" | "week" | "month" | "tasks" | "kpi" | "off";

function MemberPage({ store, person, viewer, date, onBack }: { store: Store; person: Person; viewer: Person; date: string; onBack: () => void }) {
  const [tab, setTab] = useState<MemberTab>("day");
  const [recap, setRecap] = useState(false);
  const lines = reportLines(person.id, date, store);
  const dept = store.departments.find((d) => d.id === person.department_id)?.name;
  const tabs: [MemberTab, string][] = [["day", "Harian"], ["week", "Mingguan"], ["month", "Bulanan"], ["tasks", "Per tugas"], ["kpi", "KPI"], ["off", "Izin"]];
  return (
    <>
      <button className="mb-3 text-sm font-semibold text-blue-700 hover:underline" onClick={onBack}>← Laporan Tim</button>
      <Card className="mb-4 flex flex-wrap items-center gap-4 p-5">
        <Avatar person={person} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight text-blue-950">{person.name}</h1>
          <div className="text-sm text-slate-700">{person.title}{dept ? ` · ${dept}` : ""}</div>
        </div>
        <button className={btnGhostCls} aria-expanded={recap} onClick={() => setRecap(!recap)}>✦ Rekap AI</button>
        {recap && <div className="w-full"><RecapPanel store={store} person={person} /></div>}
      </Card>
      <div className="mb-4 w-fit"><Tabs value={tab} onChange={setTab} items={tabs} /></div>
      {tab === "day" && (
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold text-blue-950">Laporan {fmtDate(date)}</h2>
          {lines.length ? <ReportBody lines={lines} /> : <p className="text-sm text-slate-700">{`Tidak ada update pada tanggal ini${dayOff(person.id, date, store.off) ? ` (${dayOff(person.id, date, store.off)})` : ""}.`}</p>}
        </Card>
      )}
      {tab === "week" && <PeriodView store={store} person={person} viewer={viewer} days={7} />}
      {tab === "month" && <PeriodView store={store} person={person} viewer={viewer} days={30} />}
      {tab === "tasks" && <MemberTasks store={store} person={person} viewer={viewer} />}
      {tab === "kpi" && <KpiView store={store} person={person} />}
      {tab === "off" && <AbsenceCard store={store} viewer={viewer} people={[person]} />}
    </>
  );
}

const Chevron = () => <span aria-hidden className="inline-block text-xs text-slate-400 transition group-open:rotate-90">▶</span>;

// Opened task in the member report: history and checkpoints beside the attachments.
function TaskDetail({ store, task: t, viewer }: { store: Store; task: Task; viewer: Person }) {
  const panel = "rounded-xl border border-slate-200/70 bg-slate-50/80 p-4";
  const heading = "mb-3 text-xs font-semibold uppercase tracking-wide text-slate-700";
  return (
    <div className="mb-3 mt-2 space-y-4">
      <p className="text-sm text-slate-700">
        <span className="text-xs text-slate-600">Mulai {fmtDate(t.created)} · {t.due === NO_DUE ? "tanpa tenggat" : `tenggat ${fmtDate(t.due)}`}</span>
        {t.description && <span className="mt-1 block">{t.description}</span>}
      </p>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <div className="space-y-4">
          <section className={panel}>
            <h3 className={heading}>Riwayat update</h3>
            <div className="mb-3"><TaskJustification store={store} task={t.id} /></div>
            <Timeline store={store} task={t.id} me={viewer.id} />
          </section>
          {store.checkpoints.some((c) => c.task_id === t.id) && (
            <section className={panel}>
              <h3 className={heading}>Checkpoint</h3>
              <Checkpoints store={store} task={t.id} canPlan={false} canTick />
            </section>
          )}
        </div>
        <section className={panel}>
          <h3 className={heading}>Lampiran</h3>
          <TaskLinks store={store} task={t.id} me="" leader />
        </section>
      </div>
    </div>
  );
}

// What the member worked on in the last N days, one row per task touched; each opens its detail.
function PeriodView({ store, person, viewer, days }: { store: Store; person: Person; viewer: Person; days: number }) {
  const from = addDays(today, -(days - 1));
  const k = kpi(person.id, store.tasks, store.activity, from, today, store.checkpoints);
  const rows = store.tasks
    .filter((t) => t.assignee === person.id)
    .map((t) => ({ t, ups: store.activity.filter((u) => u.task === t.id && u.date >= from).reverse() }))
    .filter((r) => r.ups.length);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Tugas selesai" value={k.done} tone="green" />
        <Stat label="Tepat waktu" value={k.onTime === null ? "–" : `${k.onTime}%`} />
        <Stat label="Jumlah update" value={k.updates} />
        <Stat label="Terkendala" value={k.blocked} tone={k.blocked ? "amber" : "default"} />
      </div>
      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold text-blue-950">Tugas yang dikerjakan · {fmtDate(from)} – {fmtDate(today)}</h2>
        {rows.length === 0 ? (
          <p className="text-sm text-slate-700">Belum ada update di periode ini.</p>
        ) : (
          <ul className="divide-y divide-slate-900/5">
            {rows.map(({ t, ups }) => (
              <li key={t.id}>
                <details className="group">
                <summary className="-mx-2 cursor-pointer list-none rounded-xl px-2 py-3 transition hover:bg-sky-50/80 [&::-webkit-details-marker]:hidden">
                <div className="flex flex-wrap items-center gap-2">
                  <Chevron />
                  <span className="font-medium text-blue-950">{t.title}</span>
                  {t.side && <Chip tone="gray">Sampingan</Chip>}
                  <StatusPill status={ups[0].status} />
                  <span className="text-xs text-slate-700">{ups.length} update</span>
                </div>
                <div className="mt-1 max-w-sm"><Progress value={ups[0].progress} /></div>
                <p className="mt-1 line-clamp-2 text-sm text-slate-700 wrap-anywhere"><span className="text-xs text-slate-600">{fmtDate(ups[0].date)}:</span> {ups[0].note}</p>
                </summary>
                <TaskDetail store={store} task={t} viewer={viewer} />
                </details>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// Every task of the member, unfinished first; each opens its history and links.
function MemberTasks({ store, person, viewer }: { store: Store; person: Person; viewer: Person }) {
  const mine = store.tasks.filter((t) => t.assignee === person.id).sort((a, b) => Number(a.status === "Selesai") - Number(b.status === "Selesai") || a.due.localeCompare(b.due));
  if (mine.length === 0) return <Empty>Belum ada tugas.</Empty>;
  return (
    <div className="space-y-3">
      {mine.map((t) => (
        <Card key={t.id} className="p-4">
          <details className="group">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 [&::-webkit-details-marker]:hidden">
              <Chevron />
              <span className="min-w-0 flex-1 font-medium text-blue-950">{t.title} {t.side && <Chip tone="gray">Sampingan</Chip>}</span>
              <StatusPill status={t.status} />
              <Due due={t.due} done={t.status === "Selesai"} />
              <span className="w-32"><Progress value={t.progress} /></span>
            </summary>
            <TaskDetail store={store} task={t} viewer={viewer} />
          </details>
        </Card>
      ))}
    </div>
  );
}

function KpiView({ store, person }: { store: Store; person: Person }) {
  const [days, setDays] = useState<"30" | "90">("30");
  const from = addDays(today, -(Number(days) - 1));
  const k = kpi(person.id, store.tasks, store.updates, from, today, store.checkpoints);
  const pctOr = (v: number | null) => (v === null ? "–" : `${v}%`);
  return (
    <div className="space-y-4">
      <div className="w-fit"><Tabs value={days} onChange={setDays} items={[["30", "30 hari"], ["90", "90 hari"]]} /></div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Stat label="Tugas selesai" value={k.done} tone="green" />
        <Stat label="Lewat tenggat sekarang" value={k.overdue} tone={k.overdue ? "red" : "default"} hint="belum selesai, tenggat sudah lewat" />
        <Stat label="Selesai tepat waktu" value={pctOr(k.onTime)} hint="dari tugas selesai yang punya tenggat" />
        <Stat label="Rata-rata telat" value={k.avgLate === null ? "–" : `${k.avgLate} hari`} tone={k.avgLate ? "amber" : "default"} hint="untuk tugas yang lewat tenggat" />
        <Stat label="Jumlah update" value={k.updates} hint="catatan tertulis; info saja, bukan kewajiban harian" />
        <Stat label="Pernah terkendala" value={k.blocked} tone={k.blocked ? "amber" : "default"} />
        <Stat label="Tugas sampingan" value={k.side} hint="ditambah sendiri" />
      </div>
      <p className="text-xs text-slate-700">{fmtDate(from)} – {fmtDate(today)}. Dihitung dari data tugas dan update, bukan dari AI. Ini bahan diskusi, bukan nilai akhir.</p>
    </div>
  );
}

// AI recap of one member over 7, 30 or 90 days; the latest one stays visible until a new one is made.
function RecapPanel({ store, person }: { store: Store; person: Person }) {
  const [busy, setBusy] = useState<RecapDays | null>(null);
  const [error, setError] = useState("");
  const latest = store.recaps.find((j) => j.target === person.id && j.status === "selesai");
  const ask = async (days: RecapDays) => {
    setBusy(days);
    setError((await store.recap(person.id, days)) ?? "");
    setBusy(null);
  };
  return (
    <div className="mt-3 space-y-3 rounded-2xl bg-violet-50/70 p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium text-blue-950">Buat rekap {person.name}:</span>
        {([7, 30, 90] as const).map((d) => (
          <button key={d} className={`${btnGhostCls} px-2.5 py-1 text-xs`} disabled={busy !== null} onClick={() => ask(d)}>
            {busy === d ? "AI sedang menulis…" : `${d} hari terakhir`}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {latest ? (
        <div className="space-y-2">
          <AiBadge label={`Rekap AI · ${fmtDate(latest.period_start)} – ${fmtDate(latest.period_end)}`} />
          <RecapText text={latest.result ?? ""} />
          <p className="text-xs text-slate-700">Dibuat AI dari catatan harian. Cek dengan riwayat tugasnya sebelum dipakai untuk penilaian.</p>
        </div>
      ) : (
        <p className="text-sm text-slate-700">Belum ada rekap. Pilih periode di atas untuk membuatnya (sekitar 10–20 detik).</p>
      )}
    </div>
  );
}

const SECTION_TONE: Record<string, string> = { Selesai: "text-emerald-800", Berjalan: "text-blue-800", Kendala: "text-amber-800", "Lewat tenggat": "text-red-700", "Tidak lapor": "text-red-800", "Izin/libur": "text-slate-700" };

// The recap in sections; dates (from data) are shown as dates. Falls back to the raw text if the AI ignored the format.
function RecapText({ text }: { text: string }) {
  const sections = parseRecap(text);
  if (!sections) return <p className="whitespace-pre-line text-sm text-slate-800">{text}</p>;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {sections.map((s) => (
        <div key={s.title} className="rounded-xl bg-white/70 p-3">
          <h4 className={`mb-1 text-xs font-semibold uppercase tracking-wide ${SECTION_TONE[s.title]}`}>{s.title} ({s.items.length})</h4>
          {s.items.length === 0 ? (
            <p className="text-sm text-slate-600">Tidak ada</p>
          ) : (
            <ul className={`list-disc space-y-0.5 pl-5 text-sm ${s.title === "Lewat tenggat" ? "text-red-700" : "text-slate-800"}`}>
              {s.items.map((it, i) => <li key={i}>{it.replace(/\d{4}-\d{2}-\d{2}/g, (d) => fmtDate(d))}</li>)}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

export function Members({ store, viewer }: Props) {
  const team = teamOf(store, viewer);
  const [tab, setTab] = useState<"list" | "add" | "div" | "off">("list");
  const tabs: [typeof tab, string][] = [["list", `Daftar (${team.length})`], ["add", "+ Tambah"]];
  if (viewer.role === "kadiv") tabs.push(["div", `Departemen (${store.departments.length})`]);
  tabs.push(["off", "Libur & izin"]);
  return (
    <>
      <PageHeader title="Anggota" desc="Akun dibuat di sini (tanpa pendaftaran umum). Setiap anggota otomatis dapat meja di kantor.">
        <Tabs value={tab} onChange={setTab} items={tabs} />
      </PageHeader>
      {tab === "add" && <AddMember store={store} viewer={viewer} onDone={() => setTab("list")} />}
      {tab === "div" && <Departments store={store} />}
      {tab === "off" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <AbsenceRequests store={store} viewer={viewer} />
            <AbsenceCard store={store} viewer={viewer} people={[viewer, ...team]} />
          </div>
          <HolidayCalendar store={store} />
        </div>
      )}
      {tab === "list" && <FormerMembers store={store} />}
      {tab === "list" &&
        (team.length === 0 ? (
          <Empty>Belum ada anggota. Tambahkan lewat tab “+ Tambah”.</Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {team.map((p) => <MemberCard key={p.id} store={store} viewer={viewer} person={p} />)}
          </div>
        ))}
    </>
  );
}

// Deactivated members, with the way back in. Their tasks stay in Tugas Tim.
function FormerMembers({ store }: { store: Store }) {
  const [error, setError] = useState("");
  if (!store.former.length) return null;
  return (
    <Card className="mb-4 p-4">
      <h2 className="text-sm font-semibold text-blue-950">Nonaktif ({store.former.length})</h2>
      <ul className="divide-y divide-slate-900/5">
        {store.former.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span>{p.name} <span className="text-xs text-slate-700">· {p.title || ROLE_LABEL[p.role]} · {store.tasks.filter((t) => t.assignee === p.id && t.status !== "Selesai").length} tugas belum selesai</span></span>
            <button
              className={`${btnGhostCls} shrink-0 px-2.5 py-1 text-xs`}
              onClick={async () => confirm(`Aktifkan lagi ${p.name}? Dia bisa masuk lagi dengan akun lamanya.`) && setError((await store.setActive(p.id, true)) ?? "")}
            >
              Aktifkan lagi
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </Card>
  );
}

function MemberCard({ store, viewer, person: p }: { store: Store; viewer: Person; person: Person }) {
  const [mode, setMode] = useState<"" | "password">("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const open = store.tasks.filter((t) => t.assignee === p.id && t.status !== "Selesai").length;
  const department = store.departments.find((d) => d.id === p.department_id)?.name;
  // Where the viewer may move them: the kadiv anywhere, a kadep between the departments they lead.
  const places = viewer.role === "kadiv" ? store.departments : p.role === "staff" ? store.departments.filter((d) => leads(viewer, d.id)) : [];
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <Avatar person={p} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-blue-950">{p.name}</div>
          <div className="truncate text-xs text-slate-700">{[p.title || ROLE_LABEL[p.role], department].filter(Boolean).join(" · ")} · {open} tugas aktif</div>
        </div>
        <StateDot state={deskState(p.id, store.tasks)} />
      </div>
      {places.length > 1 && (
        <label className="mt-3 block text-xs font-medium text-slate-700">
          Departemen
          <select
            value={p.department_id ?? ""}
            className={`${selectCls} mt-1`}
            onChange={async (e) => {
              const to = store.departments.find((d) => d.id === Number(e.target.value))!;
              if (!confirm(`Pindahkan ${p.name} ke ${to.name}? Tugasnya ikut pindah dan selanjutnya dipantau pimpinan ${to.name}.`)) return;
              setMsg((await store.setDepartment(p.id, to.id)) ?? "");
            }}
          >
            {places.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
      )}
      {mode === "password" ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const err = await store.resetPassword(p.id, password);
            setMsg(err ?? `Password ${p.name} sudah diganti. Beri tahu dia secara langsung.`);
            if (!err) {
              setPassword("");
              setMode("");
            }
          }}
        >
          <label className="block text-xs font-medium text-slate-700">
            Password baru (min. 8 karakter)
            <input type="text" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required autoComplete="new-password" className={`${inputCls} mt-1`} />
          </label>
          <div className="flex gap-2">
            <button className={btnCls} disabled={password.length < 8}>Simpan</button>
            <button type="button" className={btnGhostCls} onClick={() => setMode("")}>Batal</button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={`${btnGhostCls} px-2.5 py-1 text-xs`} onClick={() => { setMode("password"); setMsg(""); }}>Reset password</button>
          <button
            className={`${btnGhostCls} px-2.5 py-1 text-xs text-red-700`}
            onClick={async () => {
              if (!confirm(`Nonaktifkan ${p.name}? Dia tidak bisa masuk lagi, tapi tugas dan laporannya tetap tersimpan.`)) return;
              setMsg((await store.setActive(p.id, false)) ?? "");
            }}
          >
            Nonaktifkan
          </button>
        </div>
      )}
      {msg && <p className={`mt-2 text-xs ${msg.includes("sudah diganti") ? "text-emerald-700" : "text-red-700"}`}>{msg}</p>}
    </Card>
  );
}

function AddMember({ store, viewer, onDone }: { store: Store; viewer: Person; onDone: () => void }) {
  const isKadiv = viewer.role === "kadiv";
  const [form, setForm] = useState({ name: "", username: "", password: "", title: "Staff", role: "staff" as Role, gender: "l" as "l" | "p", department_id: viewer.role === "kadiv" ? store.departments[0]?.id ?? null : viewer.department_id });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const mine = store.departments.filter((d) => leads(viewer, d.id));

  if (isKadiv && store.departments.length === 0) return <Empty>Buat departemen dulu di tab “Departemen”, baru tambah Kadep dan staff.</Empty>;
  return (
    <Card className="grid gap-6 p-6 lg:grid-cols-[1fr_300px]">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const err = await store.addMember(form);
          setBusy(false);
          if (err) setError(err);
          else onDone();
        }}
        className="space-y-4"
      >
        <label className="block text-sm font-medium">
          Nama
          <input value={form.name} onChange={(e) => set({ name: e.target.value })} required maxLength={80} className={`${inputCls} mt-1`} autoFocus />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Username
            <input
              value={form.username}
              onChange={(e) => set({ username: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, "") })}
              required
              minLength={3}
              maxLength={30}
              autoComplete="off"
              placeholder="cth: andi"
              className={`${inputCls} mt-1`}
            />
          </label>
          <label className="block text-sm font-medium">
            Password awal
            <input type="text" value={form.password} onChange={(e) => set({ password: e.target.value })} required minLength={8} autoComplete="new-password" placeholder="min. 8 karakter" className={`${inputCls} mt-1`} />
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Jabatan
            <input value={form.title} onChange={(e) => set({ title: e.target.value })} maxLength={80} className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm font-medium">
            Jenis kelamin
            <select value={form.gender} onChange={(e) => set({ gender: e.target.value as "l" | "p" })} className={`${selectCls} mt-1`}>
              <option value="l">Laki-laki</option>
              <option value="p">Perempuan</option>
            </select>
          </label>
        </div>
        {isKadiv ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Peran
              <select value={form.role} onChange={(e) => { const role = e.target.value as Role; set({ role, title: role === "kadep" ? "Kepala Departemen" : "Staff" }); }} className={`${selectCls} mt-1`}>
                <option value="staff">Staff</option>
                <option value="kadep">Kadep</option>
              </select>
            </label>
            <label className="block text-sm font-medium">
              Departemen
              <select value={form.department_id ?? ""} onChange={(e) => set({ department_id: Number(e.target.value) })} className={`${selectCls} mt-1`}>
                {store.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
          </div>
        ) : (
          <div className="text-sm text-slate-700">
            Ditambahkan sebagai <b>staff</b> di{" "}
            {mine.length > 1 ? (
              <select value={form.department_id ?? ""} onChange={(e) => set({ department_id: Number(e.target.value) })} aria-label="Departemen" className={`${selectCls} mt-1`}>
                {mine.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            ) : (
              <b>{mine[0]?.name ?? "departemenmu"}.</b>
            )}
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <button className={btnCls} disabled={busy}>{busy ? "Membuat akun…" : "Tambah anggota"}</button>
          <button type="button" className={btnGhostCls} onClick={onDone}>Batal</button>
        </div>
      </form>
      <aside className="space-y-3 rounded-2xl bg-sky-50/80 p-5 text-sm text-slate-700">
        <h3 className="font-semibold text-blue-950">Yang perlu diketahui</h3>
        <ul className="list-disc space-y-2 pl-4">
          <li>Anggota masuk dengan <b>username</b> dan <b>password</b> ini. Sampaikan langsung ke orangnya.</li>
          <li><b>Kadep</b> melihat dan memberi tugas ke staff departemennya. <b>Staff</b> hanya melihat tugas dan laporannya sendiri.</li>
          <li>Setiap anggota otomatis dapat meja di Kantor.</li>
          <li>Lupa password? Reset dari tab Daftar.</li>
        </ul>
      </aside>
    </Card>
  );
}

function Departments({ store }: { store: Store }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return (
    <Card className="p-6">
      <ul className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {store.departments.map((d) => {
          const members = store.people.filter((p) => p.department_id === d.id);
          const own = members.find((p) => p.role === "kadep");
          return (
            <li key={d.id} className="rounded-2xl border border-white/80 bg-white/60 p-4">
              <div className="font-semibold text-blue-950">{d.name}</div>
              <div className="mt-0.5 text-sm text-slate-700">
                {members.length} anggota · Kadep: {own?.name ?? "belum ada"}
              </div>
              {(!own || d.acting_head) && (
                <label className="mt-2 block text-xs font-medium text-slate-700">
                  Dipimpin sementara oleh
                  <select value={d.acting_head ?? ""} onChange={async (e) => setError((await store.setActingHead(d.id, e.target.value || null)) ?? "")} className={`${selectCls} mt-1`}>
                    <option value="">Kadiv langsung</option>
                    {store.people.filter((p) => p.role === "kadep").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </label>
              )}
            </li>
          );
        })}
        {store.departments.length === 0 && <li className="text-sm text-slate-700">Belum ada departemen.</li>}
      </ul>
      <form
        className="flex max-w-xl gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const err = await store.addDepartment(name.trim());
          setError(err ?? "");
          if (!err) setName("");
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder="cth: Departemen IT" aria-label="Nama departemen baru" className={inputCls} />
        <button className={`${btnCls} shrink-0`} disabled={!name.trim()}>+ Departemen</button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </Card>
  );
}

type Tone = "green" | "red" | "amber" | "blue" | "gray";
type LogRow = [tone: Tone, action: string, object: string, note?: string];
const absence = (e: LogEntry) => ABSENCE_LABEL[e.detail.jenis as AbsenceKind] ?? String(e.detail.jenis);
const range = (e: LogEntry) => `${fmtDate(String(e.detail.mulai))}${e.detail.selesai && e.detail.selesai !== e.detail.mulai ? ` – ${fmtDate(String(e.detail.selesai))}` : ""}`;

// One activity as table cells: what happened, to what, and the details.
const ACTION: Record<string, (e: LogEntry, who: string, title: string) => LogRow> = {
  tugas_dibuat: (e, who) => ["green", "Tugas baru", String(e.detail.judul), e.actor === e.subject ? "Tugas sampingan" : `Untuk ${who}`],
  tugas_dihapus: (e, who) => ["red", "Hapus tugas", String(e.detail.judul), `Milik ${who}`],
  tugas_dialihkan: (_e, who, title) => ["blue", "Alihkan tugas", title, `Ke ${who}`],
  status_diubah: (e, _w, title) => ["blue", "Ubah status", title, `${e.detail.dari} → ${e.detail.ke}`],
  mulai_diubah: (e, _w, title) => ["amber", "Ubah tanggal mulai", title, `${fmtDate(String(e.detail.dari))} → ${fmtDate(String(e.detail.ke))}`],
  tenggat_diubah: (e, _w, title) => ["amber", "Ubah tenggat", title, `${e.detail.dari ? fmtDate(String(e.detail.dari)) : "Tanpa tenggat"} → ${e.detail.ke ? fmtDate(String(e.detail.ke)) : "tanpa tenggat"}`],
  lampiran_ditambah: (e, _w, title) => ["green", e.detail.jenis === "file" ? "Lampirkan file" : "Lampirkan link", title, String(e.detail.judul)],
  lampiran_dihapus: (e, _w, title) => ["red", "Hapus lampiran", title, String(e.detail.judul)],
  checkpoint_ditambah: (e, _w, title) => ["green", "Checkpoint baru", title, String(e.detail.judul)],
  checkpoint_dihapus: (e, _w, title) => ["red", "Hapus checkpoint", title, String(e.detail.judul)],
  checkpoint_selesai: (e, _w, title) => ["green", "Centang checkpoint", title, String(e.detail.judul)],
  justifikasi_ditulis: (e, _w, title) => ["red", "Justifikasi telat", title, `${e.detail.checkpoint ? `${e.detail.checkpoint}: ` : ""}${e.detail.alasan}`],
  justifikasi_rka: (e) => ["red", "Justifikasi RKA", String(e.detail.judul), String(e.detail.alasan)],
  checkpoint_dibatalkan: (e, _w, title) => ["amber", "Batal centang", title, String(e.detail.judul)],
  komentar_ditambah: (e, _w, title) => ["blue", "Komentar", title, String(e.detail.judul)],
  komentar_dihapus: (e, _w, title) => ["red", "Hapus komentar", title, String(e.detail.judul)],
  rencana_dibuat: (e) => ["green", "RKA baru", String(e.detail.judul)],
  rencana_diubah: (e) => ["amber", "Jadwal RKA ditetapkan", String(e.detail.judul), e.detail.mulai ? `Jadwal ${fmtDate(String(e.detail.mulai))} – ${fmtDate(String(e.detail.sampai))}` : "Tanpa jadwal"],
  rencana_dihapus: (e) => ["red", "Hapus RKA", String(e.detail.judul), e.detail.mulai ? `Jadwal ${fmtDate(String(e.detail.mulai))} – ${fmtDate(String(e.detail.sampai))}` : undefined],
  rka_tugas_diubah: (e, _w, title) => ["amber", "Pindah RKA", title, `${e.detail.dari ?? "Di luar RKA"} → ${e.detail.ke ?? "Di luar RKA"}`],
  target_dibuat: (e) => ["green", "Tugas inti baru", String(e.detail.judul)],
  target_dihapus: (e) => ["red", "Hapus tugas inti", String(e.detail.judul)],
  laporan_dikirim: () => ["blue", "Kirim update", "Update progres"],
  ai_diminta: (e, who) =>
    e.detail.jenis === "perbaiki_catatan" ? ["gray", "Minta AI", "Catatan sendiri", "Perbaiki kalimat"] : ["gray", "Minta AI", who, e.detail.jenis === "rekap_anggota" ? "Rekap anggota" : "Rapikan laporan"],
  anggota_ditambah: (e) => ["green", "Anggota baru", String(e.detail.nama), ROLE_LABEL[e.detail.peran as Role] ?? String(e.detail.peran)],
  kadep_sementara_diatur: (e, who) => ["blue", e.detail.aktif ? "Atur Kadep sementara" : "Cabut Kadep sementara", String(e.detail.departemen), who],
  anggota_dipindah: (e, who) => ["blue", "Pindah departemen", who, `${e.detail.dari} → ${e.detail.ke}`],
  anggota_dinonaktifkan: (_e, who) => ["red", "Nonaktifkan anggota", who],
  anggota_diaktifkan: (_e, who) => ["green", "Aktifkan anggota", who],
  password_direset: (_e, who) => ["amber", "Reset password", who],
  libur_ditambah: (e) => ["green", "Hari libur baru", String(e.detail.nama), fmtDate(String(e.detail.tanggal))],
  libur_dihapus: (e) => ["red", "Hapus hari libur", String(e.detail.nama), fmtDate(String(e.detail.tanggal))],
  izin_dicatat: (e, who) => ["blue", "Catat izin", who, `${absence(e)}, ${range(e)}`],
  izin_diajukan: (e, who) => ["amber", "Ajukan izin", who, `${absence(e)}, ${range(e)}`],
  izin_disetujui: (e, who) => ["green", "Setujui izin", who, `${absence(e)}, ${range(e)}`],
  izin_ditolak: (e, who) => ["red", "Tolak izin", who, `${absence(e)}, ${range(e)}`],
  izin_dihapus: (e, who) => ["red", "Hapus izin", who, `${absence(e)}, ${range(e)}`],
};

export function ActivityLog({ store, viewer }: Props) {
  const [view, setView] = useState<"work" | "log">("work");
  const name = (id: string | null) => (id ? (store.people.find((p) => p.id === id)?.name ?? "Anggota nonaktif") : "Admin");
  const taskTitle = (id: number | null) => store.tasks.find((t) => t.id === id)?.title ?? "Tugas sudah dihapus";
  return (
    <>
      <PageHeader title="Aktivitas" desc={view === "work" ? "Rekap pekerjaan tim: siapa mengerjakan apa, kapan, dan sampai mana." : "Dicatat otomatis oleh database setiap ada perubahan penting. 300 kejadian terakhir."}>
        <Tabs value={view} onChange={setView} items={[["work", "Rekap pekerjaan"], ["log", "Log sistem"]]} />
      </PageHeader>
      {view === "work" ? <WorkRecap store={store} viewer={viewer} /> : store.logs.length === 0 ? (
        <Empty>Belum ada aktivitas.</Empty>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-700">
              <tr>
                {["Waktu", "Nama", "Aksi", "Tugas / objek", "Keterangan"].map((h) => <th key={h} scope="col" className="px-4 py-2.5 font-semibold">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60">
              {store.logs.map((e) => {
                const [tone, action, object, note] = ACTION[e.action]?.(e, name(e.subject), taskTitle(e.object_id)) ?? ["gray", e.action, "–"];
                return (
                  <tr key={e.id} className="align-top transition hover:bg-sky-50/60">
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-slate-700">
                      <time dateTime={e.created_at}>{new Date(e.created_at).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-blue-950">{name(e.actor)}</td>
                    <td className="whitespace-nowrap px-4 py-3"><Chip tone={tone}>{action}</Chip></td>
                    <td className="px-4 py-3 text-slate-900">{object}</td>
                    <td className="px-4 py-3 text-slate-700">{note ?? "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
