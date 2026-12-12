// Appearance templates, shared by the 2D avatar (cards) and the 3D office figure.
// Ids must match the check constraint in supabase/migrations/20261212000000_look.sql.
export type Hair = "short" | "curly" | "none" | "hijab" | "long" | "bob";
export type Look = { id: string; label: string; skin: string; hair: Hair; hairColor: string; shirt: string; glasses?: boolean; beard?: boolean };

export const LOOKS: Look[] = [
  { id: "pria-rapi", label: "Pria rapi", skin: "#eec19b", hair: "short", hairColor: "#2b2320", shirt: "#1e3a8a" },
  { id: "pria-kacamata", label: "Pria berkacamata", skin: "#d9a27c", hair: "short", hairColor: "#1c1a19", shirt: "#0e7490", glasses: true },
  { id: "pria-ikal", label: "Pria rambut ikal", skin: "#b97a56", hair: "curly", hairColor: "#2a1f1a", shirt: "#475569" },
  { id: "pria-botak", label: "Pria botak", skin: "#d9a27c", hair: "none", hairColor: "#3a2a22", shirt: "#0f766e", beard: true },
  { id: "jilbab-navy", label: "Berjilbab navy", skin: "#eec19b", hair: "hijab", hairColor: "#1e3a5f", shirt: "#7ea6d6" },
  { id: "jilbab-pink", label: "Berjilbab dusty pink", skin: "#d9a27c", hair: "hijab", hairColor: "#d99aae", shirt: "#7c3a55" },
  { id: "wanita-panjang", label: "Wanita rambut panjang", skin: "#eec19b", hair: "long", hairColor: "#3a2a22", shirt: "#9a3b2e" },
  { id: "wanita-sebahu", label: "Wanita rambut sebahu", skin: "#b97a56", hair: "bob", hairColor: "#1c1a19", shirt: "#15803d", glasses: true },
];

// Not picked yet → a default from gender.
export const lookOf = (p: { look?: string | null; gender: "l" | "p" }) =>
  LOOKS.find((l) => l.id === p.look) ?? LOOKS.find((l) => l.id === (p.gender === "p" ? "wanita-sebahu" : "pria-rapi"))!;
