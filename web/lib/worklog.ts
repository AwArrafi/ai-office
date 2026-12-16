// Work recap: which progress updates match the filters. Pure, so it can be tested without the UI.
import type { Task, TaskStatus, TaskUpdate } from "./mock.ts";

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
    .sort((a, b) => b.u.date.localeCompare(a.u.date) || b.u.id - a.u.id);
}
