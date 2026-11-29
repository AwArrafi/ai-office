"use client";

import { Usage, usePoll } from "@/lib/api";

const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const num = (n: number) => n.toLocaleString("id-ID");

export default function UsagePage() {
  const { data, error } = usePoll<Usage>("/usage", 5000);
  const local = data?.rows.filter((r) => r.provider === "ollama") ?? [];
  const tokens = local.reduce((s, r) => s + r.input_tokens + r.output_tokens, 0);

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Usage &amp; biaya</h2>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Biaya cloud API" value={data ? rp(data.cloud_cost) : "-"} hint="Belum ada provider cloud (Phase 5)" />
        <Stat label="Token model lokal" value={data ? num(tokens) : "-"} hint="Ollama di PC Anda, tanpa biaya API" />
        <Stat label="Total estimasi biaya" value={data ? rp(data.total_cost) : "-"} hint="Listrik PC tidak dihitung" />
      </div>
      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
            <tr>
              <th className="px-3 py-2 font-medium">Agent</th>
              <th className="px-3 py-2 font-medium">Provider</th>
              <th className="px-3 py-2 font-medium">Model</th>
              <th className="px-3 py-2 text-right font-medium">Eksekusi</th>
              <th className="px-3 py-2 text-right font-medium">Token input</th>
              <th className="px-3 py-2 text-right font-medium">Token output</th>
              <th className="px-3 py-2 text-right font-medium">Biaya</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((r) => (
              <tr key={`${r.agent}-${r.provider}-${r.model}`} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800">
                <td className="px-3 py-1.5">{r.agent}</td>
                <td className="px-3 py-1.5">{r.provider === "sandbox" ? "sandbox (Docker)" : r.provider}</td>
                <td className="px-3 py-1.5 font-mono text-xs">{r.model}</td>
                <td className="px-3 py-1.5 text-right">{num(r.executions)}</td>
                <td className="px-3 py-1.5 text-right">{r.provider === "sandbox" ? "-" : num(r.input_tokens)}</td>
                <td className="px-3 py-1.5 text-right">{r.provider === "sandbox" ? "-" : num(r.output_tokens)}</td>
                <td className="px-3 py-1.5 text-right">{rp(r.estimated_cost)}</td>
              </tr>
            ))}
            {data?.rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-4 text-center text-zinc-500">Belum ada eksekusi.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      <div className="mt-1 text-xs text-zinc-500">{hint}</div>
    </div>
  );
}
