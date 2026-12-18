"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { CheckIcon, LockIcon, QuestionIcon, WarningIcon } from "@/components/Icons";
import { apiGet, apiSend, fmtDateTime, fmtTime, statusChipClass, type StateResponse } from "@/lib/client";
import { COMPLETED_SAMPLE, DEMO_SCENARIOS, scenarioPresets, scenarioQuickAnswers } from "@/lib/demo-data";

const HAS_HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3\ua960-\ua97f\ud7b0-\ud7ff\uffa0-\uffdc]/;
import {
  STATUS_KEY,
  enAction,
  enDeadlineRaw,
  enDuration,
  enItemName,
  enLocation,
  enNote,
  enSafetyGloss,
  enStepGloss,
  enUnit,
  rich,
  scenarioTitleEn,
  translateServerKo,
  useUi,
  type StrKey,
} from "@/lib/ui-i18n";
import type { Ambiguity, Quantity, SafetyKind, PublicTaskRecord as TaskRecord } from "@/lib/schema";

interface WorkerRow {
  worker_id: string;
  name: string;
  lang: string;
  passed: boolean;
  attempts: number;
  lastWrong: number | null;
  auto: boolean;
  checked: number;
}

/** Per-worker progress: understanding is confirmed per worker; checklist ticks record who checked. */
function workerRows(task: TaskRecord): WorkerRow[] {
  const map = new Map<string, WorkerRow>();
  for (const c of task.confirmations) {
    const id = c.worker_id || `legacy-${c.lang}`;
    const row = map.get(id) ?? { worker_id: id, name: c.member_name, lang: c.lang, passed: false, attempts: 0, lastWrong: null, auto: false, checked: 0 };
    row.name = c.member_name;
    row.lang = c.lang;
    row.attempts += 1;
    row.lastWrong = c.wrong_count;
    row.auto = c.auto;
    if (c.passed) row.passed = true;
    map.set(id, row);
  }
  for (const q of task.questions) {
    const id = q.worker_id || `legacy-${q.lang}`;
    if (!map.has(id)) {
      map.set(id, { worker_id: id, name: q.member_name, lang: q.lang, passed: false, attempts: 0, lastWrong: null, auto: false, checked: 0 });
    }
  }
  const items = task.structured.tasks;
  for (const row of map.values()) {
    row.checked = items.filter((it) => task.checks[it.id]?.worker_id === row.worker_id).length;
  }
  return [...map.values()];
}

const SAFETY_KEY: Record<SafetyKind, StrKey> = {
  allergy: "safety.allergy",
  fire: "safety.fire",
  knife: "safety.knife",
  hot: "safety.hot",
  hygiene: "safety.hygiene",
  other: "safety.other",
};

const AMB_KEY: Record<Ambiguity["kind"], StrKey> = {
  unit: "amb.unit",
  time: "amb.time",
  vague: "amb.vague",
  quantity: "amb.quantity",
  safety: "amb.safety",
};

function gateTone(task: TaskRecord): "blocked" | "warn" | "ok" {
  if (task.gate.can_send) return "ok";
  if (task.status === "blocked") return "blocked";
  return "warn";
}

export default function ManagerPage() {
  const { t } = useUi();
  return (
    <Suspense fallback={<AppShell active="manager"><div className="mx-auto max-w-[1240px] px-4 py-10 text-muted">{t("manager.loading")}</div></AppShell>}>
      <ManagerInner />
    </Suspense>
  );
}

