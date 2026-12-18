"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ArrowRightIcon, CheckIcon, LockIcon, WarningIcon } from "@/components/Icons";
import { apiGet, statusChipClass, STATUS_LABEL, type StateResponse } from "@/lib/client";
import { DEMO_SCENARIOS } from "@/lib/demo-data";
import type { TaskStatus } from "@/lib/schema";

const LOOP = [
  { n: "01", t: "한국어 지시 입력", d: "점주·주방장이 말하거나 입력한 주방 지시." },
  { n: "02", t: "구조화 + 모호성 가드", d: "수량·단위·시간·장소·안전을 원문에서만 추출. 모호하면 되묻습니다." },
  { n: "03", t: "모국어 체크리스트", d: "베트남어·중국어. 원문 한국어 병기, 큰 글씨·큰 체크박스." },
  { n: "04", t: "되읽기 이해 확인", d: "틀리면 더 쉬운 말로 다시 설명. 통과해야 ‘이해 확인됨 ✅’." },
  { n: "05", t: "완료 확인 · 양방향 질문", d: "직원 질문은 한국어로, 답은 모국어로. 완료율을 점주가 확인." },
];

const INVARIANTS = [
  "원문에 없는 식재료·숫자·단위·시각은 AI가 새로 만들지 않는다 (결정적 가드).",
  "‘적당히’, ‘한 바가지’, ‘박스’, ‘6시 전’처럼 모호한 단위·시각은 점주 확인 전까지 발송을 차단한다.",
  "알레르기 경고와 같은 재료를 쓰는 작업이 원문에 함께 있으면 안전 검증 실패로 발송을 차단한다 (fail-closed).",
  "번역문의 숫자·시간·알레르기를 원문과 역번역 대조해 하나라도 어긋나면 발송을 막는다.",
  "안전·알레르기 항목은 되읽기(Teach-back)를 필수로 통과해야 ‘이해 확인됨’이 된다.",
  "되읽기 정답 키는 서버에만 있다 — 모든 API 응답에서 correct/explain을 제거하고 서버가 채점한다.",
  "되읽기를 통과하지 않은 근로자는 항목을 체크할 수 없다 (DB 트리거 + API 409).",
];

const ARCH = [
  { t: "Next.js 15 · Amplify Gen 3 호스팅", d: "App Router(React 19) + Tailwind. AWS Amplify Gen 3(ap-southeast-2)에 실제 배포 — kitchenbridge.amplify.app." },
  { t: "PostgreSQL 17 + Auth + Data API(RLS)", d: "stores · members · tasks · task_translations · task_readback_keys · confirmations · task_checks · questions · unit_dicts · audits" },
  { t: "Amazon Bedrock", d: "구조화·번역 보조. 모든 출력은 zod + 원문 가드 + 역번역 검증을 통과해야 UI에 표시." },
  { t: "Amazon Transcribe · Polly", d: "한국어 음성(선택). Polly 듣기는 중국어(cmn-CN)만 — 베트남어는 텍스트·아이콘·기기 음성 전용." },
];

