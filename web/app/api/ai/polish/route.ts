// AI writing help: suggests better wording for a progress note the caller is writing. Nothing is saved here;
// the member decides whether to use the suggestion.
import { POLISH_PROMPT, runJob } from "@/lib/ai";
import { caller, fail } from "@/lib/server";

export async function POST(req: Request) {
  const c = await caller(req);
  if (!c) return fail(401, "Sesi tidak valid. Silakan masuk ulang.");
  const b = (await req.json().catch(() => ({}))) as { task?: number; note?: string };
  const note = String(b.note ?? "").trim();
  if (!note || note.length > 2000) return fail(400, "Tulis catatannya dulu (maks. 2000 huruf).");

  // Only the member's own task: read as the caller, so RLS applies.
  const { data: task } = await c.db.from("tasks").select("title, assignee").eq("id", Number(b.task)).maybeSingle();
  if (!task || task.assignee !== c.me.id) return fail(403, "Itu bukan tugasmu.");

  const job = await c.db.from("ai_jobs").insert({ kind: "perbaiki_catatan", target: c.me.id }).select("id").single();
  if (job.error) return fail(403, "Kamu tidak boleh meminta itu.");

  const { data: people } = await c.db.rpc("directory");
  const out = await runJob(job.data.id, POLISH_PROMPT, `Tugas: ${task.title}\nCatatan mentah: ${note}`, (people ?? []).map((p: { name: string }) => p.name));
  if ("error" in out) return fail(502, out.error);
  return Response.json({ text: out.text });
}
