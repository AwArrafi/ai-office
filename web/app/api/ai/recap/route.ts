// A leader asks the AI for a recap of one member over the last 7 or 30 days. RLS decides whose data the caller may use.
import { RECAP_PROMPT, jakartaToday, runJob } from "@/lib/ai";
import { caller, fail } from "@/lib/server";

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const isWorkday = (date: string) => ![0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());

export async function POST(req: Request) {
  const c = await caller(req);
  if (!c) return fail(401, "Sesi tidak valid. Silakan masuk ulang.");
  const b = (await req.json().catch(() => ({}))) as { target?: string; days?: number };
  if (typeof b.target !== "string" || ![7, 30].includes(Number(b.days))) return fail(400, "Pilih anggota dan periode 7 atau 30 hari.");
  const end = jakartaToday();
  const start = shift(end, -(Number(b.days) - 1));

  // The insert is checked by RLS: the caller must be allowed to see the target.
  const job = await c.db.from("ai_jobs").insert({ kind: "rekap_anggota", target: b.target, period_start: start, period_end: end }).select("id").single();
  if (job.error) return fail(403, "Kamu tidak boleh merekap anggota ini.");

  const { data: tasks } = await c.db.from("tasks").select("id, title, start_date, status").eq("assignee", b.target);
  const byId = new Map((tasks ?? []).map((t) => [t.id, t]));
  const { data: updates } = await c.db
    .from("task_updates")
    .select("task_id, date, note, progress, status")
    .in("task_id", [...byId.keys()])
    .gte("date", start)
    .lte("date", end)
    .order("date");

  // Missed workdays come from data, not from the model: weekdays before today with no update, since the first task started.
  const firstStart = [...byId.values()].map((t) => t.start_date).sort()[0];
  const reported = new Set((updates ?? []).map((u) => u.date));
  const missed: string[] = [];
  for (let d = firstStart && firstStart > start ? firstStart : start; firstStart && d < end; d = shift(d, 1)) {
    if (isWorkday(d) && !reported.has(d)) missed.push(d);
  }

  const lines = (updates ?? []).map((u) => `- ${u.date} · Tugas "${byId.get(u.task_id)?.title}" (${u.status}, ${u.progress}%): ${u.note}`);
  const data = [
    `Periode: ${start} s.d. ${end}`,
    "Catatan progres harian:",
    lines.length ? lines.join("\n") : "- (tidak ada catatan pada periode ini)",
    `Hari kerja tanpa laporan: ${missed.length ? missed.join(", ") : "tidak ada"}`,
  ].join("\n");

  const { data: people } = await c.db.rpc("directory");
  const out = await runJob(job.data.id, RECAP_PROMPT, data, (people ?? []).map((p: { name: string }) => p.name));
  if ("error" in out) return fail(502, out.error);
  return Response.json({ ok: true });
}
