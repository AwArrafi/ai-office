// RKA roadmap: planned schedule next to what actually happened. PRD v2 §12.15.
import { NO_DUE, type TaskStatus } from "./mock.ts";

// A task made from an RKA line; title and assignee are null when the member is in another department (the database hides them).
export type PlanTask = { id: number; plan_id: number | null; title: string | null; assignee: string | null; status: TaskStatus; progress: number; start_date: string; due: string };
// A department id, or all departments together.
export type Room = number | "divisi";

export type Plan = { id: number; title: string; description: string; department_id: number; plan_start: string | null; plan_end: string | null };
export type PlanState = "Belum dikerjakan" | "Berjalan" | "Lewat tenggat" | "Selesai";
// start/due: the real dates set when the plan was started (null before that, or without a deadline).
export type PlanRow = { plan: Plan; state: PlanState; progress: number; assignees: string[]; start: string | null; due: string | null };

// An RKA line is the average of its members' tasks; RKA lines together are the average of those that have tasks.
// Lines without tasks are only a reference and stay out of it. null = nothing started yet.
export const rkaPct = (rows: PlanRow[]) => {
  const started = rows.filter((r) => r.state !== "Belum dikerjakan");
  return started.length ? Math.round(started.reduce((n, r) => n + r.progress, 0) / started.length) : null;
};

// Past its RKA schedule: still open (or never started) after the last day, or finished after it. Needs a justification;
// it does not touch the KPI. doneOn: the day a task was finished, when known.
export function pastSchedule(plan: Plan, tasks: Pick<PlanTask, "id" | "status">[], doneOn: (task: number) => string | undefined, today: string): boolean {
  if (!plan.plan_end) return false;
  const open = !tasks.length || tasks.some((t) => t.status !== "Selesai");
  return open ? today > plan.plan_end : tasks.some((t) => (doneOn(t.id) ?? "") > plan.plan_end!);
}

// Plans that touch the year by their RKA schedule or their real dates; plans without any date are always listed.
export function planRows(plans: Plan[], subs: PlanTask[], year: number, today: string): PlanRow[] {
  const from = `${year}-01-01`, to = `${year}-12-31`;
  const touches = (a: string | null, b: string | null) => a !== null && a <= to && (b ?? a) >= from;
  return plans
    .map((plan): PlanRow => {
      const tasks = subs.filter((s) => s.plan_id === plan.id);
      const dues = tasks.map((t) => t.due).filter((d) => d !== NO_DUE).sort();
      const state: PlanState =
        tasks.length === 0 ? "Belum dikerjakan"
        : tasks.every((t) => t.status === "Selesai") ? "Selesai"
        : tasks.some((t) => t.status !== "Selesai" && t.due < today) ? "Lewat tenggat"
        : "Berjalan";
      return {
        plan, state,
        progress: tasks.length ? Math.round(tasks.reduce((n, t) => n + t.progress, 0) / tasks.length) : 0,
        assignees: tasks.flatMap((t) => (t.assignee ? [t.assignee] : [])),
        start: tasks.map((t) => t.start_date).sort()[0] ?? null,
        due: dues.at(-1) ?? null,
      };
    })
    .filter((r) => touches(r.plan.plan_start, r.plan.plan_end) || touches(r.start, r.due) || (!r.plan.plan_start && !r.start))
    .sort((a, b) => (a.plan.plan_start ?? a.start ?? NO_DUE).localeCompare(b.plan.plan_start ?? b.start ?? NO_DUE) || a.plan.id - b.plan.id);
}

// Where a period sits in a year of 12 equally wide months, as fractions 0..1 (end day included); null when outside.
export function inYear(from: string | null, to: string | null, year: number): { left: number; width: number } | null {
  if (!from) return null;
  const at = (date: string, daysDone: (day: number) => number) => {
    const [y, m, d] = date.split("-").map(Number);
    return y < year ? 0 : y > year ? 1 : (m - 1 + daysDone(d) / new Date(y, m, 0).getDate()) / 12;
  };
  const left = at(from, (d) => d - 1), right = at(to ?? from, (d) => d);
  return right > left ? { left, width: right - left } : null;
}
