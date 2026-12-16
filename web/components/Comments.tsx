"use client";

import { useState } from "react";
import { ROLE_LABEL } from "@/lib/mock";
import type { Store } from "@/lib/store";
import { btnCls, btnGhostCls, Chip, inputCls, LongText } from "./ui";

// Comments under one progress update. Everyone who can open the task may write; the database checks it again.
export function Comments({ store, update, me }: { store: Store; update: number; me: string }) {
  const list = store.comments.filter((c) => c.update_id === update);
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="mt-2 space-y-2 text-sm">
      {list.map((c) => {
        const p = store.people.find((x) => x.id === c.author);
        const leader = !!p && p.role !== "staff";
        return (
          <div key={c.id} className={`rounded-xl border px-3 py-2 ${leader ? "border-blue-200 bg-blue-50" : "border-slate-200 bg-white"}`}>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-semibold text-blue-950">{p?.name ?? "Anggota nonaktif"}</span>
              {leader && <Chip>{ROLE_LABEL[p.role]}</Chip>}
              <time dateTime={c.created_at}>{new Date(c.created_at).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
              {c.author === me && (
                <button type="button" className="ml-auto hover:text-red-700" aria-label="Hapus komentar ini"
                  onClick={async () => { if (confirm("Hapus komentar ini?")) setError((await store.removeComment(c.id)) ?? ""); }}>
                  Hapus
                </button>
              )}
            </div>
            <div className="mt-0.5 text-slate-800"><LongText text={c.body} /></div>
          </div>
        );
      })}
      {open ? (
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const err = await store.addComment(update, body.trim());
            setBusy(false);
            setError(err ?? "");
            if (!err) { setBody(""); setOpen(false); }
          }}
        >
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} maxLength={1000} autoFocus placeholder="Tulis komentar…" aria-label="Tulis komentar" className={inputCls} />
          <div className="flex gap-2">
            <button className={`${btnCls} px-3 py-1.5 text-xs`} disabled={!body.trim() || busy}>{busy ? "Mengirim…" : "Kirim"}</button>
            <button type="button" className={`${btnGhostCls} px-3 py-1.5 text-xs`} onClick={() => setOpen(false)}>Batal</button>
          </div>
        </form>
      ) : (
        <button type="button" className="text-xs font-semibold text-blue-700 hover:underline" onClick={() => setOpen(true)}>💬 {list.length ? "Balas" : "Komentari"}</button>
      )}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

// The newest comment on the task is not the assignee's own, so it still waits for their reply.
export const awaitsReply = (store: Store, task: number, assignee: string) => {
  const ups = new Set(store.updates.filter((u) => u.task === task).map((u) => u.id));
  const last = store.comments.filter((c) => ups.has(c.update_id)).at(-1);
  return !!last && last.author !== assignee;
};
