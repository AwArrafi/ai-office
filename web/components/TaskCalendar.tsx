"use client";

// Tasks on a calendar by deadline (PRD v2 §12.5): month, week, day or agenda; a click opens the task's detail below.
// Tasks carry a deadline date, no time, so week and day show tasks per day rather than hour slots.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { addDays, NO_DUE, type Task, today } from "@/lib/mock";
import type { Store } from "@/lib/store";
import { btnCls, Card, fmtDate, inputCls, StatusPill, Tabs } from "./ui";

type Mode = "month" | "week" | "day" | "agenda";
const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const TONE = {
  late: "border-red-500 bg-red-50 text-red-900 hover:bg-red-100",
  stuck: "border-amber-500 bg-amber-50 text-amber-900 hover:bg-amber-100",
  open: "border-blue-500 bg-blue-50 text-blue-950 hover:bg-blue-100",
  done: "border-emerald-500 bg-emerald-50 text-emerald-900 hover:bg-emerald-100",
};
const DOT = { late: "bg-red-500", stuck: "bg-amber-500", open: "bg-blue-500", done: "bg-emerald-500" };
const LEGEND: [keyof typeof TONE, string][] = [["late", "Lewat tenggat"], ["stuck", "Terkendala"], ["open", "Berjalan"], ["done", "Selesai"]];
const toneOf = (t: Task): keyof typeof TONE =>
  t.status === "Selesai" ? "done" : t.due < today ? "late" : t.status === "Terkendala" ? "stuck" : "open";
const ORDER = { late: 0, stuck: 1, open: 2, done: 3 };
const fmt = (d: string, opt: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", opt);
const longDay = (d: string) => fmt(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const monday = (d: string) => addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));
const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
const monthEnd = (d: string) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).toISOString().slice(0, 10);
function shiftMonth(d: string, n: number) {
  const x = new Date(`${monthStart(d)}T00:00:00Z`);
  x.setUTCMonth(x.getUTCMonth() + n);
  return x.toISOString().slice(0, 10);
}

