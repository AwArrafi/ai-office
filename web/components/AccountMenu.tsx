"use client";

import { useEffect, useRef, useState } from "react";
import { type Person, ROLE_LABEL } from "@/lib/mock";
import { supabase } from "@/lib/supabase";
import { LOOKS, lookOf } from "@/lib/look";
import { Avatar, LookFace, btnCls, inputCls } from "./ui";

// The signed-in person: pick a look template, change password, sign out. Closes on Escape or a click outside.
export function AccountMenu({ person, place, onLook }: { person: Person; place: string; onLook: (look: string) => Promise<string | null> }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"menu" | "look" | "password">("menu");
  const picking = mode === "look";
  const [saving, setSaving] = useState("");
  const [err, setErr] = useState("");
  const current = lookOf(person).id;
  const pick = async (id: string) => {
    setSaving(id);
    setErr((await onLook(id)) ?? "");
    setSaving("");
  };
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={root} className="relative ml-auto">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => { setOpen((v) => !v); setMode("menu"); setErr(""); }}
        className="flex items-center gap-2.5 rounded-full border border-white/80 bg-white/60 py-1 pl-1 pr-3 text-left shadow-sm transition hover:bg-white/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-500/25"
      >
        <Avatar person={person} size="sm" />
        <span className="leading-tight">
          <span className="block text-sm font-semibold text-blue-950">{person.name}</span>
          <span className="block text-xs text-slate-700">{ROLE_LABEL[person.role]}</span>
        </span>
        <svg viewBox="0 0 20 20" className={`h-4 w-4 text-blue-700 transition ${open ? "rotate-180" : ""}`} fill="currentColor" aria-hidden>
          <path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute right-0 top-full z-30 mt-2 ${mode === "menu" ? "w-60" : "w-80"} origin-top-right animate-[menu-in_120ms_ease-out] rounded-2xl border border-white/90 bg-white/90 p-1.5 shadow-xl shadow-blue-900/15 backdrop-blur-xl`}
        >
          <div className="flex items-center gap-2.5 px-2.5 py-2">
            <Avatar person={person} />
            <div className="min-w-0 leading-tight">
              <div className="truncate font-semibold text-blue-950">{person.name}</div>
              <div className="truncate text-xs text-slate-700">{person.title || ROLE_LABEL[person.role]}{place && ` · ${place}`}</div>
            </div>
          </div>
          <div className="my-1 h-px bg-slate-900/5" />
          {picking ? (
            <div className="px-1.5 pb-1.5">
              <div className="mb-2 px-1 text-xs text-slate-700">Pilih tampilanmu (dipakai di kartu tim dan kantor)</div>
              <div className="grid grid-cols-4 gap-1.5">
                {LOOKS.map((l) => (
                  <button
                    key={l.id}
                    title={l.label}
                    aria-label={l.label}
                    aria-pressed={l.id === current}
                    disabled={!!saving}
                    onClick={() => pick(l.id)}
                    className={`aspect-square overflow-hidden rounded-xl ring-2 transition focus:outline-none focus-visible:ring-sky-500 disabled:opacity-60 ${l.id === current ? "ring-sky-600" : "ring-transparent hover:ring-sky-300"}`}
                  >
                    <LookFace look={l} />
                  </button>
                ))}
              </div>
              {err && <p className="mt-2 px-1 text-xs text-red-700">{err}</p>}
            </div>
          ) : mode === "password" ? (
            <PasswordForm onDone={() => setMode("menu")} />
          ) : (
            <>
            <button
              role="menuitem"
              autoFocus
              onClick={() => setMode("look")}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium text-blue-950 hover:bg-sky-50 focus:bg-sky-50 focus:outline-none"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
                <circle cx="10" cy="7" r="3" /><path d="M4 17c.8-3.2 3.2-5 6-5s5.2 1.8 6 5" />
              </svg>
              Ubah tampilan
            </button>
            <button
              role="menuitem"
              onClick={() => setMode("password")}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium text-blue-950 hover:bg-sky-50 focus:bg-sky-50 focus:outline-none"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
                <rect x="4" y="9" width="12" height="8" rx="1.5" /><path d="M7 9V6.5a3 3 0 0 1 6 0V9" />
              </svg>
              Ganti password
            </button>
            </>
          )}
          <button
            role="menuitem"
            onClick={() => supabase.auth.signOut()}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium text-red-700 hover:bg-red-50 focus:bg-red-50 focus:outline-none"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M8 4H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3M13 13.5 16.5 10 13 6.5M16.5 10H8" />
            </svg>
            Keluar
          </button>
        </div>
      )}
    </div>
  );
}

// The first password comes from a leader; members replace it here. The current password is checked first,
// so an unattended open session cannot be used to lock the owner out.
function PasswordForm({ onDone }: { onDone: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const save = async () => {
    if (next.length < 8) return setMsg("Password baru minimal 8 karakter.");
    if (next !== again) return setMsg("Ulangi password baru belum sama.");
    if (next === current) return setMsg("Password baru harus beda dari yang lama.");
    setBusy(true);
    const email = (await supabase.auth.getUser()).data.user?.email;
    const check = email ? await supabase.auth.signInWithPassword({ email, password: current }) : null;
    if (!check || check.error) {
      setBusy(false);
      return setMsg("Password lama salah.");
    }
    const { error } = await supabase.auth.updateUser({ password: next });
    setBusy(false);
    if (error) return setMsg(error.message);
    setOk(true);
    setMsg("Password diganti ✓ Pakai password baru saat login berikutnya.");
    setCurrent(""); setNext(""); setAgain("");
  };
  const field = (label: string, value: string, set: (v: string) => void, auto: string) => (
    <label className="block text-xs text-slate-700">
      {label}
      <input type="password" value={value} onChange={(e) => { set(e.target.value); setMsg(""); setOk(false); }} autoComplete={auto} required className={`${inputCls} mt-1`} />
    </label>
  );
  return (
    <form className="space-y-2.5 px-1.5 pb-1.5" onSubmit={(e) => { e.preventDefault(); save(); }}>
      {field("Password lama", current, setCurrent, "current-password")}
      {field("Password baru (min. 8 karakter)", next, setNext, "new-password")}
      {field("Ulangi password baru", again, setAgain, "new-password")}
      {msg && <p role={ok ? "status" : "alert"} className={`text-xs ${ok ? "text-emerald-700" : "text-red-700"}`}>{msg}</p>}
      <div className="flex gap-2">
        <button className={`${btnCls} flex-1`} disabled={busy || !current || !next || !again}>{busy ? "Menyimpan…" : "Simpan"}</button>
        <button type="button" className="rounded-xl px-3 text-sm text-slate-700 hover:bg-slate-100" onClick={onDone}>Kembali</button>
      </div>
    </form>
  );
}
