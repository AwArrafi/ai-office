"use client";

import { useRef, useState } from "react";
import { MAX_FILE, type Store, type TaskLink } from "@/lib/store";
import { btnCls, btnGhostCls, inputCls } from "./ui";
import { FilePreview } from "./FilePreview";

// Same list as the bucket's allowed types; the database refuses anything else anyway.
const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.txt,.csv,.zip";
const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const icon = (name: string) => {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return ext === "pdf" ? "📕" : /^docx?$/.test(ext) ? "📘" : /^(xlsx?|csv)$/.test(ext) ? "📗" : /^pptx?$/.test(ext) ? "📙" : /^(png|jpe?g|webp)$/.test(ext) ? "🖼️" : ext === "zip" ? "🗜️" : "📄";
};

// Links (Drive, OneDrive, etc.) and uploaded files attached to a task. Who may add or remove them is decided by RLS;
// `leader` only decides whether the remove button shows on links someone else added.
// A picked file is shown first and only uploaded after "Unggah"; a stored file opens in the same preview.
export function TaskLinks({ store, task, me, leader = false }: { store: Store; task: number; me: string; leader?: boolean }) {
  const links = store.links.filter((l) => l.task_id === task);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<TaskLink | null>(null);
  const [picked, setPicked] = useState<File | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const name = (id: string) => store.people.find((p) => p.id === id)?.name ?? "—";

  const pick = (file: File | undefined) => {
    if (picker.current) picker.current.value = "";
    if (!file) return;
    if (file.size > MAX_FILE) return setError("File maksimal 10 MB. Untuk file besar, pakai link Google Drive.");
    setError("");
    setPicked(file);
  };
  const upload = async () => {
    if (!picked) return;
    setBusy(true);
    const err = await store.addFile(task, picked);
    setBusy(false);
    setError(err ?? "");
    setPicked(null);
  };
  const remove = async (l: TaskLink) => {
    if (l.file_path && !confirm(`Hapus file “${l.title}”? File akan hilang permanen.`)) return;
    setError((await store.removeLink(l)) ?? "");
  };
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
    <div className="space-y-3 text-sm">
      {preview && (
        <FilePreview
          key={preview.id}
          name={preview.title}
          getBlob={() => store.fileBlob(preview.file_path!)}
          onDownload={async () => {
            const u = await store.fileUrl(preview.file_path!);
            if (u) window.location.assign(u);
          }}
          onClose={() => setPreview(null)}
        />
      )}
      {picked && (
        <FilePreview
          key={`${picked.name}-${picked.lastModified}`}
          name={picked.name}
          title={`Cek dulu: ${picked.name} (${kb(picked.size)})`}
          getBlob={async () => picked}
          onClose={() => setPicked(null)}
          actions={<button className={`${btnCls} px-3 py-1.5 text-xs`} disabled={busy} onClick={upload}>{busy ? "Mengunggah…" : "Unggah file ini"}</button>}
        />
      )}

      {links.length === 0 ? (
        <p className="text-xs text-slate-600">Belum ada lampiran.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[...links].reverse().map((l) => (
            <li key={l.id} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
              <span aria-hidden className="text-xl leading-none">{l.file_path ? icon(l.title) : "🔗"}</span>
              <div className="min-w-0 flex-1">
                {l.file_path ? (
                  <button type="button" onClick={() => setPreview(l)} className="break-words text-left font-medium text-blue-700 hover:underline">{l.title}</button>
                ) : (
                  <a href={l.url!} target="_blank" rel="noopener noreferrer" className="break-words font-medium text-blue-700 hover:underline">{l.title}</a>
                )}
                <div className="text-xs text-slate-600">
                  {name(l.added_by)} · {new Date(l.created_at).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{l.size ? ` · ${kb(l.size)}` : " · link"}
                  {l.file_path && <> · <button type="button" className="text-blue-700 hover:underline" onClick={() => setPreview(l)}>Lihat</button></>}
                </div>
              </div>
              {(leader || l.added_by === me) && (
                <button type="button" className="shrink-0 text-xs text-slate-600 hover:text-red-700" aria-label={`Hapus lampiran ${l.title}`} onClick={() => remove(l)}>
                  Hapus
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-2 sm:grid-cols-[1fr_200px_auto] sm:items-center">
        <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} placeholder="Tempel link (https://…)" aria-label="Link lampiran" className={inputCls} />
        <input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} placeholder="Judul link (opsional)" aria-label="Judul lampiran" className={inputCls} />
        <button type="button" className={`${btnGhostCls} px-4 text-xs`} disabled={!url.trim() || busy} onClick={add}>Tambah link</button>
      </div>
      <input ref={picker} type="file" accept={ACCEPT} className="hidden" onChange={(e) => pick(e.target.files?.[0])} aria-label="Pilih file lampiran" />
      <button type="button" className={`${btnGhostCls} w-full border-dashed text-xs`} disabled={busy} onClick={() => picker.current?.click()}>
        {busy ? "Mengunggah…" : "📎 Pilih file untuk diunggah · PDF, Word, Excel, gambar · maks 10 MB · dicek dulu sebelum diunggah"}
      </button>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
