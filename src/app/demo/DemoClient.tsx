"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ArrowRightIcon, CheckIcon, LockIcon, WarningIcon } from "@/components/Icons";
import { apiGet, apiSend, statusChipClass, type StateResponse } from "@/lib/client";
import {
  DEMO_SCENARIOS,
  HALLUCINATION_DEMO,
  getScenario,
  scenarioPresets,
} from "@/lib/demo-data";
import { DEMO_WORKERS } from "@/lib/lexicon";
import {
  STATUS_KEY,
  enGuardFieldLabel,
  enSafetyGloss,
  enStepGloss,
  enWorkerLabel,
  rich,
  translateServerKo,
  useUi,
  type StrKey,
} from "@/lib/ui-i18n";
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

const STEP_ITEMS: { key: DemoStep[]; n: string; labelKey: StrKey }[] = [
  { key: ["clarify"], n: "1", labelKey: "demo.step1" },
  { key: ["quiz"], n: "2", labelKey: "demo.step2" },
  { key: ["wrong"], n: "3", labelKey: "demo.step3" },
  { key: ["passed"], n: "4", labelKey: "demo.step4" },
  { key: ["question", "answered", "done"], n: "5", labelKey: "demo.step5" },
];

export default function DemoPage() {
  const { lang: uiLang, t, tr } = useUi();
  const en = uiLang === "en";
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
  const trErr = (e: string) => (en ? translateServerKo(e) : e);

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
    // The public reset is always the English seed: the shared demo store never
    // switches to Korean for other visitors (lang "ko" is operator-token only).
    const res = await apiSend<{ state: StateResponse["state"]; summary: StateResponse["summary"] }>("/api/demo/reset", "POST", {
      lang: "en",
    });
    setBusy(null);
    if (res.ok && res.state) {
      const fresh = await apiGet<StateResponse>("/api/state");
      if (fresh.ok && fresh.state) setData(fresh);
      const target = res.state.tasks.find((t) => t.scenario_key === "onion-kimchi");
      if (!target) {
        setError(en ? "Could not find the demo scenario." : "데모 시나리오를 찾지 못했습니다.");
        return;
      }
      setDemoTaskId(target.id);
      setLang("vi");
      setStep("clarify");
      setStartedAt(Date.now());
      setElapsedMs(0);
    } else {
      setError(res.error ? trErr(res.error) : en ? "Could not start the demo." : "데모를 시작하지 못했습니다.");
    }
  }

  async function clarifyAndSend() {
    if (!task) return;
    const sc = getScenario("onion-kimchi");
    const presets = sc ? scenarioPresets(sc, en ? "en" : "ko") : [];
    setBusy("clarify");
    setError(null);
    let current = task;
    try {
      for (const amb of current.structured.ambiguities.filter((a) => !a.resolved)) {
        const preset = presets.find(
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
      setError(trErr(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(null);
    }
  }

  const questions: ReadbackQuestion[] = task?.readback?.[lang] ?? [];

  async function submitWrong() {
    if (!task || !questions.length) return;
    setBusy("wrong");
    setError(null);
    // "Wrong answer caught in X s" = the real detection latency: from submitting the wrong answer
    // to the re-explanation coming back (measured here, includes live model/network latency).
    // (A separate "Elapsed" clock keeps counting from Start.)
    const wrongSubmittedAt = Date.now();
    // Server picks one wrong option for Q1 and the correct ones for the rest, then grades.
    // The browser never knows the answer key — options come back shuffled for the retry.
    const res = await apiSend<{ task: TaskRecord; result: ReadbackResult }>(`/api/tasks/${task.id}/readback`, "POST", {
      lang,
      mode: "wrong_first",
      worker_id: lang === "vi" ? "demo-vi" : "demo-zh",
      member_name: DEMO_WORKERS[lang],
    });
    setBusy(null);
    if (res.ok && res.task && res.result) {
      replaceTask(res.task);
      setQuizResult(res.result);
      if (res.result.passed) {
        setStep("passed");
      } else {
        setDetectedMs(Date.now() - wrongSubmittedAt);
        setSelections({});
        setStep("wrong");
      }
    } else setError(res.error ? trErr(res.error) : "readback failed");
  }

  async function submitCorrect() {
    if (!task) return;
    setBusy("correct");
    setError(null);
    const res = await apiSend<{ task: TaskRecord; result: ReadbackResult }>(`/api/tasks/${task.id}/readback`, "POST", {
      lang,
      mode: "correct",
      worker_id: lang === "vi" ? "demo-vi" : "demo-zh",
      member_name: DEMO_WORKERS[lang],
    });
    setBusy(null);
    if (res.ok && res.task && res.result) {
      replaceTask(res.task);
      setQuizResult(res.result);
      setSelections({});
      if (res.result.passed) setStep("passed");
    } else setError(res.error ? trErr(res.error) : "readback failed");
  }

  async function askFromWorker() {
    if (!task) return;
    setBusy("ask");
    setError(null);
    const res = await apiSend<{ task: TaskRecord }>(`/api/tasks/${task.id}/questions`, "POST", {
      lang,
      text_orig: lang === "vi" ? "Hành tây cắt dày bao nhiêu?" : "洋葱要切多厚？",
      member_name: DEMO_WORKERS[lang],
      worker_id: lang === "vi" ? "demo-vi" : "demo-zh",
    });
    setBusy(null);
    if (res.ok && res.task) {
      replaceTask(res.task);
      setStep("question");
    } else setError(res.error ? trErr(res.error) : "question failed");
  }

  async function answerFromManager() {
    if (!task) return;
    const q = [...task.questions].reverse().find((x) => x.status === "open");
    if (!q) return;
    setBusy("answer");
    setError(null);
    const res = await apiSend<{ task: TaskRecord }>(`/api/tasks/${task.id}/questions`, "PATCH", {
      question_id: q.id,
      answer_ko: en ? "Slice the onions about 5 mm thick" : "양파는 5mm 정도로 썰어 주세요",
    });
    setBusy(null);
    if (res.ok && res.task) {
      replaceTask(res.task);
      setStep("answered");
    } else setError(res.error ? trErr(res.error) : "answer failed");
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
      source_text: guardSource,
      candidate: clean ? guardCleanCandidate : guardCandidate,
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
      setError(res.error ? trErr(res.error) : "guard failed");
    }
  }

  async function resetAll() {
    setBusy("reset");
    const res = await apiSend<{ state?: unknown }>("/api/demo/reset", "POST", { lang: "en" });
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

  const guardSource = en ? HALLUCINATION_DEMO.en.source : HALLUCINATION_DEMO.source;
  const guardCandidate = en ? HALLUCINATION_DEMO.en.candidate : HALLUCINATION_DEMO.candidate;
  const guardCleanCandidate = en ? HALLUCINATION_DEMO.en.clean_candidate : HALLUCINATION_DEMO.clean_candidate;
  const elapsedSec = (elapsedMs / 1000).toFixed(1);
  const detectedSec = detectedMs !== null ? (detectedMs / 1000).toFixed(1) : null;

  const activeStepIndex = STEP_ITEMS.findIndex((s) => s.key.includes(step));

  const latestQuestion = task?.questions[task.questions.length - 1] ?? null;

  const scenarioKo = getScenario("onion-kimchi");
  const sourceQuote = (task: TaskRecord) =>
    en || !scenarioKo || task.scenario_key !== "onion-kimchi"
      ? task.source_text
      : task.source_text === scenarioKo.en.source_en
        ? scenarioKo.source
        : task.source_text;

  return (
    <AppShell active="demo">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="section-eyebrow">{t("demo.eyebrow")}</div>
            <h1 className="text-[1.7rem] font-extrabold tracking-tight">{t("demo.h1")}</h1>
            <p className="text-sm text-muted">{rich(t("demo.sub"))}</p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary text-base px-5" onClick={startDemo} disabled={busy === "start"}>
              {t("demo.start")}
            </button>
            <button type="button" className="btn btn-ghost text-sm" onClick={resetAll} disabled={busy === "reset"}>
              {t("demo.resetAll")}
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
              <span className="chip bg-[#1b1a17] text-white">{t("demo.stageChip")}</span>
              <span className="text-muted font-bold">{t("demo.stageSub")}</span>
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
                ⏱{" "}
                {detectedSec !== null
                  ? t("demo.timerWrong", { sec: detectedSec })
                  : step === "idle"
                    ? t("demo.timerIdle")
                    : t("demo.timerElapsed", { sec: elapsedSec })}
              </span>
              {detectedSec !== null &&
                (detectedMs !== null && detectedMs <= 15000 ? (
                  <span className="chip bg-brand-soft text-brand-dark border border-[#a9d6bd]">{t("demo.goalMet")}</span>
                ) : (
                  <span className="chip bg-white border-line text-ink">{t("demo.goalOver")}</span>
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
                  {t(s.labelKey)}
                </li>
              );
            })}
          </ol>

          {step === "idle" && (
            <div className="mt-5 rounded-xl border border-dashed border-[#cfc8b8] bg-[#faf8f2] p-6 text-center">
              <div className="font-extrabold text-lg">{t("demo.idleTitle")}</div>
              <p className="text-sm text-muted mt-1 max-w-[64ch] mx-auto">{rich(t("demo.idleBody"))}</p>
              {en && scenarioKo && (
                <p className="text-xs text-muted mt-2 max-w-[64ch] mx-auto">
                  <b>EN:</b> {scenarioKo.en.source_summary}
                </p>
              )}
            </div>
          )}

          {step !== "idle" && task && (
            <div className="mt-5 grid lg:grid-cols-2 gap-4 items-start">
              {/* Manager panel */}
              <div className="rounded-2xl border border-line bg-[#faf8f2] p-4 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-[0.95rem]">{t("demo.managerPanel")}</div>
                  <span className={`chip ${statusChipClass(task.status)}`}>{t(STATUS_KEY[task.status])}</span>
                </div>
                <blockquote className="mt-2 rounded-xl bg-white border border-line p-3 text-[0.85rem] leading-relaxed">
                  “{sourceQuote(task)}”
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
                          <div className="font-bold">{tr(a.question_ko)}</div>
                          {!en && <div className="text-[0.72rem] text-muted mt-0.5">KO: {a.question_ko}</div>}
                          {a.resolved && (
                            <div className="text-brand-dark font-extrabold mt-0.5">
                              → {tr(a.resolution_ko ?? "")}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Safety & gate */}
                {task.structured.safety.map((s) => (
                  <div key={s.id} className="mt-2 rounded-xl border border-[#f3b9b3] bg-danger-soft p-2.5 text-[0.84rem]">
                    <span className="font-extrabold text-danger">⚠ {tr(s.text_ko)}</span>
                    {task.ack.safety_reviewed && (
                      <span className="ml-2 text-brand-dark font-bold">{t("demo.safetyReviewed")}</span>
                    )}
                  </div>
                ))}
                {task.gate.can_send && (
                  <div className="mt-2 rounded-xl bg-brand-soft border border-[#a9d6bd] text-brand-dark px-3 py-2 text-[0.84rem] font-extrabold">
                    {t("demo.gatePassed")}
                  </div>
                )}
                {!task.gate.can_send && (
                  <div className="mt-2 rounded-xl bg-white border border-[#f0d5a6] text-warn px-3 py-2 text-[0.8rem]">
                    {t("demo.gateBlocked", { reasons: task.gate.reasons.map((r) => tr(r.text)).join(" ") })}
                  </div>
                )}

                {/* Manager progress + question */}
                {(step === "passed" || step === "question" || step === "answered" || step === "done") && (
                  <div className="mt-3 rounded-xl bg-white border border-line p-3 text-[0.85rem]">
                    <div className="font-extrabold text-brand">{t("demo.understood")}</div>
                    <div className="text-muted text-[0.78rem]">
                      {task.confirmations.map((c) => (
                        <span key={c.id} className="mr-2">
                          {c.passed
                            ? t("demo.attemptPassed", { n: c.attempt })
                            : t("demo.attemptWrong", { n: c.attempt, k: c.wrong_count })}
                        </span>
                      ))}
                    </div>
                    {latestQuestion && (
                      <div className="mt-2 rounded-lg bg-[#faf8f2] border border-line p-2.5">
                        <div className="text-[0.72rem] text-muted">
                          {t("demo.workerQ", { q: latestQuestion.text_orig })}
                        </div>
                        <div className="font-extrabold text-[0.95rem] mt-0.5">→ {latestQuestion.text_ko}</div>
                        {latestQuestion.status === "answered" ? (
                          <div className="mt-1.5 rounded-lg bg-brand-soft border border-[#a9d6bd] p-2 text-[0.84rem]">
                            {rich(t("demo.answer", { a: latestQuestion.answer_ko ?? "" }))}
                            <div className="text-[0.75rem] text-muted">
                              {t("demo.workerScreenShows", { a: latestQuestion.answer_translated ?? "" })}
                            </div>
                          </div>
                        ) : (
                          <div className="mt-1.5 text-[0.78rem] font-bold text-warn">{t("demo.awaitingAnswer")}</div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Worker panel */}
              <div className="rounded-2xl border border-line bg-white p-4 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-[0.95rem]">{t("demo.workerPanel")}</div>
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
                    {t("demo.notSent")}
                  </div>
                ) : (
                  <div className="mt-3 space-y-3">
                    {task.translations[lang].safety.map((s) => (
                      <div key={s.id} className="rounded-xl border-2 border-[#e59a93] bg-danger-soft p-3">
                        <span className="chip bg-danger text-white text-[0.72rem]">{s.badge}</span>
                        <div className="mt-1 font-extrabold text-[1rem] text-[#7c1a11] leading-snug">{s.text}</div>
                        {en && (
                          <div className="mt-1 text-[0.78rem] font-bold text-[#7c1a11]/90">
                            EN: {enSafetyGloss(task, s.id) || tr(s.source_ko)}
                          </div>
                        )}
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
                            {en && (
                              <div className="mt-1 text-[0.78rem] font-semibold text-ink/80">
                                EN: {enStepGloss(task, st.task_id)}
                              </div>
                            )}
                            {!en && <div className="mt-1 text-[0.72rem] text-muted">KO: {st.source_ko}</div>}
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
                        {en && <div className="text-[0.75rem] text-muted font-bold">EN: {t("demo.quizEn")}</div>}
                        <div className="mt-2 space-y-2.5">
                          {questions.map((q, qi) => (
                            <div key={q.id}>
                              <div className="font-bold text-[0.92rem] leading-snug">
                                {qi + 1}. {q.prompt}
                              </div>
                              {en && (
                                <div className="text-[0.75rem] text-muted">
                                  EN: {translateServerKo(q.prompt_ko)}
                                </div>
                              )}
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
                                      <span className="min-w-0 text-left">
                                        {o.label}
                                        {en && (
                                          <span className="block text-[0.72rem] text-muted font-normal">
                                            EN: {enWorkerLabel(o.label)}
                                          </span>
                                        )}
                                      </span>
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
                            {en && <div className="text-[0.78rem] font-bold text-danger">EN: {t("demo.wrongEn")}</div>}
                            {quizResult.corrections.map((c) => (
                              <div key={c.question_id} className="mt-1.5 rounded-lg bg-white border border-[#f3b9b3] p-2.5">
                                <div className="text-[0.78rem] text-muted">{c.prompt}</div>
                                <div className="font-extrabold text-[0.95rem] leading-snug">{c.explain}</div>
                                {en && (
                                  <div className="text-[0.8rem] font-semibold text-ink/80">
                                    EN: {translateServerKo(c.explain_ko)}
                                  </div>
                                )}
                                <div className="text-[0.8rem] text-brand-dark font-bold">
                                  Đáp án đúng: {c.correct_label}
                                </div>
                                {en && (
                                  <div className="text-[0.75rem] text-muted">
                                    {t("demo.correctAnswerEn", { label: enWorkerLabel(c.correct_label) })}
                                  </div>
                                )}
                                {!en && <div className="text-[0.7rem] text-muted">KO: {c.explain_ko}</div>}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {(step === "passed" || step === "question" || step === "answered" || step === "done") && (
                      <div className="rounded-xl bg-brand text-white px-4 py-3 font-extrabold text-center fade-up">
                        ✅ Đã xác nhận hiểu — 2/3 thử thách qua (lần 2)
                        {en && <div className="text-[0.78rem] font-semibold opacity-90">{t("demo.passedEn")}</div>}
                      </div>
                    )}

                    {latestQuestion && (step === "question" || step === "answered" || step === "done") && (
                      <div className="rounded-xl border border-line bg-[#faf8f2] p-3 text-[0.9rem]">
                        <div className="font-bold">🙋 {latestQuestion.text_orig}</div>
                        {en && <div className="text-[0.75rem] text-muted">EN: {tr(latestQuestion.text_ko)}</div>}
                        {latestQuestion.status === "answered" ? (
                          <div className="mt-2 rounded-lg bg-brand-soft border border-[#a9d6bd] p-2.5">
                            <div className="text-[0.7rem] font-bold text-brand-dark">Trả lời của bếp trưởng</div>
                            <div className="font-extrabold">{latestQuestion.answer_translated}</div>
                            {en && (
                              <div className="text-[0.75rem] text-muted mt-0.5">
                                EN: {tr(latestQuestion.answer_ko ?? "")} ({t("demo.chefAnswerEn")})
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="mt-1 text-[0.8rem] font-bold text-warn">
                            Đang chờ bếp trưởng trả lời…
                            {en && <span className="block text-[0.72rem] font-semibold">{t("demo.waitingChefEn")}</span>}
                          </div>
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
                {step === "clarify" && rich(t("demo.stepBar1"))}
                {step === "quiz" && rich(t("demo.stepBar2"))}
                {step === "wrong" && rich(t("demo.stepBar3", { sec: detectedSec ?? "" }))}
                {step === "passed" && rich(t("demo.stepBar4"))}
                {step === "question" && rich(t("demo.stepBar5"))}
                {step === "answered" && rich(t("demo.stepBarAnswered"))}
                {step === "done" && rich(t("demo.stepBarDone"))}
              </div>
              <div className="flex flex-wrap gap-2">
                {step === "clarify" && (
                  <button type="button" className="btn btn-soft" onClick={clarifyAndSend} disabled={busy === "clarify"}>
                    {t("demo.btnClarify")} <ArrowRightIcon className="w-4 h-4" />
                  </button>
                )}
                {step === "quiz" && (
                  <button type="button" className="btn cursor-pointer bg-[#f6b45c] text-[#1b1a17] hover:bg-[#f0a43c]" onClick={submitWrong} disabled={busy === "wrong"}>
                    {t("demo.btnWrong")}
                  </button>
                )}
                {step === "wrong" && (
                  <button type="button" className="btn btn-soft" onClick={submitCorrect} disabled={busy === "correct"}>
                    {t("demo.btnCorrect")}
                  </button>
                )}
                {step === "passed" && (
                  <button type="button" className="btn btn-soft" onClick={askFromWorker} disabled={busy === "ask"}>
                    {t("demo.btnAsk")}
                  </button>
                )}
                {step === "question" && (
                  <button type="button" className="btn btn-soft" onClick={answerFromManager} disabled={busy === "answer"}>
                    {t("demo.btnAnswer")}
                  </button>
                )}
                {step === "answered" && (
                  <button type="button" className="btn btn-soft" onClick={() => setStep("done")}>
                    {t("demo.btnFinish")}
                  </button>
                )}
                {step === "done" && (
                  <>
                    <Link href={`/manager?task=${task?.id ?? ""}`} className="btn btn-ghost">
                      {t("demo.btnManager")}
                    </Link>
                    <Link href={`/worker?task=${task?.id ?? ""}&lang=vi`} className="btn btn-ghost">
                      {t("demo.btnWorker")}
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
              <h2 className="text-lg font-extrabold tracking-tight">{t("demo.scenariosTitle")}</h2>
              <p className="text-xs text-muted">{t("demo.scenariosSub")}</p>
            </div>
          </div>
          <div className="mt-3 grid md:grid-cols-3 gap-4">
            {DEMO_SCENARIOS.map((sc) => {
              const taskItem = data?.state.tasks.find((x) => x.scenario_key === sc.key);
              if (!taskItem) return null;
              return (
                <div key={sc.key} className="card p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="section-eyebrow">{en ? sc.en.badge : sc.badge}</span>
                    <span className={`chip ${statusChipClass(taskItem.status)}`}>{t(STATUS_KEY[taskItem.status])}</span>
                  </div>
                  <div className="font-extrabold leading-snug">{en ? sc.en.title : sc.title}</div>
                  <p className="text-[0.82rem] text-muted">{en ? sc.en.subtitle : sc.subtitle}</p>
                  <div className="rounded-xl bg-[#faf8f2] border border-line p-2.5 text-[0.82rem] space-y-1">
                    {!en && <div className="text-[0.74rem] text-muted">EN: {sc.en.source_summary}</div>}
                    {taskItem.gate.can_send ? (
                      <div className="text-brand-dark font-extrabold">{t("demo.readyAll")}</div>
                    ) : (
                      taskItem.gate.reasons.slice(0, 3).map((r, i) => (
                        <div key={i} className={r.code === "safety_conflict" ? "text-danger font-bold" : "text-warn font-semibold"}>
                          {r.code === "safety_conflict" ? "🚫 " : "❓ "}
                          {tr(r.text)}
                        </div>
                      ))
                    )}
                  </div>
                  <div className="mt-auto flex gap-2 pt-1">
                    <Link href={`/manager?task=${taskItem.id}`} className="btn btn-ghost text-sm flex-1">
                      {t("demo.openManager")}
                    </Link>
                    <Link href={`/worker?task=${taskItem.id}`} className="btn btn-soft text-sm">
                      {t("demo.worker")}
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
              <div className="section-eyebrow">{t("demo.guardEyebrow")}</div>
              <h2 className="text-xl font-extrabold tracking-tight mt-1">{t("demo.guardTitle")}</h2>
              <p className="text-sm text-muted mt-1 max-w-[70ch]">
                {en ? HALLUCINATION_DEMO.en.explanation : HALLUCINATION_DEMO.explanation}
              </p>
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn btn-danger" onClick={() => runGuard(false)} disabled={guardBusy}>
                {t("demo.guardCheckBad")}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => runGuard(true)} disabled={guardBusy}>
                {t("demo.guardCheckGood")}
              </button>
            </div>
          </div>
          <div className="mt-4 grid md:grid-cols-2 gap-4">
            <div className="min-w-0">
              <div className="text-xs font-bold text-muted mb-1.5">{t("demo.guardSourceLabel")}</div>
              <blockquote className="rounded-xl bg-[#faf8f2] border border-line p-3 text-[0.95rem]" data-testid="guard-source">
                {(() => {
                  const hits = (guardResult?.diff ?? [])
                    .filter((f) => f.grounded && f.value && f.kind !== "title")
                    .map((f) => f.value)
                    .filter((v) => v && guardSource.includes(v));
                  if (!hits.length) return <>“{guardSource}”</>;
                  const esc = hits.map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
                  const parts = guardSource.split(new RegExp(`(${esc})`, "g"));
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
              {!en && (
                <div className="mt-1.5 text-[0.78rem] text-muted">
                  <b className="text-ink">EN:</b> {HALLUCINATION_DEMO.en.source_summary}
                </div>
              )}
              <div className="text-xs font-bold text-muted mt-3 mb-1.5">{t("demo.guardDraftLabel")}</div>
              <pre className="mono text-[0.72rem] leading-relaxed bg-[#1b1a17] text-[#e9e4d8] rounded-xl p-3 overflow-x-auto max-w-full">
{JSON.stringify(guardCandidate, null, 1)}
              </pre>
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-muted mb-1.5">{t("demo.guardResultLabel")}</div>
              {!guardResult ? (
                <div className="rounded-xl border border-dashed border-line p-5 text-sm text-muted">
                  {t("demo.guardEmpty")}
                </div>
              ) : (
                <div
                  className={`rounded-xl border p-4 fade-up ${
                    guardResult.blocked ? "border-[#f3b9b3] bg-danger-soft" : "border-[#a9d6bd] bg-brand-soft"
                  }`}
                >
                  <div className={`font-extrabold flex items-center gap-2 ${guardResult.blocked ? "text-danger" : "text-brand-dark"}`}>
                    {guardResult.blocked ? <LockIcon className="w-5 h-5" /> : <CheckIcon className="w-5 h-5" />}
                    {tr(guardResult.verdict)}
                  </div>
                  {guardResult.violations.length > 0 && (
                    <ul className="mt-2 space-y-1.5">
                      {guardResult.violations.map((v, i) => (
                        <li key={i} className="text-[0.86rem] flex gap-2">
                          <WarningIcon className="w-4 h-4 shrink-0 mt-0.5 text-danger" />
                          <span>
                            <b>{tr(v.message)}</b>
                            <span className="text-muted text-xs">
                              {" "}
                              — {v.field} = “{v.value}”
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {guardResult.diff && guardResult.diff.length > 0 && (
                    <div className="mt-3" data-testid="guard-diff">
                      <div className="text-xs font-bold text-muted mb-1.5">
                        {t("demo.guardDiffLabel", {
                          fields: guardResult.summary?.fields ?? guardResult.diff.length,
                          blocked: guardResult.summary?.blocked_fields ?? guardResult.diff.filter((f) => !f.grounded).length,
                        })}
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
                            <span className="opacity-70 mr-1 not-italic no-underline">
                              {en ? enGuardFieldLabel(f.label) : f.label}
                            </span>
                            {f.value}
                            {!f.grounded && <span className="ml-1 no-underline">✕</span>}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {guardResult.blocked && (
                    <p className="text-xs text-muted mt-2">{t("demo.guardFootnote")}</p>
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
