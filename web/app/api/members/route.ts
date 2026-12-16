// Leaders add a member: creates the login (needs the secret key) and the profile (as the caller, so RLS checks it too).
import { toEmail } from "@/lib/supabase";
import { PASSWORD_MIN, admin, caller, fail } from "@/lib/server";

export async function POST(req: Request) {
  const c = await caller(req);
  if (!c) return fail(401, "Sesi tidak valid. Silakan masuk ulang.");
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = String(b.name ?? "").trim();
  const title = String(b.title ?? "").trim();
  const role = b.role;
  const username = String(b.username ?? "").trim().toLowerCase();
  const password = String(b.password ?? "");
  const gender = b.gender === "p" ? "p" : "l";

  if (!name || name.length > 80 || title.length > 80) return fail(400, "Nama wajib diisi (maks. 80 huruf).");
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return fail(400, "Username 3–30 karakter: huruf kecil, angka, titik, minus, atau garis bawah.");
  if (password.length < PASSWORD_MIN) return fail(400, `Password minimal ${PASSWORD_MIN} karakter.`);

  // Kadiv adds a kadep or staff to any department; a kadep adds staff to a department they lead (checked by RLS on insert below).
  let department_id: number | null;
  if (c.me.role === "kadiv" && (role === "kadep" || role === "staff")) department_id = Number(b.department_id) || null;
  else if (c.me.role === "kadep" && role === "staff") department_id = Number(b.department_id) || c.me.department_id;
  else return fail(403, "Kamu tidak boleh menambah anggota dengan peran itu.");
  if (!department_id) return fail(400, "Pilih departemennya.");

  const a = admin();
  const created = await a.auth.admin.createUser({ email: toEmail(username), password, email_confirm: true });
  if (created.error) return fail(400, created.error.code === "email_exists" ? "Username sudah dipakai." : created.error.message);

  const inserted = await c.db.from("profiles").insert({ id: created.data.user.id, name, title, role, department_id, gender });
  if (inserted.error) {
    await a.auth.admin.deleteUser(created.data.user.id); // no orphan login without a profile
    return fail(403, inserted.error.code === "42501" ? "Kamu tidak boleh menambah anggota ke departemen itu." : inserted.error.message);
  }
  return Response.json({ ok: true });
}