export default function HomePage() {
  const [state, setState] = useState<StateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiGet<StateResponse>("/api/state");
    if (res.ok && res.state) setState(res);
    else setError(res.error ?? "상태를 불러오지 못했습니다.");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const findId = (key: string | null | undefined) =>
    state?.summary.find((s) => s.scenario_key === key)?.id ?? null;

  const interactive = DEMO_SCENARIOS;
  const completedId = findId("completed-sample");

  return (
    <AppShell active="home">
      {/* Hero */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6 pt-8 sm:pt-12 pb-6">
        <div className="grid lg:grid-cols-[1.25fr_0.75fr] gap-6 items-stretch">
          <div className="card p-6 sm:p-9 flex flex-col justify-center">
            <div className="section-eyebrow">AWS Amplify Your Ideas 2026 · #workplace-efficiency</div>
            <h1 className="mt-3 text-[2rem] sm:text-[2.9rem] leading-[1.15] font-extrabold tracking-tight break-keep">
              번역은 전달한다.
              <br />
              KitchenBridge는 <span className="text-brand">이해됐는지</span> 확인한다.
            </h1>
            <p className="mt-4 text-[1.02rem] text-muted max-w-[58ch]">
              한국어 주방 지시를 외국인 조리·홀 근로자의 모국어 체크리스트로 바꾸고, 되읽기로 이해를 확인합니다.
              ‘두 박스’가 몇 kg인지, ‘6시 전’이 오전인지 오후인지, 알레르기 경고와 충돌하는 작업은 없는지 —
              <strong className="text-ink"> 발송 전에</strong> 잡아냅니다.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Link href="/demo" className="btn btn-primary text-base px-5 pulse">
                ⚡ 15초 아하 데모 시작
                <ArrowRightIcon className="w-5 h-5" />
              </Link>
              <Link href="/manager" className="btn btn-ghost">
                주방장 화면
              </Link>
              <Link href="/worker" className="btn btn-ghost">
                근로자 화면 (Tiếng Việt · 中文)
              </Link>
            </div>
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
              <span>로그인 없이 체험</span>
              <span>AWS 계정 없이 로컬 데모 동작</span>
              <span>가상 시나리오 3종 + 완료 카드 1종</span>
            </div>
          </div>

          <div className="card p-5 sm:p-6 bg-[#1b1a17] text-white border-[#1b1a17] flex flex-col">
            <div className="text-xs font-extrabold tracking-wider text-[#a9d6bd]">3분 데모의 아하 시퀀스</div>
            <ol className="mt-3 space-y-3 text-[0.95rem]">
              <li className="flex gap-3">
                <span className="shrink-0 w-7 h-7 rounded-full bg-white/10 grid place-items-center font-extrabold text-sm">0</span>
                <span>주방장이 한국어 지시 → 앱이 <b>“양파 1박스 = 몇 kg인가요?”</b> 하고 되묻습니다.</span>
              </li>
              <li className="flex gap-3">
                <span className="shrink-0 w-7 h-7 rounded-full bg-white/10 grid place-items-center font-extrabold text-sm">1</span>
                <span>베트남어 체크리스트 3개 + ⚠ 땅콩 알레르기 배지가 맨 위에.</span>
              </li>
              <li className="flex gap-3">
                <span className="shrink-0 w-7 h-7 rounded-full bg-[#f6b45c] text-[#1b1a17] grid place-items-center font-extrabold text-sm">2</span>
                <span>
                  <b>오답 감지 (15초 이내)</b> → 더 쉬운 말로 재설명 → 통과 → <b className="text-[#a9d6bd]">이해 확인됨 ✅</b>
                </span>
              </li>
              <li className="flex gap-3">
                <span className="shrink-0 w-7 h-7 rounded-full bg-white/10 grid place-items-center font-extrabold text-sm">3</span>
                <span>“양파를 얼마나 굵게 썰어요?” → 주방장 화면에 한국어로 도착 → 답하면 카드에 반영.</span>
              </li>
            </ol>
            <Link href="/demo" className="mt-5 btn btn-soft w-full">
              데모 화면으로 이동
            </Link>
          </div>
        </div>
      </section>

      {/* Loop */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6 py-4">
        <h2 className="text-lg font-extrabold tracking-tight">폐루프(closed loop) 한눈에</h2>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {LOOP.map((s, i) => (
            <div key={s.n} className="card p-4 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="mono text-xs font-bold text-brand">{s.n}</span>
                {i < LOOP.length - 1 && <span className="text-muted text-xs hidden lg:inline">→</span>}
              </div>
              <div className="font-extrabold text-[0.98rem]">{s.t}</div>
              <div className="text-[0.83rem] text-muted leading-snug">{s.d}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Today's tasks */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6 py-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">Demo Kitchen · 오늘의 지시</h2>
            <p className="text-sm text-muted">가상 매장의 합성 시나리오입니다. 실제 매장·실제 인물 사례가 아닙니다.</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted">
            {state?.modes && (
              <span className="chip bg-white border border-line text-muted">
                AI: {state.modes.ai === "bedrock" ? "Amazon Bedrock" : "결정적 엔진(데모)"} · 저장소:{" "}
                {state.modes.data === "amplify" ? "Amplify Data API" : "로컬 파일"}
              </span>
            )}
          </div>
        </div>

        {error && <div className="mt-3 card p-4 text-danger text-sm">{error}</div>}

        <div className="mt-4 grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {interactive.map((sc) => {
            const sum = state?.summary.find((s) => s.scenario_key === sc.key);
            const status: TaskStatus = sum?.status ?? "needs_clarification";
            return (
              <div key={sc.key} className="card p-5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="section-eyebrow">{sc.badge}</span>
                  <span className={`chip ${statusChipClass(status)}`}>{STATUS_LABEL[status]}</span>
                </div>
                <div className="font-extrabold text-[1.05rem] leading-snug">{sc.title}</div>
                <p className="text-[0.86rem] text-muted leading-snug">{sc.subtitle}</p>
                <blockquote className="mt-1 text-[0.86rem] bg-[#faf8f2] border border-line rounded-xl p-3 leading-relaxed">
                  “{sc.source}”
                </blockquote>
                <div className="text-[0.78rem] text-brand-dark font-bold">→ {sc.expectation}</div>
                <div className="mt-auto pt-2 flex gap-2">
                  {sum ? (
                    <>
                      <Link href={`/manager?task=${sum.id}`} className="btn btn-ghost flex-1 text-sm">
                        주방장으로 보기
                      </Link>
                      <Link href={`/worker?task=${sum.id}`} className="btn btn-soft flex-1 text-sm">
                        근로자로 보기
                      </Link>
                    </>
                  ) : (
                    <span className="text-xs text-muted">불러오는 중…</span>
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
                <div className="font-extrabold text-sm">완료된 카드 예시 — 김치찌개 10인분 (어제 마감)</div>
                <div className="text-xs text-muted">
                  발송 → 되읽기 통과 → 체크리스트 2/2 완료. 상태: 이해 확인됨 ✅ → 완료 ✅
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <Link href={`/manager?task=${completedId}`} className="btn btn-ghost text-sm">
                주방장 화면
              </Link>
              <Link href={`/worker?task=${completedId}`} className="btn btn-soft text-sm">
                근로자 화면
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Why + invariants */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6 py-6 grid lg:grid-cols-2 gap-4">
        <div className="card p-6">
          <div className="section-eyebrow">왜 필요한가</div>
          <h2 className="mt-1 text-xl font-extrabold tracking-tight">“고개만 끄덕였고, 이해는 확인하지 않았다.”</h2>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#faf8f2] border border-line p-3">
              <div className="text-xl font-extrabold">169.2만</div>
              <div className="text-[0.75rem] text-muted leading-tight">15세 이상 상주 외국인 (2025.5)</div>
            </div>
            <div className="rounded-xl bg-[#faf8f2] border border-line p-3">
              <div className="text-xl font-extrabold">110.9만</div>
              <div className="text-[0.75rem] text-muted leading-tight">외국인 취업자 (역대 최대)</div>
            </div>
            <div className="rounded-xl bg-[#faf8f2] border border-line p-3">
              <div className="text-xl font-extrabold text-brand">+18.4%</div>
              <div className="text-[0.75rem] text-muted leading-tight">음식점업 외국인 취업자 증가 (전년 대비)</div>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">
            출처: 국가데이터처, 「2025년 이민자 체류실태 및 고용조사 결과」 (2025-12-18 보도자료). 도소매·숙박·음식점업
            취업자 22.6만 명(20.4%).
          </p>
        </div>
        <div className="card p-6">
          <div className="section-eyebrow">안전 불변식 · fail-closed</div>
          <h2 className="mt-1 text-xl font-extrabold tracking-tight">안전 지시는 AI가 조용히 틀리는 것을 허용하지 않는다</h2>
          <ul className="mt-4 space-y-2.5">
            {INVARIANTS.map((text) => (
              <li key={text} className="flex gap-2.5 text-[0.9rem] leading-snug">
                <span className="mt-0.5 shrink-0 text-brand">
                  {text.includes("차단") ? <LockIcon className="w-4 h-4" /> : <WarningIcon className="w-4 h-4" />}
                </span>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Architecture */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6 py-6 pb-12">
        <h2 className="text-lg font-extrabold tracking-tight">아키텍처 (AWS Amplify Gen 3)</h2>
        <div className="mt-3 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ARCH.map((a) => (
            <div key={a.t} className="card p-4">
              <div className="font-extrabold text-[0.95rem]">{a.t}</div>
              <div className="mt-1 text-[0.8rem] text-muted leading-snug">{a.d}</div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">
          지금 보고 있는 화면은 AWS Amplify Gen 3(ap-southeast-2)에 배포된 라이브 앱입니다. 데이터는 Amplify Data API(PostgreSQL 17
          + RLS)에 서버 측 SigV4로 저장되고, AI는 Amazon Bedrock 연동(호출 실패 시 결정적 규칙 엔진으로 폴백)으로 동작합니다. Polly
          중국어 듣기는 환경 권한 범위 밖이면 브라우저 음성으로 대체됩니다.
        </p>
      </section>
    </AppShell>
  );
}
