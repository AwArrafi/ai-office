// Server-only helpers for API routes. Never import this from a component: it reads the secret key.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const noSession = { persistSession: false, autoRefreshToken: false };

// Bypasses RLS. Use only for what users cannot do themselves (creating logins, setting passwords).
export const admin = () => createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: noSession });

export type Caller = { id: string; role: "kadiv" | "kadep" | "staff"; department_id: number | null };

// Who is calling, from their session token. Returns a client that acts as them (so RLS still applies).
export async function caller(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const db = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: noSession,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data } = await db.auth.getUser(token);
  if (!data.user) return null;
  const { data: me } = await db.from("profiles").select("id, role, department_id, active").eq("id", data.user.id).maybeSingle();
  if (!me?.active) return null;
  return { db, me: me as Caller };
}

export const fail = (status: number, error: string) => Response.json({ error }, { status });

export const PASSWORD_MIN = 8;
