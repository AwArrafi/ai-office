import { useState } from "react";
import { addDays, NO_DUE, type Task, today } from "@/lib/mock";
import { byDue, inPeriod, type PeriodPick, type Span, spanOf } from "@/lib/worklog";
import { Chip, fmtDate, selectCls, Tabs } from "./ui";

type Period = { start: string; tasks: Task[]; total: number; done: number; late: number; open: boolean };

const ANY: PeriodPick = { year: "", month: "", week: "" };
// Kind of task: an RKA line's, added by the member themself, or given by a leader outside the RKA.
export type Kind = "all" | "rka" | "side" | "other";
const KINDS: [Kind, string][] = [["all", "Semua jenis"], ["rka", "Tugas RKA"], ["side", "Tugas sampingan"], ["other", "Tugas lain (non-RKA)"]];
export const ofKind = (t: Task, k: Kind) => k === "all" || (k === "rka" ? t.plan !== null : k === "side" ? t.side : t.plan === null && !t.side);

// Tasks per month or week of their deadline, narrowed to a chosen year, month or week. The counts come from `all`,
// so a status filter does not change them. Periods start open when one was chosen, or when they are current or hold
// an overdue task, until the viewer toggles them.
// active (a to-do list): every period starts open and the nearest deadline comes first, so nothing urgent is hidden.
export function usePeriods(shown: Task[], all: Task[], active = false) {
  const [by, setBy] = useState<Span>("month");
  const [pick, setPick] = useState(ANY);
  const [kind, setKind] = useState<Kind>("all");
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const chosen = !!(pick.year || pick.month || pick.week);
  const key = (start: string) => [by, active, pick.year, pick.month, pick.week, kind, start].join();
  const fits = (t: Task) => inPeriod(t.due, pick) && ofKind(t, kind);
  const inside = all.filter(fits);
  const periods: Period[] = byDue(shown.filter(fits), by).map((g) => {
    const whole = inside.filter((t) => spanOf(t.due, by) === g.start);
    const late = whole.filter((t) => t.status !== "Selesai" && t.due < today).length;
    return { ...g, total: whole.length, done: whole.filter((t) => t.status === "Selesai").length, late, open: toggled[key(g.start)] ?? (active || chosen || late > 0 || g.start === spanOf(today, by)) };
  });
  if (active) periods.sort((a, b) => a.start.localeCompare(b.start)); // NO_DUE still ends up last
  return {
    by, periods,
    total: inside.length, // tasks in the chosen period, whatever their status
    toggle: (p: Period) => setToggled({ ...toggled, [key(p.start)]: !p.open }),
    filter: { by, setBy, pick, setPick, kind, setKind, all },
  };
}

// Month or week grouping, then the year, month and (per week) week to show. Meant for a flex row.
export function PeriodFilter({ by, setBy, pick, setPick, kind, setKind, all }: {
  by: Span; setBy: (by: Span) => void; pick: PeriodPick; setPick: (p: PeriodPick) => void; kind: Kind; setKind: (k: Kind) => void; all: Task[];
}) {
  const dues = all.map((t) => t.due).filter((d) => d !== NO_DUE);
  const latest = (list: string[]) => [...new Set(list.filter(Boolean))].sort().reverse();
  const years = latest([...dues.map((d) => d.slice(0, 4)), today.slice(0, 4), pick.year]);
  const weeks = latest([...dues.filter((d) => inPeriod(d, { ...pick, week: "" })).map((d) => spanOf(d, "week")), pick.week]);
  return (
    <>
      <Tabs value={by} onChange={(v) => { setBy(v); setPick({ ...pick, week: "" }); }} items={[["month", "Per bulan"], ["week", "Per minggu"]]} />
      <select value={pick.year} onChange={(e) => setPick({ ...pick, year: e.target.value, week: "" })} className={selectCls} aria-label="Pilih tahun">
        <option value="">Semua tahun</option>
        {years.map((y) => <option key={y}>{y}</option>)}
      </select>
      <select value={pick.month} onChange={(e) => setPick({ ...pick, month: e.target.value, week: "" })} className={selectCls} aria-label="Pilih bulan">
        <option value="">Semua bulan</option>
        {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((m) => (
          <option key={m} value={m}>{new Date(`2026-${m}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long" })}</option>
        ))}
      </select>
      <KindSelect kind={kind} setKind={setKind} />
      {by === "week" && (
        <select value={pick.week} onChange={(e) => setPick({ ...pick, week: e.target.value })} className={selectCls} aria-label="Pilih minggu">
          <option value="">Semua minggu</option>
          {weeks.map((w) => <option key={w} value={w}>{spanLabel(w, "week")}</option>)}
        </select>
      )}
    </>
  );
}

export function KindSelect({ kind, setKind }: { kind: Kind; setKind: (k: Kind) => void }) {
  return (
    <select value={kind} onChange={(e) => setKind(e.target.value as Kind)} className={selectCls} aria-label="Pilih jenis tugas">
      {KINDS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
    </select>
  );
}

// "Desember 2026", or "21 Des – 27 Des 2026".
const spanLabel = (start: string, by: Span) => {
  if (start === NO_DUE) return "Tanpa tenggat";
  const at = (opt: Intl.DateTimeFormatOptions) => new Date(`${start}T00:00:00`).toLocaleDateString("id-ID", opt);
  return by === "month" ? at({ month: "long", year: "numeric" }) : `${at({ day: "numeric", month: "short" })} – ${fmtDate(addDays(start, 6))}`;
};

export function PeriodHead({ period: p, by, onToggle }: { period: Period; by: Span; onToggle: () => void }) {
  return (
    <button type="button" className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 bg-sky-100/70 px-4 py-2.5 text-left text-sm hover:bg-sky-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600" aria-expanded={p.open} onClick={onToggle}>
      <span aria-hidden className="text-xs text-slate-500 transition" style={{ transform: p.open ? "rotate(90deg)" : "" }}>▶</span>
      <span className="font-semibold text-blue-950">{spanLabel(p.start, by)}</span>
      <span className="text-xs text-slate-700">{p.done} dari {p.total} tugas selesai</span>
      {p.late > 0 && <Chip tone="red">{p.late} lewat tenggat</Chip>}
      {p.start === spanOf(today, by) && <Chip>{by === "month" ? "Bulan ini" : "Minggu ini"}</Chip>}
    </button>
  );
}