function ManagerInner() {
  const { lang, t, tr } = useUi();
  const en = lang === "en";
  const params = useSearchParams();
  const paramTask = params.get("task");
  const [data, setData] = useState<StateResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(paramTask);
  const [text, setText] = useState("");
  const [scenarioKey, setScenarioKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async (selectId?: string | null) => {
    const res = await apiGet<StateResponse>("/api/state");
    if (res.ok && res.state) {
      setData(res);
      if (selectId) setSelectedId(selectId);
    } else {
      setError(res.error ? translateServerKo(res.error) : t("manager.errLoad"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load(paramTask);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const task = useMemo(() => {
    if (!data) return null;
    return data.state.tasks.find((t) => t.id === selectedId) ?? data.state.tasks[0] ?? null;
  }, [data, selectedId]);

  const scenario = useMemo(
    () => DEMO_SCENARIOS.find((s) => s.key === task?.scenario_key) ?? null,
    [task],
  );

  const replaceTask = (t: TaskRecord) => {
    setData((prev) =>
      prev
        ? { ...prev, state: { ...prev.state, tasks: prev.state.tasks.map((x) => (x.id === t.id ? t : x)) } }
        : prev,
    );
  };

  async function createTask() {
    const src = text.trim();
    if (!src) {
      setError(t("manager.errEmpty"));
      return;
    }
    setBusy("create");
    setError(null);
    const sc = DEMO_SCENARIOS.find((s) => s.key === scenarioKey && (s.source === src || s.en.source_en === src));
    const res = await apiSend<{ task: TaskRecord }>("/api/tasks", "POST", {
      source_text: src,
      scenario_key: sc?.key ?? null,
    });
    setBusy(null);
    if (res.ok && res.task) {
      setSelectedId(res.task.id);
      setText("");
      setScenarioKey(null);
      await load(res.task.id);
    } else {
      setError(res.error ? tr(res.error) : t("manager.errCreate"));
    }
  }

  async function clarify(ambId: string, answer: string) {
    if (!task) return;
    if (!answer.trim()) {
      setError(t("manager.errEmptyAnswer"));
      return;
    }
    setBusy(`clarify:${ambId}`);
    setError(null);
    const res = await apiSend<{ task: TaskRecord }>(`/api/tasks/${task.id}/clarify`, "POST", {
      ambiguity_id: ambId,
      answer,
    });
    setBusy(null);
    if (res.ok && res.task) {
      replaceTask(res.task);
      setAnswers((prev) => ({ ...prev, [ambId]: "" }));
      await load(task.id);
    } else {
      setError(res.error ? tr(res.error) : t("manager.errClarify"));
    }
  }

  async function ackSafety() {
    if (!task) return;
    setBusy("ack");
    setError(null);
    const res = await apiSend<{ task: TaskRecord }>(`/api/tasks/${task.id}/ack`, "POST");
    setBusy(null);
    if (res.ok && res.task) {
      replaceTask(res.task);
      await load(task.id);
    } else setError(res.error ? tr(res.error) : t("manager.errAck"));
  }

  async function sendTask() {
    if (!task) return;
    setBusy("send");
    setError(null);
    const res = await apiSend<{ task: TaskRecord }>(`/api/tasks/${task.id}/send`, "POST");
    setBusy(null);
    if (res.ok && res.task) {
      replaceTask(res.task);
      await load(task.id);
    } else {
      const reasons = (res.reasons ?? []).map((r) => tr(r.text)).join(" ");
      setError(`${res.error ? tr(res.error) : t("manager.errSendBlocked")}${reasons ? ` — ${reasons}` : ""}`);
    }
  }

  async function submitAnswer(qid: string) {
    if (!task) return;
    const a = (answerDrafts[qid] ?? "").trim();
    if (!a) {
      setError(t("manager.errEmptyAnswer"));
      return;
    }
    setBusy(`answer:${qid}`);
    setError(null);
    const res = await apiSend<{ task: TaskRecord }>(`/api/tasks/${task.id}/questions`, "PATCH", {
      question_id: qid,
      answer_ko: a,
    });
    setBusy(null);
    if (res.ok && res.task) {
      replaceTask(res.task);
      setAnswerDrafts((prev) => ({ ...prev, [qid]: "" }));
      await load(task.id);
    } else setError(res.error ? tr(res.error) : t("manager.errSendAnswer"));
  }

  async function resetDemo() {
    setBusy("reset");
    setError(null);
    const res = await apiSend<{ state?: unknown }>("/api/demo/reset", "POST");
    setBusy(null);
    if (res.ok) {
      setSelectedId(null);
      await load(null);
    }
  }

  function pickScenario(sc: (typeof DEMO_SCENARIOS)[number]) {
    setText(en ? sc.en.source_en : sc.source);
    setScenarioKey(sc.key);
    setError(null);
  }

  const quickAnswers = scenario
    ? scenarioQuickAnswers(scenario, en ? "en" : "ko")
    : en
      ? ["Yes, please do that", "Finish before 18:00"]
      : ["네, 그렇게 해 주세요", "18시 전까지 끝내 주세요"];

  return (
    <AppShell active="manager">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6 py-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="section-eyebrow">{t("manager.eyebrow")}</div>
            <h1 className="text-[1.7rem] font-extrabold tracking-tight">{t("manager.h1")}</h1>
            <p className="text-sm text-muted">{rich(t("manager.sub"))}</p>
          </div>
          <button type="button" className="btn btn-ghost text-sm" onClick={resetDemo} disabled={busy === "reset"}>
            {t("manager.reset")}
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-[#f3b9b3] bg-danger-soft text-danger px-4 py-3 text-sm font-semibold" role="alert">
            {error}
          </div>
        )}

        <div className="mt-5 grid lg:grid-cols-[370px_minmax(0,1fr)] gap-5 items-start">
          {/* Left column */}
          <div className="space-y-4 lg:sticky lg:top-[76px]">
            <section className="card p-4">
              <h2 className="font-extrabold">{t("manager.newTitle")}</h2>
              <p className="text-xs text-muted mt-0.5">{t("manager.newSub")}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {DEMO_SCENARIOS.map((sc) => (
                  <button
                    key={sc.key}
                    type="button"
                    onClick={() => pickScenario(sc)}
                    className={`chip border cursor-pointer ${
                      scenarioKey === sc.key ? "bg-[#1b1a17] text-white border-[#1b1a17]" : "bg-white border-line text-ink"
                    }`}
                  >
                    {en ? sc.en.badge : sc.badge} · {(en ? sc.en.title : sc.title).split(" ").slice(0, 3).join(" ")}
                  </button>
                ))}
              </div>
              <textarea
                className="input mt-3 resize-y text-[0.95rem] leading-relaxed"
                rows={5}
                placeholder={t("manager.placeholder")}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button type="button" className="btn btn-primary w-full mt-3" onClick={createTask} disabled={busy === "create"}>
                {busy === "create" ? t("manager.btnCreating") : t("manager.btnCreate")}
              </button>
            </section>

            <section className="card p-4">
              <h2 className="font-extrabold">{t("manager.today")}</h2>
              <div className="mt-2 space-y-2">
                {(data?.state.tasks ?? []).map((tItem) => {
                  const sc = DEMO_SCENARIOS.find((x) => x.key === tItem.scenario_key);
                  const isCompleted = tItem.scenario_key === COMPLETED_SAMPLE.key;
                  const label = tItem.scenario_key
                    ? en
                      ? sc?.en.badge ?? (isCompleted ? t("manager.completedSample") : tItem.scenario_key)
                      : isCompleted
                        ? t("manager.completedSample")
                        : tItem.scenario_key
                    : t("manager.customInput");
                  const title = en
                    ? scenarioTitleEn(tItem.scenario_key, tItem.scenario_title) || tItem.source_text
                    : tItem.scenario_title ?? tItem.source_text;
                  return (
                    <button
                      key={tItem.id}
                      type="button"
                      onClick={() => setSelectedId(tItem.id)}
                      className={`w-full text-left rounded-xl border p-3 transition-colors ${
                        task?.id === tItem.id ? "border-[#1b6b45] bg-brand-soft" : "border-line bg-white hover:bg-[#faf8f2]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[0.72rem] font-bold text-muted">{label}</span>
                        <span className={`chip ${statusChipClass(tItem.status)}`}>{t(STATUS_KEY[tItem.status])}</span>
                      </div>
                      <div className="mt-1 font-bold text-[0.9rem] leading-snug line-clamp-2">{title}</div>
                      <div className="text-[0.72rem] text-muted mt-1">{fmtDateTime(tItem.updated_at)}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="card p-4">
              <h2 className="font-extrabold text-sm">{t("manager.unitDict")}</h2>
              {data?.state.unit_dict.length ? (
                <ul className="mt-2 space-y-1.5 text-[0.85rem]">
                  {data.state.unit_dict.map((u) => (
                    <li key={u.id} className="flex items-center justify-between gap-2 bg-[#faf8f2] border border-line rounded-lg px-2.5 py-1.5">
                      <span>{tr(u.label)}</span>
                      <span className="text-[0.7rem] text-muted">{t("manager.autoConvert")}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted mt-1">{t("manager.unitDictEmpty")}</p>
              )}
            </section>
          </div>

          {/* Right column */}
          <div className="min-w-0">
            {!task ? (
              <div className="card p-8 text-center text-muted">{t("manager.pickHint")}</div>
            ) : (
              <TaskDetail
                task={task}
                modes={data?.modes}
                quickAnswers={quickAnswers}
                answers={answers}
                setAnswers={setAnswers}
                answerDrafts={answerDrafts}
                setAnswerDrafts={setAnswerDrafts}
                busy={busy}
                clarify={clarify}
                ackSafety={ackSafety}
                sendTask={sendTask}
                submitAnswer={submitAnswer}
              />
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function qtyEnglish(q: Quantity | null, notInSource: string): string {
  if (!q) return notInSource;
  if (q.value === null || !q.unit) return translateServerKo(q.raw);
  let s = `${q.value} ${enUnit(q.unit, q.value !== 1)}`;
  if (q.normalized && q.normalized.note) {
    const note = translateServerKo(q.normalized.note);
    s += ` → ${q.normalized.value} ${enUnit(q.normalized.unit, q.normalized.value !== 1)} · ${note}`;
  }
  return s;
}

function TaskDetail(props: {
  task: TaskRecord;
  modes?: StateResponse["modes"];
  quickAnswers: string[];
  answers: Record<string, string>;
  setAnswers: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  answerDrafts: Record<string, string>;
  setAnswerDrafts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  busy: string | null;
  clarify: (ambId: string, answer: string) => void;
  ackSafety: () => void;
  sendTask: () => void;
  submitAnswer: (qid: string) => void;
}) {
  const { lang, t, tr } = useUi();
  const en = lang === "en";
  const { task } = props;
  const s = task.structured;
  const tone = gateTone(task);
  const unresolved = s.ambiguities.filter((a) => !a.resolved);
  const scenario = DEMO_SCENARIOS.find((x) => x.key === task.scenario_key);
  const doneCount = s.tasks.filter((tItem) => Boolean(task.checks[tItem.id])).length;
  const workers = workerRows(task);
  const sent = ["sent", "understood", "completed"].includes(task.status);

  const scenarioLabel = task.scenario_key
    ? en
      ? scenario?.en.badge ?? "Demo scenario"
      : t("manager.eyebrowDemo")
    : t("manager.plainEyebrow");
  const scenarioTitle = en
    ? scenario?.en.title ?? task.scenario_title ?? ""
    : task.scenario_title ?? "";

  const sourceQuote =
    en || !scenario || task.source_text !== scenario.en.source_en ? task.source_text : scenario.source;
  const scenarioPresetsList = scenario ? scenarioPresets(scenario, en ? "en" : "ko") : [];

  return (
    <div className="space-y-4">
      {/* Header */}
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="section-eyebrow">{scenarioLabel}</span>
          <span className={`chip ${statusChipClass(task.status)}`}>{t(STATUS_KEY[task.status])}</span>
          <span className="chip bg-white border border-line text-muted">
            {s.parser === "bedrock"
              ? t("manager.parserBedrock")
              : s.parser === "bedrock+guard-fallback"
                ? t("manager.parserFallback")
                : t("manager.parserRules")}
          </span>
          <span className="ml-auto text-xs text-muted">{fmtDateTime(task.created_at)}</span>
        </div>
        {scenarioTitle && <h2 className="mt-2 text-[1.25rem] font-extrabold tracking-tight">{scenarioTitle}</h2>}
        {en && scenario && (
          <p className="mt-1 text-[0.82rem] text-muted leading-snug">{scenario.en.subtitle}</p>
        )}
        <blockquote className="mt-3 rounded-xl bg-[#faf8f2] border border-line p-3.5 text-[0.95rem] leading-relaxed">
          “{sourceQuote}”
        </blockquote>
        {!en && scenario && (
          <div className="mt-2 text-[0.82rem] text-muted leading-snug">
            <b className="text-ink">EN:</b> {scenario.en.source_summary}
          </div>
        )}

        {/* Gate banner */}
        {tone === "ok" && (
          <div className="mt-4 rounded-xl bg-brand-soft border border-[#a9d6bd] text-brand-dark px-4 py-3">
            <div className="flex items-center gap-2 font-extrabold">
              <CheckIcon className="w-5 h-5" /> {t("manager.gateOkTitle")}
            </div>
            <p className="text-xs mt-0.5 opacity-80">{t("manager.gateOkSub")}</p>
          </div>
        )}
        {tone === "blocked" && (
          <div className="mt-4 rounded-xl bg-danger-soft border border-[#f3b9b3] text-danger px-4 py-3">
            <div className="flex items-center gap-2 font-extrabold">
              <LockIcon className="w-5 h-5" /> {t("manager.gateBlockedTitle")}
            </div>
            <ul className="mt-1.5 list-disc pl-5 text-[0.88rem] space-y-0.5">
              {task.gate.reasons.map((r, i) => (
                <li key={i}>{tr(r.text)}</li>
              ))}
            </ul>
          </div>
        )}
        {tone === "warn" && (
          <div className="mt-4 rounded-xl bg-warn-soft border border-[#f0d5a6] text-warn px-4 py-3">
            <div className="flex items-center gap-2 font-extrabold">
              <LockIcon className="w-5 h-5" /> {t("manager.gateWarnTitle")}
            </div>
            <ul className="mt-1.5 list-disc pl-5 text-[0.88rem] space-y-0.5">
              {task.gate.reasons.map((r, i) => (
                <li key={i}>{tr(r.text)}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Ambiguities */}
      {s.ambiguities.length > 0 && (
        <section className="card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-extrabold text-[1.05rem]">
              {t("manager.ambTitle")}{" "}
              <span className="text-muted text-sm font-bold">
                ({t("manager.ambCount", { pending: unresolved.length, total: s.ambiguities.length })})
              </span>
            </h3>
            {unresolved.length === 0 && (
              <span className="chip bg-brand-soft text-brand-dark border border-[#a9d6bd]">
                <CheckIcon className="w-3.5 h-3.5" /> {t("manager.allConfirmed")}
              </span>
            )}
          </div>
          <div className="mt-3 space-y-3">
            {s.ambiguities.map((a) => {
              const preset = scenarioPresetsList.find(
                (p) => a.term.includes(p.match) || p.match.includes(a.term) || a.question_ko.includes(p.match),
              );
              return (
                <div
                  key={a.id}
                  className={`rounded-xl border p-3.5 ${a.resolved ? "border-[#a9d6bd] bg-[#f4faf6]" : "border-[#f0d5a6] bg-warn-soft/60"}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="chip bg-white border border-line text-warn">{t(AMB_KEY[a.kind])}</span>
                    <span className="font-bold text-[0.95rem]">{tr(a.question_ko)}</span>
                  </div>
                  {!en && <div className="mt-1 text-[0.72rem] text-muted">KO: {a.question_ko}</div>}
                  {a.resolved ? (
                    <div className="mt-2 text-[0.9rem] text-brand-dark font-bold">
                      {t("manager.confirmed", { resolution: tr(a.resolution_ko ?? "") })}
                      <span className="ml-2 font-normal text-xs text-muted">
                        {t("manager.answerLabel", { answer: a.answer ?? "" })}
                      </span>
                    </div>
                  ) : (
                    <div className="mt-2.5">
                      {a.suggestions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {a.suggestions.map((sg) => (
                            <button
                              key={sg}
                              type="button"
                              className="btn btn-ghost text-sm min-h-[42px] py-1.5"
                              disabled={props.busy === `clarify:${a.id}`}
                              onClick={() => props.clarify(a.id, sg)}
                            >
                              {preset?.answer === sg
                                ? t("manager.recommended", { value: tr(sg) })
                                : tr(sg)}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="mt-2 flex gap-2">
                        <input
                          className="input"
                          placeholder={
                            a.kind === "unit"
                              ? t("manager.placeholderUnit", {
                                  unit: en ? enUnit(a.base_unit ?? "kg", true) : a.base_unit ?? "kg",
                                })
                              : t("manager.placeholderManual")
                          }
                          value={props.answers[a.id] ?? ""}
                          onChange={(e) => props.setAnswers((p) => ({ ...p, [a.id]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") props.clarify(a.id, props.answers[a.id] ?? "");
                          }}
                          aria-label={t("manager.ariaAnswer", { term: a.term })}
                        />
                        <button
                          type="button"
                          className="btn btn-dark shrink-0"
                          disabled={props.busy === `clarify:${a.id}`}
                          onClick={() => props.clarify(a.id, props.answers[a.id] ?? "")}
                        >
                          {t("manager.btnSaveAnswer")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Safety */}
      {(s.safety.length > 0 || s.safety_conflicts.length > 0) && (
        <section className="card p-5 sm:p-6">
          <h3 className="font-extrabold text-[1.05rem]">{t("manager.safetyTitle")}</h3>
          {s.safety_conflicts.length > 0 && (
            <div className="mt-3 rounded-xl border border-[#f3b9b3] bg-danger-soft text-danger p-3.5">
              <div className="flex items-center gap-2 font-extrabold">
                <WarningIcon className="w-5 h-5" /> {t("manager.safetyFailTitle")}
              </div>
              {s.safety_conflicts.map((c, i) => (
                <p key={i} className="mt-1 text-[0.9rem]">
                  {tr(c.message)}
                </p>
              ))}
              <p className="mt-1 text-xs opacity-80">{t("manager.safetyFailNote")}</p>
            </div>
          )}
          <ul className="mt-3 space-y-2">
            {s.safety.map((item) => (
              <li key={item.id} className="rounded-xl border border-[#f3b9b3] bg-[#fff7f6] p-3.5 flex gap-3">
                <span className="mt-0.5 w-9 h-9 rounded-full bg-danger text-white grid place-items-center shrink-0">
                  <WarningIcon className="w-5 h-5" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="chip bg-danger text-white">{t(SAFETY_KEY[item.kind])}</span>
                    <span className="font-extrabold text-[0.95rem]">{tr(item.text_ko)}</span>
                  </div>
                  {!en && <div className="text-[0.72rem] text-muted mt-0.5">KO: {item.text_ko}</div>}
                  <div className="text-[0.82rem] text-muted mt-1">{t("manager.source", { text: item.detail_ko })}</div>
                  <div className="text-[0.78rem] text-danger mt-0.5 font-bold">{t("manager.readbackRequired")}</div>
                </div>
              </li>
            ))}
          </ul>
          {s.safety.length > 0 && s.safety_conflicts.length === 0 && (
            <label className="mt-3 flex items-start gap-3 rounded-xl border border-line bg-[#faf8f2] p-3.5 cursor-pointer">
              <input
                type="checkbox"
                className="mt-1 w-5 h-5 accent-[#1b6b45]"
                checked={task.ack.safety_reviewed}
                disabled={task.ack.safety_reviewed || unresolved.length > 0 || props.busy === "ack"}
                onChange={() => props.ackSafety()}
              />
              <span className="text-[0.9rem]">{rich(t("manager.ackCheckbox"))}</span>
            </label>
          )}
        </section>
      )}

      {/* Tasks */}
      <section className="card p-5 sm:p-6">
        <h3 className="font-extrabold text-[1.05rem]">{t("manager.tasksTitle", { n: s.tasks.length })}</h3>
        {s.tasks.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{t("manager.noTasks")}</p>
        ) : (
          <ol className="mt-3 space-y-3">
            {s.tasks.map((tItem, i) => {
              const titleEn = `${enAction(tItem.action_code, tItem.action_ko)} ${enItemName(tItem.item ?? "")}`.trim();
              const titleShown = en ? (HAS_HANGUL.test(tItem.title_ko) ? titleEn || tItem.title_ko : tItem.title_ko) : tItem.title_ko;
              return (
                <li key={tItem.id} className="rounded-xl border border-line bg-white p-4">
                  <div className="flex items-start gap-3">
                    <span className="shrink-0 w-7 h-7 rounded-full bg-[#1b1a17] text-white text-sm font-extrabold grid place-items-center">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-[1.02rem] leading-snug">
                        {titleShown}
                      </div>
                      {!en && <div className="text-[0.74rem] text-muted">KO: {tItem.title_ko}</div>}
                      <div className="mt-2 grid sm:grid-cols-2 gap-x-5 gap-y-1.5 text-[0.86rem]">
                        <Fact
                          label={t("manager.factItem")}
                          value={en ? enItemName(tItem.item ?? "") || "—" : tItem.item ?? "—"}
                        />
                        <Fact
                          label={t("manager.factQty")}
                          value={
                            en
                              ? qtyEnglish(tItem.quantity, t("manager.notInSource")) +
                                (tItem.quantity?.clarified ? ` · ${t("manager.clarifiedQty")}` : "")
                              : tItem.quantity
                                ? `${tItem.quantity.raw} (${tItem.quantity.value ?? "?"}${tItem.quantity.unit ?? ""})${
                                    tItem.quantity.normalized && tItem.quantity.normalized.note
                                      ? ` → ${tItem.quantity.normalized.value}${tItem.quantity.normalized.unit} · ${tItem.quantity.normalized.note}`
                                      : ""
                                  }${tItem.quantity.clarified ? " · 점주 확인 수량" : ""}`
                                : "원문에 없음"
                          }
                        />
                        <Fact
                          label={t("manager.factDeadline")}
                          value={
                            tItem.deadline
                              ? en
                                ? `${enDeadlineRaw(tItem.deadline.raw)}${
                                    tItem.deadline.time
                                      ? ` → ${tItem.deadline.time}`
                                      : tItem.deadline.needs_am_pm
                                        ? ` ${t("manager.needAmPm")}`
                                        : ""
                                  }`
                                : `${tItem.deadline.raw}${tItem.deadline.time ? ` → ${tItem.deadline.time}` : tItem.deadline.needs_am_pm ? " → 오전/오후 확인 필요" : ""}`
                              : "—"
                          }
                        />
                        <Fact
                          label={t("manager.factLocation")}
                          value={tItem.location ? (en ? enLocation(tItem.location) : tItem.location) : "—"}
                        />
                        <Fact
                          label={t("manager.factDuration")}
                          value={tItem.duration_ko ? (en ? enDuration(tItem.duration_ko) : tItem.duration_ko) : "—"}
                        />
                        <Fact
                          label={t("manager.factNote")}
                          value={tItem.note_ko ? (en ? enNote(tItem.note_ko) : tItem.note_ko) : "—"}
                        />
                      </div>
                      <div className="mt-2 text-[0.78rem] text-muted">
                        {t("manager.sourceClause", { text: tItem.source_clause })}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Translations & verification */}
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-extrabold text-[1.05rem]">{t("manager.trTitle")}</h3>
          {task.verification && (
            <div className="flex gap-1.5">
              <span
                className={`chip border ${
                  task.verification.vi.ok
                    ? "bg-brand-soft text-brand-dark border-[#a9d6bd]"
                    : "bg-danger-soft text-danger border-[#f3b9b3]"
                }`}
              >
                {t("manager.viVerify", {
                  status: task.verification.vi.ok ? t("manager.verifyPass") : t("manager.verifyFail"),
                  n: task.verification.vi.checked.length,
                })}
              </span>
              <span
                className={`chip border ${
                  task.verification.zh.ok
                    ? "bg-brand-soft text-brand-dark border-[#a9d6bd]"
                    : "bg-danger-soft text-danger border-[#f3b9b3]"
                }`}
              >
                {t("manager.zhVerify", {
                  status: task.verification.zh.ok ? t("manager.verifyPass") : t("manager.verifyFail"),
                  n: task.verification.zh.checked.length,
                })}
              </span>
            </div>
          )}
        </div>
        {!task.translations ? (
          <p className="mt-2 text-sm text-muted">{t("manager.trEmpty")}</p>
        ) : (
          <div className="mt-3 grid md:grid-cols-2 gap-3">
            {(["vi", "zh"] as const).map((l) => {
              const trItem = task.translations![l];
              const vr = task.verification?.[l];
              return (
                <div key={l} className="rounded-xl border border-line bg-[#faf8f2] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-sm">{l === "vi" ? t("manager.langVi") : t("manager.langZh")}</span>
                    <span className="chip bg-white border border-line text-muted">
                      {l === "vi" ? t("manager.viMode") : t("manager.zhMode")}
                    </span>
                  </div>
                  <div className="mt-2 text-xs text-muted">{trItem.headline}</div>
                  <ol className="mt-1.5 space-y-1.5">
                    {trItem.steps.map((st, i) => (
                      <li key={st.task_id} className="text-[0.86rem] leading-snug">
                        <b>
                          {i + 1}. {st.title}
                        </b>
                        <div className="text-muted text-[0.78rem]">
                          {[st.quantity_text, st.deadline_text, st.duration_text, st.location_text, st.note_text]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                        {en && (
                          <div className="text-[0.75rem] font-semibold text-ink/80">EN: {enStepGloss(task, st.task_id)}</div>
                        )}
                        {!en && <div className="text-[0.72rem] text-muted">KO: {st.source_ko}</div>}
                      </li>
                    ))}
                  </ol>
                  {trItem.safety.map((sf) => (
                    <div key={sf.id} className="mt-1.5 text-[0.8rem] font-bold text-danger">
                      ⚠ {sf.badge}: {sf.text}
                      {en && (
                        <span className="block text-[0.74rem] font-semibold text-ink/80">
                          EN: {enSafetyGloss(task, sf.id)}
                        </span>
                      )}
                    </div>
                  ))}
                  {vr && !vr.ok && (
                    <div className="mt-2 text-[0.78rem] text-danger font-bold">
                      {t("manager.verifyFailed", { issues: vr.issues.map(translateServerKo).join(", ") })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Send / progress */}
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-extrabold text-[1.05rem]">{t("manager.sendTitle")}</h3>
            <p className="text-sm text-muted mt-0.5">{t(`manager.hint.${task.status}` as StrKey)}</p>
          </div>
          {!sent ? (
            <button
              type="button"
              className="btn btn-primary text-base px-6"
              disabled={!task.gate.can_send || props.busy === "send"}
              onClick={() => props.sendTask()}
            >
              {props.busy === "send" ? t("manager.sending") : t("manager.btnSend")}
            </button>
          ) : (
            <span className={`chip text-base px-4 py-2 ${statusChipClass(task.status)}`}>
              {t(STATUS_KEY[task.status])}
            </span>
          )}
        </div>

        {sent && (
          <div className="mt-4 grid sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-line bg-[#faf8f2] p-3.5" data-testid="worker-progress">
              <div className="text-xs font-bold text-muted">{t("manager.sentAt")}</div>
              <div className="font-extrabold">{fmtTime(task.sent_at)}</div>
              <div className="text-xs font-bold text-muted mt-3">{t("manager.checklistProgress")}</div>
              <div className="font-extrabold">
                {t("manager.itemsChecked", { done: doneCount, total: s.tasks.length })}
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-[#e7e2d6] overflow-hidden">
                <div
                  className="h-full bg-brand transition-all"
                  style={{ width: `${s.tasks.length ? (doneCount / s.tasks.length) * 100 : 0}%` }}
                />
              </div>
              <div className="text-xs font-bold text-muted mt-3">{t("manager.perWorker")}</div>
              <div className="mt-1.5 space-y-1.5">
                {workers.length === 0 && <div className="text-sm text-muted">{t("manager.noAttempts")}</div>}
                {workers.map((w) => (
                  <div key={w.worker_id} className="rounded-lg border border-line bg-white px-2.5 py-2 text-[0.82rem]" data-testid={`worker-row-${w.worker_id}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <b>{w.name}</b>
                      <span className="chip bg-[#eef0f4] text-[#3d4a5c] border border-[#cfd6e0] text-[0.68rem]">{w.lang.toUpperCase()}</span>
                      {w.passed ? (
                        <span className="font-extrabold text-brand">
                          {t("manager.understoodRow", {
                            attempt: w.attempts > 1 ? t("manager.attemptSuffix", { n: w.attempts }) : "",
                            auto: w.auto ? t("manager.demoAutoSuffix") : "",
                          })}
                        </span>
                      ) : (
                        <span className="font-bold text-warn">
                          {t("manager.awaitingReadback", {
                            wrong: w.attempts ? t("manager.wrongSuffix", { n: w.lastWrong ?? 0 }) : "",
                          })}
                        </span>
                      )}
                      <span className="ml-auto font-bold">{t("manager.doneCount", { n: w.checked, total: s.tasks.length })}</span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[0.72rem] text-muted mt-2">{t("manager.readbackRule")}</p>
            </div>
            <div className="rounded-xl border border-line bg-white p-3.5">
              <div className="text-xs font-bold text-muted mb-1.5">{t("manager.readbackHistory")}</div>
              {task.confirmations.length === 0 ? (
                <p className="text-sm text-muted">{t("manager.noAttempts2")}</p>
              ) : (
                <ul className="space-y-1.5">
                  {task.confirmations.map((c) => (
                    <li key={c.id} className="text-[0.85rem] flex items-start gap-2">
                      <span className="mt-0.5">{c.passed ? "✅" : "❌"}</span>
                      <span>
                        {t("manager.attemptFormat", {
                          name: c.member_name,
                          lang: c.lang.toUpperCase(),
                          n: c.attempt,
                          result: c.passed ? t("manager.historyPassed") : t("manager.historyWrong", { k: c.wrong_count }),
                        })}
                        {c.auto && (
                          <span className="chip ml-1 bg-warn-soft text-warn border border-[#f0d5a6] text-[0.65rem]">
                            {t("manager.demoAuto")}
                          </span>
                        )}
                        <span className="text-muted text-xs ml-1">{fmtTime(c.created_at)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {sent && (
          <div className="mt-3 rounded-xl border border-line bg-[#faf8f2] p-3.5" data-testid="worker-qr">
            <div className="text-xs font-bold text-muted mb-2">{t("manager.qrTitle")}</div>
            <div className="flex flex-wrap items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/qr?task=${task.id}&lang=vi`}
                alt={t("manager.qrAlt")}
                width={120}
                height={120}
                className="w-[120px] h-[120px] rounded-lg border border-line bg-white"
              />
              <div className="flex flex-col gap-2">
                <a className="btn btn-dark text-sm" href={`/worker?task=${task.id}&lang=vi`}>
                  {t("manager.openVi")}
                </a>
                <a className="btn btn-ghost text-sm" href={`/worker?task=${task.id}&lang=zh`}>
                  {t("manager.openZh")}
                </a>
              </div>
            </div>
          </div>
        )}

        {/* What AWS did for this request */}
        <div className="mt-3 rounded-xl border border-line bg-white p-3.5 text-[0.8rem]" data-testid="aws-trace">
          <div className="text-xs font-bold text-muted mb-1.5">{t("manager.awsTrace")}</div>
          <div className="flex flex-wrap gap-1.5">
            <span className={`chip border ${s.parser === "bedrock" ? "bg-brand-soft text-brand-dark border-[#a9d6bd]" : "bg-white border-line text-ink"}`}>
              {t("manager.awsStructure", {
                v:
                  s.parser === "bedrock"
                    ? t("manager.awsBedrock")
                    : s.parser === "bedrock+guard-fallback"
                      ? t("manager.awsBedrockBlocked")
                      : t("manager.awsRules"),
              })}
            </span>
            <span className="chip bg-white border border-line text-ink">
              {t("manager.awsTranslate", {
                v: task.translations
                  ? `VI=${task.translations.vi.engine} · ZH=${task.translations.zh.engine}`
                  : t("manager.awsPending"),
              })}
            </span>
            <span className={`chip border ${s.grounding.violations.length ? "bg-danger-soft text-danger border-[#f3b9b3]" : "bg-white border-line text-ink"}`}>
              {t("manager.awsGuard", {
                v: s.grounding.violations.length
                  ? t("manager.awsGuardBlocked", { n: s.grounding.violations.length })
                  : t("manager.awsGuardClean"),
              })}
            </span>
            <span className="chip bg-white border border-line text-ink">
              {t("manager.awsData", {
                v: props.modes?.data === "amplify" ? t("manager.awsDataAmplify") : t("manager.awsDataFile"),
              })}
            </span>
          </div>
        </div>
      </section>

      {/* Questions from workers */}
      {sent && (
        <section className="card p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <QuestionIcon className="w-5 h-5 text-brand" />
            <h3 className="font-extrabold text-[1.05rem]">{t("manager.questionsTitle")}</h3>
            <span className="chip bg-white border border-line text-muted">{task.questions.length}</span>
          </div>
          {task.questions.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{t("manager.questionsEmpty")}</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {task.questions.map((q) => (
                <li key={q.id} className="rounded-xl border border-line bg-white p-3.5">
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <span className="chip bg-[#eef0f4] text-[#3d4a5c] border border-[#cfd6e0]">
                      {q.lang === "vi" ? "Tiếng Việt" : "中文"}
                    </span>
                    <span>{q.member_name}</span>
                    <span>{fmtTime(q.created_at)}</span>
                    <span className={`chip ml-auto ${q.status === "answered" ? "bg-brand-soft text-brand-dark" : "bg-warn-soft text-warn"}`}>
                      {q.status === "answered" ? t("manager.answered") : t("manager.pendingAnswer")}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[0.85rem] text-muted">{t("manager.original", { text: q.text_orig })}</div>
                  <div className="mt-1 text-[1.02rem] font-extrabold">→ {q.text_ko}</div>
                  {en && HAS_HANGUL.test(q.text_ko) && <div className="text-[0.78rem] text-muted">EN: {tr(q.text_ko)}</div>}
                  {q.status === "answered" ? (
                    <div className="mt-2 rounded-lg bg-brand-soft border border-[#a9d6bd] p-2.5 text-[0.88rem]">
                      <div className="font-bold text-brand-dark">{t("manager.myAnswer", { a: q.answer_ko ?? "" })}</div>
                      <div className="text-[0.8rem] text-muted mt-0.5">
                        {t("manager.workerShows", { a: q.answer_translated ?? "" })}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2">
                      <div className="flex flex-wrap gap-1.5">
                        {props.quickAnswers.map((qa) => (
                          <button
                            key={qa}
                            type="button"
                            className="btn btn-ghost text-[0.8rem] min-h-[38px] py-1 px-2.5 flex-col gap-0"
                            onClick={() => {
                              props.setAnswerDrafts((p) => ({ ...p, [q.id]: qa }));
                            }}
                          >
                            <span>{qa}</span>
                            {en && HAS_HANGUL.test(qa) && <span className="text-[0.65rem] font-medium opacity-70">{tr(qa)}</span>}
                          </button>
                        ))}
                      </div>
                      <div className="mt-2 flex gap-2">
                        <input
                          className="input"
                          placeholder={t("manager.answerPlaceholder")}
                          value={props.answerDrafts[q.id] ?? ""}
                          onChange={(e) => props.setAnswerDrafts((p) => ({ ...p, [q.id]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") props.submitAnswer(q.id);
                          }}
                          aria-label={t("manager.answerAria")}
                        />
                        <button
                          type="button"
                          className="btn btn-primary shrink-0"
                          disabled={props.busy === `answer:${q.id}`}
                          onClick={() => props.submitAnswer(q.id)}
                        >
                          {t("manager.btnSendAnswer")}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Audit */}
      <details className="card p-4 text-sm">
        <summary className="font-bold cursor-pointer select-none">{t("manager.audit", { n: task.audit.length })}</summary>
        <ul className="mt-2 space-y-1 text-[0.8rem] text-muted mono">
          {[...task.audit].reverse().map((a, i) => (
            <li key={i}>
              {fmtTime(a.at)} · {a.event}
              {a.detail ? ` — ${tr(a.detail)}` : ""}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <span className="shrink-0 w-[5.6rem] text-muted text-[0.78rem] font-bold pt-0.5">{label}</span>
      <span className="font-semibold break-keep">{value}</span>
    </div>
  );
}
