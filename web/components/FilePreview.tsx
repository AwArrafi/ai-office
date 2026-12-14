"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { btnGhostCls } from "./ui";

type Sheet = { name: string; rows: unknown[][] };
type Shown =
  | { kind: "loading" }
  | { kind: "error"; msg: string }
  | { kind: "none" }
  | { kind: "frame" | "image"; url: string }
  | { kind: "text"; text: string }
  | { kind: "word" }
  | { kind: "sheets"; sheets: Sheet[] };

// Big sheets are cut so the browser stays responsive; the download has everything.
const MAX_ROWS = 500;
const MAX_COLS = 40;
const extOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

// Shows a file inside the app: PDF, images, text, Word (.docx) and Excel/CSV.
// Everything is rendered in this browser; the file is not sent anywhere else.
// getBlob: an uploaded attachment (from Storage) or a file picked but not uploaded yet.
// name: the file name (decides how it is shown); title: the dialog heading, defaults to the name.
export function FilePreview({ name, title = name, getBlob, onClose, onDownload, actions }: {
  name: string;
  title?: string;
  getBlob: () => Promise<Blob | null>;
  onClose: () => void;
  onDownload?: () => void;
  actions?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const word = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<Shown>({ kind: "loading" });
  const [sheet, setSheet] = useState(0);
  const ext = extOf(name);

  useEffect(() => {
    dialog.current?.showModal();
    let url = "";
    let gone = false;
    (async () => {
      if (!["pdf", "png", "jpg", "jpeg", "webp", "txt", "csv", "docx", "xlsx", "xls"].includes(ext)) return setShown({ kind: "none" });
      const blob = await getBlob();
      if (gone) return;
      if (!blob) return setShown({ kind: "error", msg: "File tidak bisa dibuka. Mungkin sudah dihapus, atau kamu tidak punya akses." });
      try {
        if (ext === "pdf" || ext === "png" || ext === "jpg" || ext === "jpeg" || ext === "webp") {
          // Re-typed so the browser shows it instead of offering a download.
          url = URL.createObjectURL(new Blob([blob], { type: ext === "pdf" ? "application/pdf" : `image/${ext === "jpg" ? "jpeg" : ext}` }));
          return setShown({ kind: ext === "pdf" ? "frame" : "image", url });
        }
        if (ext === "txt") return setShown({ kind: "text", text: await blob.text() });
        if (ext === "docx") return setShown({ kind: "word" });
        const XLSX = await import("xlsx");
        const book = XLSX.read(await blob.arrayBuffer(), { type: "array", sheetRows: MAX_ROWS + 1 });
        setShown({
          kind: "sheets",
          sheets: book.SheetNames.map((name) => ({ name, rows: XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1, defval: "", raw: false }) })),
        });
      } catch {
        setShown({ kind: "error", msg: "File ini tidak bisa ditampilkan. Coba unduh saja." });
      }
    })();
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
    // One dialog per file (callers key it), so getBlob is read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ext]);

  // docx-preview draws into a real element, so it runs once that element exists.
  useEffect(() => {
    if (shown.kind !== "word" || !word.current) return;
    const box = word.current;
    (async () => {
      const blob = await getBlob();
      if (!blob) return;
      const { renderAsync } = await import("docx-preview");
      await renderAsync(blob, box, undefined, { inWrapper: true, ignoreLastRenderedPageBreak: true, breakPages: true });
      // Links inside a document open in a new tab, and never as script.
      box.querySelectorAll("a").forEach((a) => {
        if (!/^https?:/i.test(a.getAttribute("href") ?? "")) a.removeAttribute("href");
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      });
    })().catch(() => setShown({ kind: "error", msg: "Dokumen Word ini tidak bisa ditampilkan. Coba unduh saja." }));
      // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown.kind]);

  const s = shown.kind === "sheets" ? shown.sheets[sheet] : null;
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      className="m-auto h-[90vh] open:flex w-[min(1000px,95vw)] flex-col overflow-hidden rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-slate-900/50"
      aria-label={`Pratinjau ${title}`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <h2 className="min-w-0 truncate font-semibold text-blue-950">{title}</h2>
        <div className="flex shrink-0 gap-2">
          {actions}
          {onDownload && <button className={`${btnGhostCls} text-xs`} onClick={onDownload}>Unduh</button>}
          <button className={`${btnGhostCls} text-xs`} onClick={() => dialog.current?.close()} aria-label="Tutup pratinjau">✕ Tutup</button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-slate-100">
        {shown.kind === "loading" && <p className="p-6 text-sm text-slate-700">Memuat…</p>}
        {shown.kind === "error" && <p role="alert" className="p-6 text-sm text-red-700">{shown.msg}</p>}
        {shown.kind === "none" && <p className="p-6 text-sm text-slate-700">Pratinjau belum tersedia untuk file .{ext}. {onDownload ? "Klik “Unduh” untuk membukanya." : ""}</p>}
        {shown.kind === "frame" && <iframe src={shown.url} title={title} className="h-full w-full border-0" />}
        {shown.kind === "image" && (
          // eslint-disable-next-line @next/next/no-img-element -- local blob, not an optimisable remote image
          <img src={shown.url} alt={title} className="mx-auto max-h-full max-w-full object-contain p-4" />
        )}
        {shown.kind === "text" && <pre className="whitespace-pre-wrap break-words p-5 font-mono text-sm text-slate-900">{shown.text}</pre>}
        {shown.kind === "word" && <div ref={word} className="docx-box" />}
        {s && (
          <div className="p-3">
            {shown.kind === "sheets" && shown.sheets.length > 1 && (
              <div className="mb-2 flex flex-wrap gap-1" role="tablist">
                {shown.sheets.map((x, i) => (
                  <button key={x.name} role="tab" aria-selected={i === sheet} onClick={() => setSheet(i)}
                    className={`rounded-lg px-3 py-1 text-xs ${i === sheet ? "bg-white font-semibold text-blue-800 shadow-sm" : "text-slate-700 hover:bg-white/60"}`}>
                    {x.name}
                  </button>
                ))}
              </div>
            )}
            {s.rows.length === 0 ? (
              <p className="p-3 text-sm text-slate-700">Sheet ini kosong.</p>
            ) : (
              <table className="border-collapse bg-white text-xs">
                <tbody>
                  {s.rows.slice(0, MAX_ROWS).map((r, i) => (
                    <tr key={i}>
                      <th className="border border-slate-200 bg-slate-50 px-2 py-1 text-right font-normal text-slate-500">{i + 1}</th>
                      {r.slice(0, MAX_COLS).map((c, j) => <td key={j} className="whitespace-nowrap border border-slate-200 px-2 py-1">{String(c)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {s.rows.length > MAX_ROWS && <p className="mt-2 text-xs text-slate-700">Hanya {MAX_ROWS} baris pertama yang ditampilkan. Unduh untuk melihat semuanya.</p>}
          </div>
        )}
      </div>
    </dialog>
  );
}
