// Shared types and rules for tasks, daily reports and desks. Data itself comes from Supabase (lib/store.ts).

export type Role = "kadiv" | "kadep" | "staff";
export type Person = { id: string; name: string; role: Role; title: string; department_id: number | null; gender: "l" | "p"; look?: string | null; heads?: number[] };
export type TaskStatus = "Belum mulai" | "Dikerjakan" | "Selesai" | "Terkendala";
// A task can run for many days; the kadep/kadiv sets the deadline. Progress and status follow the latest daily update.
export type Task = {
  id: number;
  assignee: string;
  title: string;
  description: string;
  created: string; // start date; set by the leader, may be before or after the day the task was added
  due: string; // NO_DUE for a side task no leader has given a deadline yet
  status: TaskStatus;
  progress: number;
  side: boolean; // added by the member themself, not assigned
  plan: number | null; // the RKA line it belongs to
};
export type Checkpoint = { id: number; task_id: number; title: string; due: string; done_at: string | null; done_by: string | null; created_at: string };
// Reason for late work: an RKA line (plan_id), or a task and optionally one checkpoint of it. Locked once written.
export type Justification = { id: number; task_id: number | null; checkpoint_id: number | null; plan_id: number | null; note: string; created_at: string };
// Far-future stand-in for "no deadline": never late, sorts last, no null checks at every comparison.
export const NO_DUE = "9999-12-31";
// One entry per task per workday: what was done, where it stands.
// aiAssisted: the member used the AI's wording suggestion for this note.
export type TaskUpdate = { id: number; task: number; date: string; note: string; progress: number; status: TaskStatus; aiAssisted: boolean; createdAt: string };
export type Activity = Pick<TaskUpdate, "task" | "date">;
// The day's report: the task updates of that day plus an optional general note.
export type Report = { id: number; person: string; date: string; note: string };
export type DeskState = "late" | "soon" | "ok";

export const DAY = 86_400_000;
// Office days follow Jakarta time, like app.today() in the database.
export const inDays = (n: number) => new Date(Date.now() + n * DAY).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
export let today = inDays(0);
// For a tab left open overnight: moves `today` on (every importer sees it) and tells whether it changed.
export function newDay(): boolean {
  if (today === inDays(0)) return false;
  today = inDays(0);
  return true;
}
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const isWorkday = (date: string) => ![0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());

// Days off (PRD v2 §12.11): office holidays, and absences per person.
export type AbsenceKind = "izin" | "sakit" | "cuti" | "dinas";
export const ABSENCE_LABEL: Record<AbsenceKind, string> = { izin: "Izin", sakit: "Sakit", cuti: "Cuti", dinas: "Dinas luar" };
export type Holiday = { date: string; name: string };
export type AbsenceStatus = "diajukan" | "disetujui" | "ditolak";
export const STATUS_LABEL_ABSENCE: Record<AbsenceStatus, string> = { diajukan: "Menunggu ACC", disetujui: "Disetujui", ditolak: "Ditolak" };
export type Absence = { id: number; person: string; start_date: string; end_date: string; kind: AbsenceKind; note: string; added_by: string; status: AbsenceStatus; decided_by: string | null };
export type DaysOff = { holidays: Holiday[]; absences: Absence[] };

// Why a person is off that day ("Libur: Natal", "Sakit"), or null if they must report.
export function dayOff(person: string, date: string, off: DaysOff): string | null {
  if (!isWorkday(date)) return "Akhir pekan";
  const h = off.holidays.find((x) => x.date === date);
  if (h) return `Libur: ${h.name}`;
  // Only approved leave counts; a pending request is not a day off yet.
  const a = off.absences.find((x) => x.person === person && x.status === "disetujui" && x.start_date <= date && date <= x.end_date);
  return a ? ABSENCE_LABEL[a.kind] : null;
}
export const mustReport = (person: string, date: string, off: DaysOff) => !dayOff(person, date, off);

export const STATUSES: TaskStatus[] = ["Belum mulai", "Dikerjakan", "Terkendala", "Selesai"];
export const ROLE_LABEL: Record<Role, string> = { kadiv: "Kadiv", kadep: "Kadep", staff: "Staff" };

export const updatedToday = (taskId: number, all: Activity[]) => all.some((u) => u.task === taskId && u.date === today);

// Updates are optional history, not a daily duty (PRD v2 §12.12). An unfinished task with no update for
// QUIET_LIMIT workdays (weekends, holidays and approved leave not counted) gets a soft "quiet" signal for the leader.
export const QUIET_LIMIT = 5;
export function quietDays(task: Task, all: Activity[], off: DaysOff, now = today): number {
  if (task.status === "Selesai") return 0;
  const last = all.filter((u) => u.task === task.id).map((u) => u.date).sort().at(-1);
  let quiet = 0;
  for (let d = last ? addDays(last, 1) : task.created; d < now; d = addDays(d, 1)) {
    if (mustReport(task.assignee, d, off)) quiet++;
  }
  return quiet;
}

// Latest update date of a person over all their tasks.
export const lastUpdateOf = (person: string, tasks: Task[], all: Activity[]) => {
  const ids = new Set(tasks.filter((t) => t.assignee === person).map((t) => t.id));
  return all.filter((u) => ids.has(u.task)).map((u) => u.date).sort().at(-1);
};

// What a person did on one day, as plain text (updates, files and ticks); empty when nothing.
export function reportLines(person: string, date: string, s: { activity: TaskUpdate[]; tasks: Task[]; reports: Report[] }): string[] {
  const titles = new Map(s.tasks.filter((t) => t.assignee === person).map((t) => [t.id, t.title]));
  const lines = s.activity
    .filter((u) => u.date === date && titles.has(u.task))
    .map((u) => `${titles.get(u.task)} (${u.progress}%, ${u.status}): ${u.note}${u.aiAssisted ? " ✦ dibantu AI" : ""}`);
  const note = s.reports.find((r) => r.person === person && r.date === date)?.note;
  return note ? [...lines, `Catatan: ${note}`] : lines;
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
// Mirrors app.leads() in the database: a kadep's own department and those they are acting head of (Person.heads).
export const leads = (viewer: Person, department: number | null) =>
  viewer.role === "kadep" && department !== null && (viewer.heads ?? [viewer.department_id]).includes(department);

export function visiblePeople(viewer: Person, all: Person[]): Person[] {
  if (viewer.role === "kadiv") return all;
  if (viewer.role === "kadep") return all.filter((p) => leads(viewer, p.department_id));
  return all.filter((p) => p.id === viewer.id);
}
