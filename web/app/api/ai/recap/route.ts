// A leader asks the AI for a recap of one member over the last 7, 30 or 90 days. RLS decides whose data the caller may use.
import { RECAP_PROMPT, jakartaToday, runJob } from "@/lib/ai";
import { caller, fail } from "@/lib/server";
import { type Absence, type Holiday, dayOff } from "@/lib/mock";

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

  const { data: tasks } = await c.db.from("tasks").select("id, title, start_date, status").eq("assignee", b.target);
  const byId = new Map((tasks ?? []).map((t) => [t.id, t]));
  const { data: updates } = await c.db
    .from("task_updates")
    .select("task_id, date, note, progress, status")
    .in("task_id", [...byId.keys()])
    .gte("date", start)
    .lte("date", end)
    .order("date");

  // Missed days come from data, not from the model: reporting days (weekday, no holiday, no leave)
  // before today with no update, since the first task started. Holidays and leave are listed apart.
  const [{ data: holidays }, { data: absences }] = await Promise.all([
    c.db.from("holidays").select("date, name").gte("date", start).lte("date", end),
    c.db.from("absences").select("id, person, start_date, end_date, kind, note, added_by, status, decided_by").eq("person", b.target).lte("start_date", end).gte("end_date", start),
  ]);
  const off = { holidays: (holidays ?? []) as Holiday[], absences: (absences ?? []) as Absence[] };
  const firstStart = [...byId.values()].map((t) => t.start_date).sort()[0];
  const reported = new Set((updates ?? []).map((u) => u.date));
  const missed: string[] = [];
  const away: string[] = [];
  for (let d = firstStart && firstStart > start ? firstStart : start; firstStart && d < end; d = shift(d, 1)) {
    const why = dayOff(b.target, d, off);
    if (why && why !== "Akhir pekan") away.push(`${d} (${why})`);
    else if (!why && !reported.has(d)) missed.push(d);
  }

  const lines = (updates ?? []).map((u) => `- ${u.date} · Tugas "${byId.get(u.task_id)?.title}" (${u.status}, ${u.progress}%): ${u.note}`);
  const data = [
    `Periode: ${start} s.d. ${end}`,
    "Catatan progres harian:",
    lines.length ? lines.join("\n") : "- (tidak ada catatan pada periode ini)",
  ].join("\n");
  // Missed days are appended from data, so the model can neither drop nor invent one.
  const list = (xs: string[]) => (xs.length ? xs.map((d) => `- ${d}`).join("\n") : "- Tidak ada");
  const absent = `\nTidak lapor:\n${list(missed)}\nIzin/libur:\n${list(away)}`;

  const { data: people } = await c.db.rpc("directory");
  const out = await runJob(job.data.id, RECAP_PROMPT, data, (people ?? []).map((p: { name: string }) => p.name), absent);
  if ("error" in out) return fail(502, out.error);
  return Response.json({ ok: true });
}
