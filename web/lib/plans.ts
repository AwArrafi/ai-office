// RKA roadmap: planned schedule next to what actually happened. PRD v2 §12.15.
import { NO_DUE } from "./mock.ts";
import type { TargetTask } from "./targets.ts";

export type Plan = { id: number; title: string; description: string; department_id: number; target_id: number | null; plan_start: string | null; plan_end: string | null };
export type PlanState = "Belum dikerjakan" | "Berjalan" | "Lewat tenggat" | "Selesai";
// start/due: the real dates set when the plan was started (null before that, or without a deadline).
export type PlanRow = { plan: Plan; state: PlanState; progress: number; assignees: string[]; start: string | null; due: string | null };

// Plans that touch the year by their RKA schedule or their real dates; plans without any date are always listed.
export function planRows(plans: Plan[], subs: TargetTask[], year: number, today: string): PlanRow[] {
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

// Where a period sits in the year, as fractions 0..1 of its width (end day included); null when outside.
export function inYear(from: string | null, to: string | null, year: number): { left: number; width: number } | null {
  if (!from) return null;
  const first = Date.UTC(year, 0, 1), span = Date.UTC(year + 1, 0, 1) - first;
  const left = Math.max(0, (Date.parse(from) - first) / span);
  const right = Math.min(1, (Date.parse(to ?? from) + 86_400_000 - first) / span);
  return right > left ? { left, width: right - left } : null;
}
