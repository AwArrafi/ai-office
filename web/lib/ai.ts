// Server-only: calls a free model on OpenRouter (OpenAI-compatible API) and records the job in ai_jobs.
// Never import this from a component: it reads OPENROUTER_API_KEY and uses the secret Supabase key.
import { makeMask } from "./mask";
import { admin } from "./server";

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const MAX_OUTPUT = 2048; // tokens; unbounded output once made a small model loop until timeout (v1 lesson)

export const jakartaToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

async function complete(system: string, user: string): Promise<{ text: string } | { error: string }> {
  const key = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!key || !model) return { error: "AI belum diatur di server (OPENROUTER_API_KEY / OPENROUTER_MODEL)." };
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "AI Office" },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: MAX_OUTPUT,
      reasoning: { enabled: false }, // thinking used up the whole token limit and left an empty or cut-off answer
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(90_000),
  }).catch(() => null);
  if (!res) return { error: "AI tidak merespons. Coba lagi sebentar lagi." };
  if (res.status === 429) return { error: "Batas pemakaian AI gratis sedang tercapai. Coba lagi nanti." };
  if (!res.ok) return { error: `Layanan AI menolak permintaan (${res.status}). Coba lagi nanti.` };
  const data = (await res.json().catch(() => null)) as { choices?: { finish_reason?: string; message?: { content?: string } }[] } | null;
  const text = (data?.choices?.[0]?.message?.content ?? "")
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .replace(/\*\*|__/g, "") // the page shows plain text, so Markdown bold would appear as raw asterisks
    .replace(/^#+\s*/gm, "")
    .trim();
  if (!text) return { error: "AI tidak memberi jawaban. Coba lagi." };
  if (data?.choices?.[0]?.finish_reason === "length") return { error: "Jawaban AI terpotong. Coba lagi, atau pilih periode yang lebih pendek." };
  return { text: text.slice(0, 6000) };
}

// Free models sometimes slip into another script mid-sentence, or invent a person. Both are rejected, not shown.
export function badOutput(text: string, sent: string): string | null {
  if (/[぀-ヿ㐀-鿿가-힯Ѐ-ӿ؀-ۿ]/.test(text)) return "ada huruf bukan Latin";
  const known = new Set(sent.match(/\[ORANG_\d+\]/g) ?? []);
  if ((text.match(/\[ORANG_\d+\]/g) ?? []).some((t) => !known.has(t))) return "menyebut orang yang tidak ada di data";
  return null;
}

// Runs one job: names are masked on the way out and restored on the way back. Status and errors go to ai_jobs.
// extra: text made from data (not by the model), appended to the stored result.
export async function runJob(jobId: number, system: string, data: string, names: string[], extra = "") {
  const db = admin();
  const mask = makeMask(names);
  await db.from("ai_jobs").update({ status: "diproses", started_at: new Date().toISOString(), model: process.env.OPENROUTER_MODEL ?? null }).eq("id", jobId);
  const sent = mask.hide(data);
  let out = await complete(system, sent);
  if ("text" in out) {
    const bad = badOutput(out.text, sent);
    if (bad) out = { error: `Hasil AI ditolak (${bad}). Coba lagi.` };
  }
  const finished_at = new Date().toISOString();
  if ("error" in out) {
    await db.from("ai_jobs").update({ status: "gagal", error: out.error, finished_at }).eq("id", jobId);
    return out;
  }
  const result = mask.show(out.text) + extra;
  await db.from("ai_jobs").update({ status: "selesai", result, finished_at }).eq("id", jobId);
  return { text: result };
}

const RULES = `Aturan:
- Tulis dalam bahasa Indonesia yang rapi dan ringkas.
- Hanya gunakan informasi dari data yang diberikan. Jangan menambah fakta, angka, tanggal, alasan, atau nama yang tidak ada.
- Tulis penanda seperti [ORANG_1] persis apa adanya; itu nama orang yang disamarkan. Pertahankan sapaan di depannya (Pak, Bu, Mas, dan sebagainya).
- Tanpa salam, tanpa penutup, tanpa penjelasan tentang dirimu.
- Teks biasa tanpa format Markdown: jangan pakai **, #, atau _. Untuk poin, awali baris dengan "- ".`;

export const RECAP_PROMPT = `Kamu membuat rekap kerja seorang anggota tim untuk atasannya, dari catatan progres harian dalam satu periode.
Tulis TEPAT tiga bagian ini, berurutan, masing-masing judulnya di baris sendiri:
Selesai:
Berjalan:
Kendala:
Di bawah tiap judul, satu poin per tugas dengan format "- Judul tugas — ringkasan singkat (paling banyak 20 kata)".
Selesai = tugas yang status terakhirnya Selesai. Berjalan = tugas lain yang dikerjakan di periode ini, sebutkan progres terakhirnya.
Kendala = tugas berstatus Terkendala atau catatan yang menyebut hambatan, sebutkan hambatan dan progres terakhirnya.
Kalau sebuah bagian kosong, tulis "- Tidak ada". Jangan menulis bagian lain.
${RULES}`;
