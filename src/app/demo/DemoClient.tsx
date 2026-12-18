"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ArrowRightIcon, CheckIcon, LockIcon, WarningIcon } from "@/components/Icons";
import {
  apiGet,
  apiSend,
  statusChipClass,
  STATUS_LABEL,
  type StateResponse,
} from "@/lib/client";
import {
  DEMO_SCENARIOS,
  HALLUCINATION_DEMO,
  HALLUCINATION_DEMO_CANDIDATE,
  HALLUCINATION_DEMO_SOURCE,
  getScenario,
} from "@/lib/demo-data";
import type { PublicReadbackQuestion as ReadbackQuestion, PublicTaskRecord as TaskRecord } from "@/lib/schema";

interface ReadbackResult {
  passed: boolean;
  wrong_count: number;
  attempt: number;
  worker_id?: string;
  auto?: boolean;
  corrections: { question_id: string; prompt: string; explain: string; explain_ko: string; correct_label: string }[];
}

interface GroundingField {
  task_index: number;
  kind: string;
  label: string;
  value: string;
  grounded: boolean;
}

type DemoStep = "idle" | "clarify" | "quiz" | "wrong" | "passed" | "question" | "answered" | "done";

const STEP_ITEMS: { key: DemoStep[]; n: string; label: string }[] = [
  { key: ["clarify"], n: "1", label: "한국어 지시 → 모호성 확인 질문" },
  { key: ["quiz"], n: "2", label: "모국어 체크리스트 · 되읽기" },
  { key: ["wrong"], n: "3", label: "오답 감지 → 더 쉬운 말로 재설명" },
  { key: ["passed"], n: "4", label: "정답 통과 → 이해 확인됨 ✅" },
  { key: ["question", "answered", "done"], n: "5", label: "근로자 질문 → 한국어 → 답변" },
];

const CLEAN_CANDIDATE = {
  tasks: [
    {
      title_ko: "김치찌개 한 솥 끓이기",
      item: "김치찌개",
      action_ko: "끓이기",
      quantity: { raw: "한 솥", value: 1, unit: "솥" },
      deadline: { raw: "6시 전", time: null },
      location: null,
    },
  ],
};

