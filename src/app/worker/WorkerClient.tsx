"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { CheckIcon, SpeakerIcon, WarningIcon } from "@/components/Icons";
import { apiGet, apiSend, getWorkerId, statusChipClass, type StateResponse } from "@/lib/client";
import { DEMO_SCENARIOS } from "@/lib/demo-data";
import { DEMO_WORKERS, QUICK_QUESTIONS, UI_TEXT } from "@/lib/lexicon";
import {
  STATUS_KEY,
  enQuickQuestion,
  enSafetyGloss,
  enStepGloss,
  enWorkerLabel,
  scenarioTitleEn,
  translateServerKo,
  useUi,
} from "@/lib/ui-i18n";
import type { PublicReadbackQuestion as ReadbackQuestion, PublicTaskRecord as TaskRecord, WorkerLang } from "@/lib/schema";

interface ReadbackResult {
  passed: boolean;
  wrong_count: number;
  attempt: number;
  worker_id?: string;
  auto?: boolean;
  corrections: { question_id: string; prompt: string; explain: string; explain_ko: string; correct_label: string }[];
}

/** Big per-action icon on the checklist row (low-literacy accessibility). */
const ACTION_ICON: Record<string, string> = {
  slice: "🔪", chop: "🔪", put_in: "🥡", boil: "🍲", stirfry: "🍳", fry: "🍳", blanch: "♨️",
  thaw: "💧", marinate: "🥣", portion: "🥡", take_out: "🧊", wash: "🚿", wipe: "🧽",
  prepare: "🧺", cook: "🍳", cool: "❄️", store: "❄️", mix: "🥄", drain: "🥅",
};
function actionIcon(code: string): string {
  return ACTION_ICON[code] ?? "✅";
}

export default function WorkerPage() {
  const { t } = useUi();
  return (
    <Suspense fallback={<AppShell active="worker"><div className="mx-auto max-w-[760px] px-4 py-10 text-muted">{t("worker.loading")}</div></AppShell>}>
      <WorkerInner />
    </Suspense>
  );
}

