"use client";

import Link from "next/link";
import { BowlMark } from "./Icons";
import { rich, useUi, type StrKey } from "@/lib/ui-i18n";

type NavKey = "home" | "manager" | "worker" | "demo";

const NAV: { key: NavKey; href: string; labelKey: StrKey }[] = [
  { key: "home", href: "/", labelKey: "nav.home" },
  { key: "manager", href: "/manager", labelKey: "nav.manager" },
  { key: "worker", href: "/worker", labelKey: "nav.worker" },
  { key: "demo", href: "/demo", labelKey: "nav.demo" },
];

function UiLangSwitch() {
  const { lang, setLang, t } = useUi();
  const base = "min-h-[36px] px-3 rounded-full text-[0.78rem] font-extrabold transition-colors";
  return (
    <div
      className="ml-auto inline-flex items-center rounded-full border border-line bg-white p-0.5"
      role="group"
      aria-label={t("uiLang.label")}
      data-testid="ui-lang-toggle"
    >
      <button
        type="button"
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
        data-testid="ui-lang-en"
        className={`${base} ${lang === "en" ? "bg-[#1b1a17] text-white" : "text-muted hover:text-ink"}`}
      >
        EN
      </button>
      <span className="text-muted text-[0.72rem] font-bold px-0.5" aria-hidden="true">
        |
      </span>
      <button
        type="button"
        onClick={() => setLang("ko")}
        aria-pressed={lang === "ko"}
        data-testid="ui-lang-ko"
        lang="ko"
        className={`${base} ${lang === "ko" ? "bg-[#1b1a17] text-white" : "text-muted hover:text-ink"}`}
      >
        한국어
      </button>
    </div>
  );
}

export function AppShell({ children, active }: { children: React.ReactNode; active?: NavKey }) {
  const { t } = useUi();
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 bg-[#f5f2ea]/95 backdrop-blur border-b border-line">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
          <div className="flex items-center gap-3 py-2.5">
            <Link href="/" className="flex items-center gap-2.5 shrink-0" aria-label={t("nav.homeAria")}>
              <BowlMark />
              <span className="text-[1.15rem] font-extrabold tracking-tight">KitchenBridge</span>
              <span className="hidden sm:inline-flex chip bg-[#1b1a17] text-white text-[0.68rem] tracking-wide">
                DEMO KITCHEN
              </span>
            </Link>
            <UiLangSwitch />
          </div>
          <nav className="-mx-1 pb-2 flex items-center gap-1.5 overflow-x-auto" aria-label={t("nav.aria")}>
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
                {t(n.labelKey)}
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
            <strong className="text-ink">KitchenBridge</strong> — {t("footer.tagline")}
            <span className="mx-2">·</span>
            {t("footer.demo")}
          </div>
          <div>{t("footer.license")}</div>
        </div>
      </footer>
    </div>
  );
}

// Re-export so page components can render **bold** translations via one import.
export { rich };
export type { StrKey };
