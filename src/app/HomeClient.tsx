"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ArrowRightIcon, CheckIcon, LockIcon, WarningIcon } from "@/components/Icons";
import { apiGet, statusChipClass, type StateResponse } from "@/lib/client";
import { DEMO_SCENARIOS, COMPLETED_SAMPLE } from "@/lib/demo-data";
import { STATUS_KEY, rich, useUi } from "@/lib/ui-i18n";
import type { TaskStatus } from "@/lib/schema";

const LOOP_KEYS = [
  { n: "01", t: "home.loop1t", d: "home.loop1d" },
  { n: "02", t: "home.loop2t", d: "home.loop2d" },
  { n: "03", t: "home.loop3t", d: "home.loop3d" },
  { n: "04", t: "home.loop4t", d: "home.loop4d" },
  { n: "05", t: "home.loop5t", d: "home.loop5d" },
] as const;

const INVARIANT_KEYS = [
  "home.inv1",
  "home.inv2",
  "home.inv3",
  "home.inv4",
  "home.inv5",
  "home.inv6",
  "home.inv7",
] as const;

const ARCH_KEYS = [
  { t: "home.arch1t", d: "home.arch1d" },
  { t: "home.arch2t", d: "home.arch2d" },
  { t: "home.arch3t", d: "home.arch3d" },
  { t: "home.arch4t", d: "home.arch4d" },
] as const;

