import { test } from "node:test";
import assert from "node:assert/strict";
import { monthlyReport } from "./monthly.ts";
import { docx, parts } from "./docx.ts";

const person = (id, role, department_id) => ({ id, name: id.toUpperCase(), role, title: "", department_id, gender: "l" });
const task = (id, assignee, plan, created, due, title = `Tugas ${id}`) =>
  ({ id, assignee, title, description: "", created, due, status: "Dikerjakan", progress: 0, side: plan === null, plan });
const up = (id, t, date, progress, status, note = "") => ({ id, task: t, date, note, progress, status, aiAssisted: false, createdAt: `${date}T03:00:00Z` });

const input = (departments) => ({
  year: 2026, month: 11, today: "2026-12-07",
  viewer: person("kadiv", "kadiv", null),
  departments,
  people: [person("kadiv", "kadiv", null), person("ani", "staff", 1), person("budi", "staff", 2)],
  plans: [
    { id: 10, title: "SIPAS", description: "", department_id: 1, plan_start: "2026-10-01", plan_end: "2026-11-30" },
    { id: 11, title: "Belum dimulai", description: "", department_id: 1, plan_start: "2026-11-01", plan_end: "2026-12-31" },
  ],
  tasks: [
    task(1, "ani", 10, "2026-10-01", "2026-11-20"),
    task(2, "ani", 10, "2026-11-01", "2026-12-15"),
    task(6, "ani", 10, "2026-11-01", "2026-12-15", "Desain"),
    task(3, "ani", null, "2026-11-05", "2026-11-06", "Perbaikan printer"),
    task(4, "ani", null, "2026-10-10", "2026-10-15", "Instal ulang Oktober"),
    task(5, "budi", null, "2026-11-01", "2026-11-03", "Tugas infra"),
  ],
  updates: [
    up(1, 1, "2026-11-18", 100, "Selesai", "SIPAS selesai"),
    up(2, 2, "2026-11-10", 40, "Terkendala", "server <down> & lambat"),
    up(3, 2, "2026-12-02", 80, "Dikerjakan", "catatan Desember"),
    up(4, 3, "2026-11-06", 100, "Selesai"),
    up(5, 4, "2026-10-15", 100, "Selesai"),
    up(6, 5, "2026-11-03", 100, "Selesai"),
  ],
  checkpoints: [
    { id: 1, task_id: 6, title: "Wireframe", due: "2026-11-20", done_at: "2026-11-12T03:00:00Z", done_by: "ani", created_at: "2026-11-01T01:00:00Z" },
    { id: 2, task_id: 6, title: "Mockup", due: "2026-12-10", done_at: null, done_by: null, created_at: "2026-11-01T01:00:00Z" },
  ],
});
// Paragraphs as lines; table rows as cells joined by " | ", a cell's own runs joined directly.
const runs = (rs) => rs.map((r) => (typeof r === "string" ? r : r.text)).join("");
const cell = (c) => (Array.isArray(c) ? runs(c) : c?.blocks ? text({ blocks: c.blocks }) : runs([c]));
const text = (doc) => doc.blocks.flatMap((b) => (b.kind === "p" ? [runs(b.runs)] : b.kind === "table" ? b.rows.map((row) => row.map(cell).join(" | ")) : [])).join("\n");

test("RKA lines show where their tasks stood at the end of the month", () => {
  const t = text(monthlyReport(input([{ id: 1, name: "Software" }])));
  assert.match(t, /1\. SIPAS/);
  assert.match(t, /progres 63%, 1 dari 3 tugas selesai\./); // (100 + 40 + 50) / 3; the December update does not count
  assert.match(t, /2 \| Tugas 2 \| ANI \| 15 Des 2026 \| 40% \| Terkendala/);
  assert.match(t, /Desain \| ANI \| 15 Des 2026 \| 50% \| Dikerjakan/);
  assert.match(t, /Kendala: server <down> & lambat/);
  assert.match(t, /Checkpoint selesai: Wireframe \(12 Nov 2026\)/);
  assert.doesNotMatch(t, /catatan Desember|Belum dimulai|Melewati jadwal/);
});

