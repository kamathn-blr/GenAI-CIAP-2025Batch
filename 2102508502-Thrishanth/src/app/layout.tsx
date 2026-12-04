import type { Metadata } from "next";
import Link from "next/link";
import { SessionNavigation } from "@/app/components/session-navigation";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bharat University Guide | Student Support",
  description: "Indian university admissions, scholarships and student support guide",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-IN"><body><header className="border-b border-emerald-950/10 bg-white"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4"><Link className="font-bold tracking-tight text-emerald-950" href="/">BHARAT <span className="font-normal text-emerald-700">UNIVERSITY GUIDE</span></Link><SessionNavigation /></div></header>{children}</body></html>;
}
