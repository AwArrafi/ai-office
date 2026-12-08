"use client";

import { useState } from "react";
import { supabase, toEmail } from "@/lib/supabase";
import { LogoMark } from "./Logo";
import { btnCls, inputCls } from "./ui";

export function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-linear-to-br from-sky-100 via-blue-50 to-blue-200 p-4">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[30rem] w-[30rem] rounded-full bg-sky-300/50 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-48 -right-24 h-[34rem] w-[34rem] rounded-full bg-blue-400/30 blur-3xl" aria-hidden />

      <form
        className="glass relative w-full max-w-sm space-y-5 rounded-3xl p-7"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const { error } = await supabase.auth.signInWithPassword({ email: toEmail(username), password });
          setBusy(false);
          // One message for both cases, so the form does not reveal which usernames exist.
          if (error) setError(error.status === 400 ? "Username atau password salah." : "Gagal masuk. Cek koneksi lalu coba lagi.");
        }}
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <LogoMark className="h-14 w-14 drop-shadow-[0_8px_18px_rgb(29_78_216/0.35)]" />
          <div>
            <h1 className="text-2xl font-bold text-blue-950">
              AI<span className="text-sky-600">·</span>Office
            </h1>
            <p className="text-sm text-slate-700">Masuk dengan akun dari pimpinanmu</p>
          </div>
        </div>

        <label className="block text-sm font-medium text-slate-700">
          Username
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            autoFocus
            autoComplete="username"
            autoCapitalize="none"
            placeholder="cth: budi"
            className={`${inputCls} mt-1`}
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            className={`${inputCls} mt-1`}
          />
        </label>

        {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <button className={`${btnCls} w-full py-2.5`} disabled={busy}>{busy ? "Memeriksa…" : "Masuk"}</button>
        <p className="text-center text-xs text-slate-700">Lupa password? Minta pimpinan untuk meresetnya.</p>
      </form>
    </div>
  );
}
