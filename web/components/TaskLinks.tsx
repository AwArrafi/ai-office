"use client";

import { useState } from "react";
import type { Store } from "@/lib/store";
import { btnGhostCls, inputCls } from "./ui";

// Links (Drive, OneDrive, etc.) attached to a task. Who may add or remove them is decided by RLS;
// `leader` only decides whether the remove button shows on links someone else added.
export function TaskLinks({ store, task, me, leader = false }: { store: Store; task: number; me: string; leader?: boolean }) {
  const links = store.links.filter((l) => l.task_id === task);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = (id: string) => store.people.find((p) => p.id === id)?.name ?? "—";

  const add = async () => {
    const u = url.trim();
    if (!/^https?:\/\/\S+$/i.test(u)) return setError("Link harus diawali http:// atau https://");
    setBusy(true);
    const err = await store.addLink(task, title.trim() || u, u);
    setBusy(false);
    if (err) return setError(err);
    setTitle("");
    setUrl("");
    setError("");
  };

  return (
    <div className="space-y-2 text-sm">
      {links.length === 0 ? (
        <p className="text-xs text-slate-600">Belum ada lampiran.</p>
      ) : (
        <ul className="space-y-1.5">
          {links.map((l) => (
            <li key={l.id} className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="break-words font-medium text-blue-700 hover:underline">🔗 {l.title}</a>
                <div className="text-xs text-slate-600">{name(l.added_by)}</div>
              </div>
              {(leader || l.added_by === me) && (
                <button type="button" className="shrink-0 text-xs text-slate-600 hover:text-red-700" aria-label={`Hapus lampiran ${l.title}`} onClick={() => store.removeLink(l.id)}>
                  Hapus
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-1.5 pt-1">
        <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} placeholder="Tempel link (https://…)" aria-label="Link lampiran" className={inputCls} />
        <div className="flex gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} placeholder="Judul (opsional)" aria-label="Judul lampiran" className={inputCls} />
          <button type="button" className={`${btnGhostCls} shrink-0 px-3 text-xs`} disabled={!url.trim() || busy} onClick={add}>{busy ? "…" : "Tambah"}</button>
        </div>
        {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      </div>
    </div>
  );
}
