"use client";

import { useEffect, useRef, useState } from "react";
import { type Person, ROLE_LABEL } from "@/lib/mock";
import { supabase } from "@/lib/supabase";
import { Avatar } from "./ui";

// The signed-in person, with sign-out. Closes on Escape or a click outside.
export function AccountMenu({ person, place }: { person: Person; place: string }) {
  const [open, setOpen] = useState(false);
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
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2.5 rounded-full border border-white/80 bg-white/60 py-1 pl-1 pr-3 text-left shadow-sm transition hover:bg-white/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-500/25"
      >
        <Avatar person={person} size="sm" />
        <span className="leading-tight">
          <span className="block text-sm font-semibold text-blue-950">{person.name}</span>
          <span className="block text-[11px] text-slate-600">{ROLE_LABEL[person.role]}</span>
        </span>
        <svg viewBox="0 0 20 20" className={`h-4 w-4 text-blue-700 transition ${open ? "rotate-180" : ""}`} fill="currentColor" aria-hidden>
          <path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-30 mt-2 w-60 origin-top-right animate-[menu-in_120ms_ease-out] rounded-2xl border border-white/90 bg-white/90 p-1.5 shadow-xl shadow-blue-900/15 backdrop-blur-xl"
        >
          <div className="flex items-center gap-2.5 px-2.5 py-2">
            <Avatar person={person} />
            <div className="min-w-0 leading-tight">
              <div className="truncate font-semibold text-blue-950">{person.name}</div>
              <div className="truncate text-xs text-slate-600">{person.title || ROLE_LABEL[person.role]}{place && ` · ${place}`}</div>
            </div>
          </div>
          <div className="my-1 h-px bg-slate-900/5" />
          <button
            role="menuitem"
            autoFocus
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
