// Hides people's names before text goes to the AI model, and puts them back in the answer (PRD v2: names are masked).
// Masks: every word of each member's name, and the word after an honorific (Pak, Bu, Mas, ...), in any letter case.
// Over-masking ("ibu kota" -> "ibu [ORANG_n]") is accepted: a leaked name is worse than an odd placeholder.
// shortcut: a non-member named without an honorific ("ketemu Aulia") is not caught; add a name list if that matters.

const HONORIFIC = "Pak|Bu|Bapak|Ibu|Mas|Mbak|Mba|Bang|Kak|Dik|Teh|Aa|Om|Tante|Sdr|Sdri";
const LETTER = "\\p{L}\\p{N}";
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function makeMask(memberNames: string[]) {
  const token = new Map<string, string>(); // lower-cased name -> placeholder
  const original = new Map<string, string>(); // placeholder -> name as written back (members: as in the directory)
  const add = (name: string) => {
    const key = name.toLowerCase();
    if (!token.has(key)) {
      const t = `[ORANG_${token.size + 1}]`;
      token.set(key, t);
      original.set(t, name);
    }
  };

  const honorific = new RegExp(`^(${HONORIFIC})\\.?$`, "i");
  for (const full of memberNames) {
    for (const word of full.split(/\s+/)) if (word.length >= 3 && !honorific.test(word)) add(word);
  }

  return {
    hide(text: string) {
      // names after an honorific, e.g. "Mas Aulia" -> "Mas [ORANG_n]"
      for (const m of text.matchAll(new RegExp(`(?<![${LETTER}])(?:${HONORIFIC})\\.?\\s+(\\p{L}[\\p{L}'-]+)`, "giu"))) add(m[1][0].toUpperCase() + m[1].slice(1)); // "mas aulia" comes back as "Aulia"
      // longest first, so a longer name is replaced before a shorter one inside it
      const names = [...token.keys()].sort((a, b) => b.length - a.length);
      let out = text;
      for (const n of names) out = out.replace(new RegExp(`(?<![${LETTER}])${escape(n)}(?![${LETTER}])`, "giu"), token.get(n)!);
      return out;
    },
    show(text: string) {
      return text.replace(/\[ORANG_\d+\]/g, (t) => original.get(t) ?? t);
    },
  };
}
