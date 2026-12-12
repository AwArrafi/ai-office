"use client";

import { useState } from "react";
import { ABSENCE_LABEL, type Absence, type AbsenceKind, type Person, STATUS_LABEL_ABSENCE, addDays, today } from "@/lib/mock";
import type { Store } from "@/lib/store";
import { Card, Chip, btnCls, btnGhostCls, fmtDate, inputCls, selectCls } from "./ui";

const range = (a: string, b: string) => (a === b ? fmtDate(a) : `${fmtDate(a)} – ${fmtDate(b)}`);

// Mirrors app.can_assign() in the database (which is what actually enforces it): who may approve or record leave for whom.
const canDecide = (viewer: Person, p: Person) =>
  viewer.role === "kadiv" || (viewer.role === "kadep" && p.role === "staff" && p.department_id === viewer.department_id);

const STATUS_TONE = { diajukan: "amber", disetujui: "green", ditolak: "red" } as const;

// Leave (izin, sakit, cuti, dinas luar) for one of `people`. A member's own entry is a request the leader approves;
// a leader's entry for their people is approved at once (PRD v2 §12.11). Only approved days carry no reporting duty.
export function AbsenceCard({ store, viewer, people }: { store: Store; viewer: Person; people: Person[] }) {
  const [who, setWho] = useState(people[0]?.id ?? viewer.id);
  const target = people.find((p) => p.id === who) ?? viewer;
  const direct = canDecide(viewer, target); // recorded and approved at once
  const list = store.off.absences.filter((a) => a.person === target.id && a.end_date >= addDays(today, -90));
  const [kind, setKind] = useState<AbsenceKind>("izin");
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const add = async () => {
    if (end < start) return setError("Tanggal selesai tidak boleh sebelum tanggal mulai.");
    setBusy(true);
    const err = await store.addAbsence({ person: target.id, start_date: start, end_date: end, kind, note: note.trim() });
    setBusy(false);
    setError(err ?? "");
    if (!err) setNote("");
  };

  return (
    <Card className="p-5">
      <h2 className="font-semibold text-blue-950">Izin / tidak masuk</h2>
      <p className="mb-3 text-xs text-slate-700">
        {direct
          ? "Dicatat langsung dan otomatis disetujui. Hari itu tidak dihitung bolong laporan."
          : `Diajukan ke ${viewer.role === "kadep" ? "Kadiv" : "Kadep/Kadiv"}. Setelah disetujui, hari itu tidak dihitung bolong laporan.`}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {people.length > 1 && (
          <label className="text-xs text-slate-700 sm:col-span-2">Untuk
            <select value={who} onChange={(e) => setWho(e.target.value)} className={`${selectCls} mt-1`}>
              {people.map((p) => <option key={p.id} value={p.id}>{p.id === viewer.id ? `${p.name} (saya)` : p.name}</option>)}
            </select>
          </label>
        )}
        <label className="text-xs text-slate-700">Jenis
          <select value={kind} onChange={(e) => setKind(e.target.value as AbsenceKind)} className={`${selectCls} mt-1`}>
            {Object.entries(ABSENCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-700">Keterangan (opsional)
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="cth: demam" className={`${inputCls} mt-1`} />
        </label>
        <label className="text-xs text-slate-700">Mulai
          <input type="date" value={start} onChange={(e) => { setStart(e.target.value); if (e.target.value > end) setEnd(e.target.value); }} className={`${inputCls} mt-1`} />
        </label>
        <label className="text-xs text-slate-700">Sampai
          <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
      </div>
      <button className={`${btnCls} mt-3`} disabled={busy || !start || !end} onClick={add}>{direct ? "Catat" : "Ajukan"}</button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}

      {list.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-900/5 border-t border-slate-900/5 text-sm">
          {list.map((a) => (
            <AbsenceRow key={a.id} store={store} a={a} decide={direct} remove={direct || (a.added_by === viewer.id && a.status === "diajukan")} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function AbsenceRow({ store, a, decide, remove, showName = false }: { store: Store; a: Absence; decide: boolean; remove: boolean; showName?: boolean }) {
  const name = (id: string | null) => store.people.find((p) => p.id === id)?.name ?? "—";
  const [error, setError] = useState("");
  const act = async (q: Promise<string | null>) => setError((await q) ?? "");
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 py-2">
      <div className="min-w-0">
        {showName && <span className="font-semibold text-blue-950">{name(a.person)} · </span>}
        <span className="font-medium text-blue-950">{ABSENCE_LABEL[a.kind]}</span> · {range(a.start_date, a.end_date)}{" "}
        <Chip tone={STATUS_TONE[a.status]}>{STATUS_LABEL_ABSENCE[a.status]}</Chip>
        {a.note && <div className="text-xs text-slate-700">{a.note}</div>}
        <div className="text-xs text-slate-600">
          {a.added_by === a.person ? "diajukan sendiri" : `dicatat ${name(a.added_by)}`}
          {a.decided_by && a.decided_by !== a.added_by && ` · ${a.status === "ditolak" ? "ditolak" : "disetujui"} ${name(a.decided_by)}`}
        </div>
        {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      </div>
      <div className="flex shrink-0 gap-3 text-xs font-semibold">
        {decide && a.status === "diajukan" && (
          <>
            <button className="text-emerald-700 hover:underline" onClick={() => act(store.decideAbsence(a.id, true))}>Setujui</button>
            <button className="text-red-700 hover:underline" onClick={() => act(store.decideAbsence(a.id, false))}>Tolak</button>
          </>
        )}
        {remove && <button className="text-slate-600 hover:underline" onClick={() => act(store.removeAbsence(a.id))}>{a.status === "diajukan" && !decide ? "Batalkan" : "Hapus"}</button>}
      </div>
    </li>
  );
}

// Requests waiting for this leader's decision. Renders nothing when there are none.
export function AbsenceRequests({ store, viewer }: { store: Store; viewer: Person }) {
  const pending = store.off.absences.filter((a) => {
    const p = store.people.find((x) => x.id === a.person);
    return a.status === "diajukan" && p && p.id !== viewer.id && canDecide(viewer, p);
  });
  if (pending.length === 0) return null;
  return (
    <Card className="border-amber-200/80 bg-amber-50/80! p-5">
      <h2 className="font-semibold text-amber-900">{pending.length} pengajuan izin menunggu ACC</h2>
      <ul className="mt-2 divide-y divide-amber-900/10 text-sm">
        {pending.map((a) => <AbsenceRow key={a.id} store={store} a={a} decide remove={false} showName />)}
      </ul>
    </Card>
  );
}

// Office holidays (national holidays, cuti bersama, office days off): one list for everyone, kept by the kadiv and kadep.
export function HolidayCalendar({ store }: { store: Store }) {
  const year = today.slice(0, 4);
  const shown = store.off.holidays.filter((h) => h.date >= `${year}-01-01`);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return (
    <Card className="p-5">
      <h2 className="font-semibold text-blue-950">Hari libur kantor</h2>
      <p className="mb-3 text-xs text-slate-700">Libur nasional, cuti bersama (SKB 3 Menteri), dan libur kantor. Berlaku untuk semua anggota: tidak ada kewajiban lapor.</p>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const err = await store.addHoliday(date, name.trim());
          setError(err ?? "");
          if (!err) { setDate(""); setName(""); }
        }}
      >
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required aria-label="Tanggal libur" className={`${inputCls} sm:w-44`} />
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} placeholder="cth: Hari Raya Natal" aria-label="Nama libur" className={`${inputCls} min-w-0 flex-1`} />
        <button className={`${btnGhostCls} shrink-0`} disabled={!date || !name.trim()}>+ Libur</button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {shown.length === 0 ? (
        <p className="mt-4 text-sm text-slate-700">Belum ada hari libur untuk tahun {year}.</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-900/5 border-t border-slate-900/5 text-sm">
          {shown.map((h) => (
            <li key={h.date} className={`flex items-center justify-between gap-2 py-2 ${h.date < today ? "text-slate-500" : ""}`}>
              <span><span className="inline-block w-32 tabular-nums">{fmtDate(h.date)}</span>{h.name}</span>
              <button className="text-xs font-semibold text-red-700 hover:underline" onClick={() => store.removeHoliday(h.date)}>Hapus</button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
