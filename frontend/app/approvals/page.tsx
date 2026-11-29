"use client";

import { useEffect, useState } from "react";
import StatusBadge from "@/components/StatusBadge";
import { Agent, Approval, api, fmtTime, usePoll } from "@/lib/api";

const card = "rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900";

export default function ApprovalsPage() {
  const list = usePoll<Approval[]>("/approvals");
  const agents = usePoll<Agent[]>("/agents", 10000);
  const name = (id: number | null) => agents.data?.find((a) => a.id === id)?.name ?? "Sistem";
  const pending = list.data?.filter((a) => a.status === "Pending") ?? [];
  const history = list.data?.filter((a) => a.status !== "Pending") ?? [];

  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-1 text-lg font-semibold">Menunggu persetujuan</h2>
        <p className="mb-3 text-sm text-zinc-500">
          Tidak ada yang dijalankan tanpa persetujuan Anda. Jika tidak diputuskan sebelum batas waktu, permintaan kedaluwarsa dan
          tindakan dibatalkan.
        </p>
        {list.error && <p className="text-sm text-red-600">{list.error}</p>}
        <div className="space-y-4">
          {pending.map((a) => (
            <PendingCard key={a.id} a={a} agent={name(a.agent_id)} onDone={list.refresh} />
          ))}
          {list.data && pending.length === 0 && <p className="text-sm text-zinc-500">Tidak ada permintaan.</p>}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Riwayat</h2>
        <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
              <tr>
                <th className="px-3 py-2 font-medium">#</th>
                <th className="px-3 py-2 font-medium">Diminta</th>
                <th className="px-3 py-2 font-medium">Agent</th>
                <th className="px-3 py-2 font-medium">Task</th>
                <th className="px-3 py-2 font-medium">Tindakan</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Catatan</th>
              </tr>
            </thead>
            <tbody>
              {history.map((a) => (
                <tr key={a.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800">
                  <td className="px-3 py-1.5 text-zinc-500">{a.id}</td>
                  <td className="whitespace-nowrap px-3 py-1.5 text-zinc-500">{fmtTime(a.requested_at)}</td>
                  <td className="px-3 py-1.5">{name(a.agent_id)}</td>
                  <td className="px-3 py-1.5">{a.task_id ? <a href={`/tasks#${a.task_id}`} className="underline">#{a.task_id}</a> : "-"}</td>
                  <td className="px-3 py-1.5 font-mono text-xs">{a.action_type}</td>
                  <td className="px-3 py-1.5"><StatusBadge status={a.status} /></td>
                  <td className="px-3 py-1.5">{a.note}</td>
                </tr>
              ))}
              {list.data && history.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-4 text-center text-zinc-500">Belum ada riwayat.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const color = left === 0 ? "text-red-600" : left < 120 ? "text-orange-600" : "text-zinc-700 dark:text-zinc-300";
  return (
    <p className={`mt-2 text-sm font-medium tabular-nums ${color}`} aria-live="off">
      {left === 0 ? "Waktu habis — permintaan kedaluwarsa" : `Sisa waktu ${mm}:${ss}`}
    </p>
  );
}

function PendingCard({ a, agent, onDone }: { a: Approval; agent: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(action: "approve" | "reject") {
    setBusy(true);
    setError(null);
    try {
      await api(`/approvals/${a.id}/${action}`, { method: "POST" });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`${card} border-orange-300 dark:border-orange-900`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge status="Waiting Approval" />
        <span className="font-medium">{a.action_payload.description ?? a.action_type}</span>
      </div>
      <p className="mt-1 text-xs text-zinc-500">
        #{a.id} · diminta {agent} · task{" "}
        {a.task_id ? <a href={`/tasks#${a.task_id}`} className="underline">#{a.task_id}</a> : "-"} · kedaluwarsa{" "}
        {fmtTime(a.expires_at)}
      </p>
      <Countdown until={a.expires_at} />
      {a.action_payload.command && (
        <>
          <h3 className="mt-3 text-xs font-medium text-zinc-500">Perintah yang akan dijalankan</h3>
          <pre className="mt-1 overflow-auto whitespace-pre-wrap rounded-lg bg-zinc-100 p-2 font-mono text-xs dark:bg-zinc-800">{a.action_payload.command}</pre>
        </>
      )}
      {a.action_payload.code && (
        <details className="mt-3" open>
          <summary className="cursor-pointer text-xs font-medium text-zinc-500">Kode yang akan dijalankan (test_generated.py)</summary>
          <pre className="mt-1 max-h-96 overflow-auto rounded-lg bg-zinc-100 p-2 font-mono text-xs dark:bg-zinc-800">{a.action_payload.code}</pre>
        </details>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          onClick={() => decide("approve")}
          disabled={busy}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          Setujui &amp; jalankan
        </button>
        <button
          onClick={() => decide("reject")}
          disabled={busy}
          className="rounded-lg border border-red-300 px-4 py-2 text-sm text-red-700 disabled:opacity-40 dark:border-red-900 dark:text-red-400"
        >
          Tolak
        </button>
        {error && <span className="text-sm text-red-600">{error}</span>}
      </div>
    </div>
  );
}
