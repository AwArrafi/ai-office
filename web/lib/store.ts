"use client";

import { useCallback, useEffect, useState } from "react";
import type { Person, Report, Role, Task, TaskStatus, TaskUpdate } from "./mock";
import { supabase } from "./supabase";

export type DailyEntry = { task: number; note: string; progress: number; status: TaskStatus };
export type Department = { id: number; name: string };
export type LogEntry = { id: number; actor: string | null; subject: string | null; action: string; object_id: number | null; detail: Record<string, unknown>; created_at: string };
export type NewMember = { name: string; title: string; role: Role; department_id: number | null; username: string; password: string };

// Keep progress and status consistent: done means 100%, 100% means done. (The database trigger does the same.)
export function normalize(e: DailyEntry): DailyEntry {
  if (e.status === "Selesai" || e.progress >= 100) return { ...e, status: "Selesai", progress: 100 };
  return e;
}

type Data = { people: Person[]; tasks: Task[]; updates: TaskUpdate[]; reports: Report[]; departments: Department[]; logs: LogEntry[] };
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
    const [dir, tasks, updates, reports, departments, logs] = await Promise.all([
      supabase.rpc("directory"),
      supabase.from("tasks").select("id, title, description, assignee, start_date, due, status, progress"),
      supabase.from("task_updates").select("id, task_id, date, note, progress, status"),
      supabase.from("daily_reports").select("id, staff_id, date, note"),
      supabase.from("departments").select("id, name").order("id"),
      supabase.from("activity_logs").select("id, actor, subject, action, object_id, detail, created_at").order("created_at", { ascending: false }).limit(300),
    ]);
    const failed = [dir, tasks, updates, reports, departments, logs].find((r) => r.error)?.error;
    if (failed) return setError(friendly(failed));
    setError("");
    setData({
      people: dir.data as Person[],
      tasks: tasks.data!.map((t) => ({ ...t, created: t.start_date }) as Task),
      updates: updates.data!.map((u) => ({ ...u, task: u.task_id }) as TaskUpdate),
      reports: reports.data!.map((r) => ({ id: r.id, person: r.staff_id, date: r.date, note: r.note, aiQueued: false })),
      departments: departments.data as Department[],
      logs: logs.data as LogEntry[],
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
    reload: load,
    addTask: (t: Pick<Task, "title" | "assignee" | "due" | "description">) => run(supabase.from("tasks").insert(t)),
    // RLS lets only the kadiv, or the kadep of the assignee's department, change it.
    setDue: (id: number, due: string) => run(supabase.from("tasks").update({ due }).eq("id", id)),
    // Today's report: one update per task (saving again replaces today's), plus the general note.
    saveDaily: async (entries: DailyEntry[], note: string) => {
      const rows = entries.map(normalize).map((e) => ({ task_id: e.task, note: e.note, progress: e.progress, status: e.status }));
      const u = await supabase.from("task_updates").upsert(rows, { onConflict: "task_id,date" });
      if (u.error) return friendly(u.error);
      return run(supabase.from("daily_reports").upsert({ note }, { onConflict: "staff_id,date" }));
    },
    addDepartment: (name: string) => run(supabase.from("departments").insert({ name })),
    setActive: (id: string, active: boolean) => run(supabase.from("profiles").update({ active }).eq("id", id)),
    addMember: async (m: NewMember) => after(await api("/api/members", m)),
    resetPassword: (id: string, password: string) => api("/api/members/password", { id, password }),
  };
}

export type Store = ReturnType<typeof useStore>;
