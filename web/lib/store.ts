"use client";

import { useCallback, useEffect, useState } from "react";
import type { Plan, PlanTask } from "./plans";
import { type Absence, type AbsenceKind, type Checkpoint, type DaysOff, type Justification, type Holiday, newDay, NO_DUE, type Person, type Report, type Role, type Task, type TaskStatus, type TaskUpdate } from "./mock";
import { supabase } from "./supabase";
import { activity } from "./worklog";

export type DailyEntry = { task: number; note: string; progress: number; status: TaskStatus };
export type RecapDays = 7 | 30 | 90;
export type Department = { id: number; name: string; acting_head: string | null };
// A link (url) or an uploaded file (file_path in the "lampiran" bucket), never both.
export type TaskLink = { id: number; task_id: number; title: string; url: string | null; file_path: string | null; size: number | null; added_by: string; created_at: string };
export const MAX_FILE = 10 * 1024 * 1024;
// On one progress update; loaded oldest first.
export type UpdateComment = { id: number; update_id: number; author: string; body: string; created_at: string };
export type LogEntry = { id: number; actor: string | null; subject: string | null; action: string; object_id: number | null; detail: Record<string, unknown>; created_at: string };
export type AiJob = { id: number; target: string; period_start: string; period_end: string; status: string; result: string | null; error: string | null; created_at: string };
export type NewMember = { name: string; title: string; role: Role; gender: "l" | "p"; department_id: number | null; username: string; password: string };

// Keep progress and status consistent: done means 100%, 100% means done. (The database trigger does the same.)
export function normalize(e: DailyEntry): DailyEntry {
  if (e.status === "Selesai" || e.progress >= 100) return { ...e, status: "Selesai", progress: 100 };
  return e;
}

type Data = { people: Person[]; former: Person[]; tasks: Task[]; updates: TaskUpdate[]; activity: TaskUpdate[]; reports: Report[]; departments: Department[]; logs: LogEntry[]; recaps: AiJob[]; links: TaskLink[]; off: DaysOff; planTasks: PlanTask[]; plans: Plan[]; checkpoints: Checkpoint[]; comments: UpdateComment[]; justifications: Justification[] };
const NO_DAYS_OFF: DaysOff = { holidays: [], absences: [] };
type PgError = { message: string; code?: string } | null;

const friendly = (e: { message: string; code?: string }) =>
  /failed to fetch|networkerror|load failed/i.test(e.message) ? "Koneksi terputus. Muat ulang halaman dan cek dulu apakah sudah tersimpan sebelum mencoba lagi."
  : e.code === "PGRST202" ? "Database belum diperbarui. Admin perlu menjalankan file SQL terbaru di Supabase."
  : e.code === "42501" ? "Kamu tidak punya izin untuk itu." : e.code === "23505" ? "Data itu sudah ada." : e.code === "23503" ? "Tidak bisa dihapus, sudah ada riwayat kerjanya." : e.message;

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

// The API returns at most 1000 rows at a time. Every query needs a fixed order, or rows slip between pages.
const PAGE = 1000;
async function pages<T>(query: () => { range: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: PgError }> }): Promise<{ data: T[]; error: PgError }> {
  const all: T[] = [];
  for (;;) {
    const { data, error } = await query().range(all.length, all.length + PAGE - 1);
    if (error) return { data: all, error };
    all.push(...data!);
    if (data!.length < PAGE) return { data: all, error: null };
  }
}

