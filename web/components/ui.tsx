import { type ReactNode, useState } from "react";
import { DAY, type DaysOff, type DeskState, dayOff, NO_DUE, type Person, STATE_LABEL, type Task, type TaskStatus, type TaskUpdate, QUIET_LIMIT, quietDays, today } from "@/lib/mock";
import { type Look, lookOf } from "@/lib/look";

export const DOT: Record<DeskState, string> = { late: "bg-red-500", soon: "bg-amber-500", ok: "bg-emerald-500" };

export const inputCls =
  "block w-full rounded-xl border border-slate-400/60 bg-white px-3 py-2 text-sm text-slate-900 shadow-inner shadow-slate-900/[0.04] placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-4 focus:ring-sky-500/15";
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
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ring-slate-200 ${PILL[status]}`}>{status}</span>;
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

// Long notes are cut to 3 lines with a toggle; short ones are shown as they are.
export function LongText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  if (text.length <= 200) return <span className="wrap-anywhere">{text}</span>;
  return (
    <>
      <span className={`wrap-anywhere ${open ? "block" : "line-clamp-3"}`}>{text}</span>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-1 text-xs font-semibold text-blue-700 hover:underline">
        {open ? "Tampilkan lebih sedikit" : "Tampilkan selengkapnya"}
      </button>
    </>
  );
}

export const fmtDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export function Due({ due, done }: { due: string; done: boolean }) {
  if (due === NO_DUE) return <span className="whitespace-nowrap text-xs text-slate-700">Tanpa tenggat</span>;
  const days = Math.round((Date.parse(due) - Date.parse(today)) / DAY);
  if (done) return <span className="whitespace-nowrap text-xs text-slate-700">Tenggat {fmtDate(due)}</span>;
  const [text, cls] =
    days < 0 ? [`Terlambat ${-days} hari`, "text-red-600 font-medium"]
    : days === 0 ? ["Tenggat hari ini", "text-amber-700 font-medium"]
    : days === 1 ? ["Tenggat besok", "text-amber-700"]
    : [`${days} hari lagi`, "text-slate-600"];
  return <span className={`whitespace-nowrap text-xs ${cls}`} title={fmtDate(due)}>{text}</span>;
}

const AVATAR_BG: Record<Person["role"], string> = { kadiv: "#c7d5ee", kadep: "#cfe6f7", staff: "#d3eff1" };

export function Avatar({ person, size = "md" }: { person: Person; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      className={`inline-block shrink-0 overflow-hidden rounded-full shadow-sm ring-2 ring-white/80 ${{ sm: "h-7 w-7", md: "h-9 w-9", lg: "h-16 w-16" }[size]}`}
      aria-hidden
    >
      <LookFace look={lookOf(person)} bg={AVATAR_BG[person.role]} />
    </span>
  );
}

// Bust drawing of a look template (same template drives the 3D figure in Office3D).
export function LookFace({ look: l, bg = "#dbe7f3" }: { look: Look; bg?: string }) {
  const s = l.skin, h = l.hairColor, ink = "#2c2c2a";
  const hijab = l.hair === "hijab";
  return (
    <svg viewBox="0 0 80 80" className="block h-full w-full">
      <rect width="80" height="80" fill={bg} />
      {l.hair === "long" && <rect x="22" y="27" width="36" height="38" rx="12" fill={h} />}
      {l.hair === "bob" && <rect x="23" y="25" width="34" height="27" rx="11" fill={h} />}
      <path d="M12 82 Q13 60 40 57 Q67 60 68 82Z" fill={l.shirt} />
      {hijab ? (
        <>
          <path d="M19 82 Q18 58 27 50 L53 50 Q62 58 61 82Z" fill={h} />
          <circle cx="40" cy="35" r="19" fill={h} />
          <ellipse cx="40" cy="37" rx="11.5" ry="13" fill={s} />
        </>
      ) : (
        <>
          <path d="M33 57 L40 67 L47 57Z" fill="#f1f5f9" />
          <rect x="36" y="45" width="8" height="12" rx="3" fill={s} />
          <circle cx="40" cy="35" r="14" fill={s} />
          <circle cx="26.5" cy="36" r="2.6" fill={s} />
          <circle cx="53.5" cy="36" r="2.6" fill={s} />
        </>
      )}
      {l.hair === "short" && <path d="M26 35 Q25 19 40 19 Q55 19 54 35 Q52 26 44 25 Q36 24 30 27 Q27 30 26 35Z" fill={h} />}
      {l.hair === "curly" && [28, 33, 40, 47, 52].map((x, i) => <circle key={x} cx={x} cy={[26, 22, 20, 22, 26][i]} r="5.5" fill={h} />)}
      {(l.hair === "long" || l.hair === "bob") && <path d="M25 37 Q24 19 40 19 Q56 19 55 37 Q51 25 39 26 Q30 27 25 37Z" fill={h} />}
      <circle cx="35" cy="36" r="1.6" fill={ink} />
      <circle cx="45" cy="36" r="1.6" fill={ink} />
      <path d="M32.5 32 Q35 30.8 37.5 32 M42.5 32 Q45 30.8 47.5 32" stroke={hijab ? ink : h} strokeWidth="1.1" fill="none" strokeLinecap="round" opacity=".7" />
      {l.beard && <path d="M27 38 Q28 52 40 52 Q52 52 53 38 Q49 46 40 46 Q31 46 27 38Z" fill={h} />}
      <path d="M36.5 42.5 Q40 45 43.5 42.5" stroke={l.beard ? "#f1e3d3" : ink} strokeWidth="1.3" fill="none" strokeLinecap="round" />
      {l.glasses && (
        <g stroke={ink} strokeWidth="1.2" fill="none">
          <rect x="30.5" y="32.5" width="9" height="7" rx="2.5" />
          <rect x="40.5" y="32.5" width="9" height="7" rx="2.5" />
          <path d="M39.5 35.5 H40.5" />
        </g>
      )}
    </svg>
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

// Marks text written by the AI.
export function AiBadge({ label }: { label: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800"
      title="Dibuat AI dari catatan yang ada. Bisa keliru; cek dengan data aslinya."
    >
      ✦ {label}
    </span>
  );
}

// Last update of one task, and a soft signal when an unfinished task has been quiet for a while (PRD v2 §12.12).
export function UpdateBadge({ task, updates, off }: { task: Task; updates: TaskUpdate[]; off: DaysOff }) {
  if (task.status === "Selesai") return null;
  const last = updates.filter((u) => u.task === task.id).map((u) => u.date).sort().at(-1);
  const quiet = quietDays(task, updates, off);
  const free = dayOff(task.assignee, today, off);
  return (
    <span className="inline-flex flex-wrap gap-1">
      {last === today ? <Chip tone="green">✓ Update hari ini</Chip> : <Chip tone="gray">{last ? `Update terakhir ${fmtDate(last)}` : "Belum ada update"}</Chip>}
      {free && free !== "Akhir pekan" && <Chip tone="gray">{free}</Chip>}
      {quiet >= QUIET_LIMIT && <Chip tone="amber">{quiet} hari kerja tanpa update</Chip>}
    </span>
  );
}

// Day-by-day history of a task, newest first. children renders below each update (its comments).
export function Timeline({ taskId, updates, children }: { taskId: number; updates: TaskUpdate[]; children?: (u: TaskUpdate) => ReactNode }) {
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
          <div className="mt-0.5 text-sm text-slate-700"><LongText text={u.note} /></div>
          {children?.(u)}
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

// A day's report: one line per task update, plus the optional general note.
export function ReportBody({ lines }: { lines: string[] }) {
  return (
    <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-700">
      {lines.map((l, i) => <li key={i}><LongText text={l} /></li>)}
    </ul>
  );
}

// The database refuses changes once a schedule is set, so every way to set one asks first.
export const confirmSchedule = (what: string) =>
  confirm(`Tetapkan jadwal ${what}?\n\nPERINGATAN: setelah disimpan, jadwalnya terkunci dan tidak bisa diubah lagi. Pastikan tanggalnya sudah benar.`);