test("work outside RKA lists only what was worked on in the month", () => {
  const t = text(monthlyReport(input([{ id: 1, name: "Software" }])));
  assert.match(t, /2\. Kegiatan di luar RKA/);
  assert.match(t, /1 \| Perbaikan printer \| ANI \| 6 Nov 2026 \| Selesai/);
  assert.doesNotMatch(t, /Instal ulang Oktober|Tugas infra/);
});

test("the recap counts finished tasks per month against the month before", () => {
  const one = text(monthlyReport(input([{ id: 1, name: "Software" }])));
  assert.match(one, /Sebanyak 2 tugas selesai pada November 2026 \(1 dari RKA, 1 di luar RKA\), naik dari 1 tugas pada Oktober 2026\./);
  assert.match(one, /Total \| 3 \| 1 \| 2/);
  const both = text(monthlyReport(input([{ id: 1, name: "Software" }, { id: 2, name: "Infra" }])));
  assert.match(both, /II\. Kegiatan Departemen Infra/);
  assert.match(both, /Tugas infra/);
  assert.match(both, /Sebanyak 3 tugas selesai pada November 2026/);
});

test("the Word file escapes notes and opens as a zip with every part", async () => {
  const doc = monthlyReport(input([{ id: 1, name: "Software" }]));
  const xml = parts(doc)["word/document.xml"];
  assert.match(xml, /server &lt;down&gt; &amp; lambat/);
  assert.equal(doc.footer, "LAPORAN BULAN NOVEMBER TAHUN 2026");
  const { CFB } = await import("xlsx");
  const zip = CFB.read(await docx(doc), { type: "array" });
  for (const f of Object.keys(parts(doc))) assert.ok(zip.FullPaths.some((p) => p.endsWith(`/${f}`)), f);
});

test("the memo follows the office template, and a kadep's goes to the kadiv", () => {
  const kadiv = monthlyReport(input([{ id: 1, name: "Software" }, { id: 2, name: "Infra" }]));
  const memo = text({ blocks: kadiv.front });
  assert.match(memo, /Nomor Memo \| : \| \[no\]\/TI\/PR\.02\.01\/XII\/2026/);
  assert.match(memo, /Tanggal Memo \| : \| 07 Desember 2026/);
  assert.match(memo, /Kepada \| : \| Direktur Utama Perumda PAL Jaya/);
  assert.match(memo, /1\. Direktur Administrasi dan Keuangan Perumda PAL Jaya;/);
  assert.match(parts(kadiv)["word/document.xml"], /Kepala Departemen<\/w:t><w:br\/><w:t xml:space="preserve">Infra/); // initial box per department
  const kadep = monthlyReport({ ...input([{ id: 1, name: "Software" }]), viewer: person("kadep", "kadep", 1) });
  const kmemo = text({ blocks: kadep.front });
  assert.match(kmemo, /Dari \| : \| Kepala Departemen Software Perumda PAL Jaya/);
  assert.match(kmemo, /Kepada \| : \| Kepala Divisi Teknologi Informasi Perumda PAL Jaya/);
  assert.doesNotMatch(parts(kadep)["word/document.xml"], /Kepala Departemen<\/w:t><w:br\/>/);
});

test("a cover picture gets its own page between the memo and the report", () => {
  const cover = { data: new Uint8Array([1, 2, 3]), type: "jpeg", width: 1241, height: 1755 };
  const all = parts(monthlyReport({ ...input([{ id: 1, name: "Software" }]), cover }));
  assert.deepEqual(all["word/media/cover.jpeg"], cover.data);
  assert.match(all["word/_rels/document.xml.rels"], /Id="rIdCover"[^>]*Target="media\/cover\.jpeg"/);
  const xml = all["word/document.xml"];
  assert.ok(xml.indexOf("MEMO INTERNAL") < xml.indexOf('r:embed="rIdCover"') && xml.indexOf('r:embed="rIdCover"') < xml.indexOf("LAPORAN BULANAN"));
  assert.equal(xml.match(/<w:sectPr\b/g).length, 3); // memo, cover, report
  assert.equal(parts(monthlyReport(input([{ id: 1, name: "Software" }])))["word/media/cover.jpeg"], undefined);
});
