"use client";

// Menus for leaders. Kadep and Kadiv share them; visiblePeople() narrows what each one sees.
import { Fragment, useState } from "react";
import type { View } from "@/app/page";
import { NO_DUE, type Person, ROLE_LABEL, type Role, STATUSES, type TaskStatus, deskState, inDays, missedDays, reportLines, today, visiblePeople } from "@/lib/mock";
import type { LogEntry, Store } from "@/lib/store";
import { AiBadge, Avatar, Card, Chip, DOT, Due, Empty, PageHeader, Progress, Stat, StateDot, StatusPill, Tabs, Timeline, UpdateBadge, btnCls, btnGhostCls, fmtDate, inputCls, selectCls, ReportBody } from "./ui";
import { TaskLinks } from "./TaskLinks";

type Props = { store: Store; viewer: Person; go: (v: View) => void };

// Members a leader manages (everyone visible except themself).
const teamOf = (store: Store, viewer: Person) => visiblePeople(viewer, store.people).filter((p) => p.id !== viewer.id);
const nameOf = (store: Store, id: string | null) => store.people.find((p) => p.id === id)?.name ?? "?";

export function LeadHome({ store, viewer, go }: Props) {
  const team = teamOf(store, viewer);
  const ids = new Set(team.map((p) => p.id));
  const open = store.tasks.filter((t) => ids.has(t.assignee) && t.status !== "Selesai");
  const late = open.filter((t) => t.due < today);
  const stuck = open.filter((t) => t.status === "Terkendala");
  const attention = open.filter((t) => t.due < today || t.status === "Terkendala" || missedDays(t, store.updates) > 0);
  const staff = team.filter((p) => p.role === "staff");
  const reports = store.reports.filter((r) => r.date === today && staff.some((p) => p.id === r.person));
  const notReported = staff.filter((p) => !reports.some((r) => r.person === p.id));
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Anggota" value={team.length} hint={<Chip>{staff.length} staff{leads ? ` · ${leads} kadep` : ""}</Chip>} />
        <Stat label="Tugas aktif" value={open.length} hint={<Chip tone="gray">{open.filter((t) => t.status === "Dikerjakan").length} sedang dikerjakan</Chip>} />
        <Stat
          label="Lewat tenggat"
          value={late.length}
          tone={late.length ? "red" : "default"}
          hint={stuck.length ? <Chip tone="amber">{stuck.length} terkendala</Chip> : <Chip tone="green">Tidak ada kendala</Chip>}
        />
        <Stat
          label="Laporan hari ini"
          value={<>{reports.length}<span className="text-lg text-slate-600">/{staff.length}</span></>}
          hint={
            <>
              <Progress value={staff.length ? Math.round((reports.length / staff.length) * 100) : 0} />
              <span className="mt-1 block">{notReported.length ? `${notReported.length} staff belum lapor` : "Semua sudah lapor"}</span>
            </>
          }
        />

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
                  {missedDays(t, store.updates) > 0 && <Chip tone="red">Bolong {missedDays(t, store.updates)} hari</Chip>}
                  <StatusPill status={t.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5 sm:col-span-2">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-blue-950">Laporan hari ini</h2>
          </div>
          {reports.length === 0 && <p className="py-2 text-sm text-slate-700">Belum ada laporan masuk.</p>}
          <ul className="divide-y divide-slate-900/5">
            {reports.map((r) => {
              const p = team.find((x) => x.id === r.person)!;
              return (
                <li key={r.id} className="flex gap-2.5 py-2.5 text-sm">
                  <Avatar person={p} size="sm" />
                  <div className="min-w-0">
                    <div className="font-semibold">{p.name}</div>
                    <p className="line-clamp-2 text-slate-700">{reportLines(r, store.updates, store.tasks).join(" · ")}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          {notReported.length > 0 && (
            <div className="mt-2 flex items-center gap-3 border-t border-slate-900/5 pt-3 text-sm text-slate-700">
              Belum lapor:
              <span className="flex -space-x-2">
                {notReported.map((p) => <span key={p.id} title={p.name}><Avatar person={p} size="sm" /></span>)}
              </span>
              <button className="ml-auto text-sm font-semibold text-blue-700 hover:underline" onClick={() => go("reports")}>Laporan tim →</button>
            </div>
          )}
        </Card>

        <Card className="flex flex-wrap items-center gap-4 p-5 sm:col-span-2 lg:col-span-4">
          <div className="flex gap-1.5" aria-hidden>
            {states.map((st, i) => <span key={i} className={`h-3 w-3 rounded-full ring-2 ring-white ${DOT[st]}`} />)}
          </div>
          <div>
            <h2 className="font-semibold text-blue-950">Kantor 3D</h2>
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
  // A task counts on the day its daily update first said "Selesai".
  const teamTasks = new Set(store.tasks.filter((t) => ids.has(t.assignee)).map((t) => t.id));
  const doneOn = new Map<number, string>();
  for (const u of [...store.updates].sort((a, b) => a.date.localeCompare(b.date))) {
    if (u.status === "Selesai" && teamTasks.has(u.task) && !doneOn.has(u.task)) doneOn.set(u.task, u.date);
  }
  const days = Array.from({ length: Number(range) }, (_, i) => {
    const date = inDays(i + 1 - Number(range));
    return { date, done: [...doneOn.values()].filter((d) => d === date).length };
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
          <p className="text-xs text-slate-700">Tugas selesai per hari (dari laporan harian)</p>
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
  const ids = new Set(team.map((p) => p.id));
  const [who, setWho] = useState<string>("all");
  const [status, setStatus] = useState<TaskStatus | "open" | "all">("open");
  const [showForm, setShowForm] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const shown = store.tasks
    .filter((t) => ids.has(t.assignee))
    .filter((t) => who === "all" || t.assignee === who)
    .filter((t) => (status === "all" ? true : status === "open" ? t.status !== "Selesai" : t.status === status))
    .sort((a, b) => a.due.localeCompare(b.due));

  return (
    <>
      <PageHeader title="Tugas Tim" desc="Tugas boleh berhari-hari; staff wajib lapor progres tiap hari kerja. Klik baris untuk riwayat & ubah tenggat.">
        <button className={btnCls} onClick={() => setShowForm((v) => !v)}>{showForm ? "Tutup" : "+ Tugas baru"}</button>
      </PageHeader>

      {showForm && <NewTask store={store} team={team} onDone={() => setShowForm(false)} />}

      <div className="mb-3 grid gap-2 sm:grid-cols-[220px_200px]">
        <select value={who} onChange={(e) => setWho(e.target.value)} className={selectCls} aria-label="Filter anggota">
          <option value="all">Semua anggota</option>
          {team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={selectCls} aria-label="Filter status">
          <option value="open">Belum selesai</option>
          <option value="all">Semua status</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {shown.length === 0 ? (
        <Empty>Tidak ada tugas yang cocok.</Empty>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-white/70 bg-white/40 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-medium">Tugas</th>
                <th className="px-4 py-2.5 font-medium">Anggota</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="w-40 px-4 py-2.5 font-medium">Progres</th>
                <th className="px-4 py-2.5 font-medium">Laporan harian</th>
                <th className="px-4 py-2.5 font-medium">Tenggat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60">
              {shown.map((t) => (
                <Fragment key={t.id}>
                  <tr className="cursor-pointer transition hover:bg-white/40" onClick={() => setOpenId(openId === t.id ? null : t.id)}>
                    <td className="px-4 py-3 font-medium">
                      <button className="text-left hover:text-blue-700" aria-expanded={openId === t.id}>
                        <span aria-hidden className="mr-1.5 inline-block text-xs text-slate-400 transition" style={{ transform: openId === t.id ? "rotate(90deg)" : "" }}>▶</span>
                        {t.title}
                      </button>
                      {t.side && <span className="ml-2"><Chip tone="gray">Sampingan</Chip></span>}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{nameOf(store, t.assignee)}</td>
                    <td className="px-4 py-3"><StatusPill status={t.status} /></td>
                    <td className="px-4 py-3"><Progress value={t.progress} /></td>
                    <td className="px-4 py-3"><UpdateBadge task={t} updates={store.updates} /></td>
                    <td className="px-4 py-3"><Due due={t.due} done={t.status === "Selesai"} /></td>
                  </tr>
                  {openId === t.id && (
                    <tr className="bg-white/30">
                      <td colSpan={6} className="px-4 py-4">
                        <div className="grid gap-5 md:grid-cols-[240px_1fr]">
                          <div className="space-y-3 text-sm">
                            {t.description && <p className="text-slate-700">{t.description}</p>}
                            <p className="text-xs text-slate-700">Mulai {fmtDate(t.created)}</p>
                            <DueEditor store={store} id={t.id} due={t.due} min={t.created} />
                            <div>
                              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-700">Lampiran</h3>
                              <TaskLinks store={store} task={t.id} me={viewer.id} leader />
                            </div>
                          </div>
                          <div>
                            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-700">Riwayat laporan</h3>
                            <Timeline taskId={t.id} updates={store.updates} />
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}

// Deadline edit for leaders; saved on button press so half-typed dates never reach the database.
function DueEditor({ store, id, due, min }: { store: Store; id: number; due: string; min: string }) {
  const [value, setValue] = useState(due === NO_DUE ? "" : due);
  const [msg, setMsg] = useState("");
  return (
    <form
      className="space-y-1"
      onSubmit={async (e) => {
        e.preventDefault();
        const err = await store.setDue(id, value);
        setMsg(err ?? "Tenggat disimpan ✓");
      }}
    >
      <label className="block text-xs font-medium text-slate-700" htmlFor={`due-${id}`}>Tenggat (diatur pimpinan)</label>
      <div className="flex gap-2">
        <input id={`due-${id}`} type="date" value={value} min={min} required onChange={(e) => { setValue(e.target.value); setMsg(""); }} className={inputCls} />
        <button className={`${btnGhostCls} shrink-0`} disabled={!value || value === due}>Simpan</button>
      </div>
      {msg && <p className={`text-xs ${msg.endsWith("✓") ? "text-emerald-700" : "text-red-700"}`}>{msg}</p>}
    </form>
  );
}

function NewTask({ store, team, onDone }: { store: Store; team: Person[]; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [assignee, setAssignee] = useState(team[0]?.id ?? "");
  const [due, setDue] = useState(inDays(7));
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (team.length === 0) return <Empty>Belum ada anggota untuk diberi tugas.</Empty>;
  return (
    <Card className="mb-5 p-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim() || !assignee || busy) return;
          setBusy(true);
          const err = await store.addTask({ title: title.trim(), assignee, due, description: description.trim() });
          setBusy(false);
          if (err) setError(err);
          else onDone();
        }}
        className="grid gap-3 sm:grid-cols-[1fr_180px_170px_auto] sm:items-end"
      >
        <label className="text-xs text-slate-600">
          Judul tugas
          <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="cth: Ganti access point lantai 2" className={`${inputCls} mt-1`} autoFocus />
        </label>
        <label className="text-xs text-slate-600">
          Untuk
          <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className={`${selectCls} mt-1`}>
            {team.map((p) => <option key={p.id} value={p.id}>{p.name} · {ROLE_LABEL[p.role]}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Tenggat
          <input type="date" value={due} min={today} onChange={(e) => setDue(e.target.value)} required className={`${inputCls} mt-1`} />
        </label>
        <button className={btnCls} disabled={!title.trim() || busy}>{busy ? "Menyimpan…" : "Simpan"}</button>
        <label className="text-xs text-slate-600 sm:col-span-4">
          Rincian <span className="text-slate-600">(opsional)</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Apa yang diharapkan, batasan, kontak terkait" className={`${inputCls} mt-1`} />
        </label>
        {error && <p role="alert" className="text-sm text-red-700 sm:col-span-4">{error}</p>}
      </form>
    </Card>
  );
}

export function TeamReports({ store, viewer }: Props) {
  const team = teamOf(store, viewer).filter((p) => p.role === "staff" || viewer.role === "kadiv");
  const [date, setDate] = useState(today);
  const [recapFor, setRecapFor] = useState<string | null>(null);
  const byPerson = new Map(store.reports.filter((r) => r.date === date).map((r) => [r.person, r]));
  const done = team.filter((p) => byPerson.has(p.id)).length;

  return (
    <>
      <PageHeader title="Laporan Tim" desc={`${done} dari ${team.length} anggota sudah lapor · ${fmtDate(date)}`}>
        <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} className={`${inputCls} sm:w-44`} aria-label="Tanggal laporan" />
      </PageHeader>

      <div className="space-y-3">
        {team.map((p) => {
          const r = byPerson.get(p.id);
          return (
            <Card key={p.id} className="p-4">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar person={p} />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-slate-600">{p.title}</div>
                </div>
                {!r && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">Belum lapor</span>}
                <button className={`${btnGhostCls} px-2.5 py-1 text-xs`} aria-expanded={recapFor === p.id} onClick={() => setRecapFor(recapFor === p.id ? null : p.id)}>
                  ✦ Rekap AI
                </button>
              </div>
              {r && (
                <div className="mt-3 border-t border-slate-900/5 pt-3">
                  <ReportBody report={r} lines={reportLines(r, store.updates, store.tasks)} />
                </div>
              )}
              {recapFor === p.id && <RecapPanel store={store} person={p} />}
            </Card>
          );
        })}
        {team.length === 0 && <Empty>Belum ada anggota.</Empty>}
      </div>
    </>
  );
}

// AI recap of one member over 7 or 30 days; the latest one stays visible until a new one is made.
function RecapPanel({ store, person }: { store: Store; person: Person }) {
  const [busy, setBusy] = useState<7 | 30 | null>(null);
  const [error, setError] = useState("");
  const latest = store.recaps.find((j) => j.target === person.id && j.status === "selesai");
  const ask = async (days: 7 | 30) => {
    setBusy(days);
    setError((await store.recap(person.id, days)) ?? "");
    setBusy(null);
  };
  return (
    <div className="mt-3 space-y-3 rounded-2xl bg-violet-50/70 p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium text-blue-950">Buat rekap {person.name}:</span>
        {([7, 30] as const).map((d) => (
          <button key={d} className={`${btnGhostCls} px-2.5 py-1 text-xs`} disabled={busy !== null} onClick={() => ask(d)}>
            {busy === d ? "AI sedang menulis…" : `${d} hari terakhir`}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {latest ? (
        <div className="space-y-2">
          <AiBadge label={`Rekap AI · ${fmtDate(latest.period_start)} – ${fmtDate(latest.period_end)}`} />
          <p className="whitespace-pre-line text-sm text-slate-800">{latest.result}</p>
          <p className="text-xs text-slate-700">Dibuat AI dari catatan harian. Cek dengan riwayat tugasnya sebelum dipakai untuk penilaian.</p>
        </div>
      ) : (
        <p className="text-sm text-slate-700">Belum ada rekap. Klik <b>7 hari terakhir</b> atau <b>30 hari terakhir</b> di atas untuk membuatnya (sekitar 5–10 detik).</p>
      )}
    </div>
  );
}

export function Members({ store, viewer }: Props) {
  const team = teamOf(store, viewer);
  const [tab, setTab] = useState<"list" | "add" | "div">("list");
  const tabs: [typeof tab, string][] = [["list", `Daftar (${team.length})`], ["add", "+ Tambah"]];
  if (viewer.role === "kadiv") tabs.push(["div", `Departemen (${store.departments.length})`]);
  return (
    <>
      <PageHeader title="Anggota" desc="Akun dibuat di sini (tanpa pendaftaran umum). Setiap anggota otomatis dapat meja di kantor 3D.">
        <Tabs value={tab} onChange={setTab} items={tabs} />
      </PageHeader>
      {tab === "add" && <AddMember store={store} viewer={viewer} onDone={() => setTab("list")} />}
      {tab === "div" && <Departments store={store} />}
      {tab === "list" &&
        (team.length === 0 ? (
          <Empty>Belum ada anggota. Tambahkan lewat tab “+ Tambah”.</Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {team.map((p) => <MemberCard key={p.id} store={store} person={p} />)}
          </div>
        ))}
    </>
  );
}

function MemberCard({ store, person: p }: { store: Store; person: Person }) {
  const [mode, setMode] = useState<"" | "password">("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const open = store.tasks.filter((t) => t.assignee === p.id && t.status !== "Selesai").length;
  const department = store.departments.find((d) => d.id === p.department_id)?.name;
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
  const [form, setForm] = useState({ name: "", username: "", password: "", title: "Staff", role: "staff" as Role, gender: "l" as "l" | "p", department_id: store.departments[0]?.id ?? null });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const departmentName = store.departments.find((d) => d.id === viewer.department_id)?.name;

  if (isKadiv && store.departments.length === 0) return <Empty>Buat departemen dulu di tab “Departemen”, baru tambah Kadep dan staff.</Empty>;
  return (
    <Card className="grid gap-6 p-6 lg:grid-cols-[1fr_300px]">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const err = await store.addMember({ ...form, department_id: isKadiv ? form.department_id : viewer.department_id });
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
          <p className="text-sm text-slate-700">Ditambahkan sebagai <b>staff</b> di <b>{departmentName ?? "departemenmu"}</b>.</p>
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
          <li>Setiap anggota otomatis dapat meja di Kantor 3D.</li>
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
          return (
            <li key={d.id} className="rounded-2xl border border-white/80 bg-white/60 p-4">
              <div className="font-semibold text-blue-950">{d.name}</div>
              <div className="mt-0.5 text-sm text-slate-700">
                {members.length} anggota · Kadep: {members.find((p) => p.role === "kadep")?.name ?? "belum ada"}
              </div>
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

const ACTION: Record<string, (e: LogEntry, who: string, title: string) => string> = {
  tugas_dibuat: (e, who) => (e.actor === e.subject ? `menambah tugas sampingan “${e.detail.judul}”` : `memberi tugas “${e.detail.judul}” ke ${who}`),
  tugas_dihapus: (e, who) => `menghapus tugas “${e.detail.judul}” milik ${who}`,
  lampiran_ditambah: (e, _w, title) => `melampirkan link “${e.detail.judul}” di “${title}”`,
  lampiran_dihapus: (e, _w, title) => `menghapus lampiran “${e.detail.judul}” dari “${title}”`,
  tenggat_diubah: (e, _w, title) => `mengubah tenggat “${title}” dari ${e.detail.dari ? fmtDate(String(e.detail.dari)) : "tanpa tenggat"} ke ${fmtDate(String(e.detail.ke))}`,
  status_diubah: (e, _w, title) => `status “${title}”: ${e.detail.dari} → ${e.detail.ke}`,
  tugas_dialihkan: (_e, who, title) => `mengalihkan “${title}” ke ${who}`,
  laporan_dikirim: () => "mengirim laporan harian",
  ai_diminta: (e, who) =>
    e.detail.jenis === "perbaiki_catatan" ? "meminta AI memperbaiki kalimat catatannya" : `meminta AI ${e.detail.jenis === "rekap_anggota" ? "merekap" : "merapikan laporan"} ${who}`,
  anggota_ditambah: (e) => `menambahkan anggota ${e.detail.nama} (${ROLE_LABEL[e.detail.peran as Role] ?? e.detail.peran})`,
  anggota_dinonaktifkan: (_e, who) => `menonaktifkan ${who}`,
  anggota_diaktifkan: (_e, who) => `mengaktifkan kembali ${who}`,
  password_direset: (_e, who) => `mereset password ${who}`,
};

export function ActivityLog({ store }: Props) {
  const name = (id: string | null) => (id ? (store.people.find((p) => p.id === id)?.name ?? "anggota nonaktif") : "Admin");
  const taskTitle = (id: number | null) => store.tasks.find((t) => t.id === id)?.title ?? "tugas";
  return (
    <>
      <PageHeader title="Aktivitas" desc="Dicatat otomatis oleh database setiap ada perubahan penting. 300 kejadian terakhir." />
      {store.logs.length === 0 ? (
        <Empty>Belum ada aktivitas.</Empty>
      ) : (
        <Card className="p-2">
          <ol className="divide-y divide-slate-900/5">
            {store.logs.map((e) => (
              <li key={e.id} className="flex gap-3 px-3 py-2.5 text-sm">
                <time className="w-28 shrink-0 text-xs tabular-nums text-slate-700" dateTime={e.created_at}>
                  {new Date(e.created_at).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </time>
                <span className="text-slate-800">
                  <b className="font-semibold text-blue-950">{name(e.actor)}</b> {(ACTION[e.action] ?? ((x) => x.action))(e, name(e.subject), taskTitle(e.object_id))}
                </span>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </>
  );
}
