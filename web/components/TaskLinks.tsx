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

// Added by a leader who is not the one doing the task. The role check keeps files of a previous assignee out.
export const isDirection = (store: Store, l: TaskLink) => {
  const t = store.tasks.find((x) => x.id === l.task_id);
  const role = store.people.find((p) => p.id === l.added_by)?.role;
  return !!t && l.added_by !== t.assignee && !!role && role !== "staff";
};

// Attachment cards; a stored file opens in the preview.
export function LinkCards({ store, links, canRemove, onRemove }: { store: Store; links: TaskLink[]; canRemove?: (l: TaskLink) => boolean; onRemove?: (l: TaskLink) => void }) {
  const [preview, setPreview] = useState<TaskLink | null>(null);
  const name = (id: string) => store.people.find((p) => p.id === id)?.name ?? "—";
  return (
    <div className="@container text-sm">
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
      <ul className="grid gap-2 @lg:grid-cols-2 @4xl:grid-cols-3">
        {links.map((l) => (
          <li key={l.id} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
            <span aria-hidden className="text-xl leading-none">{l.file_path ? icon(l.title) : "🔗"}</span>
            <div className="min-w-0 flex-1">
              {l.file_path ? (
                <button type="button" onClick={() => setPreview(l)} className="wrap-anywhere text-left font-medium text-blue-700 hover:underline">{l.title}</button>
              ) : (
                <a href={l.url!} target="_blank" rel="noopener noreferrer" className="wrap-anywhere font-medium text-blue-700 hover:underline">{l.title}</a>
              )}
              <div className="text-xs text-slate-600">
                {name(l.added_by)} · {new Date(l.created_at).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{l.size ? ` · ${kb(l.size)}` : " · link"}
                {l.file_path && <> · <button type="button" className="text-blue-700 hover:underline" onClick={() => setPreview(l)}>Lihat</button></>}
              </div>
            </div>
            {canRemove?.(l) && (
              <button type="button" className="shrink-0 text-xs text-slate-600 hover:text-red-700" aria-label={`Hapus lampiran ${l.title}`} onClick={() => onRemove?.(l)}>
                Hapus
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// Links (Drive, OneDrive, etc.) and uploaded files attached to a task. Who may add or remove them is decided by RLS;
// `leader` only decides whether the remove button shows on links someone else added.
// A picked file is shown first and only uploaded after "Unggah"; a stored file opens in the same preview.
export function TaskLinks({ store, task, me, leader = false }: { store: Store; task: number; me: string; leader?: boolean }) {
  const links = store.links.filter((l) => l.task_id === task).reverse();
  const fromLeader = (l: TaskLink) => isDirection(store, l);
  const groups = [
    { title: "📌 Arahan pimpinan", hint: "Bahan atau petunjuk dari atasan untuk diolah.", box: "border-blue-300 bg-blue-50", links: links.filter(fromLeader) },
    { title: "Hasil kerja", hint: "Dikirim oleh yang mengerjakan tugas.", box: "border-slate-200 bg-slate-50/80", links: links.filter((l) => !fromLeader(l)) },
  ];
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<File | null>(null);
  const picker = useRef<HTMLInputElement>(null);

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

      {links.length === 0 && <p className="text-xs text-slate-600">Belum ada lampiran.</p>}
      {groups.filter((g) => g.links.length).map((g) => (
        <section key={g.title} className={`rounded-xl border p-3 ${g.box}`}>
          <h4 className="text-sm font-semibold text-blue-950">{g.title} ({g.links.length})</h4>
          <p className="mb-2 text-xs text-slate-700">{g.hint}</p>
          <LinkCards store={store} links={g.links} canRemove={(l) => leader || l.added_by === me} onRemove={remove} />
        </section>
      ))}

      <div className="@container">
      <div className="grid gap-2 @sm:grid-cols-[1fr_1fr_auto] @sm:items-center">
        <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} placeholder="Tempel link" aria-label="Link lampiran" className={inputCls} />
        <input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} placeholder="Judul link (opsional)" aria-label="Judul lampiran" className={inputCls} />
        <button type="button" className={`${btnGhostCls} px-4 text-xs`} disabled={!url.trim() || busy} onClick={add}>Tambah link</button>
      </div>
      </div>
      <input ref={picker} type="file" accept={ACCEPT} className="hidden" onChange={(e) => pick(e.target.files?.[0])} aria-label="Pilih file lampiran" />
      <button type="button" className="block w-full rounded-xl border-2 border-dashed border-orange-400 bg-orange-100 px-4 py-3 text-center text-orange-950 transition hover:border-orange-500 hover:bg-orange-200 focus-visible:outline-2 focus-visible:outline-orange-600 disabled:opacity-50" disabled={busy} onClick={() => picker.current?.click()}>
        <span className="block font-semibold">{busy ? "Mengunggah…" : leader ? "⬆ Unggah file arahan" : "⬆ Unggah file hasil kerja"}</span>
        <span className="block text-xs">PDF, Word, Excel, gambar · maks 10 MB · dicek dulu sebelum diunggah</span>
      </button>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
