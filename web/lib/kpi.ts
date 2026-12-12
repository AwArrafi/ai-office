// Work indicators for one member, computed from tasks and daily updates only (never from AI). PRD v2 §12.4.
import { type DaysOff, NO_DUE, type Task, type TaskUpdate, addDays, mustReport } from "./mock.ts";

export type Kpi = {
  done: number; // tasks finished in the period
  onTime: number | null; // % of finished tasks with a deadline that met it
  avgLate: number | null; // mean days past the deadline, over the late ones
  reportRate: number | null; // % of reporting days (with an active task) that had at least one update
  missed: number; // those workdays without an update
  blocked: number; // tasks reported as Terkendala in the period
  side: number; // side tasks added in the period
  active: number; // tasks not finished now
};

// The day a task was first reported done.
export const doneDate = (taskId: number, updates: TaskUpdate[]) =>
  updates.filter((u) => u.task === taskId && u.status === "Selesai").map((u) => u.date).sort()[0];

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : null);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

// Period: from (inclusive) to today (exclusive for reporting: today is not over yet).
export function kpi(person: string, tasks: Task[], updates: TaskUpdate[], from: string, today: string, off: DaysOff): Kpi {
  const mine = tasks.filter((t) => t.assignee === person);
  const ids = new Set(mine.map((t) => t.id));
  const ups = updates.filter((u) => ids.has(u.task));
  const finished = mine.map((t) => ({ t, d: doneDate(t.id, ups) })).filter((x) => x.d && x.d >= from && x.d <= today);
  const withDue = finished.filter((x) => x.t.due !== NO_DUE);
  const late = withDue.filter((x) => x.d! > x.t.due).map((x) => daysBetween(x.t.due, x.d!));

  const reported = new Set(ups.map((u) => u.date));
  let expected = 0, missed = 0;
  for (let d = from; d < today; d = addDays(d, 1)) {
    if (!mustReport(person, d, off)) continue; // weekend, holiday or leave
    const busy = mine.some((t) => t.created <= d && !(doneDate(t.id, ups) < d));
    if (!busy) continue;
    expected++;
    if (!reported.has(d)) missed++;
  }

  return {
    done: finished.length,
    onTime: pct(withDue.length - late.length, withDue.length),
    avgLate: late.length ? Math.round((late.reduce((a, b) => a + b, 0) / late.length) * 10) / 10 : null,
    reportRate: pct(expected - missed, expected),
    missed,
    blocked: new Set(ups.filter((u) => u.status === "Terkendala" && u.date >= from).map((u) => u.task)).size,
    side: mine.filter((t) => t.side && t.created >= from).length,
    active: mine.filter((t) => t.status !== "Selesai").length,
  };
}