function WorkerInner() {
  const { lang: uiLang, t: uiT, tr } = useUi();
  const en = uiLang === "en";
  const params = useSearchParams();
  const paramTask = params.get("task");
  const paramLang = params.get("lang");

  const [data, setData] = useState<StateResponse | null>(null);
  const [lang, setLang] = useState<WorkerLang>(paramLang === "zh" ? "zh" : "vi");
  const [workerId, setWorkerId] = useState<string>("");
  const [selectedId, setSelectedId] = useState<string | null>(paramTask);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [quizResult, setQuizResult] = useState<ReadbackResult | null>(null);
  const [askText, setAskText] = useState("");
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  const load = useCallback(async (selectId?: string | null) => {
    const res = await apiGet<StateResponse>("/api/state");
    if (res.ok && res.state) {
      setData(res);
      if (selectId) setSelectedId(selectId);
    } else {
      setError(res.error ?? "failed to load state");
    }
  }, []);

  useEffect(() => {
    void load(paramTask);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Device-local worker identity per language (demo); sent with readback / check / questions.
  useEffect(() => {
    setWorkerId(getWorkerId(lang));
  }, [lang]);

  const wt = UI_TEXT[lang];

  const dispatched = useMemo(
    () => (data?.state.tasks ?? []).filter((x) => ["sent", "understood", "completed"].includes(x.status)),
    [data],
  );

  const task: TaskRecord | null = useMemo(() => {
    if (!data) return null;
    return dispatched.find((x) => x.id === selectedId) ?? dispatched[0] ?? null;
  }, [data, dispatched, selectedId]);

  // Reset quiz UI when task or language changes
  useEffect(() => {
    setSelections({});
    setQuizResult(null);
    setSpeechNotice(null);
  }, [task?.id, lang]);

  const scenario = useMemo(
    () => DEMO_SCENARIOS.find((s) => s.key === task?.scenario_key) ?? null,
    [task],
  );

  function replaceTask(updated: TaskRecord) {
    setData((prev) =>
      prev
        ? { ...prev, state: { ...prev.state, tasks: prev.state.tasks.map((x) => (x.id === updated.id ? updated : x)) } }
        : prev,
    );
  }

  async function toggleCheck(taskItemId: string, done: boolean) {
    if (!task || busy) return;
    setBusy(`check:${taskItemId}`);
    setError(null);
    const res = await apiSend<{ task: TaskRecord }>(`/api/tasks/${task.id}/check`, "POST", {
      task_item_id: taskItemId,
      done,
      worker_id: workerId,
    });
    setBusy(null);
    if (res.ok && res.task) replaceTask(res.task);
    else setError(res.error ? tr(res.error) : "failed to save");
  }

  async function submitReadback() {
    if (!task || !task.readback) return;
    const qs = task.readback[lang];
    if (!qs.every((q) => selections[q.id])) {
      setError(lang === "vi" ? "Hãy trả lời tất cả các câu hỏi." : "请回答所有问题。");
      return;
    }
    setBusy("readback");
    setError(null);
    const res = await apiSend<{ task: TaskRecord; result: ReadbackResult }>(`/api/tasks/${task.id}/readback`, "POST", {
      lang,
      answers: qs.map((q) => ({ question_id: q.id, option_id: selections[q.id] })),
      member_name: DEMO_WORKERS[lang],
      worker_id: workerId,
    });
    setBusy(null);
    if (res.ok && res.task && res.result) {
      replaceTask(res.task);
      setQuizResult(res.result);
    } else {
      setError(res.error ? tr(res.error) : "failed to submit");
    }
  }

  function retryReadback() {
    setQuizResult(null);
    setSelections({});
    setError(null);
  }

  async function sendQuestion(textToSend?: string) {
    if (!task) return;
    const value = (textToSend ?? askText).trim();
    if (!value) return;
    setBusy("ask");
    setError(null);
    const res = await apiSend<{ task: TaskRecord }>(`/api/tasks/${task.id}/questions`, "POST", {
      lang,
      text_orig: value,
      member_name: DEMO_WORKERS[lang],
      worker_id: workerId,
    });
    setBusy(null);
    if (res.ok && res.task) {
      replaceTask(res.task);
      setAskText("");
    } else setError(res.error ? tr(res.error) : "failed to send question");
  }

  async function listen() {
    if (!task?.translations) return;
    setSpeechNotice(null);
    const trItem = task.translations[lang];
    const script = [
      ...trItem.safety.map((s) => `${s.badge}: ${s.text}`),
      ...trItem.steps.map(
        (st, i) =>
          `${i + 1}. ${[st.title, st.quantity_text, st.deadline_text, st.location_text, st.note_text].filter(Boolean).join(", ")}`,
      ),
    ].join("\n");

    // Amazon Polly has NO Vietnamese voice → only zh tries Polly; vi uses the device voice if present.
    if (lang === "zh") {
      const res = await apiSend<{ audio_base64?: string; content_type?: string }>("/api/speech/polly", "POST", {
        text: script,
        lang: "zh",
      });
      if (res.ok && res.audio_base64) {
        try {
          const audio = new Audio(`data:${res.content_type ?? "audio/mpeg"};base64,${res.audio_base64}`);
          await audio.play();
          setSpeechNotice(en ? uiT("worker.gNoticePolly") : "Amazon Polly (cmn-CN) 재생 중");
          return;
        } catch {
          /* fall through to Web Speech */
        }
      }
    }
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (synth) {
      const voices = synth.getVoices();
      const voice = voices.find((v) => (lang === "zh" ? /zh|cmn|chinese/i.test(`${v.lang} ${v.name}`) : /vi|vietnamese/i.test(`${v.lang} ${v.name}`)));
      if (voice) {
        const u = new SpeechSynthesisUtterance(script);
        u.lang = lang === "zh" ? "zh-CN" : "vi-VN";
        u.voice = voice;
        u.rate = 0.95;
        synth.cancel();
        synth.speak(u);
        setSpeechNotice(
          en
            ? lang === "zh"
              ? uiT("worker.gNoticeWebZh")
              : uiT("worker.gNoticeWebVi")
            : lang === "zh"
              ? "Web Speech (zh-CN) 재생 중"
              : "Web Speech (vi-VN · thiết bị) 재생 중",
        );
        return;
      }
    }
    setSpeechNotice(en ? uiT("worker.gListenFallback") : lang === "zh" ? wt.listenFallback : wt.listenFallbackVi ?? wt.listenFallback);
  }

  return (
    <AppShell active="worker">
      <div className="mx-auto max-w-[820px] px-4 sm:px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="section-eyebrow">{uiT("worker.eyebrow")}</div>
            <h1 className="text-[1.5rem] font-extrabold tracking-tight">KitchenBridge</h1>
          </div>
          <div className="flex items-center gap-1.5 rounded-full bg-white border border-line p-1" role="group" aria-label={uiT("worker.langGroupAria")}>
            <button
              type="button"
              aria-pressed={lang === "vi"}
              className={`min-h-[44px] px-5 rounded-full font-extrabold text-[0.95rem] ${
                lang === "vi" ? "bg-[#1b1a17] text-white" : "text-ink"
              }`}
              onClick={() => setLang("vi")}
            >
              Tiếng Việt
            </button>
            <button
              type="button"
              aria-pressed={lang === "zh"}
              className={`min-h-[44px] px-5 rounded-full font-extrabold text-[0.95rem] ${
                lang === "zh" ? "bg-[#1b1a17] text-white" : "text-ink"
              }`}
              onClick={() => setLang("zh")}
            >
              中文
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-[#f3b9b3] bg-danger-soft text-danger px-4 py-3 text-sm font-semibold" role="alert">
            {error}
          </div>
        )}

        {dispatched.length > 1 && (
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {dispatched.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedId(d.id)}
                className={`shrink-0 chip border cursor-pointer px-3 py-1.5 text-[0.8rem] ${
                  task?.id === d.id ? "bg-[#1b1a17] text-white border-[#1b1a17]" : "bg-white border-line text-ink"
                }`}
              >
                {en
                  ? scenarioTitleEn(d.scenario_key, d.scenario_title) || d.scenario_title || d.source_text.slice(0, 24)
                  : d.scenario_title ?? d.source_text.slice(0, 24)}
              </button>
            ))}
          </div>
        )}

        {!task ? (
          <div className="mt-6 card p-8 text-center">
            <div className="text-2xl mb-2">🍽️</div>
            <div className="font-extrabold text-lg">
              {lang === "vi" ? "Chưa có chỉ dẫn nào được gửi." : "还没有收到指令。"}
            </div>
            <p className="text-sm text-muted mt-1">
              {lang === "vi"
                ? "Bếp trưởng cần gửi chỉ dẫn từ màn hình quản lý trước."
                : "主厨需要先从管理端发送指令。"}
            </p>
            {en && (
              <div className="mt-2 text-xs text-muted">
                <b>EN:</b> {uiT("worker.emptyGloss")} {uiT("worker.emptySubGloss")}
              </div>
            )}
            <div className="mt-4 text-xs text-muted">
              <a href="/manager" className="btn btn-ghost text-sm">
                {uiT("worker.goManager")}
              </a>
            </div>
          </div>
        ) : (
          <WorkerTask
            task={task}
            lang={lang}
            workerId={workerId}
            wt={wt}
            scenarioKey={scenario?.key ?? null}
            busy={busy}
            selections={selections}
            setSelections={setSelections}
            quizResult={quizResult}
            submitReadback={submitReadback}
            retryReadback={retryReadback}
            toggleCheck={toggleCheck}
            listen={listen}
            speechNotice={speechNotice}
            askText={askText}
            setAskText={setAskText}
            sendQuestion={sendQuestion}
          />
        )}
      </div>
    </AppShell>
  );
}

