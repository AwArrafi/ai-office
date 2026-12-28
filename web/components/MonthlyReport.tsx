"use client";

// Monthly report as an editable Word file, built in the browser from the data the viewer may see (PRD v2 §12.16).
import { useEffect, useState } from "react";
import { docx, type Picture } from "@/lib/docx";
import { addDays, type Person, today } from "@/lib/mock";
import { monthlyReport, monthName, unitName } from "@/lib/monthly";
import type { Store } from "@/lib/store";
import { btnCls, btnGhostCls, inputCls, TOOL_LABEL } from "./ui";

async function picture(image: Blob, draw?: (g: CanvasRenderingContext2D, w: number, h: number) => void): Promise<Picture> {
  const img = await createImageBitmap(image);
  const { width, height } = img;
  if (!draw) {
    img.close();
    return { data: new Uint8Array(await image.arrayBuffer()), type: image.type === "image/png" ? "png" : "jpeg", width, height };
  }
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const g = canvas.getContext("2d")!;
  g.drawImage(img, 0, 0);
  img.close();
  draw(g, width, height);
  const out = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.92));
  if (!out) throw new Error("cover");
  return { data: new Uint8Array(await out.arrayBuffer()), type: "jpeg", width, height };
}

// Writes the report month over the month line of the standing cover, on a light band like its "TEKNOLOGI INFORMASI" band.
// shortcut: positions fit the 2026 office cover (month line at about 61% of the height); adjust when the design changes.
function stampMonth(label: string) {
  return (g: CanvasRenderingContext2D, w: number, h: number) => {
    const top = h * 0.592, bottom = h * 0.632, left = w * 0.22, right = w * 0.78, band = bottom - top;
    const fill = g.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, "#ffffff");
    fill.addColorStop(1, "#f1e3e3");
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(left, top, right - left, band, band / 2);
    g.fill();
    let size = band * 0.68;
    const font = () => `bold ${size}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`;
    g.font = font();
    while (g.measureText(label).width > (right - left) * 0.9) (size *= 0.95), (g.font = font());
    g.fillStyle = "#1c3680";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(label, w / 2, top + band / 2);
  };
}

export function MonthlyReport({ store, viewer }: { store: Store; viewer: Person }) {
  const thisMonth = today.slice(0, 7);
  // Reports go out early in the next month, so last month is the usual pick.
  const [month, setMonth] = useState(addDays(`${thisMonth}-01`, -1).slice(0, 7));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  // The standing cover (stored once by the Kadiv) gets the month written on it; a picked file is used as it is, this once.
  const [standing, setStanding] = useState<Blob | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const kadiv = viewer.role === "kadiv";

  useEffect(() => {
    let live = true;
    store.reportCover().then((b) => live && setStanding(b));
    return () => { live = false; };
  }, []); // once per visit: the store's functions are new on every render

  function pickCover(file: File | undefined) {
    setError("");
    setNote("");
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type)) return setError("Sampul harus gambar PNG atau JPG.");
    if (file.size > 10 * 1024 * 1024) return setError("Sampul maksimal 10 MB.");
    setCover(file);
  }

  async function keepCover() {
    if (!cover) return;
    setBusy(true);
    const err = await store.saveReportCover(cover);
    setBusy(false);
    if (err) return setError(err);
    setStanding(cover);
    setCover(null);
    setNote("Sampul tetap tersimpan. Tulisan bulannya diganti otomatis tiap unduh.");
  }

  async function download() {
    setBusy(true);
    setError("");
    try {
      const [year, m] = month.split("-").map(Number);
      const heads = viewer.heads ?? [viewer.department_id];
      const departments = store.departments.filter((d) => viewer.role === "kadiv" || heads.includes(d.id));
      const doc = monthlyReport({
        year, month: m, today, viewer, departments,
        people: [...store.people, ...store.former], tasks: store.tasks, updates: store.updates, checkpoints: store.checkpoints, plans: store.plans,
        cover: cover ? await picture(cover)
          : standing ? await picture(standing, stampMonth(`BULAN ${monthName(year, m).split(" ")[0].toUpperCase()}`)) : undefined,
      });
      const url = URL.createObjectURL(new Blob([await docx(doc)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: `Laporan Bulanan ${unitName(viewer, departments)} ${monthName(year, m)}.docx` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError("Laporan gagal dibuat. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  const hint = note || (cover ? "Sampul ini dipakai apa adanya untuk unduhan ini."
    : standing ? "Sampul tetap dipakai, tulisan bulannya diganti otomatis."
    : kadiv ? "Belum ada sampul tetap. Pilih gambar, lalu klik Jadikan sampul tetap." : "");
  return (
    <div className="min-w-0">
      <label htmlFor="report-month" className={TOOL_LABEL}>Laporan bulanan (Word)</label>
      <div className="flex flex-wrap items-center gap-2">
        <input id="report-month" type="month" value={month} max={thisMonth} onChange={(e) => e.target.value && setMonth(e.target.value)} className={`${inputCls} sm:w-44`} />
        <label className={`${btnGhostCls} cursor-pointer border-slate-300/70 focus-within:outline-2 focus-within:outline-blue-600`} title={cover?.name}>
          {cover ? `Sampul: ${cover.name.length > 18 ? `${cover.name.slice(0, 15)}…` : cover.name}` : standing ? "Pakai sampul lain" : "Pilih sampul"}
          <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => { pickCover(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {cover && kadiv && <button className={`${btnGhostCls} border-slate-300/70`} onClick={keepCover} disabled={busy}>Jadikan sampul tetap</button>}
        {cover && <button className="px-1 text-sm font-medium text-slate-600 hover:text-slate-900 hover:underline" onClick={() => setCover(null)}>Batal</button>}
        <button className={btnCls} onClick={download} disabled={busy || !/^\d{4}-\d{2}$/.test(month) || month > thisMonth}>
          {busy ? "Memproses…" : "Unduh Word"}
        </button>
      </div>
      {(error || hint) && (
        <p className={`mt-2 text-xs ${error ? "text-red-700" : "text-slate-600"}`} role={error ? "alert" : "status"}>{error || hint}</p>
      )}
    </div>
  );
}
