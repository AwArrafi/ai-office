"use client";

import { useCallback, useEffect, useState } from "react";
import { type Absence, type AbsenceKind, type DaysOff, type Holiday, NO_DUE, type Person, type Report, type Role, type Task, type TaskStatus, type TaskUpdate } from "./mock";
import { supabase } from "./supabase";

export type DailyEntry = { task: number; note: string; progress: number; status: TaskStatus };
export type RecapDays = 7 | 30 | 90;
export type Department = { id: number; name: string };
export type TaskLink = { id: number; task_id: number; title: string; url: string; added_by: string; created_at: string };
export type LogEntry = { id: number; actor: string | null; subject: string | null; action: string; object_id: number | null; detail: Record<string, unknown>; created_at: string };
export type AiJob = { id: number; target: string; period_start: string; period_end: string; status: string; result: string | null; error: string | null; created_at: string };
export type NewMember = { name: string; title: string; role: Role; gender: "l" | "p"; department_id: number | null; username: string; password: string };

// Keep progress and status consistent: done means 100%, 100% means done. (The database trigger does the same.)
export function normalize(e: DailyEntry): DailyEntry {
  if (e.status === "Selesai" || e.progress >= 100) return { ...e, status: "Selesai", progress: 100 };
  return e;
}

type Data = { people: Person[]; tasks: Task[]; updates: TaskUpdate[]; reports: Report[]; departments: Department[]; logs: LogEntry[]; recaps: AiJob[]; links: TaskLink[]; off: DaysOff };
const NO_DAYS_OFF: DaysOff = { holidays: [], absences: [] };
type PgError = { message: string; code?: string } | null;

const friendly = (e: { message: string; code?: string }) =>
  e.code === "42501" ? "Kamu tidak punya izin untuk itu." : e.code === "23505" ? "Data itu sudah ada." : e.message;

