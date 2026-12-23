// Work recap: which progress updates match the filters. Pure, so it can be tested without the UI.
import { jakartaDate } from "./kpi.ts";
import { addDays, type Checkpoint, NO_DUE, type Task, type TaskStatus, type TaskUpdate } from "./mock.ts";
import type { TaskLink } from "./store.ts";

export type WorkFilter = { from: string; to: string; who: string; status: TaskStatus | "all"; kind: "all" | "main" | "side"; q: string };
export type WorkRow = { u: TaskUpdate; t: Task };

// Newest first. from/to are both inclusive; q searches the note and the task title.
export function workRows(tasks: Task[], updates: TaskUpdate[], f: WorkFilter): WorkRow[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const q = f.q.trim().toLowerCase();
  return updates
    .flatMap((u) => { const t = byId.get(u.task); return t ? [{ u, t }] : []; })
    .filter(({ u, t }) =>
      u.date >= f.from && u.date <= f.to &&
      (f.who === "all" || t.assignee === f.who) &&
      (f.status === "all" || u.status === f.status) &&
      (f.kind === "all" || t.side === (f.kind === "side")) &&
      (!q || `${t.title} ${u.note}`.toLowerCase().includes(q)))
    .sort((a, b) => b.u.date.localeCompare(a.u.date) || Date.parse(b.u.createdAt) - Date.parse(a.u.createdAt) || b.u.id - a.u.id);
}

// One entry in a task's history: a sent update, or a file or tick on its own.
export type Entry = { key: string; day: string; at: string; u?: TaskUpdate; files: TaskLink[]; ticks: Checkpoint[] };
// Files and ticks saved at most this long before an update are part of it (same sitting).
const SITTING = 15 * 60_000;

// Newest first. Nothing added after an update ever joins it: it gets its own entry above.
export function history(updates: TaskUpdate[], files: TaskLink[], checkpoints: Checkpoint[]): Entry[] {
  const notes: Entry[] = updates.map((u) => ({ key: `u${u.id}`, day: u.date, at: u.createdAt, u, files: [], ticks: [] }));
  const own: Entry[] = [];
  const home = (key: string, at: string) => {
    const wait = (n: Entry) => Date.parse(n.at) - Date.parse(at);
    const note = notes.filter((n) => jakartaDate(n.at) === n.day && wait(n) >= 0 && wait(n) <= SITTING).sort((a, b) => wait(a) - wait(b))[0];
    if (note) return note;
    const entry: Entry = { key, day: jakartaDate(at), at, files: [], ticks: [] };
    own.push(entry);
    return entry;
  };
  for (const f of files) home(`f${f.id}`, f.created_at).files.push(f);
  for (const c of checkpoints) if (c.done_at) home(`c${c.id}`, c.done_at).ticks.push(c);
  return [...notes, ...own].sort((a, b) => b.day.localeCompare(a.day) || Date.parse(b.at) - Date.parse(a.at) || (b.u?.id ?? 0) - (a.u?.id ?? 0));
}

// Progress of a task with checkpoints at a moment; undefined when it had none yet.
export function progressAt(at: string, checkpoints: Checkpoint[]): number | undefined {
  const by = (ts: string | null) => ts !== null && Date.parse(ts) <= Date.parse(at);
  const total = checkpoints.filter((c) => by(c.created_at)).length;
  return total ? Math.floor((checkpoints.filter((c) => by(c.done_at)).length * 100) / total) : undefined;
}

// Everything the assignees did, oldest first per task: written updates, plus files and ticks sent without one
// (those get a negative id and a generated note). Attachments and ticks by a leader are not the member's work.
export function activity(tasks: Task[], updates: TaskUpdate[], links: TaskLink[], checkpoints: Checkpoint[]): TaskUpdate[] {
  let id = 0;
  return tasks.flatMap((t) => {
    const own = checkpoints.filter((c) => c.task_id === t.id);
    let last: Pick<TaskUpdate, "progress" | "status"> = { progress: 0, status: "Dikerjakan" };
    return history(
      updates.filter((u) => u.task === t.id),
      links.filter((l) => l.task_id === t.id && l.added_by === t.assignee),
      own.filter((c) => c.done_by === t.assignee),
    ).reverse().map((e): TaskUpdate => {
      if (e.u) return (last = e.u);
      const progress = progressAt(e.at, own) ?? last.progress;
      last = { progress, status: progress === 100 ? "Selesai" : last.status === "Selesai" ? "Dikerjakan" : last.status };
      const note = [...e.files.map((f) => `📎 ${f.title}`), ...e.ticks.map((c) => `✓ Checkpoint selesai: ${c.title}`)].join(" · ");
      return { id: --id, task: t.id, date: e.day, note, ...last, aiAssisted: false, createdAt: e.at };
    });
  });
}

export type Span = "month" | "week";
// First day of the month or week (Monday) a deadline falls in; NO_DUE stays as it is.
export const spanOf = (due: string, by: Span) =>
  due === NO_DUE ? NO_DUE : by === "month" ? `${due.slice(0, 7)}-01` : addDays(due, -((new Date(`${due}T00:00:00Z`).getUTCDay() + 6) % 7));

// Tasks per month or week of their deadline: latest period first, those without a deadline last.
export function byDue<T extends Pick<Task, "due">>(tasks: T[], by: Span): { start: string; tasks: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const t of [...tasks].sort((a, b) => a.due.localeCompare(b.due))) {
    const start = spanOf(t.due, by);
    groups.set(start, [...(groups.get(start) ?? []), t]);
  }
  return [...groups].map(([start, list]) => ({ start, tasks: list }))
    .sort((a, b) => Number(a.start === NO_DUE) - Number(b.start === NO_DUE) || b.start.localeCompare(a.start));
}

// "" means every year, month ("01".."12") or week (its Monday).
export type PeriodPick = { year: string; month: string; week: string };
// Whether a deadline falls in the chosen period; without a deadline only when nothing is chosen.
export const inPeriod = (due: string, p: PeriodPick) =>
  due === NO_DUE
    ? !p.year && !p.month && !p.week
    : (!p.year || due.slice(0, 4) === p.year) && (!p.month || due.slice(5, 7) === p.month) && (!p.week || spanOf(due, "week") === p.week);
