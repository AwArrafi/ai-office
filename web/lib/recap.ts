// A recap is stored as plain text with fixed section titles ("Selesai:", "Berjalan:", ...) and "- " points.
// The page splits it back into sections; text that does not follow the format is shown as it is.
// "Tidak lapor" only appears in recaps made before v2.4 (daily duty dropped); kept so they still render.
export const RECAP_SECTIONS = ["Selesai", "Berjalan", "Kendala", "Lewat tenggat", "Tidak lapor", "Izin/libur"] as const;

export type RecapSection = { title: string; items: string[] };

export function parseRecap(text: string): RecapSection[] | null {
  const head = new RegExp(`^(${RECAP_SECTIONS.join("|")})\\s*:?\\s*$`, "i");
  const out: RecapSection[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const h = line.match(head);
    if (h) {
      out.push({ title: RECAP_SECTIONS.find((s) => s.toLowerCase() === h[1].toLowerCase())!, items: [] });
    } else if (out.length) {
      const item = line.replace(/^[-•*]\s*/, "");
      if (!/^tidak ada\.?$/i.test(item)) out[out.length - 1].items.push(item);
    }
  }
  return out.length ? out : null;
}
