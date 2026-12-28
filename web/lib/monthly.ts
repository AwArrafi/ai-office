// Monthly report of the division as a Word document, built from data only (PRD v2 §12.16, stage 1: no AI).
import type { Block, Doc, Picture, Run } from "./docx.ts";
import { doneDate, jakartaDate } from "./kpi.ts";
import { addDays, NO_DUE, type Checkpoint, type Person, type Task, type TaskStatus, type TaskUpdate } from "./mock.ts";
import type { Plan } from "./plans.ts";
import { progressAt } from "./worklog.ts";

// The app serves one division (CLAUDE.md §1). The memo wording follows the office's monthly report template;
// change it here when the office changes it.
export const DIVISION = "Teknologi Informasi";
export const OFFICE = {
  company: "Perumda PAL Jaya",
  director: "Direktur Utama Perumda PAL Jaya",
  memoCode: "TI/PR.02.01", // memo number: <no>/TI/PR.02.01/<month in Roman>/<year>
  basis: "Memo Internal Nomor 001/SE/MPBIS/I/2025 tanggal 2 Januari 2025 perihal Penyampaian Laporan Bulanan",
  cc: ["Direktur Administrasi dan Keuangan Perumda PAL Jaya", "Direktur Teknik dan Usaha Perumda PAL Jaya"],
};

export type MonthInput = {
  year: number;
  month: number; // 1-12
  today: string;
  viewer: Person;
  departments: { id: number; name: string }[]; // the departments the report covers
  people: Person[]; // active and former, for names
  tasks: Task[];
  updates: TaskUpdate[]; // written updates only: their notes go into the report
  checkpoints: Checkpoint[];
  plans: Plan[];
  cover?: Picture; // chosen by the leader for this download; not stored
};

const lastDay = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
const long = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString("id-ID", { timeZone: "UTC", ...o });
export const monthName = (y: number, m: number) => long(`${y}-${String(m).padStart(2, "0")}-01`, { month: "long", year: "numeric" });
const fullDate = (d: string) => long(d, { day: "numeric", month: "long", year: "numeric" });
const memoDate = (d: string) => long(d, { day: "2-digit", month: "long", year: "numeric" });
const shortDate = (d: string) => long(d, { day: "numeric", month: "short", year: "numeric" });
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

const p = (...runs: Run[]): Block => ({ kind: "p", runs });
const h1 = (text: string): Block => ({ kind: "p", style: "Heading1", runs: [text] });
const h2 = (text: string): Block => ({ kind: "p", style: "Heading2", runs: [text] });
const fill = (text: string): Block => ({ kind: "p", runs: [{ text: `[${text}]`, mark: true }] });
const grid = (widths: number[], head: string[], rows: string[][]): Block => ({ kind: "table", border: true, head: true, widths, rows: [head, ...rows] });

// Who the report is from: the whole division for the kadiv, the departments a kadep leads otherwise.
export const unitName = (viewer: Person, departments: { name: string }[]) =>
  viewer.role === "kadiv" ? `Divisi ${DIVISION}` : `Departemen ${departments.map((d) => d.name).join(" & ")}`;

