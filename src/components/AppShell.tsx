"use client";

import Link from "next/link";
import { BowlMark } from "./Icons";

type NavKey = "home" | "manager" | "worker" | "demo";

const NAV: { key: NavKey; href: string; label: string }[] = [
  { key: "home", href: "/", label: "홈" },
  { key: "manager", href: "/manager", label: "주방장 화면" },
  { key: "worker", href: "/worker", label: "근로자 화면" },
  { key: "demo", href: "/demo", label: "15초 데모" },
];

export function AppShell({ children, active }: { children: React.ReactNode; active?: NavKey }) {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 bg-[#f5f2ea]/95 backdrop-blur border-b border-line">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
          <div className="flex items-center gap-3 py-2.5">
            <Link href="/" className="flex items-center gap-2.5 shrink-0" aria-label="KitchenBridge 홈">
              <BowlMark />
              <span className="text-[1.15rem] font-extrabold tracking-tight">KitchenBridge</span>
              <span className="hidden sm:inline-flex chip bg-[#1b1a17] text-white text-[0.68rem] tracking-wide">
                DEMO KITCHEN
              </span>
            </Link>
          </div>
          <nav className="-mx-1 pb-2 flex items-center gap-1.5 overflow-x-auto" aria-label="주요 화면">
            {NAV.map((n) => (
              <Link
                key={n.key}
                href={n.href}
                className={`shrink-0 inline-flex items-center min-h-[40px] px-3.5 rounded-full text-[0.92rem] font-bold border transition-colors ${
                  active === n.key
                    ? "bg-[#1b1a17] text-white border-[#1b1a17]"
                    : "bg-white text-ink border-line hover:border-[#c9c1af]"
                }`}
              >
                {n.label}
              </Link>
            ))}
            <span className="ml-auto hidden md:inline text-xs text-muted pr-1">
              AWS Amplify Your Ideas · #workplace-efficiency
            </span>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="mt-12 border-t border-line bg-[#efece3]">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6 py-6 flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between text-xs text-muted">
          <div>
            <strong className="text-ink">KitchenBridge</strong> — 번역은 전달한다. 이해됐는지 확인한다.
            <span className="mx-2">·</span>
            Demo Kitchen (가상 매장·합성 시나리오)
          </div>
          <div>AWS Amplify Your Ideas 2026 · MIT License · Amplify Gen 3 + Bedrock</div>
        </div>
      </footer>
    </div>
  );
}
