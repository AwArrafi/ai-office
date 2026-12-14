// Work indicators for one member, computed from tasks and daily updates only (never from AI). PRD v2 §12.4.
import { type Checkpoint, NO_DUE, type Task, type TaskUpdate } from "./mock.ts";

export type Kpi = {
  done: number; // tasks finished in the period
  onTime: number | null; // % of finished tasks with a deadline that met it
  avgLate: number | null; // mean days past the deadline, over the late ones
  updates: number; // progress updates in the period (information only; updates are not a daily duty)
  blocked: number; // tasks reported as Terkendala in the period
  side: number; // side tasks added in the period
  active: number; // tasks not finished now
  checkpointOnTime: number | null; // % of checkpoints due in the period ticked by their date (open past-due ones count as missed)
};

// The day a task was first reported done.
export const doneDate = (taskId: number, updates: TaskUpdate[]) =>
  updates.filter((u) => u.task === taskId && u.status === "Selesai").map((u) => u.date).sort()[0];

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : null);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

// Period: from to today, both inclusive.
export function kpi(person: string, tasks: Task[], updates: TaskUpdate[], from: string, today: string, checkpoints: Checkpoint[] = []): Kpi {
  const mine = tasks.filter((t) => t.assignee === person);
  const ids = new Set(mine.map((t) => t.id));
  const ups = updates.filter((u) => ids.has(u.task));
  const finished = mine.map((t) => ({ t, d: doneDate(t.id, ups) })).filter((x) => x.d && x.d >= from && x.d <= today);
  const withDue = finished.filter((x) => x.t.due !== NO_DUE);
  const jakarta = (ts: string) => new Date(ts).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  // Due in the period and already decided: ticked, or still open after its date.
  const cps = checkpoints.filter((c) => ids.has(c.task_id) && c.due >= from && c.due <= today && (c.done_at || c.due < today));
  const late = withDue.filter((x) => x.d! > x.t.due).map((x) => daysBetween(x.t.due, x.d!));

  return {
    done: finished.length,
    onTime: pct(withDue.length - late.length, withDue.length),
    avgLate: late.length ? Math.round((late.reduce((a, b) => a + b, 0) / late.length) * 10) / 10 : null,
    updates: ups.filter((u) => u.date >= from && u.date <= today).length,
    blocked: new Set(ups.filter((u) => u.status === "Terkendala" && u.date >= from).map((u) => u.task)).size,
    side: mine.filter((t) => t.side && t.created >= from).length,
    active: mine.filter((t) => t.status !== "Selesai").length,
    checkpointOnTime: pct(cps.filter((c) => c.done_at && jakarta(c.done_at) <= c.due).length, cps.length),
  };
}
