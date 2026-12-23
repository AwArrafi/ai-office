"use client";

import { Fragment, useState } from "react";
import { addDays, type Person, STATUSES, type TaskStatus, today, visiblePeople } from "@/lib/mock";
import type { Store } from "@/lib/store";
import { type WorkFilter, type WorkRow, workRows } from "@/lib/worklog";
import { Avatar, btnGhostCls, Card, Chip, Empty, inputCls, LongText, Progress, selectCls, Stat, StatusPill, Tabs } from "./ui";

type Period = "1" | "7" | "30" | "custom";
const BAR: Record<TaskStatus, string> = { "Belum mulai": "bg-slate-400", Dikerjakan: "bg-blue-600", Terkendala: "bg-amber-500", Selesai: "bg-emerald-600" };
const day = (d: string, opt: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", opt);
const short = (d: string) => day(d, { day: "numeric", month: "short" });
const long = (d: string) => day(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const tasksIn = (rows: WorkRow[]) => new Set(rows.map((r) => r.t.id)).size;

// What the team worked on, from their updates, files and ticks. Every number, chart and row follows the filters;
// clicking a day, status or member in a chart sets that filter.
export function WorkRecap({ store, viewer }: { store: Store; viewer: Person }) {
  const [period, setPeriod] = useState<Period>("7");
  const [custom, setCustom] = useState({ from: addDays(today, -13), to: today });
  const [picked, setPicked] = useState<string | null>(null);
  const [who, setWho] = useState("all");
  const [status, setStatus] = useState<WorkFilter["status"]>("all");
  const [kind, setKind] = useState<WorkFilter["kind"]>("all");
  const [q, setQ] = useState("");

  const team = visiblePeople(viewer, store.people);
  const person = (id: string) => [...store.people, ...store.former].find((p) => p.id === id);
  const range = period === "custom" ? custom : { from: addDays(today, 1 - Number(period)), to: today };
  const filter: WorkFilter = { ...range, who, status, kind, q };
  const get = (patch: Partial<WorkFilter>) => workRows(store.tasks, store.activity, { ...filter, ...patch });
  const scope = picked ? { from: picked, to: picked } : {};

  const rows = get(scope);
  const perDay = new Map<string, number>();
  for (const r of get({})) perDay.set(r.u.date, (perDay.get(r.u.date) ?? 0) + 1);
  // Each chart ignores its own filter, so the other choices stay visible and clickable.
  const forStatus = get({ ...scope, status: "all" });
  const forPeople = get({ ...scope, who: "all" });
  const statusBars = STATUSES.map((s) => ({ key: s as string, label: s as string, n: forStatus.filter((r) => r.u.status === s).length, cls: BAR[s] }));
  const peopleBars = [...new Set([...team.map((p) => p.id), ...forPeople.map((r) => r.t.assignee)])]
    .map((id) => ({ key: id, label: person(id)?.name ?? "Anggota nonaktif", n: forPeople.filter((r) => r.t.assignee === id).length, cls: "bg-blue-600" }))
    .filter((p) => p.n || p.key === who)
    .sort((a, b) => b.n - a.n);

  const changePeriod = (p: Period) => { setPeriod(p); setPicked(null); };
  const changed = picked || who !== "all" || status !== "all" || kind !== "all" || q;
  const reset = () => { setPicked(null); setWho("all"); setStatus("all"); setKind("all"); setQ(""); };
  const groups = [...new Set(rows.map((r) => r.u.date))];

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Tabs value={period} onChange={changePeriod} items={[["1", "Hari ini"], ["7", "7 hari"], ["30", "30 hari"], ["custom", "Pilih tanggal"]]} />
          {period === "custom" && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700 [&>input]:w-auto">
              <input type="date" aria-label="Dari tanggal" value={custom.from} max={custom.to} className={inputCls}
                onChange={(e) => { if (e.target.value && e.target.value <= custom.to) { setCustom({ ...custom, from: e.target.value }); setPicked(null); } }} />
              <span>s.d.</span>
              <input type="date" aria-label="Sampai tanggal" value={custom.to} min={custom.from} max={today} className={inputCls}
                onChange={(e) => { if (e.target.value >= custom.from && e.target.value <= today) { setCustom({ ...custom, to: e.target.value }); setPicked(null); } }} />
            </div>
          )}
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1.5fr_auto]">
          <select value={who} onChange={(e) => setWho(e.target.value)} className={selectCls} aria-label="Filter anggota">
            <option value="all">Semua anggota</option>
            {team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={selectCls} aria-label="Filter status">
            <option value="all">Semua status</option>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={selectCls} aria-label="Filter jenis tugas">
            <option value="all">Semua jenis tugas</option>
            <option value="main">Tugas dari pimpinan</option>
            <option value="side">Tugas sampingan</option>
          </select>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari pekerjaan, cth: printer" aria-label="Cari pekerjaan" className={inputCls} />
          <button type="button" className={btnGhostCls} disabled={!changed} onClick={reset}>Reset</button>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Update progres" value={rows.length} />
        <Stat label="Tugas dikerjakan" value={tasksIn(rows)} />
        <Stat label="Tugas selesai" value={tasksIn(rows.filter((r) => r.u.status === "Selesai"))} tone="green" />
        <Stat label="Tugas terkendala" value={tasksIn(rows.filter((r) => r.u.status === "Terkendala"))} tone={rows.some((r) => r.u.status === "Terkendala") ? "amber" : "default"} />
      </div>

      <div className={`grid gap-4 ${range.from === range.to ? "md:grid-cols-2" : "lg:grid-cols-[2fr_1fr_1fr]"}`}>
        {range.from !== range.to && <DayChart from={range.from} to={range.to} count={perDay} picked={picked} onPick={setPicked} />}
        <BarList title="Status" bars={statusBars} active={status} onPick={(k) => setStatus(k as typeof status)} />
        <BarList title="Per anggota" bars={peopleBars} active={who} onPick={setWho} />
      </div>

      {rows.length === 0 ? (
        <Empty>Tidak ada pekerjaan yang cocok dengan filter ini.</Empty>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-700">
              <tr>
                {["Nama", "Tugas", "Yang dikerjakan", "Status", "Progres"].map((h) => <th key={h} scope="col" className="px-4 py-2.5 font-semibold last:w-40">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {groups.map((date) => {
                const list = rows.filter((r) => r.u.date === date);
                return (
                  <Fragment key={date}>
                    <tr className="border-y border-slate-200/70 bg-sky-100/60">
                      <th colSpan={5} scope="colgroup" className="px-4 py-2 text-xs font-semibold text-blue-950">
                        {long(date)} <span className="font-normal text-slate-700">· {list.length} update</span>
                      </th>
                    </tr>
                    {list.map(({ u, t }) => {
                      const p = person(t.assignee);
                      return (
                        <tr key={u.id} className="border-b border-slate-200/50 align-top transition last:border-0 hover:bg-sky-50/60">
                          <td className="whitespace-nowrap px-4 py-3">
                            <span className="flex items-center gap-2 font-medium text-blue-950">{p && <Avatar person={p} size="sm" />}{p?.name ?? "Anggota nonaktif"}</span>
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900">{t.title} {t.side && <Chip tone="gray">Sampingan</Chip>}</td>
                          <td className="max-w-md px-4 py-3 text-slate-700"><LongText text={u.note} /></td>
                          <td className="whitespace-nowrap px-4 py-3"><StatusPill status={u.status} /></td>
                          <td className="px-4 py-3"><Progress value={u.progress} /></td>
                        </tr>
                      );
                    })}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      <p className="text-xs text-slate-700">Dihitung dari update, file, dan centang checkpoint yang dikirim anggota, bukan dari AI. Klik grafik untuk memfilter, klik lagi untuk batal.</p>
    </div>
  );
}

// Updates per day; click a day to look at only that day.
function DayChart({ from, to, count, picked, onPick }: { from: string; to: string; count: Map<string, number>; picked: string | null; onPick: (d: string | null) => void }) {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const max = Math.max(1, ...count.values());
  const step = Math.ceil(days.length / 8);
  return (
    <Card className="min-w-0 p-5">
      <h2 className="text-sm font-semibold text-blue-950">Update per hari</h2>
      <p className="text-xs text-slate-700">{picked ? `Hanya ${long(picked)}` : `${short(from)} – ${short(to)}, klik batang untuk lihat satu hari`}</p>
      <div className="mt-3 overflow-x-auto overflow-y-hidden">
        <div className="flex h-44" style={{ minWidth: days.length * 12 }}>
          {days.map((d, i) => {
            const n = count.get(d) ?? 0;
            return (
              <button key={d} type="button" disabled={!n} aria-pressed={picked === d} aria-label={`${long(d)}: ${n} update`} title={`${long(d)}: ${n} update`}
                onClick={() => onPick(picked === d ? null : d)}
                className="group flex min-w-0 flex-1 flex-col items-center px-px enabled:cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600">
                <span className="flex w-full flex-1 flex-col items-center justify-end border-b border-slate-300">
                  <span className={`text-xs tabular-nums text-slate-700 ${n && (days.length <= 14 || n === max || picked === d) ? "" : "invisible group-enabled:group-hover:visible group-focus-visible:visible"}`}>{n}</span>
                  <span className={`block w-full max-w-6 rounded-t bg-blue-600 transition group-hover:bg-blue-800 ${picked && picked !== d ? "opacity-30" : ""}`} style={{ height: `${(n / max) * 80}%` }} />
                </span>
                <span className="relative h-5 w-full text-xs text-slate-700">
                  {i % step === 0 && <span className={`absolute top-1 whitespace-nowrap ${i === 0 && days.length > 7 ? "left-0" : "left-1/2 -translate-x-1/2"}`}>{days.length <= 7 ? day(d, { weekday: "short", day: "numeric" }) : step > 1 && i > days.length - step / 2 ? "" : short(d)}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

// Named horizontal bars that double as a filter ("all" = nothing picked).
function BarList({ title, bars, active, onPick }: { title: string; bars: { key: string; label: string; n: number; cls: string }[]; active: string; onPick: (key: string) => void }) {
  const max = Math.max(1, ...bars.map((b) => b.n));
  return (
    <Card className="p-5">
      <h2 className="mb-3 text-sm font-semibold text-blue-950">{title}</h2>
      {bars.length === 0 && <p className="text-sm text-slate-700">Belum ada data.</p>}
      <ul className="space-y-1">
        {bars.map((b) => (
          <li key={b.key}>
            <button type="button" aria-pressed={active === b.key} onClick={() => onPick(active === b.key ? "all" : b.key)}
              className={`-mx-2 block w-[calc(100%+1rem)] rounded-lg px-2 py-1.5 text-left transition hover:bg-sky-100/70 focus-visible:outline-2 focus-visible:outline-blue-600 ${active === b.key ? "bg-sky-100" : active !== "all" ? "opacity-50" : ""}`}>
              <span className="flex justify-between gap-2 text-xs text-slate-800"><span className="truncate">{b.label}</span><span className="font-semibold tabular-nums">{b.n}</span></span>
              <span className="mt-1 block h-2"><span className={`block h-full rounded-r ${b.cls}`} style={{ width: `${(b.n / max) * 100}%` }} /></span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
