// Progress of "tugas inti" (table: targets) from their sub tasks. PRD v2 §12.15.
import type { Target, TaskStatus } from "./mock.ts";

// title and assignee are null when the sub task belongs to another department (the database hides them).
export type TargetTask = { id: number; target_id: number | null; plan_id: number | null; title: string | null; assignee: string | null; status: TaskStatus; progress: number; start_date: string; due: string };
// A department id, or the division-wide targets.
export type Room = number | "divisi";

const avg = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0);
const targetAvg = (id: number, subs: TargetTask[]) => avg(subs.filter((s) => s.target_id === id).map((s) => s.progress));

export const targetPct = (id: number, subs: TargetTask[]) => Math.round(targetAvg(id, subs));

// Targets of a room that run in (part of) the year.
export const roomTargets = (room: Room, year: number, targets: Target[]) =>
  targets.filter((t) => t.department_id === (room === "divisi" ? null : room) && t.start_date <= `${year}-12-31` && t.end_date >= `${year}-01-01`);

// Plain average over the room's targets; one without sub tasks counts as 0%. null = no targets.
export const roomPct = (targets: Target[], subs: TargetTask[]) =>
  targets.length ? Math.round(avg(targets.map((t) => targetAvg(t.id, subs)))) : null;
