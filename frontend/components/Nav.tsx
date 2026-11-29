"use client";

import Link from "next/link";
import { Health, usePoll } from "@/lib/api";

const NAV = [
  { href: "/", label: "Office" },
  { href: "/tasks", label: "Tasks" },
  { href: "/approvals", label: "Approvals" },
  { href: "/activity", label: "Activity" },
  { href: "/usage", label: "Usage" },
];

export default function Nav() {
  const pending = usePoll<Health>("/health", 5000).data?.pending_approvals ?? 0;
  return (
    <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
      <span className="font-semibold">AI Office</span>
      {NAV.map((n) => (
        <Link key={n.href} href={n.href} className="text-sm text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50">
          {n.label}
          {n.href === "/approvals" && pending > 0 && (
            <span className="ml-1 rounded-full bg-orange-500 px-1.5 text-xs font-semibold text-white">{pending}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