// All data the signed-in user may see; RLS in the database decides what comes back.
// shortcut: reloads everything after each change (fine for ~8 people); switch to targeted updates or realtime if it gets slow.
export function useStore() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [dir, former, tasks, updates, reports, departments, logs, recaps, links, holidays, absences, planTasks, plans, checkpoints, comments, justifications] = await Promise.all([
      supabase.rpc("directory"),
      // Deactivated members, for their leaders only (RLS).
      supabase.from("profiles").select("id, name, title, role, department_id, gender, look").eq("active", false).order("name"),
      pages(() => supabase.from("tasks").select("id, title, description, assignee, created_by, start_date, due, status, progress, plan_id").order("id")),
      pages(() => supabase.from("task_updates").select("id, task_id, date, note, progress, status, ai_assisted, created_at").order("date", { ascending: false }).order("id", { ascending: false })),
      pages(() => supabase.from("daily_reports").select("id, staff_id, date, note").order("id")),
      supabase.from("departments").select("id, name, acting_head").order("id"),
      supabase.from("activity_logs").select("id, actor, subject, action, object_id, detail, created_at").order("created_at", { ascending: false }).limit(300),
      supabase.from("ai_jobs").select("id, target, period_start, period_end, status, result, error, created_at").eq("kind", "rekap_anggota").order("created_at", { ascending: false }).limit(100),
      pages(() => supabase.from("task_links").select("id, task_id, title, url, file_path, size, added_by, created_at").order("created_at").order("id")),
      supabase.from("holidays").select("date, name").order("date"),
      pages(() => supabase.from("absences").select("id, person, start_date, end_date, kind, note, added_by, status, decided_by").order("start_date", { ascending: false }).order("id")),
      pages(() => supabase.rpc("target_tasks").order("start_date").order("id")),
      pages(() => supabase.from("plans").select("id, title, description, department_id, plan_start, plan_end").order("plan_start").order("id")),
      pages(() => supabase.from("checkpoints").select("id, task_id, title, due, done_at, done_by, created_at").order("due").order("id")),
      pages(() => supabase.from("update_comments").select("id, update_id, author, body, created_at").order("id")),
      pages(() => supabase.from("justifications").select("id, task_id, checkpoint_id, plan_id, note, created_at").order("id")),
    ]);
    const failed = [dir, former, tasks, updates, reports, departments, logs, recaps, links, holidays, absences, planTasks, plans, checkpoints, comments, justifications].find((r) => r.error)?.error;
    if (failed) return setError(friendly(failed));
    setError("");
    const taskList = tasks.data.map(({ created_by, plan_id, ...t }) => ({ ...t, created: t.start_date, due: t.due ?? NO_DUE, side: created_by === t.assignee, plan: plan_id }) as Task);
    const updateList = updates.data.map((u) => ({ ...u, task: u.task_id, aiAssisted: u.ai_assisted, createdAt: u.created_at }) as TaskUpdate);
    setData({
      people: (dir.data as Person[]).map((p) =>
        p.role === "kadep" ? { ...p, heads: [p.department_id!, ...(departments.data as Department[]).filter((d) => d.acting_head === p.id && d.id !== p.department_id).map((d) => d.id)] } : p),
      former: former.data as Person[],
      tasks: taskList,
      updates: updateList,
      activity: activity(taskList, updateList, links.data as TaskLink[], checkpoints.data as Checkpoint[]),
      reports: reports.data.map((r) => ({ id: r.id, person: r.staff_id, date: r.date, note: r.note })),
      departments: departments.data as Department[],
      logs: logs.data as LogEntry[],
      recaps: recaps.data as AiJob[],
      links: links.data as TaskLink[],
      off: { holidays: holidays.data as Holiday[], absences: absences.data as Absence[] },
      // Plans without a task come along as planned rows; they are only a reference, so they stay out.
      planTasks: (planTasks.data as (Omit<PlanTask, "due"> & { due: string | null; planned: boolean })[]).filter((t) => !t.planned).map((t) => ({ ...t, due: t.due ?? NO_DUE })),
      plans: plans.data as Plan[],
      checkpoints: checkpoints.data as Checkpoint[],
      comments: comments.data as UpdateComment[],
      justifications: justifications.data as Justification[],
    });
  }, []);

  useEffect(() => {
    // Initial fetch from an external system; load() sets state once the data arrives.
    load();
    const timer = setInterval(() => { if (newDay()) load(); }, 60_000);
    return () => clearInterval(timer);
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
    former: data?.former ?? [],
    tasks: data?.tasks ?? [],
    updates: data?.updates ?? [],
    activity: data?.activity ?? [],
    reports: data?.reports ?? [],
    departments: data?.departments ?? [],
    logs: data?.logs ?? [],
    recaps: data?.recaps ?? [],
    links: data?.links ?? [],
    off: data?.off ?? NO_DAYS_OFF,
    // Sub tasks of every visible target, also those of colleagues (title, name, progress and dates only).
    planTasks: data?.planTasks ?? [],
    plans: data?.plans ?? [],
    checkpoints: data?.checkpoints ?? [],
    comments: data?.comments ?? [],
    justifications: data?.justifications ?? [],
    reload: load,
    // One task per person, each with the same first checkpoints; the database saves all of it or nothing.
    addTasks: (people: string[], t: { title: string; description: string; start_date: string; due: string; plan_id: number | null }, steps: { title: string; due: string }[]) =>
      run(supabase.rpc("create_tasks", { people, ...t, steps })),
    setTaskPlan: (id: number, plan: number | null) => run(supabase.from("tasks").update({ plan_id: plan }).eq("id", id)),
    addPlans: (p: Omit<Plan, "id">[]) => run(supabase.from("plans").insert(p)),
    editPlan: (id: number, p: Pick<Plan, "title" | "description" | "plan_start" | "plan_end">) => run(supabase.from("plans").update(p).eq("id", id)),
    removePlan: (id: number) => run(supabase.from("plans").delete().eq("id", id)),
    addCheckpoint: (task_id: number, title: string, due: string) => run(supabase.from("checkpoints").insert({ task_id, title, due })),
    removeCheckpoint: (id: number) => run(supabase.from("checkpoints").delete().eq("id", id)),
    addComment: (update_id: number, body: string) => run(supabase.from("update_comments").insert({ update_id, body })),
    removeComment: (id: number) => run(supabase.from("update_comments").delete().eq("id", id)),
    // Required before late work counts as done; the database refuses it otherwise.
    justify: (task_id: number, checkpoint_id: number | null, note: string) => run(supabase.from("justifications").insert({ task_id, checkpoint_id, note })),
    justifyPlan: (plan_id: number, note: string) => run(supabase.from("justifications").insert({ plan_id, note })),
    tickCheckpoint: (id: number, done: boolean) => run(supabase.rpc("tick_checkpoint", { checkpoint_id: id, done })),
    // Work nobody assigned: the member adds it for themself, without a deadline. Returns the new task id.
    addSideTask: async (title: string, me: string): Promise<{ error: string | null; id?: number }> => {
      const { data, error } = await supabase.from("tasks").insert({ title, assignee: me, due: null }).select("id").single();
      if (error) return { error: friendly(error) };
      await load();
      return { error: null, id: data.id };
    },
    // RLS lets only the kadiv, or the kadep of the assignee's department, change it.
    setSchedule: (id: number, start_date: string, due: string) => run(supabase.from("tasks").update({ start_date, due }).eq("id", id)),
    // Progress on one task; every save is its own entry in the history.
    saveUpdate: async (entry: DailyEntry) => {
      const e = normalize(entry);
      // Today's report row first (leaders see who reported; an existing one is kept). The update goes last,
      // so an error always means it was not saved and trying again cannot store it twice.
      const r = await supabase.from("daily_reports").upsert({ note: "" }, { onConflict: "staff_id,date", ignoreDuplicates: true });
      if (r.error) return friendly(r.error);
      const u = await supabase.from("task_updates").insert({ task_id: e.task, note: e.note, progress: e.progress, status: e.status });
      if (u.error?.code === "23505") return "Update belum tersimpan: database masih memakai aturan lama, 1 update per tugas per hari. Admin perlu menjalankan 20261223010000_every_update_kept.sql di Supabase.";
      return u.error ? friendly(u.error) : after(null);
    },
    // RLS: the assignee or their leader; only http(s) links are accepted.
    addLink: (task_id: number, title: string, url: string) => run(supabase.from("task_links").insert({ task_id, title, url })),
    // The file goes to Storage first, then gets listed; if listing fails the file is removed again.
    addFile: async (task_id: number, file: File) => {
      if (file.size > MAX_FILE) return "File maksimal 10 MB. Untuk file besar, pakai link Google Drive.";
      const path = `${task_id}/${crypto.randomUUID()}/${file.name.replace(/[^\w.\- ]+/g, "_").slice(-120)}`;
      const up = await supabase.storage.from("lampiran").upload(path, file, { contentType: file.type || undefined });
      if (up.error) return /mime|type/i.test(up.error.message) ? "Jenis file ini tidak diizinkan." : up.error.message;
      const err = await run(supabase.from("task_links").insert({ task_id, title: file.name.slice(0, 200), file_path: path, size: file.size }));
      if (err) await supabase.storage.from("lampiran").remove([path]);
      return err;
    },
    // Short-lived link, made only when someone clicks; the bucket itself is private.
    // The file itself for the in-app preview (RLS decides; nothing is saved to the user's disk).
    fileBlob: async (path: string) => (await supabase.storage.from("lampiran").download(path)).data ?? null,
    // The standing cover of the monthly report; RLS lets leaders read it and only the Kadiv replace it.
    reportCover: async () => (await supabase.storage.from("sampul").download("laporan")).data ?? null,
    saveReportCover: async (file: File) => {
      const { error } = await supabase.storage.from("sampul").upload("laporan", file, { contentType: file.type, upsert: true });
      return error ? friendly(error) : null;
    },
    fileUrl: async (path: string) => (await supabase.storage.from("lampiran").createSignedUrl(path, 60, { download: true })).data?.signedUrl ?? null,
    removeLink: async (l: TaskLink) => {
      if (l.file_path) {
        const { error } = await supabase.storage.from("lampiran").remove([l.file_path]);
        if (error) return friendly(error);
      }
      return run(supabase.from("task_links").delete().eq("id", l.id));
    },
    // Holidays: kadiv/kadep only. Leave: the person themself or their leader (RLS decides).
    addHoliday: (date: string, name: string) => run(supabase.from("holidays").insert({ date, name })),
    removeHoliday: (date: string) => run(supabase.from("holidays").delete().eq("date", date)),
    addAbsence: (a: { person: string; start_date: string; end_date: string; kind: AbsenceKind; note: string }) => run(supabase.from("absences").insert(a)),
    removeAbsence: (id: number) => run(supabase.from("absences").delete().eq("id", id)),
    // Only the leader who may assign that person (checked in the database).
    decideAbsence: (id: number, approve: boolean) => run(supabase.rpc("decide_absence", { absence_id: id, approve })),
    addDepartment: (name: string) => run(supabase.from("departments").insert({ name })),
    // Kadiv only: who leads a department that has no kadep of its own (null = the kadiv directly).
    setActingHead: (id: number, acting_head: string | null) => run(supabase.from("departments").update({ acting_head }).eq("id", id)),
    // Kadiv anywhere, a kadep between the departments they lead; checked in the database.
    setDepartment: (id: string, department_id: number) => run(supabase.from("profiles").update({ department_id }).eq("id", id)),
    setActive: (id: string, active: boolean) => run(supabase.from("profiles").update({ active }).eq("id", id)),
    addMember: async (m: NewMember) => after(await api("/api/members", m)),
    setLook: async (look: string) => run(supabase.rpc("set_my_look", { new_look: look })),
    resetPassword: (id: string, password: string) => api("/api/members/password", { id, password }),
    // AI recap for leaders: the server masks names, calls the model and stores the result in ai_jobs.
    recap: async (target: string, days: RecapDays) => after(await api("/api/ai/recap", { target, days })),
  };
}

export type Store = ReturnType<typeof useStore>;
