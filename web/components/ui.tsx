import type { ReactNode } from "react";
import { DAY, type DeskState, NO_DUE, type Person, type Report, STATE_LABEL, type Task, type TaskStatus, type TaskUpdate, missedDays, today, updatedToday } from "@/lib/mock";

export const DOT: Record<DeskState, string> = { late: "bg-red-500", soon: "bg-amber-500", ok: "bg-emerald-500" };

export const inputCls =
  "block w-full rounded-xl border border-slate-200/80 bg-white/70 px-3 py-2 text-sm shadow-inner shadow-slate-900/[0.02] placeholder:text-slate-500 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-sky-500/15";
// Native select with the browser arrow replaced by a chevron, so it matches the inputs.
export const selectCls = `${inputCls} select-chevron cursor-pointer appearance-none pr-9`;
export const btnCls =
  "inline-flex items-center justify-center gap-1.5 rounded-xl bg-linear-to-r from-sky-600 to-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-blue-700/25 transition hover:from-sky-700 hover:to-blue-800 hover:shadow-lg hover:shadow-blue-600/30 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none";
export const btnGhostCls =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/70 bg-white/60 px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm backdrop-blur transition hover:bg-white/90 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-white/60";

export function StateDot({ state, label = false }: { state: DeskState; label?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[state]}`} aria-hidden={label} title={label ? undefined : STATE_LABEL[state]} />
      {label && STATE_LABEL[state]}
    </span>
  );
}

const PILL: Record<TaskStatus, string> = {
  "Belum mulai": "bg-slate-100 text-slate-700",
  Dikerjakan: "bg-sky-50 text-blue-700 ring-sky-200",
  Terkendala: "bg-amber-50 text-amber-800 ring-amber-200",
  Selesai: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

export function StatusPill({ status }: { status: TaskStatus }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ring-slate-200 ${PILL[status]}`}>{status}</span>;
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/70" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${value === 100 ? "bg-emerald-500" : "bg-linear-to-r from-sky-400 to-blue-600"}`} style={{ width: `${value}%` }} />
      </div>
      <span className="w-9 text-right text-xs tabular-nums text-slate-700">{value}%</span>
    </div>
  );
}

export const fmtDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export function Due({ due, done }: { due: string; done: boolean }) {
  if (due === NO_DUE) return <span className="text-xs text-slate-700">Tanpa tenggat</span>;
  const days = Math.round((Date.parse(due) - Date.parse(today)) / DAY);
  if (done) return <span className="text-xs text-slate-700">Tenggat {fmtDate(due)}</span>;
  const [text, cls] =
    days < 0 ? [`Terlambat ${-days} hari`, "text-red-600 font-medium"]
    : days === 0 ? ["Tenggat hari ini", "text-amber-700 font-medium"]
    : days === 1 ? ["Tenggat besok", "text-amber-700"]
    : [`${days} hari lagi`, "text-slate-600"];
  return <span className={`text-xs ${cls}`} title={fmtDate(due)}>{text}</span>;
}

const AVATAR: Record<Person["role"], string> = {
  kadiv: "bg-linear-to-br from-blue-800 to-blue-950",
  kadep: "bg-linear-to-br from-sky-500 to-blue-700",
  staff: "bg-linear-to-br from-cyan-500 to-sky-700",
};

export function Avatar({ person, size = "md" }: { person: Person; size?: "sm" | "md" }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white shadow-sm ring-2 ring-white/80 ${AVATAR[person.role]} ${size === "sm" ? "h-7 w-7 text-xs" : "h-9 w-9 text-sm"}`}
      aria-hidden
    >
      {person.name[0]}
    </span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`glass rounded-3xl ${className}`}>{children}</div>
  );
}

export function PageHeader({ title, desc, children }: { title: string; desc?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-blue-950">{title}</h1>
        {desc && <p className="mt-1 text-sm text-slate-700">{desc}</p>}
      </div>
      {children}
    </div>
  );
}

const CHIP = {
  blue: "bg-blue-100 text-blue-800",
  green: "bg-emerald-100 text-emerald-800",
  red: "bg-red-100 text-red-800",
  amber: "bg-amber-100 text-amber-900",
  gray: "bg-slate-100 text-slate-700",
};

export function Chip({ tone = "blue", children }: { tone?: keyof typeof CHIP; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${CHIP[tone]}`}>{children}</span>;
}

