// Leaders reset a member's password (accounts use placeholder emails, so there is no email reset).
import { PASSWORD_MIN, admin, caller, fail } from "@/lib/server";

export async function POST(req: Request) {
  const c = await caller(req);
  if (!c) return fail(401, "Sesi tidak valid. Silakan masuk ulang.");
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = String(b.id ?? "");
  const password = String(b.password ?? "");
  if (password.length < PASSWORD_MIN) return fail(400, `Password minimal ${PASSWORD_MIN} karakter.`);

  // Read the target as the caller: RLS hides people they may not see.
  const { data: target } = await c.db.from("profiles").select("id, role, department_id").eq("id", id).maybeSingle();
  if (!target) return fail(404, "Anggota tidak ditemukan.");
  const allowed =
    target.id !== c.me.id &&
    (c.me.role === "kadiv" ? target.role !== "kadiv" : c.me.role === "kadep" && target.role === "staff" && target.department_id === c.me.department_id);
  if (!allowed) return fail(403, "Kamu tidak boleh mereset password anggota ini.");

  const a = admin();
  const { error } = await a.auth.admin.updateUserById(id, { password });
  if (error) return fail(400, error.message);
  await a.from("activity_logs").insert({ actor: c.me.id, subject: id, action: "password_direset", object_type: "profile" });
  return Response.json({ ok: true });
}
