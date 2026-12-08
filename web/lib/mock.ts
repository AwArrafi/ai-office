// Shared types and rules for tasks, daily reports and desks. Data itself comes from Supabase (lib/store.ts).

export type Role = "kadiv" | "kadep" | "staff";
export type Person = { id: string; name: string; role: Role; title: string; department_id: number | null; gender: "l" | "p" };
export type TaskStatus = "Belum mulai" | "Dikerjakan" | "Selesai" | "Terkendala";
// A task can run for many days; the kadep/kadiv sets the deadline. Progress and status follow the latest daily update.
export type Task = {
  id: number;
  assignee: string;
  title: string;
  description: string;
  created: string;
  due: string; // NO_DUE for a side task no leader has given a deadline yet
  status: TaskStatus;
  progress: number;
  side: boolean; // added by the member themself, not assigned
};
// Far-future stand-in for "no deadline": never late, sorts last, no null checks at every comparison.
export const NO_DUE = "9999-12-31";
// One entry per task per workday: what was done, where it stands.
// aiAssisted: the member used the AI's wording suggestion for this note.
export type TaskUpdate = { id: number; task: number; date: string; note: string; progress: number; status: TaskStatus; aiAssisted: boolean };
// The day's report: the task updates of that day plus an optional general note.
// aiDraft: the AI's tidy version (a draft); finalText: that draft after the member checked and edited it.
export type Report = { id: number; person: string; date: string; note: string; aiDraft: string | null; finalText: string | null };
export type DeskState = "late" | "soon" | "ok";

export const DAY = 86_400_000;
// Office days follow Jakarta time, like app.today() in the database.
export const inDays = (n: number) => new Date(Date.now() + n * DAY).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
export const today = inDays(0);
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
// shortcut: weekends only; national holidays are an open question in PRD v2.
export const isWorkday = (date: string) => ![0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());

export const DEPARTMENT = "Departemen IT";
export const STATUSES: TaskStatus[] = ["Belum mulai", "Dikerjakan", "Terkendala", "Selesai"];
export const ROLE_LABEL: Record<Role, string> = { kadiv: "Kadiv", kadep: "Kadep", staff: "Staff" };

export function latestUpdate(taskId: number, all: TaskUpdate[]): TaskUpdate | undefined {
  return all.filter((u) => u.task === taskId).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)[0];
}

export const updatedToday = (taskId: number, all: TaskUpdate[]) => all.some((u) => u.task === taskId && u.date === today);

// Workdays from the task's start until yesterday with no update for an unfinished task.
export function missedDays(task: Task, all: TaskUpdate[]): number {
  const done = all.find((u) => u.task === task.id && u.status === "Selesai")?.date;
  const reported = new Set(all.filter((u) => u.task === task.id).map((u) => u.date));
  let missed = 0;
  for (let d = task.created; d < today && (!done || d < done); d = addDays(d, 1)) {
    if (isWorkday(d) && !reported.has(d)) missed++;
  }
  return missed;
}

// Plain-text version of a day's report, for display and later for the AI worker.
export function reportLines(report: Report, all: TaskUpdate[], allTasks: Task[]): string[] {
  const mine = allTasks.filter((t) => t.assignee === report.person).map((t) => t.id);
  const lines = all
    .filter((u) => u.date === report.date && mine.includes(u.task))
    .map((u) => `${allTasks.find((t) => t.id === u.task)!.title} (${u.progress}%, ${u.status}): ${u.note}${u.aiAssisted ? " ✦ dibantu AI" : ""}`);
  return report.note ? [...lines, `Catatan: ${report.note}`] : lines;
}

export function deskState(personId: string, all: Task[]): DeskState {
  const open = all.filter((t) => t.assignee === personId && t.status !== "Selesai");
  if (open.some((t) => t.due < today)) return "late";
  if (open.some((t) => t.due <= inDays(2) || t.status === "Terkendala")) return "soon";
  return "ok";
}

export const STATE_LABEL: Record<DeskState, string> = {
  late: "Ada tugas lewat tenggat",
  soon: "Tenggat dekat / ada kendala",
  ok: "Aman",
};

// Whose work a viewer may open; mirrors app.can_see() in the database (which is what actually enforces it).
export function visiblePeople(viewer: Person, all: Person[]): Person[] {
  if (viewer.role === "kadiv") return all;
  if (viewer.role === "kadep") return all.filter((p) => p.department_id === viewer.department_id);
  return all.filter((p) => p.id === viewer.id);
}