function WorkerTask(props: {
  task: TaskRecord;
  lang: WorkerLang;
  workerId: string;
  wt: Record<string, string>;
  scenarioKey: string | null;
  busy: string | null;
  selections: Record<string, string>;
  setSelections: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  quizResult: ReadbackResult | null;
  submitReadback: () => void;
  retryReadback: () => void;
  toggleCheck: (taskItemId: string, done: boolean) => void;
  listen: () => void;
  speechNotice: string | null;
  askText: string;
  setAskText: React.Dispatch<React.SetStateAction<string>>;
  sendQuestion: (text?: string) => void;
}) {
  const { task, lang, wt } = props;
  const { lang: uiLang, t: uiT, tr } = useUi();
  const en = uiLang === "en";
  const quizResult = props.quizResult;
  const trItem = task.translations?.[lang] ?? null;
  const qs: ReadbackQuestion[] = task.readback?.[lang] ?? [];
  const passedByMe = task.confirmations.some((c) => c.passed && c.worker_id === props.workerId);
  const doneCount = task.structured.tasks.filter((x) => task.checks[x.id]).length;
  const allDone = task.structured.tasks.length > 0 && doneCount === task.structured.tasks.length;
  const scenario = DEMO_SCENARIOS.find((s) => s.key === props.scenarioKey);
  const quickQs = scenario?.quick_questions[lang] ?? QUICK_QUESTIONS[lang];
  const myQuestions = task.questions.filter((q) => q.lang === lang);
  const answeredCount = task.questions.filter((q) => q.status === "answered").length;

  if (!trItem) {
    return (
      <div className="mt-6 card p-6 text-center text-muted">
        {lang === "vi" ? "Nội dung tiếng Việt chưa sẵn sàng." : "中文内容尚未准备好。"}
        {en && (
          <div className="mt-1 text-xs">
            <b>EN:</b> {uiT("worker.noTrGloss")}
          </div>
        )}
      </div>
    );
  }

  const headerTitle = en
    ? scenarioTitleEn(task.scenario_key, task.scenario_title) || trItem.headline
    : task.scenario_title ?? trItem.headline;

  return (
    <div className="mt-4 space-y-4">
      {/* Progress header */}
      <div className="card p-4 flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-xs font-bold text-muted">
            {wt.headline}
            {en && <span className="ml-2 font-normal">· EN: {uiT("worker.gHeadline")}</span>}
          </div>
          <div className="font-extrabold text-[1.05rem] truncate">{headerTitle}</div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-xs text-muted">
            {wt.progress}
            {en && <span className="ml-1 font-normal">· EN: {uiT("worker.gProgress")}</span>}
          </div>
          <div className="font-extrabold text-lg">
            {doneCount}/{task.structured.tasks.length}
          </div>
        </div>
        <span className={`chip ${statusChipClass(task.status)} hidden sm:inline-flex`}>{uiT(STATUS_KEY[task.status])}</span>
      </div>

      {/* Safety banners */}
      {trItem.safety.map((s) => (
        <div key={s.id} className="rounded-2xl border-2 border-[#e59a93] bg-danger-soft p-4 fade-up">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 w-10 h-10 rounded-full bg-danger text-white grid place-items-center shrink-0">
              <WarningIcon className="w-6 h-6" />
            </span>
            <div className="min-w-0">
              <div className="inline-flex chip bg-danger text-white text-[0.78rem] tracking-wide">{s.badge}</div>
              <div className="mt-1.5 text-[1.1rem] font-extrabold text-[#7c1a11] leading-snug">{s.text}</div>
              {en && (
                <div className="mt-1 text-[0.82rem] font-bold text-[#7c1a11]/90">
                  EN: {enSafetyGloss(task, s.id) || translateServerKo(s.source_ko)}
                </div>
              )}
              {!en && (
                <div className="mt-1 text-xs text-muted">
                  {wt.originalKo}: “{s.source_ko}”
                </div>
              )}
            </div>
          </div>
        </div>
      ))}

      {/* Listen: zh = Polly (cmn-CN) → Web Speech → notice; vi = device voice only (Polly has no Vietnamese) */}
      <div className="card p-3.5 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={props.listen} data-testid="listen-btn">
          <SpeakerIcon className="w-5 h-5" /> {lang === "zh" ? wt.listen : wt.listenVi ?? wt.listen}
        </button>
        <span className="text-xs text-muted">
          {lang === "zh" ? trItem.speaker_note : wt.textOnly}
          {en && (
            <span className="block">
              <b>EN:</b> {lang === "zh" ? uiT("worker.gListenZh") : uiT("worker.gTextOnly")}
            </span>
          )}
        </span>
        {props.speechNotice && (
          <div className="w-full text-[0.82rem] font-semibold text-info bg-info-soft border border-[#bad0ee] rounded-lg px-3 py-2" data-testid="speech-notice">
            {props.speechNotice}
          </div>
        )}
      </div>

      {/* Checklist */}
      <section>
        <h2 className="text-sm font-extrabold text-muted mb-2 px-1">
          {wt.checklist}
          {en && <span className="ml-2 font-normal">· EN: {uiT("worker.gChecklist")}</span>}
        </h2>
        {!passedByMe && (
          <div className="mb-2.5 rounded-xl border border-[#f0d5a6] bg-warn-soft text-warn px-3.5 py-2.5 text-[0.86rem] font-bold" data-testid="check-locked">
            🔒 {lang === "vi" ? "Hoàn thành phần xác nhận hiểu (đọc lại) bên dưới trước khi đánh dấu." : "请先完成下方的复述确认，再勾选清单。"}
            {en && <span className="block text-[0.78rem] font-semibold">EN: {uiT("worker.gLocked")}</span>}
          </div>
        )}
        <div className="space-y-2.5">
          {trItem.steps.map((st, i) => {
            const mark = task.checks[st.task_id];
            const done = Boolean(mark);
            const orig = task.structured.tasks.find((x) => x.id === st.task_id);
            const icon = actionIcon(orig?.action_code ?? "");
            return (
              <button
                key={st.task_id}
                type="button"
                className="check-row"
                data-done={done}
                data-testid={`check-row-${st.task_id}`}
                aria-pressed={done}
                disabled={!passedByMe || props.busy === `check:${st.task_id}`}
                onClick={() => props.toggleCheck(st.task_id, !done)}
              >
                <span className="check-box" aria-hidden="true">
                  {done && <CheckIcon className="w-5 h-5" />}
                </span>
                <span aria-hidden="true" className="text-[1.9rem] leading-none shrink-0">{icon}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[1.15rem] font-extrabold leading-snug ${done ? "line-through opacity-60" : ""}`}>
                    {i + 1}. {st.title}
                  </span>
                  <span className="mt-1 flex flex-wrap gap-1.5">
                    {st.quantity_text && (
                      <span className="chip bg-[#eaf1fb] text-[#1d4f91] border border-[#bad0ee] text-[0.82rem]">
                        {st.quantity_text}
                      </span>
                    )}
                    {st.deadline_text && (
                      <span className="chip bg-warn-soft text-warn border border-[#f0d5a6] text-[0.82rem]">{st.deadline_text}</span>
                    )}
                    {st.duration_text && (
                      <span className="chip bg-white text-ink border border-line text-[0.82rem]">{st.duration_text}</span>
                    )}
                    {st.location_text && (
                      <span className="chip bg-brand-soft text-brand-dark border border-[#a9d6bd] text-[0.82rem]">
                        {st.location_text}
                      </span>
                    )}
                  </span>
                  {en && (
                    <span className="mt-1 block text-[0.82rem] font-semibold text-ink/80">
                      EN: {enStepGloss(task, st.task_id)}
                    </span>
                  )}
                  {st.note_text && <span className="mt-1.5 block text-[0.95rem] font-semibold text-ink">→ {st.note_text}</span>}
                  {!en && (
                    <span className="mt-1.5 block text-[0.78rem] text-muted">
                      {wt.originalKo}: {st.source_ko}
                    </span>
                  )}
                </span>
                {done && mark && (
                  <span className="self-center text-[0.72rem] text-muted text-right shrink-0">
                    ✓ {new Date(mark.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false })}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {allDone && (
          <div className="mt-2.5 rounded-xl bg-brand text-white px-4 py-3 font-extrabold text-center fade-up">
            {wt.allDone}
            {en && <div className="text-[0.78rem] font-semibold opacity-90">EN: {uiT("worker.gAllDone")}</div>}
          </div>
        )}
      </section>

      {/* Read-back */}
      <section className="card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-extrabold text-[1.1rem]">
            {wt.readbackTitle}
            {en && <span className="ml-2 text-[0.78rem] font-normal text-muted">EN: {uiT("worker.gReadbackTitle")}</span>}
          </h2>
          {passedByMe && (
            <span className="chip bg-brand text-white text-[0.85rem] px-3 py-1.5">✅ {wt.passed}</span>
          )}
        </div>

        {passedByMe ? (
          <div className="mt-2 text-[0.92rem] text-brand-dark font-semibold">
            <p>
              {lang === "vi"
                ? "Bạn đã trả lời đúng các câu hỏi xác nhận hiểu. Bếp trưởng thấy trạng thái “Đã xác nhận hiểu ✅”."
                : "您已答对所有理解确认问题。主厨端显示“已确认理解 ✅”。"}
            </p>
            {en && <p className="text-[0.8rem] font-normal text-muted mt-0.5">EN: {uiT("worker.gPassedNote")}</p>}
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">
              {wt.readbackHint}
              {en && <span className="block text-[0.78rem]">EN: {uiT("worker.gReadbackHint")}</span>}
            </p>

            {quizResult && !quizResult.passed && (
              <div className="mt-3 rounded-xl border-2 border-[#e59a93] bg-danger-soft p-3.5 fade-up">
                <div className="font-extrabold text-danger text-[1.05rem]">⚠ {wt.wrongTitle}</div>
                {en && <div className="text-[0.78rem] font-bold text-danger">EN: {uiT("worker.gWrongTitle")}</div>}
                <ul className="mt-2 space-y-2">
                  {quizResult.corrections.map((c) => (
                    <li key={c.question_id} className="rounded-lg bg-white border border-[#f3b9b3] p-3">
                      <div className="text-[0.82rem] text-muted">{c.prompt}</div>
                      <div className="mt-0.5 text-[1rem] font-extrabold leading-snug">{c.explain}</div>
                      {en && (
                        <div className="mt-1 text-[0.82rem] font-semibold text-ink/80">
                          EN: {translateServerKo(c.explain_ko)}
                        </div>
                      )}
                      <div className="mt-1 text-[0.82rem] font-bold text-brand-dark">
                        {lang === "vi" ? "Đáp án đúng" : "正确答案"}: {c.correct_label}
                      </div>
                      {en && (
                        <div className="text-[0.76rem] text-muted">
                          {uiT("worker.gCorrectAnswer")}: {enWorkerLabel(c.correct_label)}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                {!en && <div className="mt-2 text-xs text-muted">KO: {quizResult.corrections.map((c) => c.explain_ko).join(" / ")}</div>}
                <button type="button" className="btn btn-dark mt-3 w-full" onClick={props.retryReadback}>
                  ↻ {wt.retry}
                  {en && <span className="text-[0.74rem] font-semibold opacity-80"> · {uiT("worker.gRetry")}</span>}
                </button>
              </div>
            )}

            {(!quizResult || !quizResult.passed) && (
              <div className={quizResult && !quizResult.passed ? "mt-4 opacity-95" : "mt-3"}>
                <ol className="space-y-3.5">
                  {qs.map((q, qi) => (
                    <li key={q.id}>
                      <div className="font-extrabold text-[1.02rem] leading-snug">
                        {qi + 1}. {q.prompt}
                        {q.is_safety && <span className="ml-2 chip bg-danger text-white">⚠</span>}
                      </div>
                      {en && (
                        <div className="text-[0.78rem] text-muted font-semibold">
                          EN: {translateServerKo(q.prompt_ko)}
                        </div>
                      )}
                      {!en && <div className="mt-1 text-[0.72rem] text-muted">KO: {q.prompt_ko}</div>}
                      <div className="mt-2 grid gap-1.5">
                        {q.options.map((o) => {
                          const selected = props.selections[q.id] === o.id;
                          const correction = quizResult?.corrections.find((c) => c.question_id === q.id);
                          const wrongMark =
                            quizResult && !quizResult.passed
                              ? correction
                                ? selected
                                  ? "wrong"
                                  : o.label === correction.correct_label
                                    ? "correct"
                                    : undefined
                                : selected
                                  ? "correct"
                                  : undefined
                              : undefined;
                          return (
                            <button
                              key={o.id}
                              type="button"
                              className="quiz-opt"
                              data-selected={selected && !wrongMark}
                              data-state={wrongMark}
                              aria-pressed={selected}
                              onClick={() => props.setSelections((p) => ({ ...p, [q.id]: o.id }))}
                            >
                              <span className="w-6 h-6 rounded-full border-2 border-[#b9b2a2] grid place-items-center shrink-0 text-xs font-extrabold">
                                {selected ? "●" : ""}
                              </span>
                              <span className="text-left">
                                <span>{o.label}</span>
                                {en && (
                                  <span className="block text-[0.72rem] text-muted font-normal">
                                    EN: {enWorkerLabel(o.label)}
                                  </span>
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  ))}
                </ol>
                {(!quizResult || !quizResult.passed) && (
                  <button type="button" className="btn btn-primary w-full mt-4 text-base" onClick={props.submitReadback} disabled={props.busy === "readback"}>
                    {props.busy === "readback" ? "…" : wt.submit}
                    {en && props.busy !== "readback" && (
                      <span className="text-[0.72rem] font-semibold opacity-80">· {uiT("worker.gSubmit")}</span>
                    )}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* Ask the manager */}
      <section className="card p-4 sm:p-5">
        <h2 className="font-extrabold text-[1.1rem]">
          {wt.askTitle}
          {en && <span className="ml-2 text-[0.78rem] font-normal text-muted">EN: {uiT("worker.gAskTitle")}</span>}
        </h2>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {quickQs.map((qq) => (
            <button
              key={qq}
              type="button"
              className="btn btn-ghost text-[0.82rem] min-h-[40px] py-1.5 px-3 flex-col gap-0"
              disabled={props.busy === "ask"}
              onClick={() => props.sendQuestion(qq)}
            >
              <span>{qq}</span>
              {en && <span className="text-[0.65rem] font-medium opacity-70">{enQuickQuestion(qq)}</span>}
            </button>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <input
            className="input"
            placeholder={en ? `${wt.askPlaceholder} (${uiT("worker.gAskPlaceholder")})` : wt.askPlaceholder}
            value={props.askText}
            onChange={(e) => props.setAskText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") props.sendQuestion();
            }}
            aria-label={en ? uiT("worker.gAskTitle") : wt.askTitle}
          />
          <button type="button" className="btn btn-dark shrink-0" disabled={props.busy === "ask"} onClick={() => props.sendQuestion()}>
            {wt.askSend}
            {en && <span className="text-[0.68rem] font-semibold opacity-80">· {uiT("worker.gAskSend")}</span>}
          </button>
        </div>

        {myQuestions.length > 0 && (
          <ul className="mt-3 space-y-2">
            {myQuestions.map((q) => (
              <li key={q.id} className="rounded-xl border border-line bg-[#faf8f2] p-3">
                <div className="text-[0.92rem] font-bold">🙋 {q.text_orig}</div>
                {en && <div className="text-[0.74rem] text-muted">EN: {tr(q.text_ko)}</div>}
                {q.status === "answered" ? (
                  <div className="mt-2 rounded-lg bg-brand-soft border border-[#a9d6bd] p-2.5">
                    <div className="text-[0.72rem] font-bold text-brand-dark">{wt.answerFrom}</div>
                    <div className="text-[1rem] font-extrabold">{q.answer_translated}</div>
                    {en && (
                      <div className="text-[0.76rem] text-muted">
                        <b>EN:</b> {tr(q.answer_ko ?? "")}
                      </div>
                    )}
                    {!en && <div className="text-[0.72rem] text-muted mt-0.5">KO: {q.answer_ko}</div>}
                  </div>
                ) : (
                  <div className="mt-1 text-[0.8rem] text-warn font-bold">
                    {lang === "vi" ? "Đã gửi — đang chờ bếp trưởng trả lời" : "已发送 — 等待主厨回答"}
                    {en && (
                      <span className="block text-[0.74rem] font-semibold">
                        EN: {uiT("worker.gWaitingAnswer")}
                      </span>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {answeredCount > 0 && myQuestions.length === 0 && (
          <p className="mt-2 text-xs text-muted">
            {lang === "vi" ? "Câu trả lời sẽ hiện ở đây." : "回答会显示在这里。"}
            {en && <span> EN: {uiT("worker.gAnswerWillShow")}</span>}
          </p>
        )}
      </section>
    </div>
  );
}