export default function HomePage() {
  const { lang, t } = useUi();
  const en = lang === "en";
  const [state, setState] = useState<StateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiGet<StateResponse>("/api/state");
    if (res.ok && res.state) setState(res);
    else setError(res.error ?? "state_load_failed");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const findId = (key: string | null | undefined) =>
    state?.summary.find((s) => s.scenario_key === key)?.id ?? null;

  const interactive = DEMO_SCENARIOS;
  const completedId = findId(COMPLETED_SAMPLE.key);

  return (
    <AppShell active="home">
      {/* Hero */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6 pt-8 sm:pt-12 pb-6">
        <div className="grid lg:grid-cols-[1.25fr_0.75fr] gap-6 items-stretch">
          <div className="card p-6 sm:p-9 flex flex-col justify-center">
            <div className="section-eyebrow">{t("home.eyebrow")}</div>
            <h1 className="mt-3 text-[2rem] sm:text-[2.9rem] leading-[1.15] font-extrabold tracking-tight break-keep">
              {t("home.h1a")}
              <br />
              {t("home.h1bPrefix")}
              <span className="text-brand">{t("home.h1bHighlight")}</span>
              {t("home.h1bSuffix")}
            </h1>
            <p className="mt-4 text-[1.02rem] text-muted max-w-[58ch]">
              {t("home.lead1")}
              <strong className="text-ink">{t("home.leadStrong")}</strong>
              {t("home.lead2")}
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Link href="/demo" className="btn btn-primary text-base px-5 pulse">
                {t("home.ctaDemo")}
                <ArrowRightIcon className="w-5 h-5" />
              </Link>
              <Link href="/manager" className="btn btn-ghost">
                {t("home.ctaManager")}
              </Link>
              <Link href="/worker" className="btn btn-ghost">
                {t("home.ctaWorker")}
              </Link>
            </div>
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
              <span>{t("home.chip1")}</span>
              <span>{t("home.chip2")}</span>
              <span>{t("home.chip3")}</span>
            </div>
          </div>

          <div className="card p-5 sm:p-6 bg-[#1b1a17] text-white border-[#1b1a17] flex flex-col">
            <div className="text-xs font-extrabold tracking-wider text-[#a9d6bd]">{t("home.seqTitle")}</div>
            <ol className="mt-3 space-y-3 text-[0.95rem]">
              <li className="flex gap-3">
                <span className="shrink-0 w-7 h-7 rounded-full bg-white/10 grid place-items-center font-extrabold text-sm">0</span>
                <span>{rich(t("home.seq0"))}</span>
              </li>
              <li className="flex gap-3">
                <span className="shrink-0 w-7 h-7 rounded-full bg-white/10 grid place-items-center font-extrabold text-sm">1</span>
                <span>{t("home.seq1")}</span>
              </li>
              <li className="flex gap-3">
                <span className="shrink-0 w-7 h-7 rounded-full bg-[#f6b45c] text-[#1b1a17] grid place-items-center font-extrabold text-sm">2</span>
                <span>{rich(t("home.seq2"))}</span>
              </li>
              <li className="flex gap-3">
                <span className="shrink-0 w-7 h-7 rounded-full bg-white/10 grid place-items-center font-extrabold text-sm">3</span>
                <span>{t("home.seq3")}</span>
              </li>
            </ol>
            <Link href="/demo" className="mt-5 btn btn-soft w-full">
              {t("home.seqGo")}
            </Link>
          </div>
        </div>
      </section>

      {/* Loop */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6 py-4">
        <h2 className="text-lg font-extrabold tracking-tight">{t("home.loopTitle")}</h2>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {LOOP_KEYS.map((s, i) => (
            <div key={s.n} className="card p-4 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="mono text-xs font-bold text-brand">{s.n}</span>
                {i < LOOP_KEYS.length - 1 && <span className="text-muted text-xs hidden lg:inline">→</span>}
              </div>
              <div className="font-extrabold text-[0.98rem]">{t(s.t)}</div>
              <div className="text-[0.83rem] text-muted leading-snug">{t(s.d)}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Today's tasks */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6 py-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">{t("home.todayTitle")}</h2>
            <p className="text-sm text-muted">{t("home.todaySub")}</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted">
            {state?.modes && (
              <span className="chip bg-white border border-line text-muted">
                {t("home.aiLabel", {
                  ai: state.modes.ai === "bedrock" ? t("home.aiBedrock") : t("home.aiDet"),
                  data: state.modes.data === "amplify" ? t("home.dataAmplify") : t("home.dataFile"),
                })}
              </span>
            )}
          </div>
        </div>

        {error && (
          <div className="mt-3 card p-4 text-danger text-sm">
            {error === "state_load_failed" ? t("home.errorState") : error}
          </div>
        )}

        <div className="mt-4 grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {interactive.map((sc) => {
            const sum = state?.summary.find((s) => s.scenario_key === sc.key);
            const status: TaskStatus = sum?.status ?? "needs_clarification";
            return (
              <div key={sc.key} className="card p-5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="section-eyebrow">{en ? sc.en.badge : sc.badge}</span>
                  <span className={`chip ${statusChipClass(status)}`}>{t(STATUS_KEY[status])}</span>
                </div>
                <div className="font-extrabold text-[1.05rem] leading-snug">{en ? sc.en.title : sc.title}</div>
                <p className="text-[0.86rem] text-muted leading-snug">{en ? sc.en.subtitle : sc.subtitle}</p>
                <blockquote className="mt-1 text-[0.86rem] bg-[#faf8f2] border border-line rounded-xl p-3 leading-relaxed">
                  “{en ? sc.en.source_en : sc.source}”
                </blockquote>
                {!en && (
                  <div className="text-[0.8rem] text-muted leading-snug">
                    <span className="font-bold text-ink">{t("home.meaningLabel")}:</span> {sc.en.source_summary}
                  </div>
                )}
                <div className="text-[0.78rem] text-brand-dark font-bold">
                  → {en ? sc.en.expectation : sc.expectation}
                </div>
                <div className="mt-auto pt-2 flex gap-2">
                  {sum ? (
                    <>
                      <Link href={`/manager?task=${sum.id}`} className="btn btn-ghost flex-1 text-sm">
                        {t("home.viewManager")}
                      </Link>
                      <Link href={`/worker?task=${sum.id}`} className="btn btn-soft flex-1 text-sm">
                        {t("home.viewWorker")}
                      </Link>
                    </>
                  ) : (
                    <span className="text-xs text-muted">{t("home.loading")}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {completedId && (
          <div className="mt-4 card p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 w-8 h-8 rounded-full bg-brand-soft text-brand grid place-items-center shrink-0">
                <CheckIcon className="w-4 h-4" />
              </span>
              <div>
                <div className="font-extrabold text-sm">{t("home.completedTitle")}</div>
                <div className="text-xs text-muted">{t("home.completedDesc")}</div>
              </div>
            </div>
            <div className="flex gap-2">
              <Link href={`/manager?task=${completedId}`} className="btn btn-ghost text-sm">
                {t("home.completedManager")}
              </Link>
              <Link href={`/worker?task=${completedId}`} className="btn btn-soft text-sm">
                {t("home.completedWorker")}
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Why + invariants */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6 py-6 grid lg:grid-cols-2 gap-4">
        <div className="card p-6">
          <div className="section-eyebrow">{t("home.whyEyebrow")}</div>
          <h2 className="mt-1 text-xl font-extrabold tracking-tight">{t("home.whyTitle")}</h2>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#faf8f2] border border-line p-3">
              <div className="text-xl font-extrabold">{t("home.stat1Value")}</div>
              <div className="text-[0.75rem] text-muted leading-tight">{t("home.stat1Label")}</div>
            </div>
            <div className="rounded-xl bg-[#faf8f2] border border-line p-3">
              <div className="text-xl font-extrabold">{t("home.stat2Value")}</div>
              <div className="text-[0.75rem] text-muted leading-tight">{t("home.stat2Label")}</div>
            </div>
            <div className="rounded-xl bg-[#faf8f2] border border-line p-3">
              <div className="text-xl font-extrabold text-brand">{t("home.stat3Value")}</div>
              <div className="text-[0.75rem] text-muted leading-tight">{t("home.stat3Label")}</div>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">{t("home.statSource")}</p>
        </div>
        <div className="card p-6">
          <div className="section-eyebrow">{t("home.invEyebrow")}</div>
          <h2 className="mt-1 text-xl font-extrabold tracking-tight">{t("home.invTitle")}</h2>
          <ul className="mt-4 space-y-2.5">
            {INVARIANT_KEYS.map((key, i) => (
              <li key={key} className="flex gap-2.5 text-[0.9rem] leading-snug">
                <span className="mt-0.5 shrink-0 text-brand">
                  {i === 2 || i === 3 || i === 6 ? <LockIcon className="w-4 h-4" /> : <WarningIcon className="w-4 h-4" />}
                </span>
                <span>{t(key)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Architecture */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6 py-6 pb-12">
        <h2 className="text-lg font-extrabold tracking-tight">{t("home.archTitle")}</h2>
        <div className="mt-3 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ARCH_KEYS.map((a) => (
            <div key={a.t} className="card p-4">
              <div className="font-extrabold text-[0.95rem]">{t(a.t)}</div>
              <div className="mt-1 text-[0.8rem] text-muted leading-snug">{t(a.d)}</div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">{t("home.archNote")}</p>
      </section>
    </AppShell>
  );
}