export function TaskCalendar({ store, tasks, who = false, onAdd, filters, detail }: {
  store: Store;
  tasks: Task[];
  who?: boolean; // show whose task it is, and search by name
  onAdd?: (due: string) => void; // leaders: a new task due that day
  filters?: ReactNode; // selects shown under the search box
  detail: (t: Task) => ReactNode;
}) {
  const [mode, setMode] = useState<Mode>("month");
  const [anchor, setAnchor] = useState(today);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { if (openId !== null) panel.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [openId]);

  const name = (id: string) => [...store.people, ...store.former].find((p) => p.id === id)?.name ?? "";
  const q = query.trim().toLowerCase();
  const found = tasks.filter((t) => !q || t.title.toLowerCase().includes(q) || (who && name(t.assignee).toLowerCase().includes(q)));
  const byDay = new Map<string, Task[]>();
  for (const t of found) if (t.due !== NO_DUE) byDay.set(t.due, [...(byDay.get(t.due) ?? []), t]);
  for (const list of byDay.values()) list.sort((a, b) => ORDER[toneOf(a)] - ORDER[toneOf(b)] || a.title.localeCompare(b.title));
  const holiday = new Map(store.off.holidays.map((h) => [h.date, h.name]));
  const undated = found.filter((t) => t.due === NO_DUE).length;
  const open = found.find((t) => t.id === openId);

  const week = monday(anchor);
  const grid = mode === "month"
    ? Array.from({ length: Math.ceil((addDaysBetween(monday(monthStart(anchor)), monthEnd(anchor)) + 1) / 7) * 7 }, (_, i) => addDays(monday(monthStart(anchor)), i))
    : Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const title = mode === "week" ? `${fmt(week, { day: "numeric", month: "short" })} – ${fmtDate(addDays(week, 6))}`
    : mode === "day" ? longDay(anchor)
    : fmt(anchor, { month: "long", year: "numeric" });
  const move = (n: number) => setAnchor(mode === "week" ? addDays(anchor, 7 * n) : mode === "day" ? addDays(anchor, n) : shiftMonth(anchor, n));
  const showDay = (d: string) => { setAnchor(d); setMode("day"); };
  const agenda = [...byDay.entries()].filter(([d]) => d >= monthStart(anchor) && d <= monthEnd(anchor)).sort(([a], [b]) => a.localeCompare(b));

  const chip = (t: Task, wrap = false) => (
    <button
      key={t.id}
      onClick={() => setOpenId(t.id)}
      title={`${t.title}${who ? ` · ${name(t.assignee)}` : ""} · ${t.status} · ${t.progress}%`}
      className={`block w-full rounded-md border-l-[3px] px-1.5 py-0.5 text-left text-xs font-medium transition ${wrap ? "line-clamp-3" : "truncate"} ${TONE[toneOf(t)]} ${openId === t.id ? "ring-2 ring-blue-500" : ""}`}
    >
      {who && <span className="font-semibold">{name(t.assignee).split(" ")[0]} · </span>}{t.title}
    </button>
  );
  const row = (t: Task) => (
    <li key={t.id}>
      <button onClick={() => setOpenId(t.id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-white/80 ${openId === t.id ? "bg-white/80 ring-1 ring-blue-300" : ""}`}>
        <span className={`h-9 w-1 shrink-0 rounded-full ${DOT[toneOf(t)]}`} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-blue-950">{t.title}</span>
          <span className="block text-xs text-slate-600">{who && `${name(t.assignee)} · `}Mulai {fmtDate(t.created)}</span>
        </span>
        <span className="hidden w-28 sm:block">
          <span className="block h-1.5 overflow-hidden rounded-full bg-slate-200/80"><span className={`block h-full rounded-full ${DOT[toneOf(t)]}`} style={{ width: `${t.progress}%` }} /></span>
        </span>
        <span className="w-9 text-right text-xs tabular-nums text-slate-600">{t.progress}%</span>
        <StatusPill status={t.status} />
      </button>
    </li>
  );
  const dayNumber = (d: string, faded: boolean) => (
    <button
      onClick={() => showDay(d)}
      aria-label={`Lihat ${longDay(d)}, ${(byDay.get(d) ?? []).length} tugas`}
      className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums transition ${d === today ? "bg-blue-600 text-white" : faded ? "text-slate-400 hover:bg-slate-200/70" : "text-slate-700 hover:bg-slate-200/70"}`}
    >
      {Number(d.slice(8))}
    </button>
  );
  const addButton = (d: string) => onAdd && d >= today && (
    <button
      onClick={() => onAdd(d)}
      aria-label={`Tambah tugas dengan tenggat ${longDay(d)}`}
      className="ml-auto flex h-6 w-6 items-center justify-center rounded-md text-slate-500 opacity-0 transition hover:bg-blue-50 hover:text-blue-700 focus:opacity-100 group-hover:opacity-100"
    >
      +
    </button>
  );

  return (
    <>
      {/* Toolbar: period and navigation, view and new task, search, filters. */}
      <div className="mb-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="min-w-48 text-2xl font-bold capitalize tracking-tight text-blue-950">{title}</h2>
          <div className="flex items-center gap-1.5">
            <button className={NAV} onClick={() => move(-1)} aria-label="Sebelumnya">‹</button>
            <button className={`${NAV} px-3.5 text-sm font-medium`} onClick={() => setAnchor(today)}>Hari ini</button>
            <button className={NAV} onClick={() => move(1)} aria-label="Berikutnya">›</button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={mode} onChange={setMode} items={[["month", "Bulan"], ["week", "Minggu"], ["day", "Hari"], ["agenda", "Agenda"]]} />
          {onAdd && <button className={btnCls} onClick={() => onAdd(anchor >= today ? anchor : today)}>+ Tugas baru</button>}
        </div>
        <label className="relative block">
          <span className="sr-only">Cari tugas</span>
          <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="9" cy="9" r="6" /><path d="m14 14 4 4" strokeLinecap="round" /></svg>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={who ? "Cari tugas atau nama anggota…" : "Cari tugas…"} className={`${inputCls} pl-9`} />
        </label>
        {filters && <div className="flex flex-wrap items-center gap-2 [&>select]:w-full sm:[&>select]:w-48">{filters}</div>}
      </div>

      <Card className="overflow-hidden">
        {mode === "month" || mode === "week" ? (
          <div className="overflow-x-auto">
            <div className="min-w-[720px]">
              <div className="grid grid-cols-7 border-b border-slate-900/10 bg-white/50 text-center text-xs font-semibold text-slate-600">
                {WEEKDAYS.map((w, i) => (
                  <div key={w} className="py-2">{w}{mode === "week" && <span className={`ml-1.5 ${grid[i] === today ? "text-blue-700" : "text-slate-400"}`}>{Number(grid[i].slice(8))}</span>}</div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {grid.map((d, i) => {
                  const list = byDay.get(d) ?? [];
                  const outside = mode === "month" && d.slice(0, 7) !== anchor.slice(0, 7);
                  const rest = i % 7 >= 5 || holiday.has(d);
                  const max = mode === "month" ? 3 : Infinity;
                  return (
                    <div key={d} className={`group border-b border-r border-slate-900/[0.07] p-1.5 [&:nth-child(7n)]:border-r-0 ${mode === "week" ? "min-h-80" : "min-h-28"} ${outside ? "bg-slate-50/40" : rest ? "bg-slate-50/70" : "bg-white/60"}`}>
                      <div className="mb-1 flex items-center gap-1">
                        {mode === "month" && dayNumber(d, outside)}
                        {holiday.has(d) && <span className="truncate text-[10px] font-medium text-red-700" title={holiday.get(d)}>{holiday.get(d)}</span>}
                        {addButton(d)}
                      </div>
                      <div className="space-y-1">
                        {list.slice(0, max).map((t) => chip(t, mode === "week"))}
                        {list.length > max && (
                          <button onClick={() => showDay(d)} className="px-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700">+{list.length - max} lagi</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : mode === "day" ? (
          <div className="p-4">
            <div className="mb-2 flex items-center gap-2 px-3 text-sm text-slate-700">
              <span>{(byDay.get(anchor) ?? []).length} tugas bertenggat {anchor === today ? "hari ini" : "di tanggal ini"}</span>
              {holiday.has(anchor) && <span className="font-medium text-red-700">· {holiday.get(anchor)}</span>}
              {onAdd && anchor >= today && <button className="ml-auto font-semibold text-blue-700 hover:underline" onClick={() => onAdd(anchor)}>+ Tambah tugas di tanggal ini</button>}
            </div>
            {(byDay.get(anchor) ?? []).length === 0
              ? <p className="px-3 py-8 text-center text-sm text-slate-600">Tidak ada tugas bertenggat di tanggal ini.</p>
              : <ul className="space-y-0.5">{(byDay.get(anchor) ?? []).map(row)}</ul>}
          </div>
        ) : (
          <div className="p-4">
            {agenda.length === 0 ? <p className="px-3 py-8 text-center text-sm text-slate-600">Tidak ada tugas bertenggat di bulan ini.</p> : (
              <div className="space-y-4">
                {agenda.map(([d, list]) => (
                  <section key={d}>
                    <h3 className="flex items-center gap-2 border-b border-slate-900/10 px-3 pb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <button className="hover:text-blue-700" onClick={() => showDay(d)}>{longDay(d)}</button>
                      {d === today && <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] text-white">Hari ini</span>}
                      <span className="ml-auto font-normal normal-case tracking-normal">{list.length} tugas</span>
                    </h3>
                    <ul className="mt-1 space-y-0.5">{list.map(row)}</ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-900/10 px-4 py-2.5 text-xs text-slate-600">
          {LEGEND.map(([k, label]) => (
            <span key={k} className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${DOT[k]}`} aria-hidden />{label}</span>
          ))}
          <span className="ml-auto">Tugas ditaruh di tanggal tenggatnya.{undated > 0 && ` ${undated} tugas tanpa tenggat tidak tampil.`}</span>
        </div>
      </Card>

      <div ref={panel} className="scroll-mt-4">
        {open && (
          <Card className="mt-4 p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-blue-950">{open.title}</h3>
                <p className="mt-0.5 text-sm text-slate-700">{who && `${name(open.assignee)} · `}Mulai {fmtDate(open.created)} · Tenggat {open.due === NO_DUE ? "belum ada" : fmtDate(open.due)}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusPill status={open.status} />
                <button className={NAV} onClick={() => setOpenId(null)} aria-label="Tutup detail">✕</button>
              </div>
            </div>
            {detail(open)}
          </Card>
        )}
      </div>
    </>
  );
}

const addDaysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
const NAV = "inline-flex h-9 min-w-9 items-center justify-center rounded-xl border border-slate-300/70 bg-white/70 text-slate-700 shadow-sm transition hover:bg-white";