// Calls a server route with the user's session, so the server can check who is asking.
async function api(path: string, body: unknown): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    body: JSON.stringify(body),
  });
  if (res.ok) return null;
  return ((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Gagal (${res.status}).`;
}

// All data the signed-in user may see; RLS in the database decides what comes back.
// shortcut: reloads everything after each change (fine for ~8 people); switch to targeted updates or realtime if it gets slow.
export function useStore() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [dir, tasks, updates, reports, departments, logs, recaps, links, holidays, absences] = await Promise.all([
      supabase.rpc("directory"),
      supabase.from("tasks").select("id, title, description, assignee, created_by, start_date, due, status, progress"),
      supabase.from("task_updates").select("id, task_id, date, note, progress, status, ai_assisted"),
      supabase.from("daily_reports").select("id, staff_id, date, note"),
      supabase.from("departments").select("id, name").order("id"),
      supabase.from("activity_logs").select("id, actor, subject, action, object_id, detail, created_at").order("created_at", { ascending: false }).limit(300),
      supabase.from("ai_jobs").select("id, target, period_start, period_end, status, result, error, created_at").eq("kind", "rekap_anggota").order("created_at", { ascending: false }).limit(100),
      supabase.from("task_links").select("id, task_id, title, url, added_by, created_at").order("created_at"),
      supabase.from("holidays").select("date, name").order("date"),
      supabase.from("absences").select("id, person, start_date, end_date, kind, note, added_by, status, decided_by").order("start_date", { ascending: false }),
    ]);
    const failed = [dir, tasks, updates, reports, departments, logs, recaps, links, holidays, absences].find((r) => r.error)?.error;
    if (failed) return setError(friendly(failed));
    setError("");
    setData({
      people: dir.data as Person[],
      tasks: tasks.data!.map(({ created_by, ...t }) => ({ ...t, created: t.start_date, due: t.due ?? NO_DUE, side: created_by === t.assignee }) as Task),
      updates: updates.data!.map((u) => ({ ...u, task: u.task_id, aiAssisted: u.ai_assisted }) as TaskUpdate),
      reports: reports.data!.map((r) => ({ id: r.id, person: r.staff_id, date: r.date, note: r.note })),
      departments: departments.data as Department[],
      logs: logs.data as LogEntry[],
      recaps: recaps.data as AiJob[],
      links: links.data as TaskLink[],
      off: { holidays: holidays.data as Holiday[], absences: absences.data as Absence[] },
    });
  }, []);

  useEffect(() => {
    // Initial fetch from an external system; load() sets state once the data arrives.
    load();
  }, [load]);

  // Run a write, then refresh. Returns an error message for the form, or null.
  const run = async (q: PromiseLike<{ error: PgError }>) => {
    const { error } = await q;
    if (error) return friendly(error);
    await load();
    return null;
  };
  const after = async (err: string | null) => (err ? err : (await load(), null));

  return {
    ready: !!data,
    error,
    people: data?.people ?? [],
    tasks: data?.tasks ?? [],
    updates: data?.updates ?? [],
    reports: data?.reports ?? [],
    departments: data?.departments ?? [],
    logs: data?.logs ?? [],
    recaps: data?.recaps ?? [],
    links: data?.links ?? [],
    off: data?.off ?? NO_DAYS_OFF,
    reload: load,
    addTask: (t: Pick<Task, "title" | "assignee" | "due" | "description">) => run(supabase.from("tasks").insert(t)),
    // Work nobody assigned: the member adds it for themself, without a deadline. Returns the new task id.
    addSideTask: async (title: string, me: string): Promise<{ error: string | null; id?: number }> => {
      const { data, error } = await supabase.from("tasks").insert({ title, assignee: me, due: null }).select("id").single();
      if (error) return { error: friendly(error) };
      await load();
      return { error: null, id: data.id };
    },
    // RLS lets only the kadiv, or the kadep of the assignee's department, change it.
    setDue: (id: number, due: string) => run(supabase.from("tasks").update({ due }).eq("id", id)),
    // Today's progress on one task (saving again replaces today's).
    saveUpdate: async (entry: DailyEntry) => {
      const e = normalize(entry);
      const u = await supabase.from("task_updates").upsert({ task_id: e.task, note: e.note, progress: e.progress, status: e.status }, { onConflict: "task_id,date" });
      if (u.error) return friendly(u.error);
      // Make sure today's report row exists (leaders see who reported); keeps it if it is already there.
      return run(supabase.from("daily_reports").upsert({ note: "" }, { onConflict: "staff_id,date", ignoreDuplicates: true }));
    },
    // RLS: the assignee or their leader; only http(s) links are accepted.
    addLink: (task_id: number, title: string, url: string) => run(supabase.from("task_links").insert({ task_id, title, url })),
    removeLink: (id: number) => run(supabase.from("task_links").delete().eq("id", id)),
    // Holidays: kadiv/kadep only. Leave: the person themself or their leader (RLS decides).
    addHoliday: (date: string, name: string) => run(supabase.from("holidays").insert({ date, name })),
    removeHoliday: (date: string) => run(supabase.from("holidays").delete().eq("date", date)),
    addAbsence: (a: { person: string; start_date: string; end_date: string; kind: AbsenceKind; note: string }) => run(supabase.from("absences").insert(a)),
    removeAbsence: (id: number) => run(supabase.from("absences").delete().eq("id", id)),
    // Only the leader who may assign that person (checked in the database).
    decideAbsence: (id: number, approve: boolean) => run(supabase.rpc("decide_absence", { absence_id: id, approve })),
    addDepartment: (name: string) => run(supabase.from("departments").insert({ name })),
    setActive: (id: string, active: boolean) => run(supabase.from("profiles").update({ active }).eq("id", id)),
    addMember: async (m: NewMember) => after(await api("/api/members", m)),
    setLook: async (look: string) => run(supabase.rpc("set_my_look", { new_look: look })),
    resetPassword: (id: string, password: string) => api("/api/members/password", { id, password }),
    // AI recap for leaders: the server masks names, calls the model and stores the result in ai_jobs.
    recap: async (target: string, days: RecapDays) => after(await api("/api/ai/recap", { target, days })),
  };
}

export type Store = ReturnType<typeof useStore>;
