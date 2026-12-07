import type { Metadata } from "next";
import { Figtree, Sora } from "next/font/google";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Office",
  description: "Pencatatan dan rekap kerja tim dengan kantor virtual 3D",
};

const body = Figtree({ subsets: ["latin"], variable: "--font-body" });
const display = Sora({ subsets: ["latin"], variable: "--font-heading", weight: ["600", "700"] });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${body.variable} ${display.variable}`}>
      <body className="bg-zinc-50 text-zinc-900 antialiased">{children}</body>
    </html>
  );
}
