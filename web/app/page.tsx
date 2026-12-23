"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { ActivityLog, LeadHome, Members, TeamReports, TeamTasks } from "@/components/LeadViews";
import OfficeView from "@/components/OfficeView";
import { MyLeave, MyTasks, StaffHome } from "@/components/StaffViews";
import { Login } from "@/components/Login";
import { Logo } from "@/components/Logo";
import { AccountMenu } from "@/components/AccountMenu";
import { leads, type Person, type Role } from "@/lib/mock";
import { useStore } from "@/lib/store";
import { type Profile, supabase } from "@/lib/supabase";

export type View = "home" | "office" | "mytasks" | "leave" | "tasks" | "reports" | "members" | "log";

// 20×20 stroke icons (outline style).
const ICON = {
  home: "M3 9.5 10 4l7 5.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-5V17H4a1 1 0 0 1-1-1z",
  office: "M4 17.5v-14a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v14M13 7.5h2.5a1 1 0 0 1 1 1v9M2.5 17.5h15M7 6h1M9.5 6h1M7 9h1M9.5 9h1M7 12h1M9.5 12h1M7.5 17.5V15h2.5v2.5",
  tasks: "M4 3h12a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM6.5 10l2.5 2.5 4.5-5",
  report: "M5 2.5h7l3.5 3.5v11a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5v-14a.5.5 0 0 1 .5-.5zM7 9h6M7 12h6M7 15h4",
  log: "M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM10 6v4l2.5 2.5",
  calendar: "M4 4.5h12a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1zM3 8.5h14M7 3v3M13 3v3",
  team: "M7.5 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 17c0-3 2.5-5 5.5-5s5.5 2 5.5 5M13 3.3a3 3 0 0 1 0 5.4M15 12.3c1.8.7 3 2.4 3 4.7",
};
const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

const LEAD_MENU: { id: View; label: string; icon: string }[] = [
  { id: "home", label: "Ringkasan", icon: ICON.home },
  { id: "office", label: "Kantor", icon: ICON.office },
  { id: "tasks", label: "Tugas Tim", icon: ICON.tasks },
  { id: "reports", label: "Laporan Tim", icon: ICON.report },
  { id: "members", label: "Anggota", icon: ICON.team },
  { id: "log", label: "Aktivitas", icon: ICON.log },
];
const MY_TASKS = { id: "mytasks" as const, label: "Tugas Saya", icon: ICON.tasks };
const MENU: Record<Role, typeof LEAD_MENU> = {
  kadiv: LEAD_MENU,
  // The kadiv gives a kadep tasks too, so they need the page to work on them.
  kadep: LEAD_MENU.toSpliced(3, 0, MY_TASKS),
  staff: [
    { id: "home", label: "Beranda", icon: ICON.home },
    MY_TASKS,
    { id: "leave", label: "Izin & Libur", icon: ICON.calendar },
    { id: "office", label: "Kantor", icon: ICON.office },
  ],
};

// Login gate: no session → login form; session but no active profile → blocked; otherwise the app.
export default function Page() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    const timer = setTimeout(() => setSlow(true), 10_000); // a stuck load gets a way out instead of spinning forever
    return () => {
      data.subscription.unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    supabase
      .from("profiles")
      .select("id, name, title, role, department_id, active, gender")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => setProfile(data?.active ? (data as Profile) : null));
  }, [userId]);

  if (session === undefined || (session && profile === undefined)) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-2 bg-sky-50 text-sm text-blue-900">
        Memuat…
        {slow && (
          <button className="font-semibold text-blue-700 underline" onClick={() => location.reload()}>
            Lama sekali? Muat ulang
          </button>
        )}
      </div>
    );
  }
  if (!session) return <Login />;
  if (!profile) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-sky-50 p-6 text-center">
        <p className="font-semibold text-blue-950">Akun ini belum terdaftar sebagai anggota aktif.</p>
        <p className="text-sm text-blue-900">Hubungi Kadiv atau Kadep-mu.</p>
        <button className="text-sm font-semibold text-blue-700 hover:underline" onClick={() => supabase.auth.signOut()}>Keluar</button>
      </div>
    );
  }
  return <App profile={profile} />;
}

function App({ profile }: { profile: Profile }) {
  const store = useStore();
  const [view, setView] = useState<View>("home");
  const viewer: Person = store.people.find((p) => p.id === profile.id) ?? profile;
  const menu = MENU[viewer.role];
  const props = { store, viewer, go: setView };
  const place = viewer.role === "kadiv" ? "Seluruh divisi" : store.departments.filter((d) => d.id === viewer.department_id || leads(viewer, d.id)).map((d) => d.name).join(" & ");

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-linear-to-br from-sky-100 via-blue-50 to-blue-200 text-slate-900">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[30rem] w-[30rem] rounded-full bg-sky-300/50 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-48 -right-24 h-[34rem] w-[34rem] rounded-full bg-blue-400/30 blur-3xl" aria-hidden />

      <header className="relative z-10 px-3 pt-3 md:px-6 md:pt-5">
        <div className="glass flex flex-wrap items-center gap-x-3 gap-y-2 rounded-3xl p-2 xl:flex-nowrap xl:rounded-full xl:pl-3">
          <div className="pr-1"><Logo sub={place} /></div>

          <nav
            className="order-last flex w-full gap-1 overflow-x-auto [scrollbar-width:none] rounded-full border border-white/80 bg-white/40 p-1 xl:order-none xl:ml-3 xl:w-auto"
            aria-label="Menu utama"
          >
            {menu.map((m) => (
              <button
                key={m.id}
                onClick={() => setView(m.id)}
                aria-current={view === m.id ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                  view === m.id ? "bg-white text-blue-700 shadow-md shadow-blue-700/15" : "text-slate-700 hover:bg-white/60 hover:text-slate-900"
                }`}
              >
                <Icon d={m.icon} />
                {m.label}
              </button>
            ))}
          </nav>

          <AccountMenu person={viewer} place={place} onLook={store.setLook} />
        </div>
      </header>

      {store.error && (
        <p role="alert" className="relative z-10 mx-3 mt-2 rounded-2xl bg-red-50 px-4 py-2 text-sm text-red-800 md:mx-6">
          Gagal memuat data: {store.error}{" "}
          <button className="font-semibold underline" onClick={store.reload}>Coba lagi</button>
        </p>
      )}

      <main className="relative min-h-0 flex-1 overflow-y-auto">
        {!store.ready ? (
          !store.error && <p className="p-10 text-center text-sm text-blue-900">Memuat data…</p>
        ) : view === "office" ? (
          <div className="h-full p-3 md:p-6 md:pt-4">
            <OfficeView {...props} />
          </div>
        ) : (
          <div className="mx-auto max-w-6xl px-4 pb-10 pt-6 md:px-6">
            {view === "home" && (viewer.role === "staff" ? <StaffHome {...props} /> : <LeadHome {...props} />)}
            {view === "mytasks" && <MyTasks {...props} />}
            {view === "leave" && <MyLeave {...props} />}
            {view === "tasks" && <TeamTasks {...props} />}
            {view === "reports" && <TeamReports {...props} />}
            {view === "members" && <Members {...props} />}
            {view === "log" && <ActivityLog {...props} />}
          </div>
        )}
      </main>
    </div>
  );
}