export function Stat({ label, value, tone = "default", hint, side }: {
  label: string;
  value: ReactNode;
  tone?: "default" | "red" | "amber" | "green";
  hint?: ReactNode;
  side?: ReactNode;
}) {
  const color = { default: "text-blue-950", red: "text-red-600", amber: "text-amber-700", green: "text-emerald-700" }[tone];
  return (
    <Card className="p-5">
      <div className="text-xs font-medium text-slate-700">{label}</div>
      <div className="flex items-end justify-between gap-2">
        <div className={`mt-1 text-3xl font-bold tracking-tight tabular-nums ${color}`}>{value}</div>
        {side}
      </div>
      {hint && <div className="mt-2 text-xs text-slate-700">{hint}</div>}
    </Card>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-3xl border border-dashed border-sky-300/80 bg-white/30 p-6 text-center text-sm text-slate-700">{children}</p>;
}

// Marks text written by the AI. checked: the member read and saved it (possibly edited).
export function AiBadge({ checked = false, label }: { checked?: boolean; label?: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800"
      title="Dibuat AI dari catatan yang ada. Bisa keliru; cek dengan data aslinya."
    >
      ✦ {label ?? (checked ? "Dirapikan AI · sudah dicek" : "Draf AI")}
    </span>
  );
}

// Daily-report status of one task: reported today, and workdays missed so far.
export function UpdateBadge({ task, updates }: { task: Task; updates: TaskUpdate[] }) {
  if (task.status === "Selesai") return null;
  const missed = missedDays(task, updates);
  return (
    <span className="inline-flex flex-wrap gap-1">
      {updatedToday(task.id, updates) ? <Chip tone="green">✓ Lapor hari ini</Chip> : <Chip tone="amber">Belum lapor hari ini</Chip>}
      {missed > 0 && <Chip tone="red">Bolong {missed} hari</Chip>}
    </span>
  );
}

// Day-by-day history of a task, newest first.
export function Timeline({ taskId, updates }: { taskId: number; updates: TaskUpdate[] }) {
  const mine = updates.filter((u) => u.task === taskId).sort((a, b) => b.date.localeCompare(a.date));
  if (mine.length === 0) return <p className="text-sm text-slate-700">Belum ada laporan untuk tugas ini.</p>;
  return (
    <ol className="relative space-y-3 border-l-2 border-sky-200 pl-4">
      {mine.map((u) => (
        <li key={u.id} className="relative">
          <span className="absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-white bg-sky-500 shadow" aria-hidden />
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
            <span className="font-semibold text-blue-950">{u.date === today ? "Hari ini" : fmtDate(u.date)}</span>
            <StatusPill status={u.status} />
            <span className="tabular-nums">{u.progress}%</span>
            {u.aiAssisted && <AiBadge label="Kalimat dibantu AI" />}
          </div>
          <p className="mt-0.5 text-sm text-slate-700">{u.note}</p>
        </li>
      ))}
    </ol>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return (
    <div className="flex rounded-xl border border-white/80 bg-white/50 p-1 text-sm" role="tablist">
      {items.map(([v, label]) => (
        <button
          key={v}
          role="tab"
          aria-selected={value === v}
          onClick={() => onChange(v)}
          className={`rounded-lg px-3 py-1 transition ${value === v ? "bg-white font-semibold text-blue-800 shadow-sm shadow-blue-700/15" : "text-slate-700 hover:bg-white/60 hover:text-slate-900"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

// A day's report: the AI text when there is one (marked as AI), with the raw notes one click away.
export function ReportBody({ report, lines }: { report: Report; lines: string[] }) {
  const raw = (
    <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-700">
      {lines.map((l, i) => <li key={i}>{l}</li>)}
    </ul>
  );
  const ai = report.finalText ?? report.aiDraft;
  if (!ai) return raw;
  return (
    <div className="space-y-2">
      <AiBadge checked={!!report.finalText} />
      <p className="whitespace-pre-line text-sm text-slate-800">{ai}</p>
      <details>
        <summary className="cursor-pointer text-xs font-medium text-slate-700">Catatan asli</summary>
        <div className="mt-2">{raw}</div>
      </details>
    </div>
  );
}