export function monthlyReport(x: MonthInput): Doc {
  const from = `${x.year}-${String(x.month).padStart(2, "0")}-01`;
  const asOf = [lastDay(x.year, x.month), x.today].sort()[0]; // a month still running stands as of today
  const month = monthName(x.year, x.month);
  const name = (id: string) => x.people.find((q) => q.id === id)?.name ?? "–";
  const deptOf = (t: Task) => x.people.find((q) => q.id === t.assignee)?.department_id;
  const ids = new Set(x.departments.map((d) => d.id));
  const ours = x.tasks.filter((t) => ids.has(deptOf(t) ?? -1));
  const done = new Map(ours.map((t) => [t.id, doneDate(t.id, x.updates, x.checkpoints)]));
  const doneBy = (t: Task, day: string) => (done.get(t.id) ?? NO_DUE) <= day;

  // Where a task stood at the end of the month: tasks with checkpoints follow their ticks, others their last update.
  const at = (t: Task): { progress: number; status: TaskStatus } => {
    if (doneBy(t, asOf)) return { progress: 100, status: "Selesai" };
    const own = x.checkpoints.filter((c) => c.task_id === t.id);
    const last = x.updates.filter((u) => u.task === t.id && u.date <= asOf).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id).at(-1);
    const progress = (own.length ? progressAt(`${asOf}T23:59:59+07:00`, own) : last?.progress) ?? 0;
    const status = last && last.status !== "Selesai" ? last.status : progress > 0 ? "Dikerjakan" : "Belum mulai";
    return { progress: Math.min(progress, 99), status };
  };
  // Started by the end of the month and not finished before it began.
  const worked = (t: Task) => t.created <= asOf && !doneBy(t, addDays(from, -1));
  const row = (t: Task, i: number) => {
    const s = at(t);
    return [String(i + 1), t.title, name(t.assignee), t.due === NO_DUE ? "–" : shortDate(t.due), `${s.progress}%`, s.status];
  };
  const notes = (tasks: Task[]): Block[] => {
    const ups = x.updates
      .filter((u) => u.date >= from && u.date <= asOf && tasks.some((t) => t.id === u.task) && u.note.trim())
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    const ticks = x.checkpoints
      .filter((c) => c.done_at && tasks.some((t) => t.id === c.task_id))
      .map((c) => ({ c, day: jakartaDate(c.done_at!) }))
      .filter(({ day }) => day >= from && day <= asOf)
      .sort((a, b) => a.day.localeCompare(b.day));
    const out: Block[] = [p({ text: "Catatan bulan ini:", bold: true })];
    if (!ups.length) out.push({ kind: "p", indent: 357, runs: ["Tidak ada catatan update pada bulan ini."] });
    for (const u of ups) {
      const who = name(tasks.find((t) => t.id === u.task)!.assignee);
      out.push({ kind: "p", indent: 357, runs: [`• ${shortDate(u.date)} – ${who}: `, ...(u.status === "Terkendala" ? [{ text: "Kendala: ", bold: true }] : []), u.note.trim()] });
    }
    if (ticks.length) out.push(p({ text: "Checkpoint selesai: ", bold: true }, ticks.map(({ c, day }) => `${c.title} (${shortDate(day)})`).join("; ")));
    return out;
  };

  const unit = unitName(x.viewer, x.departments);
  const division = x.viewer.role === "kadiv";
  const sender = `Kepala ${unit} ${OFFICE.company}`;
  const signature: Block[] = [
    { kind: "p", align: "both", first: true, runs: [`Sehubungan dengan ${OFFICE.basis}, bersama ini disampaikan Laporan Bulanan ${unit} Bulan ${month} sebagaimana terlampir.`] },
    { kind: "p", align: "both", first: true, runs: [`Demikian disampaikan, atas perhatian dan perkenan Bapak${division ? "" : "/Ibu"} diucapkan terima kasih.`] },
    { kind: "p", align: "center", indent: 2400, runs: [`\nKepala ${unit}\n${OFFICE.company}\n\n\n\n`, x.viewer.name] },
  ];
  // Kadiv's memo carries an initial box for each department head, as in the office template.
  const initials: Block[] = division && x.departments.length ? [{
    kind: "table", border: true, align: "right", width: Math.min(24 * x.departments.length, 100), widths: x.departments.map(() => 1), rows: [
      x.departments.map((d) => ({ blocks: [{ kind: "p", align: "center", runs: [{ text: `Kepala Departemen\n${d.name}`, small: true }] }] as Block[] })),
      x.departments.map(() => ({ blocks: [{ kind: "p", runs: ["\n\n"] }] as Block[] })),
    ],
  }] : [];
  const front: Block[] = [
    { kind: "p", align: "center", runs: [{ text: "MEMO INTERNAL", bold: true, underline: true }] },
    {
      kind: "table", border: true, widths: [2.4, 0.3, 7.3], rows: [
        ["Nomor Memo", ":", [{ text: "[no]", mark: true }, `/${OFFICE.memoCode}/${ROMAN[Number(x.today.slice(5, 7)) - 1]}/${x.today.slice(0, 4)}`]],
        ["Tanggal Memo", ":", memoDate(x.today)],
        ["Dari", ":", sender],
        ["Kepada", ":", division ? OFFICE.director : `Kepala Divisi ${DIVISION} ${OFFICE.company}`],
        ["Perihal", ":", `Laporan Bulanan ${unit} Bulan ${month}`],
        [{ blocks: [], span: 2 }, { blocks: signature }],
      ],
    },
    p("Tembusan:"),
    ...(division ? OFFICE.cc.map((c, i) => p(`${i + 1}. ${c}${i < OFFICE.cc.length - 1 ? ";" : "."}`)) : [fill("isi tembusan bila ada")]),
    ...initials,
  ];
  const blocks: Block[] = [
    { kind: "p", style: "Title", runs: [`LAPORAN BULANAN ${unit.toUpperCase()}\nBULAN ${month.toUpperCase()}`] },
  ];

  x.departments.forEach((d, i) => {
    blocks.push(h1(`${ROMAN[i] ?? i + 1}. Kegiatan Departemen ${d.name}`));
    const mine = ours.filter((t) => deptOf(t) === d.id);
    const plans = x.plans.filter((pl) => pl.department_id === d.id && mine.some((t) => t.plan === pl.id && worked(t)));
    plans.forEach((pl, n) => {
      const tasks = mine.filter((t) => t.plan === pl.id && t.created <= asOf);
      const finished = tasks.filter((t) => doneBy(t, asOf)).length;
      const pct = Math.round(tasks.reduce((a, t) => a + at(t).progress, 0) / tasks.length);
      const late = finished < tasks.length && pl.plan_end && asOf > pl.plan_end ? " Melewati jadwal RKA." : "";
      blocks.push(
        h2(`${n + 1}. ${pl.title}`),
        p(`Jadwal RKA: ${pl.plan_start ? `${shortDate(pl.plan_start)} s.d. ${shortDate(pl.plan_end ?? pl.plan_start)}` : "belum dijadwalkan"}. ` +
          `Posisi per ${fullDate(asOf)}: progres ${pct}%, ${finished} dari ${tasks.length} tugas selesai.${late}`),
        grid([1, 7, 3, 3, 2, 3], ["No", "Tugas", "Pelaksana", "Tenggat", "Progres", "Status"], tasks.map(row)),
        ...notes(tasks),
      );
    });
    const other = mine.filter((t) => t.plan === null && worked(t));
    if (!plans.length && !other.length) blocks.push(p("Tidak ada kegiatan yang tercatat pada bulan ini."));
    if (other.length) {
      blocks.push(
        h2(`${plans.length + 1}. Kegiatan di luar RKA`),
        grid([1, 8, 3, 3, 3], ["No", "Kegiatan", "Pelaksana", "Selesai", "Status"], other.map((t, k) => {
          const end = done.get(t.id);
          return [String(k + 1), t.title, name(t.assignee), end && end <= asOf ? shortDate(end) : "–", at(t).status];
        })),
      );
    }
  });

  // Finished tasks per month since January, the month before included even when it is in the previous year.
  const count = (y: number, m: number) => {
    const a = `${y}-${String(m).padStart(2, "0")}-01`, b = lastDay(y, m);
    const fin = ours.filter((t) => { const e = done.get(t.id); return e !== undefined && e >= a && e <= b; });
    return { all: fin.length, rka: fin.filter((t) => t.plan !== null).length };
  };
  const now = count(x.year, x.month);
  const [py, pm] = x.month === 1 ? [x.year - 1, 12] : [x.year, x.month - 1];
  const before = count(py, pm).all;
  const trend = now.all > before ? "naik dari" : now.all < before ? "turun dari" : "sama dengan";
  const months = Array.from({ length: x.month }, (_, k) => ({ m: k + 1, ...count(x.year, k + 1) }));
  const total = months.reduce((a, r) => ({ all: a.all + r.all, rka: a.rka + r.rka }), { all: 0, rka: 0 });
  const n = x.departments.length;
  blocks.push(
    h1(`${ROMAN[n] ?? n + 1}. Rekapitulasi Tugas Selesai Tahun ${x.year}`),
    p(`Sebanyak ${now.all} tugas selesai pada ${month} (${now.rka} dari RKA, ${now.all - now.rka} di luar RKA), ${trend} ${before} tugas pada ${monthName(py, pm)}.`),
    grid([1, 5, 3, 3, 3], ["No", "Bulan", "Tugas selesai", "Dari RKA", "Di luar RKA"], [
      ...months.map((r) => [String(r.m), monthName(x.year, r.m).split(" ")[0], String(r.all), String(r.rka), String(r.all - r.rka)]),
      ["", "Total", String(total.all), String(total.rka), String(total.all - total.rka)],
    ]),
    h1(`${ROMAN[n + 1] ?? n + 2}. Lain-lain (diisi manual)`),
    h2("Ringkasan penggunaan anggaran dan prognosa"),
    fill("isi tabel anggaran: RKA, realisasi, serapan, dan prognosa sampai akhir tahun"),
    h2("Pemakaian mesin fotokopi"),
    fill("isi pemakaian dan kuota bulan ini"),
    h2("Dokumentasi kegiatan"),
    fill("tempel foto dokumentasi kegiatan bulan ini"),
  );

  return { header: unit.toUpperCase(), footer: `LAPORAN BULAN ${month.toUpperCase().replace(" ", " TAHUN ")}`, front, cover: x.cover, blocks };
}
