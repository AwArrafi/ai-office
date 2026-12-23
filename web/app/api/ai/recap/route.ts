// A leader asks the AI for a recap of one member over the last 7, 30 or 90 days. RLS decides whose data the caller may use.
import { RECAP_PROMPT, jakartaToday, runJob } from "@/lib/ai";
import { caller, fail } from "@/lib/server";
import { lateTasks } from "@/lib/kpi";
import { type Absence, type Holiday, NO_DUE, type TaskStatus, type TaskUpdate, dayOff } from "@/lib/mock";

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export async function POST(req: Request) {
  const c = await caller(req);
  if (!c) return fail(401, "Sesi tidak valid. Silakan masuk ulang.");
  const b = (await req.json().catch(() => ({}))) as { target?: string; days?: number };
  if (typeof b.target !== "string" || ![7, 30, 90].includes(Number(b.days))) return fail(400, "Pilih anggota dan periode 7, 30, atau 90 hari.");
  const end = jakartaToday();
  const start = shift(end, -(Number(b.days) - 1));

  // The insert is checked by RLS: the caller must be allowed to see the target.
  const job = await c.db.from("ai_jobs").insert({ kind: "rekap_anggota", target: b.target, period_start: start, period_end: end }).select("id").single();
  if (job.error) return fail(403, "Kamu tidak boleh merekap anggota ini.");

  const { data: tasks } = await c.db.from("tasks").select("id, title, due, status").eq("assignee", b.target);
  const byId = new Map((tasks ?? []).map((t) => [t.id, t]));
  // Also from before the period: a task finished earlier must not look finished by a later update.
  const { data: updates } = await c.db
    .from("task_updates")
    .select("id, task_id, date, note, progress, status")
    .in("task_id", [...byId.keys()])
    .lte("date", end)
    .order("date", { ascending: false }).order("id", { ascending: false });

  const { data: checkpoints } = await c.db.from("checkpoints").select("task_id, done_at").in("task_id", [...byId.keys()]);

  // Holidays and approved leave in the period come from data, not from the model (updates are not a daily duty).
  const [{ data: holidays }, { data: absences }] = await Promise.all([
    c.db.from("holidays").select("date, name").gte("date", start).lte("date", end),
    c.db.from("absences").select("id, person, start_date, end_date, kind, note, added_by, status, decided_by").eq("person", b.target).lte("start_date", end).gte("end_date", start),
  ]);
  const off = { holidays: (holidays ?? []) as Holiday[], absences: (absences ?? []) as Absence[] };
  const away: string[] = [];
  for (let d = start; d <= end; d = shift(d, 1)) {
    const why = dayOff(b.target, d, off);
    if (why && why !== "Akhir pekan") away.push(`${d} (${why})`);
  }

  const lines = (updates ?? []).filter((u) => u.date >= start).reverse().map((u) => `- ${u.date} · Tugas "${byId.get(u.task_id)?.title}" (${u.status}, ${u.progress}%): ${u.note}`);
  const data = [
    `Periode: ${start} s.d. ${end}`,
    "Catatan progres harian:",
    lines.length ? lines.join("\n") : "- (tidak ada catatan pada periode ini)",
  ].join("\n");
  const late = lateTasks(
    (tasks ?? []).map((t) => ({ id: t.id as number, title: t.title as string, due: (t.due as string | null) ?? NO_DUE, status: t.status as TaskStatus })),
    (updates ?? []).map((u) => ({ ...u, task: u.task_id }) as unknown as TaskUpdate),
    start,
    end,
    checkpoints ?? [],
  ).map((t) => `${t.title} — tenggat ${t.due}, ${t.done ? `selesai ${t.done}, telat` : "belum selesai, sudah lewat"} ${t.days} hari`);
  // Appended from data, so the model can neither drop nor invent a missed deadline or a day off.
  const list = (xs: string[]) => (xs.length ? xs.map((d) => `- ${d}`).join("\n") : "- Tidak ada");
  const absent = `\nLewat tenggat:\n${list(late)}\nIzin/libur:\n${list(away)}`;

  const { data: people } = await c.db.rpc("directory");
  const out = await runJob(job.data.id, RECAP_PROMPT, data, (people ?? []).map((p: { name: string }) => p.name), absent);
  if ("error" in out) return fail(502, out.error);
  return Response.json({ ok: true });
}
