import { koAnswerToWorker, parseInstructionSmart, translateSmart, workerQuestionToLang } from "./ai";
import { applyUnitDictToQuantity, recomputeConflicts, type ParseOptions } from "./parser";
import { isKoreanText } from "./parser-en";
import { enUnitWord } from "./lexicon";
import { normalizeWorkerId } from "./public";
import { generateReadback } from "./readback";
import { verifyTranslation } from "./verify";
import type {
  Confirmation,
  Gate,
  GateReason,
  Question,
  TaskRecord,
  TaskStatus,
  UnitDictEntry,
  WorkerLang,
} from "./schema";

// ---------------------------------------------------------------------------
// KitchenBridge — task pipeline (parse → clarify → verify → send → readback
// → checks → questions). Pure functions over TaskRecord + unit dictionary,
// used by API routes and by the smoke tests.
// ---------------------------------------------------------------------------

export class PipelineError extends Error {
  code: string;
  reasons?: GateReason[];
  constructor(code: string, message: string, reasons?: GateReason[]) {
    super(message);
    this.name = "PipelineError";
    this.code = code;
    this.reasons = reasons;
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}

function uid(): string {
  return crypto.randomUUID();
}

const LOCKED_STATUSES: TaskStatus[] = ["sent", "understood", "completed"];

export function computeGate(record: TaskRecord): Gate {
  const reasons: GateReason[] = [];
  const s = record.structured;
  const unresolved = s.ambiguities.filter((a) => !a.resolved);
  const en = !isKoreanText(record.source_text);

  if (!s.tasks.length) {
    reasons.push({
      code: "no_tasks",
      text: en ? "No task could be detected. Please re-enter the instruction." : "작업이 감지되지 않았습니다. 지시를 다시 입력해 주세요.",
    });
  }
  for (const c of s.safety_conflicts) {
    reasons.push({ code: "safety_conflict", text: c.message });
  }
  if (s.grounding.violations.length) {
    reasons.push({
      code: "grounding",
      text: en
        ? `${s.grounding.violations.length} item(s) not found in the source were detected — sending is blocked.`
        : `원문에 없는 내용 ${s.grounding.violations.length}건이 감지되어 발송을 차단했습니다.`,
    });
  }
  if (unresolved.length) {
    reasons.push({
      code: "needs_clarification",
      text: en
        ? `${unresolved.length} ambiguous item(s) must be clarified before sending.`
        : `모호한 항목 ${unresolved.length}개를 먼저 확인해야 보낼 수 있습니다.`,
    });
  }
  if (s.safety.length && !record.ack.safety_reviewed) {
    reasons.push({
      code: "safety_ack",
      text: en
        ? "Tick that you have reviewed the safety/allergy items before sending."
        : "안전·알레르기 항목을 확인했다고 체크해야 발송할 수 있습니다.",
    });
  }
  if (!unresolved.length && !s.safety_conflicts.length && !s.grounding.violations.length && s.tasks.length) {
    if (!record.translations || !record.verification) {
      reasons.push({
        code: "not_derived",
        text: en ? "Translation and back-translation verification are not complete yet." : "번역·역번역 검증이 아직 완료되지 않았습니다.",
      });
    } else if (!record.verification.vi.ok || !record.verification.zh.ok) {
      const issues = [...record.verification.vi.issues, ...record.verification.zh.issues];
      reasons.push({
        code: "verification_failed",
        text: en ? `Back-translation verification failed — ${issues.join(", ")}` : `역번역 검증 실패 — ${issues.join(", ")}`,
      });
    }
  }

  return { can_send: reasons.length === 0, reasons };
}

export function deriveStatus(record: TaskRecord): TaskStatus {
  if (LOCKED_STATUSES.includes(record.status)) return record.status;
  const s = record.structured;
  if (s.safety_conflicts.length || s.grounding.violations.length) return "blocked";
  if (s.ambiguities.some((a) => !a.resolved)) return "needs_clarification";
  if (record.translations && record.verification && (!record.verification.vi.ok || !record.verification.zh.ok)) {
    return "blocked";
  }
  return computeGate(record).can_send ? "ready" : "needs_clarification";
}

export function recalcRecord(record: TaskRecord): TaskRecord {
  record.gate = computeGate(record);
  if (!LOCKED_STATUSES.includes(record.status)) {
    record.status = deriveStatus(record);
  }
  record.updated_at = nowIso();
  return record;
}

export function allChecked(record: TaskRecord): boolean {
  return record.structured.tasks.length > 0 && record.structured.tasks.every((t) => Boolean(record.checks[t.id]));
}

export function hasPassedConfirmation(record: TaskRecord): boolean {
  return record.confirmations.some((c) => c.passed);
}

/**
 * Demo auto-grading (server picks answers for the scripted /demo walkthrough) is allowed
 * only for server-seeded demo tasks inside a demo store, and can be switched off with
 * KITCHENBRIDGE_DEMO_AUTO=0. Manager-typed instructions can never be auto-answered.
 */
export function canAutoGrade(record: TaskRecord, storeDemo: boolean): boolean {
  return record.seeded === true && storeDemo === true && process.env.KITCHENBRIDGE_DEMO_AUTO !== "0";
}

export function workerPassed(record: TaskRecord, workerId: string): boolean {
  return record.confirmations.some((c) => c.passed && c.worker_id === workerId);
}

/** Worker ids that ticked at least one checklist item. */
export function checkers(record: TaskRecord): string[] {
  const ids = new Set<string>();
  for (const t of record.structured.tasks) {
    const mark = record.checks[t.id];
    if (mark) ids.add(mark.worker_id);
  }
  return [...ids];
}

/**
 * Completion rule (round-2 CTO review): every item is checked AND every worker who
 * checked an item has passed their read-back. Items are checked once (one tick per
 * item, recording who & when); understanding is confirmed per worker.
 */
export function completedByRule(record: TaskRecord): boolean {
  if (!allChecked(record)) return false;
  const who = checkers(record);
  return who.length > 0 && who.every((w) => workerPassed(record, w));
}

export async function deriveArtifacts(record: TaskRecord): Promise<TaskRecord> {
  const s = record.structured;
  const blocked =
    s.ambiguities.some((a) => !a.resolved) ||
    s.safety_conflicts.length > 0 ||
    s.grounding.violations.length > 0 ||
    s.tasks.length === 0;

  if (blocked) {
    record.translations = null;
    record.verification = null;
    record.readback = null;
    return record;
  }

  const vi = await translateSmart(s, "vi");
  const zh = await translateSmart(s, "zh");
  record.translations = { vi, zh };
  record.verification = {
    vi: verifyTranslation(s, vi),
    zh: verifyTranslation(s, zh),
  };
  record.readback = {
    vi: generateReadback(s, "vi"),
    zh: generateReadback(s, "zh"),
  };
  return record;
}

export interface CreateTaskInput {
  sourceText: string;
  unitDict: UnitDictEntry[];
  scenarioKey?: string | null;
  scenarioTitle?: string | null;
  seeded?: boolean;
  parseOptions?: ParseOptions;
}

export async function createTaskRecord(input: CreateTaskInput): Promise<TaskRecord> {
  const source = input.sourceText.trim();
  if (!source) throw new PipelineError("empty_source", "지시 내용을 입력해 주세요.");

  const structured = await parseInstructionSmart(source, input.unitDict, input.parseOptions);
  const now = nowIso();

  let record: TaskRecord = {
    id: uid(),
    scenario_key: input.scenarioKey ?? null,
    scenario_title: input.scenarioTitle ?? null,
    seeded: input.seeded ?? false,
    created_at: now,
    updated_at: now,
    source_text: source,
    structured,
    translations: null,
    verification: null,
    readback: null,
    ack: { safety_reviewed: false },
    status: "needs_clarification",
    sent_at: null,
    understood_at: null,
    completed_at: null,
    confirmations: [],
    questions: [],
    checks: {},
    gate: { can_send: false, reasons: [] },
    audit: [{ at: now, event: "task.parsed", detail: `parser=${structured.parser}` }],
  };

  record = await deriveArtifacts(record);
  record = recalcRecord(record);
  return record;
}

// ------------------------------ clarification ------------------------------

function parseAnswerTime(answer: string): { hour: number; minute: number } | null {
  let minute = 0;
  const minMatch = answer.match(/(\d{1,2})\s*분/);
  if (minMatch) minute = Number(minMatch[1]);
  const hm = answer.match(/(\d{1,2}):(\d{2})/);
  if (hm) return { hour: Number(hm[1]) % 24, minute: Number(hm[2]) };
  // English answer: "6 pm", "6:30 pm", "6 am"
  const en = answer.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (en) {
    let h = Number(en[1]);
    const m = en[2] ? Number(en[2]) : 0;
    if (/pm/i.test(en[3]) && h < 12) h += 12;
    if (/am/i.test(en[3]) && h === 12) h = 0;
    return { hour: h % 24, minute: m };
  }
  const ko = answer.match(/(오전|오후|아침|점심|저녁|밤|새벽)?\s*(\d{1,2})\s*시/);
  if (!ko) return null;
  let hour = Number(ko[2]);
  const marker = ko[1];
  if (marker) {
    if (["오전", "아침", "새벽"].includes(marker)) hour = hour === 12 ? 0 : hour;
    else hour = hour < 12 ? hour + 12 : hour;
  }
  return { hour, minute };
}

export async function clarifyTask(
  record: TaskRecord,
  unitDict: UnitDictEntry[],
  ambiguityId: string,
  answerRaw: string,
): Promise<{ record: TaskRecord; unitDict: UnitDictEntry[] }> {
  const answer = answerRaw.trim();
  if (!answer) throw new PipelineError("empty_answer", "답변을 입력해 주세요.");
  const amb = record.structured.ambiguities.find((a) => a.id === ambiguityId);
  if (!amb) throw new PipelineError("not_found", "확인 항목을 찾을 수 없습니다.");
  if (amb.resolved) return { record, unitDict };

  const now = nowIso();
  const en = !isKoreanText(record.source_text);
  let nextDict = unitDict;

  if (amb.kind === "unit") {
    const m = answer.replace(/\s+/g, "").match(/^(\d+(?:\.\d+)?)([a-zA-Z가-힣]*)$/);
    if (!m) throw new PipelineError("invalid_answer", en ? "Please enter a number and unit. e.g. 10 kg" : "숫자와 단위를 입력해 주세요. 예: 10kg");
    const per = Number(m[1]);
    if (!(per > 0)) throw new PipelineError("invalid_answer", en ? "Please enter a number greater than 0." : "0보다 큰 숫자를 입력해 주세요.");
    const rawBase = m[2] || amb.base_unit || (en ? "piece" : "개");
    const EN_BASE_CANON: Record<string, string> = {
      kg: "kg", kilogram: "kg", kilograms: "kg", g: "g", gram: "g", grams: "g", ml: "ml", l: "L", liter: "L",
      liters: "L", litre: "L", litres: "L", serving: "serving", servings: "serving", portion: "serving",
      portions: "serving", piece: "piece", pieces: "piece", box: "box", boxes: "box", pot: "pot", pots: "pot",
      bag: "bag", bags: "bag", tray: "tray", trays: "tray", pack: "pack", packs: "pack", cup: "cup", cups: "cup",
      spoon: "spoon", spoons: "spoon", pinch: "pinch", pinches: "pinch", handful: "handful", handfuls: "handful",
    };
    const baseNorm = en
      ? EN_BASE_CANON[rawBase.toLowerCase()] ?? rawBase.toLowerCase()
      : rawBase === "킬로" ? "kg" : rawBase === "그램" ? "g" : rawBase === "리터" ? "L" : rawBase;
    const term = amb.unit ?? amb.term;
    const entry: UnitDictEntry = {
      id: `unit-${term}-${amb.item ?? "*"}`,
      term,
      applies_to: amb.item ?? "*",
      per_unit: per,
      base_unit: baseNorm,
      label: en
        ? `1 ${term} = ${per} ${enUnitWord(baseNorm, per)}${amb.item ? ` (${amb.item})` : ""}`
        : `1${term} = ${per}${baseNorm}${amb.item ? ` (${amb.item})` : ""}`,
      updated_at: now,
    };
    nextDict = [...unitDict.filter((e) => !(e.term === entry.term && e.applies_to === entry.applies_to)), entry];
    record.structured.tasks = record.structured.tasks.map((t) => ({
      ...t,
      quantity: applyUnitDictToQuantity(t.quantity, t.item, nextDict),
    }));
    amb.resolved = true;
    amb.answer = answer;
    amb.resolution_ko = entry.label;
    amb.resolved_at = now;
    record.audit.push({ at: now, event: "clarify.unit", detail: entry.label });
  } else if (amb.kind === "time") {
    const parsed = parseAnswerTime(answer);
    if (!parsed) throw new PipelineError("invalid_answer", en ? "Please enter a time. e.g. today before 18:00" : "시각을 입력해 주세요. 예: 오늘 18:00 전");
    const time = `${String(parsed.hour).padStart(2, "0")}:${String(parsed.minute).padStart(2, "0")}`;
    for (const t of record.structured.tasks) {
      if (t.deadline && t.deadline.needs_am_pm && t.deadline.raw === amb.term) {
        t.deadline.time = time;
        t.deadline.needs_am_pm = false;
      }
    }
    amb.resolved = true;
    amb.answer = answer;
    amb.resolution_ko = en ? `today before ${time}` : `오늘 ${time} 전`;
    amb.resolved_at = now;
    record.audit.push({ at: now, event: "clarify.time", detail: amb.resolution_ko });
  } else if (amb.kind === "vague") {
    amb.resolved = true;
    amb.answer = answer;
    amb.resolution_ko = answer;
    amb.resolved_at = now;
    const task = record.structured.tasks.find((t) => t.id === amb.task_id);
    if (task) task.note_ko = task.note_ko ? `${task.note_ko} · ${answer}` : answer;
    record.audit.push({ at: now, event: "clarify.vague", detail: answer });
  } else if (amb.kind === "safety") {
    // Allergy warning whose allergen could not be identified → the manager names the allergen.
    const allergen = answer.replace(/\s*(?:알레르기|알러지|allerg(?:y|ies|ic)).*$/i, "").trim();
    if (!allergen) throw new PipelineError("invalid_answer", en ? "Please enter the allergen ingredient. e.g. peanut" : "알레르기 대상 재료를 입력해 주세요. 예: 땅콩");
    const allergenText = en
      ? `${allergen[0].toUpperCase()}${allergen.slice(1)} allergy — NEVER use or serve any ingredient or dish containing ${allergen}`
      : `${allergen} 알레르기 — ${allergen} 함유 재료·메뉴 절대 금지`;
    const target = record.structured.safety.find((s) => s.kind === "allergy" && !s.allergen);
    if (target) {
      target.allergen = allergen;
      target.text_ko = allergenText;
    } else {
      record.structured.safety.push({
        id: `safe-${record.structured.safety.length + 1}`,
        kind: "allergy",
        allergen,
        text_ko: allergenText,
        detail_ko: answer,
        original: answer,
        mandatory_readback: true,
      });
    }
    amb.resolved = true;
    amb.answer = answer;
    amb.resolution_ko = en ? `${allergen} allergy` : `${allergen} 알레르기`;
    amb.resolved_at = now;
    record.audit.push({ at: now, event: "clarify.safety", detail: allergen });
  } else if (amb.kind === "quantity") {
    const qm = answer.replace(/\s+/g, "").match(/^(\d+(?:\.\d+)?)([a-zA-Z가-힣]+)?$/);
    if (!qm) throw new PipelineError("invalid_answer", en ? "Please enter the quantity as a number. e.g. 10 servings" : "수량을 숫자로 입력해 주세요. 예: 10인분");
    const value = Number(qm[1]);
    const unit = qm[2] ?? (en ? "piece" : "개");
    const task = record.structured.tasks.find((t) => t.id === amb.task_id);
    if (task) {
      const clarified = { raw: answer, value, unit, clarified: true, normalized: null };
      const qty = applyUnitDictToQuantity(clarified, task.item, nextDict);
      task.quantity = qty;
      task.title_ko = en
        ? [task.action_ko, task.item, qty?.raw ? `(${qty.raw})` : null].filter(Boolean).join(" ")
        : [task.item, qty?.raw, task.action_ko].filter(Boolean).join(" ");
    }
    amb.resolved = true;
    amb.answer = answer;
    amb.resolution_ko = en ? `Confirmed quantity: ${answer}` : `확인 수량: ${answer}`;
    amb.resolved_at = now;
    record.audit.push({ at: now, event: "clarify.quantity", detail: answer });
  }

  record.structured = recomputeConflicts(record.structured);
  record = await deriveArtifacts(record);
  record = recalcRecord(record);
  return { record, unitDict: nextDict };
}

export function ackSafety(record: TaskRecord): TaskRecord {
  if (!record.ack.safety_reviewed) {
    record.ack.safety_reviewed = true;
    record.audit.push({ at: nowIso(), event: "safety.acknowledged" });
  }
  return recalcRecord(record);
}

export function sendTask(record: TaskRecord): TaskRecord {
  const gate = computeGate(record);
  record.gate = gate;
  if (!gate.can_send) {
    const prefix = isKoreanText(record.source_text) ? "발송 차단" : "Send blocked";
    throw new PipelineError("blocked", `${prefix}: ${gate.reasons.map((r) => r.text).join(" ")}`, gate.reasons);
  }
  if (LOCKED_STATUSES.includes(record.status)) {
    return record;
  }
  const now = nowIso();
  record.status = "sent";
  record.sent_at = now;
  record.updated_at = now;
  record.audit.push({ at: now, event: "task.sent" });
  return record;
}

// ------------------------------- read-back ---------------------------------

export interface ReadbackResult {
  passed: boolean;
  wrong_count: number;
  attempt: number;
  worker_id: string;
  auto: boolean;
  corrections: {
    question_id: string;
    prompt: string;
    explain: string;
    explain_ko: string;
    correct_label: string;
  }[];
}
/** Rotate option ids/order so a retry never reuses the same option ids (server-side reshuffle). */
function rotateOptions(questions: TaskRecord["readback"] extends null ? never : NonNullable<TaskRecord["readback"]>["vi"]): void {
  for (const q of questions) {
    const correctLabel = q.options.find((o) => o.id === q.correct)?.label;
    const rotated = [...q.options.slice(1), ...q.options.slice(0, 1)].map((o, i) => ({ ...o, id: `o${i}` }));
    q.options = rotated;
    q.correct = rotated.find((o) => o.label === correctLabel)?.id ?? "o0";
  }
}

export function gradeReadback(
  record: TaskRecord,
  lang: WorkerLang,
  answers: { question_id: string; option_id: string }[],
  memberName: string,
  opts?: { workerId?: string; auto?: boolean },
): { record: TaskRecord; result: ReadbackResult } {
  if (!record.readback) throw new PipelineError("not_ready", "되읽기 질문이 아직 준비되지 않았습니다.");
  if (!LOCKED_STATUSES.includes(record.status)) {
    throw new PipelineError("not_sent", "주방장이 발송한 뒤에만 되읽기 확인을 할 수 있습니다.");
  }
  const workerId = normalizeWorkerId(opts?.workerId, `demo-${lang}`);
  const questions = record.readback[lang];
  const answerMap = new Map(answers.map((a) => [a.question_id, a.option_id]));
  let wrong = 0;
  const graded = questions.map((q) => {
    const chosen = answerMap.get(q.id) ?? null;
    const correct = chosen === q.correct;
    if (!correct) wrong++;
    return { question_id: q.id, option_id: chosen ?? "", correct };
  });
  const answeredAll = questions.every((q) => answerMap.has(q.id));
  const passed = answeredAll && wrong === 0;
  const attempt = record.confirmations.filter((c) => c.lang === lang && c.worker_id === workerId).length + 1;
  const now = nowIso();

  const confirmation: Confirmation = {
    id: uid(),
    worker_id: workerId,
    member_name: memberName,
    lang,
    auto: opts?.auto === true,
    answers: graded,
    passed,
    wrong_count: wrong,
    attempt,
    created_at: now,
  };
  record.confirmations.push(confirmation);

  const corrections = questions
    .filter((q) => answerMap.get(q.id) !== q.correct)
    .map((q) => ({
      question_id: q.id,
      prompt: q.prompt,
      explain: q.explain,
      explain_ko: q.explain_ko,
      correct_label: q.options.find((o) => o.id === q.correct)?.label ?? "",
    }));

  if (passed) {
    const firstPass = !record.confirmations.slice(0, -1).some((c) => c.passed);
    if (firstPass) {
      record.understood_at = now;
      record.audit.push({ at: now, event: "readback.passed", detail: `lang=${lang} worker=${workerId} attempt=${attempt}${opts?.auto ? " (demo auto)" : ""}` });
    } else {
      record.audit.push({ at: now, event: "readback.passed", detail: `lang=${lang} worker=${workerId} attempt=${attempt}${opts?.auto ? " (demo auto)" : ""}` });
    }
    if (record.status !== "completed") {
      record.status = completedByRule(record) ? "completed" : "understood";
      if (record.status === "completed" && !record.completed_at) record.completed_at = now;
    }
  } else {
    record.audit.push({
      at: now,
      event: "readback.wrong_detected",
      detail: `lang=${lang} worker=${workerId} wrong=${wrong} attempt=${attempt}`,
    });
    // Server-side reshuffle: the next attempt gets fresh option ids/order.
    rotateOptions(questions);
  }
  record.updated_at = now;
  return {
    record,
    result: { passed, wrong_count: wrong, attempt, worker_id: workerId, auto: opts?.auto === true, corrections: passed ? [] : corrections },
  };
}

// ------------------------------ checklist ----------------------------------

export function toggleTaskCheck(record: TaskRecord, taskItemId: string, done: boolean, workerIdRaw?: string): TaskRecord {
  if (!LOCKED_STATUSES.includes(record.status)) {
    throw new PipelineError("not_sent", "발송된 지시에서만 체크할 수 있습니다.");
  }
  const exists = record.structured.tasks.some((t) => t.id === taskItemId);
  if (!exists) throw new PipelineError("not_found", "작업 항목을 찾을 수 없습니다.");
  const workerId = normalizeWorkerId(workerIdRaw, "demo-vi");
  const now = nowIso();

  if (done) {
    // The rule shown in the UI: you cannot tick an item until your own read-back passed.
    if (!workerPassed(record, workerId)) {
      throw new PipelineError("readback_required", "되읽기 이해 확인을 통과한 뒤에만 체크할 수 있습니다.");
    }
    record.checks[taskItemId] = { worker_id: workerId, at: now };
    record.audit.push({ at: now, event: "check.ticked", detail: `item=${taskItemId} worker=${workerId}` });
  } else {
    const mark = record.checks[taskItemId];
    if (mark && mark.worker_id && mark.worker_id !== workerId) {
      throw new PipelineError("not_checker", "다른 근로자가 체크한 항목은 해제할 수 없습니다.");
    }
    if (mark) {
      delete record.checks[taskItemId];
      record.audit.push({ at: now, event: "check.unticked", detail: `item=${taskItemId} worker=${workerId}` });
    }
  }
  record.updated_at = now;

  const completed = completedByRule(record);
  if (completed) {
    if (record.status !== "completed") {
      record.status = "completed";
      record.completed_at = now;
      record.audit.push({ at: now, event: "task.completed" });
    }
  } else if (record.status === "completed") {
    record.completed_at = null;
    record.status = hasPassedConfirmation(record) ? "understood" : "sent";
  } else if (hasPassedConfirmation(record) && record.status === "sent") {
    record.status = "understood";
  }
  return record;
}

// ------------------------------ questions ----------------------------------

export async function askQuestion(
  record: TaskRecord,
  lang: WorkerLang,
  textOrig: string,
  memberName: string,
  workerIdRaw?: string,
): Promise<TaskRecord> {
  const text = textOrig.trim();
  if (!text) throw new PipelineError("empty_question", "질문 내용을 입력해 주세요.");
  if (!LOCKED_STATUSES.includes(record.status)) {
    throw new PipelineError("not_sent", "주방장이 발송한 뒤에만 질문할 수 있습니다.");
  }
  const target = isKoreanText(record.source_text) ? "ko" : "en";
  const text_ko = await workerQuestionToLang(text, lang, target);
  const now = nowIso();
  const q: Question = {
    id: uid(),
    worker_id: normalizeWorkerId(workerIdRaw, `demo-${lang}`),
    member_name: memberName,
    lang,
    text_orig: text,
    text_ko,
    answer_ko: null,
    answer_translated: null,
    status: "open",
    created_at: now,
    answered_at: null,
  };
  record.questions.push(q);
  record.updated_at = now;
  record.audit.push({ at: now, event: "question.asked", detail: `${lang} → ${target}` });
  return record;
}

export async function answerQuestion(record: TaskRecord, questionId: string, answerKoRaw: string): Promise<TaskRecord> {
  const answerKo = answerKoRaw.trim();
  if (!answerKo) throw new PipelineError("empty_answer", "답변을 입력해 주세요.");
  const q = record.questions.find((x) => x.id === questionId);
  if (!q) throw new PipelineError("not_found", "질문을 찾을 수 없습니다.");
  const now = nowIso();
  q.answer_ko = answerKo;
  q.answer_translated = await koAnswerToWorker(answerKo, q.lang);
  q.status = "answered";
  q.answered_at = now;
  record.updated_at = now;
  const chefLang = isKoreanText(record.source_text) ? "ko" : "en";
  record.audit.push({ at: now, event: "question.answered", detail: `${chefLang} → ${q.lang}` });
  return record;
}
