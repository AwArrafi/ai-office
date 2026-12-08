import { createClient } from "@supabase/supabase-js";

// Browser client: publishable key only. What each user may read or write is decided by RLS in the database.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);

// Accounts use a placeholder domain, so people log in with just a username.
export const LOGIN_DOMAIN = "aioffice.test";
export const toEmail = (username: string) => {
  const u = username.trim().toLowerCase();
  return u.includes("@") ? u : `${u}@${LOGIN_DOMAIN}`;
};

export type Profile = {
  id: string;
  name: string;
  title: string;
  role: "kadiv" | "kadep" | "staff";
  gender: "l" | "p";
  department_id: number | null;
  active: boolean;
};
