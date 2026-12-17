// Reads the activities from the "Kertas Kerja" sheet of the RKA workbook. PRD v2 §12.15.
// Only names and months are taken: the amounts (Rp) never leave the file.
export type RkaItem = { title: string; group: string; months: number[] }; // months 1..12
type Row = unknown[];

const MONTHS = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september", "oktober", "november", "desember"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const text = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

// The sheet has "Uraian" (group, number left of it) with the activity one column to the right,
// and per month a volume column followed by an amount column that carries the month's name.
export function parseRka(rows: Row[]): RkaItem[] {
  const lower = (r: Row) => Array.from(r, (v) => text(v).toLowerCase());
  const head = rows.findIndex((r) => MONTHS.every((m) => lower(r).includes(m)) && lower(r).includes("uraian"));
  if (head < 0) return [];
  const names = lower(rows[head]);
  const col = names.indexOf("uraian");
  const cols = MONTHS.map((m) => names.indexOf(m));
  const items: RkaItem[] = [];
  let group = "";
  for (const r of rows.slice(head + 1)) {
    const title = text(r[col + 1]);
    const left = text(r[col]);
    if (!title && left && !text(r[col - 1]) && !/^(jumlah|kegiatan)/i.test(left)) group = left;
    const months = cols.flatMap((c, i) => (Number(r[c]) > 0 || Number(r[c - 1]) > 0 ? [i + 1] : []));
    // Lines without any month are sub headings or left empty in the RKA.
    if (title && months.length && !/^jumlah/i.test(title)) items.push({ title: title.slice(0, 200), group, months });
  }
  return items;
}

// "Tahun Anggaran | 2027": the first one found.
export function rkaYear(sheets: Row[][]): number | null {
  for (const rows of sheets)
    for (const r of rows) {
      if (!r.some((v) => /^tahun anggaran/i.test(text(v)))) continue;
      const y = r.map((v) => text(v)).find((v) => /^20\d\d$/.test(v));
      if (y) return Number(y);
    }
  return null;
}

export const monthNames = (months: number[]) => (months.length === 12 ? "tiap bulan" : months.map((m) => SHORT[m - 1]).join(", "));

// First day of the first month to the last day of the last one.
export const rkaPeriod = (months: number[], year: number) => ({
  plan_start: `${year}-${String(months[0]).padStart(2, "0")}-01`,
  plan_end: new Date(Date.UTC(year, months[months.length - 1], 0)).toISOString().slice(0, 10),
});