export default function DemoPage() {
  const [data, setData] = useState<StateResponse | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [step, setStep] = useState<DemoStep>("idle");
  const [demoTaskId, setDemoTaskId] = useState<string | null>(null);
  const [lang, setLang] = useState<"vi" | "zh">("vi");
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [quizResult, setQuizResult] = useState<ReadbackResult | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [detectedMs, setDetectedMs] = useState<number | null>(null);
  const [guardResult, setGuardResult] = useState<{
    blocked: boolean;
    verdict: string;
    violations: { field: string; value: string; message: string }[];
    candidate: unknown;
    diff?: GroundingField[];
    summary?: { fields: number; blocked_fields: number; tasks: number };
  } | null>(null);
  const [guardBusy, setGuardBusy] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    const res = await apiGet<StateResponse>("/api/state");
    if (res.ok && res.state) setData(res);
  }, []);

  useEffect(() => {
    void load();
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [load]);

  // Timer while the clock is running (clarify + quiz)
  useEffect(() => {
    if (step === "clarify" || step === "quiz") {
      if (!startedAt) return;
      intervalRef.current = setInterval(() => setElapsedMs(Date.now() - startedAt), 100);
      return () => {
        if (intervalRef.current) clearInterval(intervalRef.current);
      };
    }
    return undefined;
  }, [step, startedAt]);

  const task: TaskRecord | null = useMemo(
    () => data?.state.tasks.find((t) => t.id === demoTaskId) ?? null,
    [data, demoTaskId],
  );

  function replaceTask(updated: TaskRecord) {
    setData((prev) =>
      prev
        ? { ...prev, state: { ...prev.state, tasks: prev.state.tasks.map((x) => (x.id === updated.id ? updated : x)) } }
        : prev,
    );
  }

  async function startDemo() {
    setBusy("start");
    setError(null);
    setQuizResult(null);
    setSelections({});
    setDetectedMs(null);
    setElapsedMs(0);
    const res = await apiSend<{ state: StateResponse["state"]; summary: StateResponse["summary"] }>("/api/demo/reset", "POST");
    setBusy(null);
    if (res.ok && res.state) {
      const fresh = await apiGet<StateResponse>("/api/state");
      if (fresh.ok && fresh.state) setData(fresh);
      const target = res.state.tasks.find((t) => t.scenario_key === "onion-kimchi");
      if (!target) {
        setError("데모 시나리오를 찾지 못했습니다.");
        return;
      }
      setDemoTaskId(target.id);
      setLang("vi");
      setStep("clarify");
      setStartedAt(Date.now());
      setElapsedMs(0);
    } else {
      setError(res.error ?? "데모를 시작하지 못했습니다.");
    }
  }

  async function clarifyAndSend() {
    if (!task) return;
    const sc = getScenario("onion-kimchi");
    setBusy("clarify");
    setError(null);
    let current = task;
    try {
      for (const amb of current.structured.ambiguities.filter((a) => !a.resolved)) {
        const preset = sc?.presets.find(
          (p) => amb.term.includes(p.match) || p.match.includes(amb.term) || amb.question_ko.includes(p.match),
        );
        const answer = preset?.answer ?? amb.suggestions[0] ?? "";
        const res = await apiSend<{ task: TaskRecord }>(`/api/tasks/${current.id}/clarify`, "POST", {
          ambiguity_id: amb.id,
          answer,
        });
        if (!res.ok || !res.task) throw new Error(res.error ?? "clarify failed");
        current = res.task;
      }
      let ackRes = await apiSend<{ task: TaskRecord }>(`/api/tasks/${current.id}/ack`, "POST");
      if (ackRes.ok && ackRes.task) current = ackRes.task;
      let sendRes = await apiSend<{ task: TaskRecord }>(`/api/tasks/${current.id}/send`, "POST");
      if (!sendRes.ok || !sendRes.task) {
        throw new Error(sendRes.error ?? "send failed");
      }
      current = sendRes.task;
      replaceTask(current);
      setSelections({});
      setQuizResult(null);
      setStep("quiz");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const questions: ReadbackQuestion[] = task?.readback?.[lang] ?? [];

  async function submitWrong() {
    if (!task || !questions.length) return;
    setBusy("wrong");
    setError(null);
    // Server picks one wrong option for Q1 and the correct ones for the rest, then grades.
    // The browser never knows the answer key — options come back shuffled for the retry.
    const res = await apiSend<{ task: TaskRecord; result: ReadbackResult }>(`/api/tasks/${task.id}/readback`, "POST", {
      lang,
      mode: "wrong_first",
      worker_id: lang === "vi" ? "demo-vi" : "demo-zh",
      member_name: lang === "vi" ? "Nguyễn Văn A (가상)" : "王伟 (가상)",
    });
    setBusy(null);
    if (res.ok && res.task && res.result) {
      replaceTask(res.task);
      setQuizResult(res.result);
      if (res.result.passed) {
        setStep("passed");
      } else {
        if (startedAt) {
          const ms = Date.now() - startedAt;
          setDetectedMs(ms);
          setElapsedMs(ms);
        }
        setSelections({});
        setStep("wrong");
      }
    } else setError(res.error ?? "readback failed");
  }

  async function submitCorrect() {
    if (!task) return;
    setBusy("correct");
    setError(null);
    const res = await apiSend<{ task: TaskRecord; result: ReadbackResult }>(`/api/tasks/${task.id}/readback`, "POST", {
      lang,
      mode: "correct",
      worker_id: lang === "vi" ? "demo-vi" : "demo-zh",
      member_name: lang === "vi" ? "Nguyễn Văn A (가상)" : "王伟 (가상)",
    });
    setBusy(null);
    if (res.ok && res.task && res.result) {
      replaceTask(res.task);
      setQuizResult(res.result);
      setSelections({});
      if (res.result.passed) setStep("passed");
    } else setError(res.error ?? "readback failed");
  }

  async function askFromWorker() {
    if (!task) return;
    setBusy("ask");
    setError(null);
    const res = await apiSend<{ task: TaskRecord }>(`/api/tasks/${task.id}/questions`, "POST", {
      lang,
      text_orig: lang === "vi" ? "Hành tây cắt dày bao nhiêu?" : "洋葱要切多厚？",
      member_name: lang === "vi" ? "Nguyễn Văn A (가상)" : "王伟 (가상)",
      worker_id: lang === "vi" ? "demo-vi" : "demo-zh",
    });
    setBusy(null);
    if (res.ok && res.task) {
      replaceTask(res.task);
      setStep("question");
    } else setError(res.error ?? "question failed");
  }

  async function answerFromManager() {
    if (!task) return;
    const q = [...task.questions].reverse().find((x) => x.status === "open");
    if (!q) return;
    setBusy("answer");
    setError(null);
    const res = await apiSend<{ task: TaskRecord }>(`/api/tasks/${task.id}/questions`, "PATCH", {
      question_id: q.id,
      answer_ko: "양파는 5mm 정도로 썰어 주세요",
    });
    setBusy(null);
    if (res.ok && res.task) {
      replaceTask(res.task);
      setStep("answered");
    } else setError(res.error ?? "answer failed");
  }

  async function runGuard(clean: boolean) {
    setGuardBusy(true);
    const res = await apiSend<{
      blocked: boolean;
      verdict: string;
      violations: { field: string; value: string; message: string }[];
      candidate: unknown;
      diff?: GroundingField[];
      summary?: { fields: number; blocked_fields: number; tasks: number };
    }>("/api/ai/guard", "POST", {
      source_text: HALLUCINATION_DEMO_SOURCE,
      candidate: clean ? CLEAN_CANDIDATE : HALLUCINATION_DEMO_CANDIDATE,
    });
    setGuardBusy(false);
    if (res.ok) {
      setGuardResult({
        blocked: res.blocked ?? false,
        verdict: res.verdict ?? "",
        violations: res.violations ?? [],
        candidate: res.candidate,
        diff: res.diff ?? [],
        summary: res.summary,
      });
    } else {
      setError(res.error ?? "guard failed");
    }
  }

  async function resetAll() {
    setBusy("reset");
    const res = await apiSend<{ state?: unknown }>("/api/demo/reset", "POST");
    setBusy(null);
    if (res.ok) {
      await load();
      setStep("idle");
      setDemoTaskId(null);
      setStartedAt(null);
      setElapsedMs(0);
      setDetectedMs(null);
      setQuizResult(null);
      setSelections({});
    }
  }

  const elapsedSec = (elapsedMs / 1000).toFixed(1);
  const detectedSec = detectedMs !== null ? (detectedMs / 1000).toFixed(1) : null;

  const activeStepIndex = STEP_ITEMS.findIndex((s) => s.key.includes(step));

  const latestQuestion = task?.questions[task.questions.length - 1] ?? null;

  return (
    <AppShell active="demo">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="section-eyebrow">3분 데모 · 15초 아하 데모</div>
            <h1 className="text-[1.7rem] font-extrabold tracking-tight">오답은 15초 안에 잡아낸다</h1>
            <p className="text-sm text-muted">
              주방장 화면과 근로자 화면을 나란히 두고, 모호성 확인 → 베트남어 체크리스트 → <b>일부러 오답</b> → 재설명 → 이해 확인 → 질문·답변까지 한 번에 체험합니다.
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary text-base px-5" onClick={startDemo} disabled={busy === "start"}>
              ⚡ 15초 아하 데모 시작
            </button>
            <button type="button" className="btn btn-ghost text-sm" onClick={resetAll} disabled={busy === "reset"}>
              ↺ 전체 초기화
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-[#f3b9b3] bg-danger-soft text-danger px-4 py-3 text-sm font-semibold" role="alert">
            {error}
          </div>
        )}

        {/* Stage */}
        <section className="mt-5 card p-4 sm:p-6">
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <div className="flex items-center gap-2 text-sm font-extrabold">
              <span className="chip bg-[#1b1a17] text-white">DEMO STAGE</span>
              <span className="text-muted font-bold">가상 매장 · 합성 시나리오</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`chip text-[0.95rem] px-3 py-1.5 border ${
                  detectedSec !== null && detectedMs !== null && detectedMs <= 15000
                    ? "bg-brand text-white border-brand"
                    : "bg-white border-line text-ink"
                }`}
                data-testid="demo-timer"
              >
                ⏱ {detectedSec !== null ? `오답 감지 ${detectedSec}초` : step === "idle" ? "대기" : `경과 ${elapsedSec}초`}
              </span>
              {detectedSec !== null &&
                (detectedMs !== null && detectedMs <= 15000 ? (
                  <span className="chip bg-brand-soft text-brand-dark border border-[#a9d6bd]">≤ 15초 목표 달성 ✅</span>
                ) : (
                  <span className="chip bg-white border-line text-ink">15초 초과 — 모델·네트워크 지연 포함</span>
                ))}
            </div>
          </div>

          {/* Stepper */}
          <ol className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            {STEP_ITEMS.map((s, i) => {
              const active = step !== "idle" && i === activeStepIndex;
              const done = step !== "idle" && i < activeStepIndex;
              return (
                <li
                  key={s.n}
                  className={`rounded-xl border px-3 py-2 text-[0.78rem] font-bold leading-tight ${
                    active
                      ? "bg-[#1b1a17] text-white border-[#1b1a17]"
                      : done
                        ? "bg-brand-soft text-brand-dark border-[#a9d6bd]"
                        : "bg-[#faf8f2] text-muted border-line"
                  }`}
                >
                  <span className="mr-1">{done ? "✓" : s.n}</span>
                  {s.label}
                </li>
              );
            })}
          </ol>

          {step === "idle" && (
            <div className="mt-5 rounded-xl border border-dashed border-[#cfc8b8] bg-[#faf8f2] p-6 text-center">
              <div className="font-extrabold text-lg">‘⚡ 15초 아하 데모 시작’을 누르세요</div>
              <p className="text-sm text-muted mt-1 max-w-[64ch] mx-auto">
                시나리오 B(양파 2박스 · 김치찌개 1솥 · 땅콩 알레르기)로 시작합니다. ① 모호성 3개 확인 →
                ② 베트남어 카드 → ③ <b>일부러 오답</b> → ④ 15초 안에 오답 감지·재설명 → ⑤ 정답 → 이해 확인됨 ✅ → ⑥ 질문·답변.
              </p>
            </div>
          )}

          {step !== "idle" && task && (
            <div className="mt-5 grid lg:grid-cols-2 gap-4 items-start">
              {/* Manager panel */}
              <div className="rounded-2xl border border-line bg-[#faf8f2] p-4 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-[0.95rem]">👨‍🍳 주방장 화면 (Manager)</div>
                  <span className={`chip ${statusChipClass(task.status)}`}>{STATUS_LABEL[task.status]}</span>
                </div>
                <blockquote className="mt-2 rounded-xl bg-white border border-line p-3 text-[0.85rem] leading-relaxed">
                  “{task.source_text}”
                </blockquote>

                {/* Clarifications */}
                <div className="mt-3 space-y-2">
                  {task.structured.ambiguities.map((a) => (
                    <div
                      key={a.id}
                      className={`rounded-xl border p-2.5 text-[0.84rem] ${
                        a.resolved ? "border-[#a9d6bd] bg-[#f2faf5]" : "border-[#f0d5a6] bg-warn-soft"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span className="shrink-0 mt-0.5">{a.resolved ? "✅" : "❓"}</span>
                        <div>
                          <div className="font-bold">{a.question_ko}</div>
                          {a.resolved && (
                            <div className="text-brand-dark font-extrabold mt-0.5">→ {a.resolution_ko}</div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Safety & gate */}
                {task.structured.safety.map((s) => (
                  <div key={s.id} className="mt-2 rounded-xl border border-[#f3b9b3] bg-danger-soft p-2.5 text-[0.84rem]">
                    <span className="font-extrabold text-danger">⚠ {s.text_ko}</span>
                    {task.ack.safety_reviewed && <span className="ml-2 text-brand-dark font-bold">— 주방장 확인 완료 ✓</span>}
                  </div>
                ))}
                {task.gate.can_send && (
                  <div className="mt-2 rounded-xl bg-brand-soft border border-[#a9d6bd] text-brand-dark px-3 py-2 text-[0.84rem] font-extrabold">
                    ✓ 발송 게이트 통과 — 발송 가능
                  </div>
                )}
                {!task.gate.can_send && (
                  <div className="mt-2 rounded-xl bg-white border border-[#f0d5a6] text-warn px-3 py-2 text-[0.8rem]">
                    🚫 발송 차단: {task.gate.reasons.map((r) => r.text).join(" ")}
                  </div>
                )}

                {/* Manager progress + question */}
                {(step === "passed" || step === "question" || step === "answered" || step === "done") && (
                  <div className="mt-3 rounded-xl bg-white border border-line p-3 text-[0.85rem]">
                    <div className="font-extrabold text-brand">이해 확인됨 ✅</div>
                    <div className="text-muted text-[0.78rem]">
                      {task.confirmations.map((c) => (
                        <span key={c.id} className="mr-2">
                          {c.attempt}차 시도 {c.passed ? "통과" : `오답 ${c.wrong_count}개 감지`}
                        </span>
                      ))}
                    </div>
                    {latestQuestion && (
                      <div className="mt-2 rounded-lg bg-[#faf8f2] border border-line p-2.5">
                        <div className="text-[0.72rem] text-muted">근로자 질문 (Tiếng Việt): “{latestQuestion.text_orig}”</div>
                        <div className="font-extrabold text-[0.95rem] mt-0.5">→ {latestQuestion.text_ko}</div>
                        {latestQuestion.status === "answered" ? (
                          <div className="mt-1.5 rounded-lg bg-brand-soft border border-[#a9d6bd] p-2 text-[0.84rem]">
                            <b>답변:</b> {latestQuestion.answer_ko}
                            <div className="text-[0.75rem] text-muted">근로자 화면: “{latestQuestion.answer_translated}”</div>
                          </div>
                        ) : (
                          <div className="mt-1.5 text-[0.78rem] font-bold text-warn">답변 대기 중…</div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Worker panel */}
              <div className="rounded-2xl border border-line bg-white p-4 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-[0.95rem]">🧑‍🍳 근로자 화면 (Worker · Tiếng Việt)</div>
                  <div className="flex gap-1">
                    {(["vi", "zh"] as const).map((l) => (
                      <button
                        key={l}
                        type="button"
                        className={`chip border cursor-pointer ${lang === l ? "bg-[#1b1a17] text-white border-[#1b1a17]" : "bg-white border-line"}`}
                        onClick={() => setLang(l)}
                      >
                        {l === "vi" ? "Tiếng Việt" : "中文"}
                      </button>
                    ))}
                  </div>
                </div>

                {!task.translations || !task.readback ? (
                  <div className="mt-4 rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
                    발송 전입니다. 왼쪽에서 모호성 확인을 마치면 베트남어 체크리스트가 여기에 나타납니다.
                  </div>
                ) : (
                  <div className="mt-3 space-y-3">
                    {task.translations[lang].safety.map((s) => (
                      <div key={s.id} className="rounded-xl border-2 border-[#e59a93] bg-danger-soft p-3">
                        <span className="chip bg-danger text-white text-[0.72rem]">{s.badge}</span>
                        <div className="mt-1 font-extrabold text-[1rem] text-[#7c1a11] leading-snug">{s.text}</div>
                      </div>
                    ))}

                    <ol className="space-y-2">
                      {task.translations[lang].steps.map((st, i) => {
                        const done = Boolean(task.checks[st.task_id]);
                        return (
                          <li
                            key={st.task_id}
                            className={`rounded-xl border-2 p-3 ${done ? "border-[#7fc49d] bg-[#eef8f2]" : "border-line bg-white"}`}
                          >
                            <div className="font-extrabold text-[1rem] leading-snug">
                              {i + 1}. {st.title}
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {st.quantity_text && (
                                <span className="chip bg-[#eaf1fb] text-[#1d4f91] border border-[#bad0ee]">{st.quantity_text}</span>
                              )}
                              {st.deadline_text && (
                                <span className="chip bg-warn-soft text-warn border border-[#f0d5a6]">{st.deadline_text}</span>
                              )}
                              {st.location_text && (
                                <span className="chip bg-brand-soft text-brand-dark border border-[#a9d6bd]">{st.location_text}</span>
                              )}
                            </div>
                            <div className="mt-1 text-[0.72rem] text-muted">KO: {st.source_ko}</div>
                          </li>
                        );
                      })}
                    </ol>

                    {/* Quiz */}
                    {(step === "quiz" || step === "wrong") && (
                      <div className="rounded-xl border border-line bg-[#faf8f2] p-3">
                        <div className="font-extrabold text-[0.95rem]">
                          Xác nhận hiểu (đọc lại) — 3 câu hỏi
                        </div>
                        <div className="mt-2 space-y-2.5">
                          {questions.map((q, qi) => (
                            <div key={q.id}>
                              <div className="font-bold text-[0.92rem] leading-snug">
                                {qi + 1}. {q.prompt}
                              </div>
                              <div className="mt-1.5 grid gap-1.5">
                                {q.options.map((o) => {
                                  const selected = selections[q.id] === o.id;
                                  const correction = quizResult?.corrections.find((c) => c.question_id === q.id);
                                  const wrongState = correction
                                    ? selected
                                      ? "wrong"
                                      : o.label === correction.correct_label
                                        ? "correct"
                                        : undefined
                                    : undefined;
                                  return (
                                    <button
                                      key={o.id}
                                      type="button"
                                      className="quiz-opt text-[0.95rem] min-h-[46px] py-2"
                                      data-selected={selected && !wrongState}
                                      data-state={wrongState}
                                      onClick={() => setSelections((p) => ({ ...p, [q.id]: o.id }))}
                                    >
                                      {o.label}
                                      {wrongState === "correct" && <span className="ml-auto text-brand">✓</span>}
                                      {wrongState === "wrong" && <span className="ml-auto text-danger">✗</span>}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>

                        {step === "wrong" && quizResult && !quizResult.passed && (
                          <div className="mt-3 rounded-xl border-2 border-[#e59a93] bg-danger-soft p-3 fade-up">
                            <div className="font-extrabold text-danger">⚠ Chưa đúng — giải thích lại</div>
                            {quizResult.corrections.map((c) => (
                              <div key={c.question_id} className="mt-1.5 rounded-lg bg-white border border-[#f3b9b3] p-2.5">
                                <div className="text-[0.78rem] text-muted">{c.prompt}</div>
                                <div className="font-extrabold text-[0.95rem] leading-snug">{c.explain}</div>
                                <div className="text-[0.8rem] text-brand-dark font-bold">Đáp án đúng: {c.correct_label}</div>
                                <div className="text-[0.7rem] text-muted">KO: {c.explain_ko}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {(step === "passed" || step === "question" || step === "answered" || step === "done") && (
                      <div className="rounded-xl bg-brand text-white px-4 py-3 font-extrabold text-center fade-up">
                        ✅ Đã xác nhận hiểu — 2/3 thử thách qua (lần 2)
                      </div>
                    )}

                    {latestQuestion && (step === "question" || step === "answered" || step === "done") && (
                      <div className="rounded-xl border border-line bg-[#faf8f2] p-3 text-[0.9rem]">
                        <div className="font-bold">🙋 {latestQuestion.text_orig}</div>
                        {latestQuestion.status === "answered" ? (
                          <div className="mt-2 rounded-lg bg-brand-soft border border-[#a9d6bd] p-2.5">
                            <div className="text-[0.7rem] font-bold text-brand-dark">Trả lời của bếp trưởng</div>
                            <div className="font-extrabold">{latestQuestion.answer_translated}</div>
                          </div>
                        ) : (
                          <div className="mt-1 text-[0.8rem] font-bold text-warn">Đang chờ bếp trưởng trả lời…</div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step action bar */}
          {step !== "idle" && (
            <div className="mt-5 rounded-xl bg-[#1b1a17] text-white p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 text-[0.9rem]">
                {step === "clarify" && (
                  <>
                    <b>1단계 · 주방장</b> — 모호성 3개(박스·솥·6시)에 매장 기준(10kg · 30인분 · 18:00)을 넣고 안전 확인 후 발송합니다.
                  </>
                )}
                {step === "quiz" && (
                  <>
                    <b>2단계 · 근로자</b> — 베트남어 체크리스트와 되읽기 3문항. <b>‘일부러 오답’</b>을 눌러 오답 감지 장면을 만드세요.
                  </>
                )}
                {step === "wrong" && (
                  <>
                    <b>3단계 · 오답 감지</b> — 틀린 답을 더 쉬운 말로 다시 설명했습니다. 이제 정답으로 다시 확인합니다.
                    {detectedSec !== null && <span className="ml-1 font-extrabold text-[#a9d6bd]">(감지 {detectedSec}초)</span>}
                  </>
                )}
                {step === "passed" && (
                  <>
                    <b>4단계 · 이해 확인됨 ✅</b> — 주방장 화면 상태가 ‘발송됨’에서 ‘이해 확인됨 ✅’로 바뀌었습니다. 이제 근로자가 질문합니다.
                  </>
                )}
                {step === "question" && (
                  <>
                    <b>5단계 · 주방장</b> — 근로자 질문이 한국어로 도착했습니다. 빠른 답변을 보내세요.
                  </>
                )}
                {step === "answered" && <><b>답변 완료</b> — 근로자 화면에 베트남어 답변이 표시됩니다.</>}
                {step === "done" && <><b>데모 완료 🎉</b> — 전체 폐루프(지시 → 구조화 → 확인 → 모국어 → 되읽기 → 질문 → 답)를 한 바퀴 돌았습니다.</>}
              </div>
              <div className="flex flex-wrap gap-2">
                {step === "clarify" && (
                  <button type="button" className="btn btn-soft" onClick={clarifyAndSend} disabled={busy === "clarify"}>
                    단위·시간 확인 저장 → 안전 확인 → 발송 <ArrowRightIcon className="w-4 h-4" />
                  </button>
                )}
                {step === "quiz" && (
                  <button type="button" className="btn cursor-pointer bg-[#f6b45c] text-[#1b1a17] hover:bg-[#f0a43c]" onClick={submitWrong} disabled={busy === "wrong"}>
                    ✋ 일부러 오답 누르기 (오답 감지 데모)
                  </button>
                )}
                {step === "wrong" && (
                  <button type="button" className="btn btn-soft" onClick={submitCorrect} disabled={busy === "correct"}>
                    정답으로 다시 확인 → 이해 확인됨 ✅
                  </button>
                )}
                {step === "passed" && (
                  <button type="button" className="btn btn-soft" onClick={askFromWorker} disabled={busy === "ask"}>
                    근로자 질문 보내기: “Hành tây cắt dày bao nhiêu?” →
                  </button>
                )}
                {step === "question" && (
                  <button type="button" className="btn btn-soft" onClick={answerFromManager} disabled={busy === "answer"}>
                    답변 보내기: “양파는 5mm 정도로 썰어 주세요” →
                  </button>
                )}
                {step === "answered" && (
                  <button type="button" className="btn btn-soft" onClick={() => setStep("done")}>
                    데모 마무리 →
                  </button>
                )}
                {step === "done" && (
                  <>
                    <Link href={`/manager?task=${task?.id ?? ""}`} className="btn btn-ghost">
                      주방장 화면 이어서 보기
                    </Link>
                    <Link href={`/worker?task=${task?.id ?? ""}&lang=vi`} className="btn btn-ghost">
                      근로자 화면 이어서 보기
                    </Link>
                  </>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Scenarios + fail-closed status */}
        <section className="mt-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold tracking-tight">가상 시나리오 3종 · 현재 차단 상태</h2>
              <p className="text-xs text-muted">각 카드는 실제로 저장된 데모 지시입니다. “열기”를 누르면 주방장 화면에서 직접 확인할 수 있습니다.</p>
            </div>
          </div>
          <div className="mt-3 grid md:grid-cols-3 gap-4">
            {DEMO_SCENARIOS.map((sc) => {
              const t = data?.state.tasks.find((x) => x.scenario_key === sc.key);
              if (!t) return null;
              return (
                <div key={sc.key} className="card p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="section-eyebrow">{sc.badge}</span>
                    <span className={`chip ${statusChipClass(t.status)}`}>{STATUS_LABEL[t.status]}</span>
                  </div>
                  <div className="font-extrabold leading-snug">{sc.title}</div>
                  <p className="text-[0.82rem] text-muted">{sc.subtitle}</p>
                  <div className="rounded-xl bg-[#faf8f2] border border-line p-2.5 text-[0.82rem] space-y-1">
                    {t.gate.can_send ? (
                      <div className="text-brand-dark font-extrabold">✓ 발송 가능 (모든 게이트 통과)</div>
                    ) : (
                      t.gate.reasons.slice(0, 3).map((r, i) => (
                        <div key={i} className={r.code === "safety_conflict" ? "text-danger font-bold" : "text-warn font-semibold"}>
                          {r.code === "safety_conflict" ? "🚫 " : "❓ "}
                          {r.text}
                        </div>
                      ))
                    )}
                  </div>
                  <div className="mt-auto flex gap-2 pt-1">
                    <Link href={`/manager?task=${t.id}`} className="btn btn-ghost text-sm flex-1">
                      주방장 화면에서 열기
                    </Link>
                    <Link href={`/worker?task=${t.id}`} className="btn btn-soft text-sm">
                      근로자
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Hallucination guard */}
        <section className="mt-6 card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="section-eyebrow">AI 환각 가드 · fail-closed</div>
              <h2 className="text-xl font-extrabold tracking-tight mt-1">원문에 없는 재료·수량·시각이 들어오면 즉시 차단</h2>
              <p className="text-sm text-muted mt-1 max-w-[70ch]">{HALLUCINATION_DEMO.explanation}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn btn-danger" onClick={() => runGuard(false)} disabled={guardBusy}>
                모의 AI 초안(환각 포함) 검사
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => runGuard(true)} disabled={guardBusy}>
                원문 준수 초안 검사
              </button>
            </div>
          </div>
          <div className="mt-4 grid md:grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-bold text-muted mb-1.5">원문 (한국어 지시) — 초안과 대조된 원문 단어는 초록으로</div>
              <blockquote className="rounded-xl bg-[#faf8f2] border border-line p-3 text-[0.95rem]" data-testid="guard-source">
                {(() => {
                  const hits = (guardResult?.diff ?? [])
                    .filter((f) => f.grounded && f.value && f.kind !== "title")
                    .map((f) => f.value)
                    .filter((v) => v && HALLUCINATION_DEMO_SOURCE.includes(v));
                  if (!hits.length) return <>“{HALLUCINATION_DEMO_SOURCE}”</>;
                  const esc = hits.map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
                  const parts = HALLUCINATION_DEMO_SOURCE.split(new RegExp(`(${esc})`, "g"));
                  return (
                    <>
                      “
                      {parts.map((p, i) =>
                        hits.includes(p) ? (
                          <mark key={i} className="bg-[#cdeeda] text-brand-dark rounded px-0.5 font-bold">
                            {p}
                          </mark>
                        ) : (
                          <span key={i}>{p}</span>
                        ),
                      )}
                      ”
                    </>
                  );
                })()}
              </blockquote>
              <div className="text-xs font-bold text-muted mt-3 mb-1.5">모의 AI 초안 (untrusted)</div>
              <pre className="mono text-[0.72rem] leading-relaxed bg-[#1b1a17] text-[#e9e4d8] rounded-xl p-3 overflow-x-auto">
{JSON.stringify(HALLUCINATION_DEMO_CANDIDATE, null, 1)}
              </pre>
            </div>
            <div>
              <div className="text-xs font-bold text-muted mb-1.5">가드 검사 결과</div>
              {!guardResult ? (
                <div className="rounded-xl border border-dashed border-line p-5 text-sm text-muted">
                  아직 검사하지 않았습니다. “모의 AI 초안(환각 포함) 검사”를 눌러 보세요.
                </div>
              ) : (
                <div
                  className={`rounded-xl border p-4 fade-up ${
                    guardResult.blocked ? "border-[#f3b9b3] bg-danger-soft" : "border-[#a9d6bd] bg-brand-soft"
                  }`}
                >
                  <div className={`font-extrabold flex items-center gap-2 ${guardResult.blocked ? "text-danger" : "text-brand-dark"}`}>
                    {guardResult.blocked ? <LockIcon className="w-5 h-5" /> : <CheckIcon className="w-5 h-5" />}
                    {guardResult.verdict}
                  </div>
                  {guardResult.violations.length > 0 && (
                    <ul className="mt-2 space-y-1.5">
                      {guardResult.violations.map((v, i) => (
                        <li key={i} className="text-[0.86rem] flex gap-2">
                          <WarningIcon className="w-4 h-4 shrink-0 mt-0.5 text-danger" />
                          <span>
                            <b>{v.message}</b>
                            <span className="text-muted text-xs"> — {v.field} = “{v.value}”</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {guardResult.diff && guardResult.diff.length > 0 && (
                    <div className="mt-3" data-testid="guard-diff">
                      <div className="text-xs font-bold text-muted mb-1.5">
                        AI 초안 필드 diff — {guardResult.summary?.fields ?? guardResult.diff.length}개 중{" "}
                        {guardResult.summary?.blocked_fields ?? guardResult.diff.filter((f) => !f.grounded).length}개 차단
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {guardResult.diff.map((f, i) => (
                          <span
                            key={i}
                            data-grounded={f.grounded}
                            className={`chip border text-[0.78rem] ${
                              f.grounded
                                ? "bg-white border-line text-ink"
                                : "bg-danger text-white border-danger line-through font-bold"
                            }`}
                          >
                            <span className="opacity-70 mr-1 not-italic no-underline">{f.label}</span>
                            {f.value}
                            {!f.grounded && <span className="ml-1 no-underline">✕</span>}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {guardResult.blocked && (
                    <p className="text-xs text-muted mt-2">
                      → LLM 초안은 폐기되고 결정적 규칙 파서 결과만 사용됩니다. 안전 지시는 AI가 조용히 틀리는 것을 허용하지 않습니다.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
