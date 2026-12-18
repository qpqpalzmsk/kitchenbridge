"use client";

import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { COMPLETED_SAMPLE, DEMO_SCENARIOS } from "./demo-data";
import type { PublicTaskRecord, TaskItem, TaskStatus } from "./schema";
import {
  DEFAULT_UI_LANG,
  normalizeUiLang,
  UI_COOKIE,
  UI_STORAGE_KEY,
  type UiLang,
} from "./ui-lang";

export { DEFAULT_UI_LANG, normalizeUiLang, UI_COOKIE, UI_STORAGE_KEY };
export type { UiLang };

// ---------------------------------------------------------------------------
// KitchenBridge — UI language (EN default, 한국어 toggle)
//
// The English UI is the default for the global AWS Amplify Your Ideas judges;
// a header switch (`EN | 한국어`) flips the whole UI instantly. The choice is
// persisted in a cookie (so the server renders the right language on the next
// page load) and in localStorage, and can be forced with `?ui=en|ko`.
//
// The Korean chef instructions, the Vietnamese/Chinese checklists and the
// `KO:` source lines stay exactly as they are — in EN mode they are paired
// with plain-English glosses so a judge who reads only English can follow
// every scenario, question, gate and safety message.
// ---------------------------------------------------------------------------

export const STATUS_KEY: Record<TaskStatus, StrKey> = {
  needs_clarification: "status.needs_clarification",
  blocked: "status.blocked",
  ready: "status.ready",
  sent: "status.sent",
  understood: "status.understood",
  completed: "status.completed",
};

const en = {
  // --- shared ---------------------------------------------------------------
  "common.loading": "Loading…",
  "status.needs_clarification": "Needs clarification",
  "status.blocked": "Send blocked",
  "status.ready": "Ready to send",
  "status.sent": "Sent",
  "status.understood": "Understood ✅",
  "status.completed": "Completed ✅",
  "safety.allergy": "Allergy",
  "safety.fire": "Fire · gas",
  "safety.knife": "Knife",
  "safety.hot": "Hot",
  "safety.hygiene": "Hygiene",
  "safety.other": "Caution",
  "amb.unit": "Unit check",
  "amb.time": "Time check",
  "amb.vague": "Vague wording",
  "amb.quantity": "Quantity check",
  "amb.safety": "Allergen check",

  // --- AppShell -------------------------------------------------------------
  "nav.home": "Home",
  "nav.manager": "Head chef",
  "nav.worker": "Worker",
  "nav.demo": "15s Demo",
  "nav.aria": "Main screens",
  "nav.homeAria": "KitchenBridge home",
  "uiLang.label": "UI language",
  "footer.tagline": "Translation delivers. KitchenBridge verifies understanding.",
  "footer.demo": "Demo Kitchen (fictional store · synthetic scenarios)",
  "footer.license": "AWS Amplify Your Ideas 2026 · MIT License · Amplify Gen 3 + Bedrock",

  // --- Home -----------------------------------------------------------------
  "home.eyebrow": "AWS Amplify Your Ideas 2026 · #workplace-efficiency",
  "home.h1a": "Translation delivers.",
  "home.h1bPrefix": "KitchenBridge verifies ",
  "home.h1bHighlight": "understanding",
  "home.h1bSuffix": ".",
  "home.lead1":
    "Turns Korean or English kitchen instructions into a mother-tongue checklist for foreign cooks and floor staff — and confirms understanding with a read-back. How many kg is ‘two boxes’? Is ‘6 o'clock’ morning or evening? Is any task clashing with an allergy warning? KitchenBridge flags these gaps ",
  "home.leadStrong": "before work is sent",
  "home.lead2": ".",
  "home.ctaDemo": "⚡ Start the 15-second aha demo",
  "home.ctaManager": "Head chef screen",
  "home.ctaWorker": "Worker screen (Tiếng Việt · 中文)",
  "home.chip1": "Try it without signing in",
  "home.chip2": "Live on AWS Amplify · Data API + Polly",
  "home.chip3": "3 fictional scenarios + 1 completed card",
  "home.seqTitle": "The 3-minute demo's aha sequence",
  "home.seq0": "The chef enters an instruction (Korean or English) → the app asks back: **“Onions 1 box = how many kg?”**",
  "home.seq1": "The Vietnamese checklist has 3 steps + a ⚠ peanut-allergy banner on top.",
  "home.seq2": "**Wrong answer caught in about 1 second (1.1 s in the recorded run)** → re-explained in simpler words → pass → **Understanding confirmed ✅**",
  "home.seq3": "“How thick should the onions be sliced?” → arrives in the chef's language (English for English-source instructions) → the answer appears on the card.",
  "home.seqGo": "Open the demo screen",
  "home.loopTitle": "The closed loop at a glance",
  "home.loop1t": "Instruction in (Korean or English)",
  "home.loop1d": "A kitchen instruction typed by the owner or head chef — Korean or English.",
  "home.loop2t": "Structure + ambiguity guard",
  "home.loop2d": "Only quantities, units, times, locations and safety are extracted from the source. Anything vague is asked back.",
  "home.loop3t": "Mother-tongue checklist",
  "home.loop3d": "Vietnamese · Chinese. Large type, big checkboxes, an English gloss beside the worker language.",
  "home.loop4t": "Read-back understanding check",
  "home.loop4d": "If wrong, it re-explains in simpler words. Only a pass becomes ‘Understood ✅’.",
  "home.loop5t": "Completion · two-way questions",
  "home.loop5d": "Worker questions arrive in the chef's language (English here), answers go back in the worker's language. The owner sees completion.",
  "home.todayTitle": "Demo Kitchen · Today's instructions",
  "home.todaySub": "Synthetic scenarios in a fictional store. Not a real store or a real person.",
  "home.aiLabel": "AI: {ai} · Storage: {data}",
  "home.aiBedrock": "Amazon Bedrock",
  "home.aiDet": "deterministic engine (demo)",
  "home.dataAmplify": "Amplify Data API",
  "home.dataFile": "local file",
  "home.errorState": "Could not load the state.",
  "home.sourceLabel": "Source instruction (the chef's words)",
  "home.meaningLabel": "Meaning in English",
  "home.viewManager": "View as head chef",
  "home.viewWorker": "View as worker",
  "home.loading": "Loading…",
  "home.completedTitle": "Completed card sample — kimchi stew for 10 (closed yesterday)",
  "home.completedDesc": "Sent → read-back passed → checklist 2/2 done. Status: Understood ✅ → Completed ✅",
  "home.completedManager": "Head chef screen",
  "home.completedWorker": "Worker screen",
  "home.whyEyebrow": "Why it matters",
  "home.whyTitle": "“They only nodded — nobody verified they understood.”",
  "home.stat1Value": "1.692M",
  "home.stat1Label": "Foreign residents aged 15+ (May 2025)",
  "home.stat2Value": "1.109M",
  "home.stat2Label": "Foreign workers employed (record high)",
  "home.stat3Value": "+18.4%",
  "home.stat3Label": "YoY growth in foreign workers — wholesale/retail, accommodation & food services (2025)",
  "home.statSource":
    "Source: Statistics Korea, 「2025 Survey on Immigrant Residence and Employment」 (press release, 18 Dec 2025). Wholesale/retail, accommodation and food-service workers: 226,000 (20.4%); YoY growth for this combined category 18.4%.",
  "home.invEyebrow": "Safety invariants · fail-closed",
  "home.invTitle": "Safety instructions do not allow the AI to be quietly wrong",
  "home.inv1": "The guard blocks AI drafts that add quantities, ingredients, times or locations not found in the source.",
  "home.inv2": "Vague units and times like ‘as needed’, ‘one scoop’, ‘a box’, ‘before 6’ block sending until the owner confirms them.",
  "home.inv3": "If an allergy warning and a task using the same ingredient both appear in the source, safety verification fails and sending is blocked (fail-closed).",
  "home.inv4": "Numbers, times and allergens in the translation are compared with the source; if any single one mismatches, sending is blocked.",
  "home.inv5": "Safety and allergy items must pass the read-back (teach-back) check before ‘Understood’ is shown.",
  "home.inv6": "The read-back answer key stays on the server — correct/explain are stripped from every API response and the server grades the answers.",
  "home.inv7": "A worker who has not passed the read-back cannot tick checklist items (DB trigger + API 409).",
  "home.archTitle": "Architecture (AWS Amplify Gen 3)",
  "home.arch1t": "Next.js 15 · Amplify Gen 3 hosting",
  "home.arch1d": "App Router (React 19) + Tailwind. Deployed for real on AWS Amplify Gen 3 (ap-southeast-2) — kitchenbridge.amplify.app.",
  "home.arch2t": "PostgreSQL 17 + Auth + Data API (RLS)",
  "home.arch2d": "stores · members · tasks · task_translations · task_readback_keys · confirmations · task_checks · questions · unit_dicts · audits",
  "home.arch3t": "Amazon Bedrock",
  "home.arch3d": "Korean-source structuring and translation assist via an adapter — it falls back to the deterministic engine when a call fails. Every LLM output must pass zod + the source guard + back-translation verification before it is shown. English instructions are structured by the deterministic rule parser + guard.",
  "home.arch4t": "Amazon Polly",
  "home.arch4d": "Polly listening is Chinese only (cmn-CN neural, live) — Vietnamese is text, icons and device voice only.",
  "home.archNote":
    "The screen you are looking at is the live app deployed on AWS Amplify Gen 3 (ap-southeast-2). Data is stored in the Amplify Data API (PostgreSQL 17 + RLS) with server-side SigV4. Amazon Bedrock: Korean-source parsing & translation assist via an adapter, with the deterministic rules engine as fallback (at submission time the account's on-demand Bedrock quota was 0, so live requests run on the deterministic engine); English instructions run on the deterministic rule parser + guard. Amazon Polly (cmn-CN neural) live + browser voice fallback.",

  // --- Demo -----------------------------------------------------------------
  "demo.eyebrow": "3-minute demo · 15-second aha demo",
  "demo.h1": "The 15-second aha demo — a wrong answer caught in about a second",
  "demo.sub":
    "The 15-second aha demo challenge — chef screen and worker screen side by side: ambiguity check → Vietnamese checklist → **deliberately wrong answer** → re-explanation → understanding confirmed → question & answer, all in one pass. Wrong answer detected in 1.1 s in the recorded run.",
  "demo.start": "⚡ Start the 15-second aha demo",
  "demo.resetAll": "↺ Reset all",
  "demo.stageChip": "DEMO STAGE",
  "demo.stageSub": "Fictional store · synthetic scenario",
  "demo.timerWrong": "Wrong answer caught {sec}s",
  "demo.timerIdle": "Idle",
  "demo.timerElapsed": "Elapsed {sec}s",
  "demo.goalMet": "≤ 15 s goal met ✅",
  "demo.goalOver": "Over 15 s — includes model/network latency",
  "demo.step1": "Instruction → ambiguity questions",
  "demo.step2": "Mother-tongue checklist · read-back",
  "demo.step3": "Wrong answer caught → re-explained simpler",
  "demo.step4": "Correct answer → understanding confirmed ✅",
  "demo.step5": "Worker question → chef's language → answer",
  "demo.idleTitle": "Press ‘⚡ Start the 15-second aha demo’",
  "demo.idleBody":
    "Starts with Scenario B (onions 2 boxes · kimchi stew 1 pot · peanut allergy). ① confirm 3 ambiguities → ② Vietnamese card → ③ **deliberately wrong answer** → ④ wrong answer caught in about 1 second (1.1 s in the recorded run) and re-explained → ⑤ correct answer → understanding confirmed ✅ → ⑥ question & answer.",
  "demo.managerPanel": "👨‍🍳 Head chef screen (Manager)",
  "demo.workerPanel": "🧑‍🍳 Worker screen (Worker · Tiếng Việt)",
  "demo.safetyReviewed": "— reviewed by the chef ✓",
  "demo.gatePassed": "✓ Send gate passed — ready to send",
  "demo.gateBlocked": "🚫 Send blocked: {reasons}",
  "demo.understood": "Understanding confirmed ✅",
  "demo.attemptPassed": "attempt {n} passed",
  "demo.attemptWrong": "attempt {n} — {k} wrong detected",
  "demo.workerQ": "Worker question (Tiếng Việt): “{q}”",
  "demo.answer": "**Answer:** {a}",
  "demo.workerScreenShows": "Worker screen: “{a}”",
  "demo.awaitingAnswer": "Waiting for an answer…",
  "demo.notSent": "Not sent yet. Once the ambiguities are resolved on the left, the Vietnamese checklist appears here.",
  "demo.quizEn": "Read-back quiz — 3 questions",
  "demo.wrongEn": "Not quite — re-explained in simpler words",
  "demo.correctAnswerEn": "Correct answer: {label}",
  "demo.explainEn": "Re-explanation in English: {text}",
  "demo.passedEn": "Understanding confirmed — passed on the retry",
  "demo.chefAnswerEn": "Head chef's answer",
  "demo.waitingChefEn": "Waiting for the head chef's answer…",
  "demo.stepBar1":
    "**Step 1 · Head chef** — enter the store standards (10 kg · 30 servings · 18:00) for the 3 ambiguities (box · pot · 6 o'clock), tick the safety review and send.",
  "demo.stepBar2":
    "**Step 2 · Worker** — Vietnamese checklist and a 3-question read-back. Press **‘Wrong answer on purpose’** to trigger the wrong-answer detection.",
  "demo.stepBar3":
    "**Step 3 · Wrong answer caught** — the wrong answer was re-explained in simpler words. Now retry with the correct answer. (caught in {sec}s)",
  "demo.stepBar4":
    "**Step 4 · Understanding confirmed ✅** — the chef screen flipped from ‘Sent’ to ‘Understood ✅’. Now the worker asks a question.",
  "demo.stepBar5":
    "**Step 5 · Head chef** — the worker's question arrived in the chef's language (English here). Send a quick answer.",
  "demo.stepBarAnswered": "**Answer sent** — the Vietnamese answer now shows on the worker's screen.",
  "demo.stepBarDone":
    "**Demo complete 🎉** — one full closed loop (instruction → structure → clarify → mother tongue → read-back → question → answer).",
  "demo.btnClarify": "Save unit/time answers → safety check → send",
  "demo.btnWrong": "✋ Submit a wrong answer on purpose (detection demo)",
  "demo.btnCorrect": "Retry with the correct answer → understanding confirmed ✅",
  "demo.btnAsk": "Send worker question: “Hành tây cắt dày bao nhiêu?” →",
  "demo.btnAnswer": "Send answer: “Slice the onions about 5 mm thick” →",
  "demo.btnFinish": "Finish the demo →",
  "demo.btnManager": "Continue in the head chef screen",
  "demo.btnWorker": "Continue in the worker screen",
  "demo.scenariosTitle": "3 fictional scenarios · current gate status",
  "demo.scenariosSub":
    "Each card is a real stored demo instruction. Press “Open” to inspect it on the head chef screen.",
  "demo.readyAll": "✓ Ready to send (all gates passed)",
  "demo.openManager": "Open in head chef screen",
  "demo.worker": "Worker",
  "demo.guardEyebrow": "AI hallucination guard · fail-closed",
  "demo.guardTitle": "Anything not in the source — ingredient, quantity, time — is blocked immediately",
  "demo.guardCheckBad": "Check the simulated AI draft (with hallucinations)",
  "demo.guardCheckGood": "Check a source-compliant draft",
  "demo.guardSourceLabel": "Source instruction — words matched by the draft are highlighted in green",
  "demo.guardDraftLabel": "Simulated AI draft (untrusted)",
  "demo.guardResultLabel": "Guard result",
  "demo.guardEmpty": "Not checked yet. Press “Check the simulated AI draft (with hallucinations)”.",
  "demo.guardDiffLabel": "AI draft field diff — {blocked} of {fields} blocked",
  "demo.guardFootnote":
    "→ The LLM draft is discarded; only the deterministic rule parser result is used. Safety instructions never let the AI be quietly wrong.",
  "demo.sourceEnLabel": "Meaning in English",
  "demo.koOriginalLabel": "Korean original",

  // --- Manager --------------------------------------------------------------
  "manager.loading": "Loading…",
  "manager.eyebrow": "Head chef · owner screen",
  "manager.h1": "Structure · clarify · send",
  "manager.sub":
    "An instruction that is ambiguous or carries a safety risk **cannot be sent (fail-closed)** until every check is complete.",
  "manager.reset": "↺ Reset demo",
  "manager.errLoad": "Could not load the state.",
  "manager.errEmpty": "Please enter an instruction.",
  "manager.errCreate": "Could not structure the instruction.",
  "manager.errEmptyAnswer": "Please enter an answer.",
  "manager.errClarify": "Could not save the clarification answer.",
  "manager.errAck": "Could not save the safety review.",
  "manager.errSendBlocked": "Sending was blocked.",
  "manager.errSendAnswer": "Could not send the answer.",
  "manager.newTitle": "New instruction",
  "manager.newSub":
    "Type it the way you would say it — English or Korean. Use a scenario button to fill in an example.",
  "manager.placeholder":
    "e.g. Slice two boxes of onions and put them on fridge shelf 2, and boil one pot of kimchi stew. Finish before 6 o'clock…",
  "manager.btnCreate": "Structure · check ambiguities",
  "manager.btnCreating": "Structuring…",
  "manager.today": "Today's instructions",
  "manager.customInput": "Typed input",
  "manager.completedSample": "Completed sample",
  "manager.unitDict": "Store unit dictionary",
  "manager.autoConvert": "auto-convert",
  "manager.unitDictEmpty":
    "No saved units yet. Answer a unit question (“Onions 1 box = ??? kg”) and it is saved here to convert automatically from then on.",
  "manager.pickHint": "Enter or load an instruction on the left.",
  "manager.eyebrowDemo": "Demo scenario",
  "manager.plainEyebrow": "Typed input",
  "manager.parserBedrock": "Parser: Amazon Bedrock",
  "manager.parserFallback": "Parser: Bedrock blocked → rules",
  "manager.parserRules": "Parser: deterministic rules",
  "manager.gateOkTitle": "Send gate passed — all checks and verification complete",
  "manager.gateOkSub":
    "0 ambiguities · safety reviewed · grounded in source · vi/zh back-translation verified",
  "manager.gateBlockedTitle": "Send blocked (fail-closed)",
  "manager.gateWarnTitle": "Sending is blocked until clarification is complete",
  "manager.ambTitle": "Clarification questions",
  "manager.ambCount": "{pending} pending / {total} total",
  "manager.allConfirmed": "All confirmed",
  "manager.confirmed": "✓ Confirmed — {resolution}",
  "manager.answerLabel": "Answer: “{answer}”",
  "manager.recommended": "{value} (recommended)",
  "manager.placeholderUnit": "e.g. 10 {unit}",
  "manager.placeholderManual": "Type manually",
  "manager.ariaAnswer": "Answer for {term}",
  "manager.btnSaveAnswer": "Save answer",
  "manager.safetyTitle": "Safety · allergy items",
  "manager.safetyFailTitle": "Safety verification failed — a task conflicts with the allergy warning",
  "manager.safetyFailNote":
    "This instruction can never be sent until you fix the source and enter it again. (e.g. remove the ‘shrimp fried rice’ task or change the menu)",
  "manager.source": "Source: “{text}”",
  "manager.readbackRequired": "Read-back required",
  "manager.ackCheckbox":
    "**I have verified the safety/allergy items against the source.** (Nothing is sent without this review and the read-back)",
  "manager.tasksTitle": "Structured task cards ({n})",
  "manager.noTasks": "No task found. Please enter the instruction again.",
  "manager.factItem": "Item",
  "manager.factQty": "Quantity",
  "manager.factDeadline": "Deadline",
  "manager.factLocation": "Location",
  "manager.factDuration": "Duration",
  "manager.factNote": "Note",
  "manager.notInSource": "not in the source",
  "manager.clarifiedQty": "clarified quantity",
  "manager.needAmPm": "→ AM/PM needed",
  "manager.sourceClause": "Source clause: “{text}”",
  "manager.trTitle": "Translations · back-translation verification",
  "manager.viVerify": "VI verification {status} · {n} checks",
  "manager.zhVerify": "ZH verification {status} · {n} checks",
  "manager.verifyPass": "passed ✅",
  "manager.verifyFail": "failed ✗",
  "manager.trEmpty":
    "Once ambiguity checks and safety verification pass, translations, back-translation verification and read-back questions are generated automatically. (Currently blocked.)",
  "manager.langVi": "Tiếng Việt · Vietnamese",
  "manager.langZh": "简体中文 · Chinese",
  "manager.viMode": "Text only (Polly unsupported)",
  "manager.zhMode": "Listening supported (Polly cmn-CN)",
  "manager.verifyFailed": "Verification failed: {issues}",
  "manager.sendTitle": "Send · progress",
  "manager.hint.needs_clarification":
    "The send button unlocks once the clarification questions and safety review are complete.",
  "manager.hint.blocked": "An instruction blocked by failed safety verification cannot be sent.",
  "manager.hint.ready": "All gates passed. Press Send.",
  "manager.hint.sent": "Sent — waiting for workers to pass the read-back check.",
  "manager.hint.understood":
    "A worker passed the read-back understanding check. Waiting for checklist completion.",
  "manager.hint.completed": "Every checklist item is complete.",
  "manager.btnSend": "Send to workers →",
  "manager.sending": "Sending…",
  "manager.sentAt": "Sent at",
  "manager.checklistProgress": "Checklist progress",
  "manager.itemsChecked": "{done}/{total} items checked",
  "manager.perWorker": "Per-worker understanding · completion",
  "manager.noAttempts": "No read-back attempts yet.",
  "manager.understoodRow": "Understood ✅{attempt}{auto}",
  "manager.attemptSuffix": " · attempt {n}",
  "manager.demoAutoSuffix": " · demo auto",
  "manager.awaitingReadback": "Awaiting read-back{wrong}",
  "manager.wrongSuffix": " · {n} wrong detected",
  "manager.doneCount": "{n}/{total} done",
  "manager.readbackRule":
    "Only workers who passed the read-back can tick items — each item is ticked by one person, and the card completes when everyone who ticked has passed.",
  "manager.readbackHistory": "Read-back confirmation history",
  "manager.noAttempts2": "No worker read-back attempts yet.",
  "manager.historyPassed": "passed",
  "manager.historyWrong": "{k} wrong detected → re-explained simpler",
  "manager.attemptFormat": "{name} · {lang} · attempt {n} · {result}",
  "manager.demoAuto": "demo auto",
  "manager.qrTitle":
    "Open the worker screen instantly — scan the QR with a phone (generated on the server, no external service)",
  "manager.qrAlt": "Worker screen QR (Tiếng Việt)",
  "manager.openVi": "🇻🇳 Open the Tiếng Việt worker screen →",
  "manager.openZh": "🇨🇳 Open the 中文 worker screen →",
  "manager.awsTrace": "What AWS did for this instruction",
  "manager.awsStructure": "Structuring: {v}",
  "manager.awsBedrock": "Amazon Bedrock + guard passed",
  "manager.awsBedrockBlocked": "Bedrock blocked (fail-closed) → rules",
  "manager.awsRules": "deterministic rule parser",
  "manager.awsTranslate": "Translation: {v}",
  "manager.awsPending": "pending",
  "manager.awsGuard": "Hallucination guard: {v}",
  "manager.awsGuardBlocked": "{n} blocked",
  "manager.awsGuardClean": "0 violations",
  "manager.awsData": "Data: {v}",
  "manager.awsDataAmplify": "Amplify Data API (RLS)",
  "manager.awsDataFile": "local file store",
  "manager.questionsTitle": "Worker questions (translated for the chef)",
  "manager.questionsEmpty":
    "No questions yet. When a worker asks on the worker screen, the question appears here in the chef's language.",
  "manager.answered": "Answered",
  "manager.pendingAnswer": "Awaiting answer",
  "manager.original": "Original: “{text}”",
  "manager.myAnswer": "My answer: {a}",
  "manager.workerShows": "Shown on worker screen: “{a}”",
  "manager.answerPlaceholder": "Type the answer (English or Korean)",
  "manager.answerAria": "Answer the question",
  "manager.btnSendAnswer": "Send answer",
  "manager.audit": "Audit log · {n} entries",

  // --- Worker ---------------------------------------------------------------
  "worker.loading": "…",
  "worker.eyebrow": "Worker screen · Worker",
  "worker.langGroupAria": "Language",
  "worker.errLoad": "failed to load state",
  "worker.errSave": "failed to save",
  "worker.errAnswerAll": "Please answer every question.",
  "worker.errSubmit": "failed to submit",
  "worker.errAsk": "failed to send question",
  "worker.emptyGloss": "No instruction has been sent yet.",
  "worker.emptySubGloss": "The head chef must send an instruction from the manager screen first.",
  "worker.goManager": "Go to the head chef screen (Manager)",
  "worker.noTrGloss": "Translation is not ready yet.",
  "worker.gHeadline": "Head chef's instruction checklist",
  "worker.gProgress": "Done",
  "worker.gSafety": "Safety warning",
  "worker.gChecklist": "Checklist",
  "worker.gLocked": "Complete the read-back check below before ticking items.",
  "worker.gAllDone": "All items completed ✅",
  "worker.gReadbackTitle": "Read-back (understanding check)",
  "worker.gPassed": "Understanding confirmed ✅",
  "worker.gPassedNote":
    "You answered every understanding-check question correctly. The head chef sees “Understood ✅”.",
  "worker.gReadbackHint":
    "Answer the questions below. If wrong, the app re-explains the fact in simpler words.",
  "worker.gWrongTitle": "Not quite — re-explained",
  "worker.gCorrectAnswer": "Correct answer",
  "worker.gRetry": "Retry",
  "worker.gAskTitle": "Ask the head chef",
  "worker.gAskPlaceholder": "Write a question…",
  "worker.gAskSend": "Send question",
  "worker.gAnswerFrom": "Chef's answer",
  "worker.gWaitingAnswer": "Sent — waiting for the head chef's answer",
  "worker.gAnswerWillShow": "The answer will appear here.",
  "worker.gOriginalKo": "Original Korean",
  "worker.gTextOnly":
    "Text only · large text + icons + checklist (Amazon Polly has no Vietnamese voice)",
  "worker.gListenZh": "Listen in Chinese (Polly cmn-CN / device voice)",
  "worker.gListenVi": "Listen (device voice · vi-VN)",
  "worker.gNoticePolly": "Playing Amazon Polly (cmn-CN)",
  "worker.gNoticeWebZh": "Playing Web Speech (zh-CN)",
  "worker.gNoticeWebVi": "Playing Web Speech (vi-VN · device)",
  "worker.gListenFallback": "No matching voice on this device — read the large text below.",
  "worker.gQuestionLabel": "Worker question",
  "worker.gKoOriginal": "KO",
  "worker.gSubmit": "Check answers",
} as const;

export type StrKey = keyof typeof en;

const ko: Record<StrKey, string> = {
  "common.loading": "불러오는 중…",
  "status.needs_clarification": "확인 필요",
  "status.blocked": "발송 차단",
  "status.ready": "발송 가능",
  "status.sent": "발송됨",
  "status.understood": "이해 확인됨 ✅",
  "status.completed": "완료 ✅",
  "safety.allergy": "알레르기",
  "safety.fire": "화기·가스",
  "safety.knife": "칼",
  "safety.hot": "뜨거움",
  "safety.hygiene": "위생",
  "safety.other": "주의",
  "amb.unit": "단위 확인",
  "amb.time": "시각 확인",
  "amb.vague": "모호한 표현",
  "amb.quantity": "수량 확인",
  "amb.safety": "알레르기 확인",

  "nav.home": "홈",
  "nav.manager": "주방장 화면",
  "nav.worker": "근로자 화면",
  "nav.demo": "15초 데모",
  "nav.aria": "주요 화면",
  "nav.homeAria": "KitchenBridge 홈",
  "uiLang.label": "UI 언어",
  "footer.tagline": "번역은 전달한다. 이해됐는지 확인한다.",
  "footer.demo": "Demo Kitchen (가상 매장·합성 시나리오)",
  "footer.license": "AWS Amplify Your Ideas 2026 · MIT License · Amplify Gen 3 + Bedrock",

  "home.eyebrow": "AWS Amplify Your Ideas 2026 · #workplace-efficiency",
  "home.h1a": "번역은 전달한다.",
  "home.h1bPrefix": "KitchenBridge는 ",
  "home.h1bHighlight": "이해됐는지",
  "home.h1bSuffix": " 확인한다.",
  "home.lead1":
    "한국어 주방 지시를 외국인 조리·홀 근로자의 모국어 체크리스트로 바꾸고, 되읽기로 이해를 확인합니다. ‘두 박스’가 몇 kg인지, ‘6시 전’이 오전인지 오후인지, 알레르기 경고와 충돌하는 작업은 없는지 — KitchenBridge가 이런 빈틈을",
  "home.leadStrong": " 발송 전에",
  "home.lead2": " 짚어 냅니다.",
  "home.ctaDemo": "⚡ 15초 아하 데모 시작",
  "home.ctaManager": "주방장 화면",
  "home.ctaWorker": "근로자 화면 (Tiếng Việt · 中文)",
  "home.chip1": "로그인 없이 체험",
  "home.chip2": "AWS 계정 없이 로컬 데모 동작",
  "home.chip3": "가상 시나리오 3종 + 완료 카드 1종",
  "home.seqTitle": "3분 데모의 아하 시퀀스",
  "home.seq0": "주방장이 한국어 지시 → 앱이 **“양파 1박스 = 몇 kg인가요?”** 하고 되묻습니다.",
  "home.seq1": "베트남어 체크리스트 3개 + ⚠ 땅콩 알레르기 배지가 맨 위에.",
  "home.seq2":
    "**오답은 약 1초 만에 감지 (녹화 실측 1.1초)** → 더 쉬운 말로 재설명 → 통과 → **이해 확인됨 ✅**",
  "home.seq3": "“양파를 얼마나 굵게 썰어요?” → 주방장 화면에 한국어로 도착 → 답하면 카드에 반영.",
  "home.seqGo": "데모 화면으로 이동",
  "home.loopTitle": "폐루프(closed loop) 한눈에",
  "home.loop1t": "한국어 지시 입력",
  "home.loop1d": "점주·주방장이 입력한 주방 지시.",
  "home.loop2t": "구조화 + 모호성 가드",
  "home.loop2d": "수량·단위·시간·장소·안전을 원문에서만 추출. 모호하면 되묻습니다.",
  "home.loop3t": "모국어 체크리스트",
  "home.loop3d": "베트남어·중국어. 원문 한국어 병기, 큰 글씨·큰 체크박스.",
  "home.loop4t": "되읽기 이해 확인",
  "home.loop4d": "틀리면 더 쉬운 말로 다시 설명. 통과해야 ‘이해 확인됨 ✅’.",
  "home.loop5t": "완료 확인 · 양방향 질문",
  "home.loop5d": "직원 질문은 한국어로, 답은 모국어로. 완료율을 점주가 확인.",
  "home.todayTitle": "Demo Kitchen · 오늘의 지시",
  "home.todaySub": "가상 매장의 합성 시나리오입니다. 실제 매장·실제 인물 사례가 아닙니다.",
  "home.aiLabel": "AI: {ai} · 저장소: {data}",
  "home.aiBedrock": "Amazon Bedrock",
  "home.aiDet": "결정적 엔진(데모)",
  "home.dataAmplify": "Amplify Data API",
  "home.dataFile": "로컬 파일",
  "home.errorState": "상태를 불러오지 못했습니다.",
  "home.sourceLabel": "한국어 원문 (주방장 지시)",
  "home.meaningLabel": "영어 요약",
  "home.viewManager": "주방장으로 보기",
  "home.viewWorker": "근로자로 보기",
  "home.loading": "불러오는 중…",
  "home.completedTitle": "완료된 카드 예시 — 김치찌개 10인분 (어제 마감)",
  "home.completedDesc": "발송 → 되읽기 통과 → 체크리스트 2/2 완료. 상태: 이해 확인됨 ✅ → 완료 ✅",
  "home.completedManager": "주방장 화면",
  "home.completedWorker": "근로자 화면",
  "home.whyEyebrow": "왜 필요한가",
  "home.whyTitle": "“고개만 끄덕였고, 이해는 확인하지 않았다.”",
  "home.stat1Value": "169.2만",
  "home.stat1Label": "15세 이상 상주 외국인 (2025.5)",
  "home.stat2Value": "110.9만",
  "home.stat2Label": "외국인 취업자 (역대 최대)",
  "home.stat3Value": "+18.4%",
  "home.stat3Label": "도소매·숙박·음식점업 외국인 취업자 증가 (전년 대비, 2025)",
  "home.statSource":
    "출처: 국가데이터처, 「2025년 이민자 체류실태 및 고용조사 결과」 (2025-12-18 보도자료). 도소매·숙박·음식점업 취업자 22.6만 명(20.4%).",
  "home.invEyebrow": "안전 불변식 · fail-closed",
  "home.invTitle": "안전 지시는 AI가 조용히 틀리는 것을 허용하지 않는다",
  "home.inv1": "AI 초안이 원문에 없는 재료·숫자·단위·시각·장소를 추가하면 가드가 차단한다.",
  "home.inv2": "‘적당히’, ‘한 바가지’, ‘박스’, ‘6시 전’처럼 모호한 단위·시각은 점주 확인 전까지 발송을 차단한다.",
  "home.inv3": "알레르기 경고와 같은 재료를 쓰는 작업이 원문에 함께 있으면 안전 검증 실패로 발송을 차단한다 (fail-closed).",
  "home.inv4": "번역문의 숫자·시간·알레르기를 원문과 역번역 대조해 하나라도 어긋나면 발송을 막는다.",
  "home.inv5": "안전·알레르기 항목은 되읽기(Teach-back)를 필수로 통과해야 ‘이해 확인됨’이 된다.",
  "home.inv6": "되읽기 정답 키는 서버에만 있다 — 모든 API 응답에서 correct/explain을 제거하고 서버가 채점한다.",
  "home.inv7": "되읽기를 통과하지 않은 근로자는 항목을 체크할 수 없다 (DB 트리거 + API 409).",
  "home.archTitle": "아키텍처 (AWS Amplify Gen 3)",
  "home.arch1t": "Next.js 15 · Amplify Gen 3 호스팅",
  "home.arch1d": "App Router(React 19) + Tailwind. AWS Amplify Gen 3(ap-southeast-2)에 실제 배포 — kitchenbridge.amplify.app.",
  "home.arch2t": "PostgreSQL 17 + Auth + Data API(RLS)",
  "home.arch2d": "stores · members · tasks · task_translations · task_readback_keys · confirmations · task_checks · questions · unit_dicts · audits",
  "home.arch3t": "Amazon Bedrock",
  "home.arch3d": "구조화·번역 보조 어댑터(호출 실패 시 결정적 엔진으로 폴백). 모든 출력은 zod + 원문 가드 + 역번역 검증을 통과해야 UI에 표시.",
  "home.arch4t": "Amazon Polly",
  "home.arch4d": "Polly 듣기는 중국어(cmn-CN)만 — 베트남어는 텍스트·아이콘·기기 음성 전용.",
  "home.archNote":
    "지금 보고 있는 화면은 AWS Amplify Gen 3(ap-southeast-2)에 배포된 라이브 앱입니다. 데이터는 Amplify Data API(PostgreSQL 17 + RLS)에 서버 측 SigV4로 저장됩니다. Amazon Bedrock은 한국어 원문 구조화·번역 보조 어댑터로 연결돼 있고 호출 실패 시 결정적 규칙 엔진으로 폴백합니다(제출 시점 계정의 온디맨드 쿼터가 0이라 라이브 요청은 결정적 엔진으로 동작). 영어 지시는 결정적 규칙 파서 + 가드로 처리합니다. Amazon Polly(중국어 cmn-CN 뉴럴) 듣기는 라이브로 동작하며, 실패 시 브라우저 음성으로 대체됩니다.",

  "demo.eyebrow": "3분 데모 · 15초 아하 데모",
  "demo.h1": "15초 아하 데모 — 오답은 약 1초 만에 잡아낸다",
  "demo.sub":
    "주방장 화면과 근로자 화면을 나란히 두고, 모호성 확인 → 베트남어 체크리스트 → **일부러 오답** → 재설명 → 이해 확인 → 질문·답변까지 한 번에 체험하는 15초 아하 데모 챌린지입니다. 녹화 실측 오답 감지 1.1초.",
  "demo.start": "⚡ 15초 아하 데모 시작",
  "demo.resetAll": "↺ 전체 초기화",
  "demo.stageChip": "DEMO STAGE",
  "demo.stageSub": "가상 매장 · 합성 시나리오",
  "demo.timerWrong": "오답 감지 {sec}초",
  "demo.timerIdle": "대기",
  "demo.timerElapsed": "경과 {sec}초",
  "demo.goalMet": "≤ 15초 목표 달성 ✅",
  "demo.goalOver": "15초 초과 — 모델·네트워크 지연 포함",
  "demo.step1": "한국어 지시 → 모호성 확인 질문",
  "demo.step2": "모국어 체크리스트 · 되읽기",
  "demo.step3": "오답 감지 → 더 쉬운 말로 재설명",
  "demo.step4": "정답 통과 → 이해 확인됨 ✅",
  "demo.step5": "근로자 질문 → 한국어 → 답변",
  "demo.idleTitle": "‘⚡ 15초 아하 데모 시작’을 누르세요",
  "demo.idleBody":
    "시나리오 B(양파 2박스 · 김치찌개 1솥 · 땅콩 알레르기)로 시작합니다. ① 모호성 3개 확인 → ② 베트남어 카드 → ③ **일부러 오답** → ④ 약 1초(녹화 실측 1.1초) 만에 오답 감지·재설명 → ⑤ 정답 → 이해 확인됨 ✅ → ⑥ 질문·답변.",
  "demo.managerPanel": "👨‍🍳 주방장 화면 (Manager)",
  "demo.workerPanel": "🧑‍🍳 근로자 화면 (Worker · Tiếng Việt)",
  "demo.safetyReviewed": "— 주방장 확인 완료 ✓",
  "demo.gatePassed": "✓ 발송 게이트 통과 — 발송 가능",
  "demo.gateBlocked": "🚫 발송 차단: {reasons}",
  "demo.understood": "이해 확인됨 ✅",
  "demo.attemptPassed": "{n}차 시도 통과",
  "demo.attemptWrong": "{n}차 시도 오답 {k}개 감지",
  "demo.workerQ": "근로자 질문 (Tiếng Việt): “{q}”",
  "demo.answer": "**답변:** {a}",
  "demo.workerScreenShows": "근로자 화면: “{a}”",
  "demo.awaitingAnswer": "답변 대기 중…",
  "demo.notSent": "발송 전입니다. 왼쪽에서 모호성 확인을 마치면 베트남어 체크리스트가 여기에 나타납니다.",
  "demo.quizEn": "되읽기 확인 질문 — 3문항",
  "demo.wrongEn": "틀림 — 더 쉬운 말로 다시 설명",
  "demo.correctAnswerEn": "정답: {label}",
  "demo.explainEn": "영어 해설: {text}",
  "demo.passedEn": "이해 확인됨 — 재시도에서 통과",
  "demo.chefAnswerEn": "주방장의 답변",
  "demo.waitingChefEn": "주방장의 답변을 기다리는 중…",
  "demo.stepBar1":
    "**1단계 · 주방장** — 모호성 3개(박스·솥·6시)에 매장 기준(10kg · 30인분 · 18:00)을 넣고 안전 확인 후 발송합니다.",
  "demo.stepBar2":
    "**2단계 · 근로자** — 베트남어 체크리스트와 되읽기 3문항. **‘일부러 오답’**을 눌러 오답 감지 장면을 만드세요.",
  "demo.stepBar3":
    "**3단계 · 오답 감지** — 틀린 답을 더 쉬운 말로 다시 설명했습니다. 이제 정답으로 다시 확인합니다. (감지 {sec}초)",
  "demo.stepBar4":
    "**4단계 · 이해 확인됨 ✅** — 주방장 화면 상태가 ‘발송됨’에서 ‘이해 확인됨 ✅’로 바뀌었습니다. 이제 근로자가 질문합니다.",
  "demo.stepBar5":
    "**5단계 · 주방장** — 근로자 질문이 한국어로 도착했습니다. 빠른 답변을 보내세요.",
  "demo.stepBarAnswered": "**답변 완료** — 근로자 화면에 베트남어 답변이 표시됩니다.",
  "demo.stepBarDone":
    "**데모 완료 🎉** — 전체 폐루프(지시 → 구조화 → 확인 → 모국어 → 되읽기 → 질문 → 답)를 한 바퀴 돌았습니다.",
  "demo.btnClarify": "단위·시간 확인 저장 → 안전 확인 → 발송",
  "demo.btnWrong": "✋ 일부러 오답 누르기 (오답 감지 데모)",
  "demo.btnCorrect": "정답으로 다시 확인 → 이해 확인됨 ✅",
  "demo.btnAsk": "근로자 질문 보내기: “Hành tây cắt dày bao nhiêu?” →",
  "demo.btnAnswer": "답변 보내기: “양파는 5mm 정도로 썰어 주세요” →",
  "demo.btnFinish": "데모 마무리 →",
  "demo.btnManager": "주방장 화면 이어서 보기",
  "demo.btnWorker": "근로자 화면 이어서 보기",
  "demo.scenariosTitle": "가상 시나리오 3종 · 현재 차단 상태",
  "demo.scenariosSub":
    "각 카드는 실제로 저장된 데모 지시입니다. “열기”를 누르면 주방장 화면에서 직접 확인할 수 있습니다.",
  "demo.readyAll": "✓ 발송 가능 (모든 게이트 통과)",
  "demo.openManager": "주방장 화면에서 열기",
  "demo.worker": "근로자",
  "demo.guardEyebrow": "AI 환각 가드 · fail-closed",
  "demo.guardTitle": "원문에 없는 재료·수량·시각이 들어오면 즉시 차단",
  "demo.guardCheckBad": "모의 AI 초안(환각 포함) 검사",
  "demo.guardCheckGood": "원문 준수 초안 검사",
  "demo.guardSourceLabel": "원문 (한국어 지시) — 초안과 대조된 원문 단어는 초록으로",
  "demo.guardDraftLabel": "모의 AI 초안 (untrusted)",
  "demo.guardResultLabel": "가드 검사 결과",
  "demo.guardEmpty": "아직 검사하지 않았습니다. “모의 AI 초안(환각 포함) 검사”를 눌러 보세요.",
  "demo.guardDiffLabel": "AI 초안 필드 diff — {fields}개 중 {blocked}개 차단",
  "demo.guardFootnote":
    "→ LLM 초안은 폐기되고 결정적 규칙 파서 결과만 사용됩니다. 안전 지시는 AI가 조용히 틀리는 것을 허용하지 않습니다.",
  "demo.sourceEnLabel": "한국어 원문의 영어 뜻",
  "demo.koOriginalLabel": "한국어 원문",

  "manager.loading": "불러오는 중…",
  "manager.eyebrow": "주방장 · 점주 화면",
  "manager.h1": "지시 구조화 · 확인 · 발송",
  "manager.sub":
    "모호하거나 안전 위험이 있는 지시는 확인을 마칠 때까지 **발송할 수 없습니다 (fail-closed)**.",
  "manager.reset": "↺ 데모 초기화",
  "manager.errLoad": "상태를 불러오지 못했습니다.",
  "manager.errEmpty": "지시 내용을 입력해 주세요.",
  "manager.errCreate": "지시를 구조화하지 못했습니다.",
  "manager.errEmptyAnswer": "답변을 입력해 주세요.",
  "manager.errClarify": "확인 답변을 저장하지 못했습니다.",
  "manager.errAck": "안전 확인을 저장하지 못했습니다.",
  "manager.errSendBlocked": "발송이 차단되었습니다.",
  "manager.errSendAnswer": "답변을 보내지 못했습니다.",
  "manager.newTitle": "새 지시 입력",
  "manager.newSub":
    "한국어로 말하듯 입력하세요. 시나리오 버튼으로 예시를 채울 수 있습니다.",
  "manager.placeholder":
    "예) 양파 두 박스 썰어서 냉장고 2층에 넣고, 김치찌개 한 솥 끓여 놓아라. 6시 전에 끝내고…",
  "manager.btnCreate": "구조화 · 모호성 검사",
  "manager.btnCreating": "구조화 중…",
  "manager.today": "오늘의 지시",
  "manager.customInput": "직접 입력",
  "manager.completedSample": "완료 카드 예시",
  "manager.unitDict": "매장 단위 사전",
  "manager.autoConvert": "자동 변환",
  "manager.unitDictEmpty":
    "아직 저장된 단위가 없습니다. 단위 확인(“양파 1박스 = ??? kg”)에 답하면 여기에 저장되어 다음부터 자동 변환됩니다.",
  "manager.pickHint": "왼쪽에서 지시를 입력하거나 불러오세요.",
  "manager.eyebrowDemo": "Demo 시나리오",
  "manager.plainEyebrow": "직접 입력",
  "manager.parserBedrock": "파서: Amazon Bedrock",
  "manager.parserFallback": "파서: Bedrock 차단 → 규칙",
  "manager.parserRules": "파서: 결정적 규칙",
  "manager.gateOkTitle": "발송 게이트 통과 — 모든 확인·검증 완료",
  "manager.gateOkSub":
    "모호성 0건 · 안전 확인 완료 · 원문 근거 확인 · 베트남어/중국어 역번역 검증 통과",
  "manager.gateBlockedTitle": "발송 차단 (fail-closed)",
  "manager.gateWarnTitle": "확인이 끝날 때까지 발송이 차단됩니다",
  "manager.ambTitle": "확인 필요 질문",
  "manager.ambCount": "{pending}개 대기 / 전체 {total}개",
  "manager.allConfirmed": "모두 확인됨",
  "manager.confirmed": "✓ 확인됨 — {resolution}",
  "manager.answerLabel": "답: “{answer}”",
  "manager.recommended": "{value} (추천)",
  "manager.placeholderUnit": "예: 10 {unit}",
  "manager.placeholderManual": "직접 입력",
  "manager.ariaAnswer": "{term} 확인 답변",
  "manager.btnSaveAnswer": "확인 저장",
  "manager.safetyTitle": "안전 · 알레르기 항목",
  "manager.safetyFailTitle": "안전 검증 실패 — 알레르기 경고와 충돌하는 작업",
  "manager.safetyFailNote":
    "원문을 고쳐 다시 입력하기 전까지 이 지시는 절대 발송할 수 없습니다. (예: ‘새우 볶음밥’ 작업을 빼거나 다른 메뉴로)",
  "manager.source": "원문: “{text}”",
  "manager.readbackRequired": "되읽기 필수",
  "manager.ackCheckbox":
    "**안전·알레르기 항목을 원문대로 확인했습니다.** (이 확인과 되읽기 없이는 발송되지 않습니다)",
  "manager.tasksTitle": "구조화된 작업 카드 ({n})",
  "manager.noTasks": "작업을 찾지 못했습니다. 지시를 다시 입력해 주세요.",
  "manager.factItem": "품목",
  "manager.factQty": "수량",
  "manager.factDeadline": "기한",
  "manager.factLocation": "장소",
  "manager.factDuration": "소요 시간",
  "manager.factNote": "확인 메모",
  "manager.notInSource": "원문에 없음",
  "manager.clarifiedQty": "점주 확인 수량",
  "manager.needAmPm": "→ 오전/오후 확인 필요",
  "manager.sourceClause": "원문 구절: “{text}”",
  "manager.trTitle": "모국어 번역 · 역번역 검증",
  "manager.viVerify": "VI 검증 {status} · {n}개 대조",
  "manager.zhVerify": "ZH 검증 {status} · {n}개 대조",
  "manager.verifyPass": "통과 ✅",
  "manager.verifyFail": "실패 ✗",
  "manager.trEmpty":
    "모호성 확인과 안전 검증을 통과하면 번역·역번역 검증·되읽기 질문이 자동으로 생성됩니다. (현재는 차단 상태)",
  "manager.langVi": "Tiếng Việt · 베트남어",
  "manager.langZh": "简体中文 · 중국어",
  "manager.viMode": "텍스트 전용 (Polly 미지원)",
  "manager.zhMode": "듣기 지원 (Polly cmn-CN)",
  "manager.verifyFailed": "검증 실패: {issues}",
  "manager.sendTitle": "발송 · 진행 상황",
  "manager.hint.needs_clarification": "확인 질문과 안전 확인을 마쳐야 발송 버튼이 열립니다.",
  "manager.hint.blocked": "안전 검증 실패로 차단된 지시는 발송할 수 없습니다.",
  "manager.hint.ready": "모든 게이트를 통과했습니다. 발송 버튼을 누르세요.",
  "manager.hint.sent": "발송됨 — 근로자 화면에서 되읽기 확인을 기다리는 중입니다.",
  "manager.hint.understood": "근로자가 되읽기 이해 확인을 통과했습니다. 체크 완료를 기다립니다.",
  "manager.hint.completed": "모든 체크리스트가 완료되었습니다.",
  "manager.btnSend": "근로자에게 발송하기 →",
  "manager.sending": "발송 중…",
  "manager.sentAt": "발송 시각",
  "manager.checklistProgress": "체크리스트 진행",
  "manager.itemsChecked": "{done}/{total} 항목 체크됨",
  "manager.perWorker": "근로자별 이해 확인 · 완료 현황",
  "manager.noAttempts": "아직 되읽기 시도가 없습니다.",
  "manager.understoodRow": "이해 확인됨 ✅{attempt}{auto}",
  "manager.attemptSuffix": " · {n}차 시도",
  "manager.demoAutoSuffix": " · 데모 자동",
  "manager.awaitingReadback": "되읽기 대기{wrong}",
  "manager.wrongSuffix": " · 오답 {n}개 감지",
  "manager.doneCount": "{n}/{total} 완료",
  "manager.readbackRule":
    "되읽기를 통과한 근로자만 체크할 수 있습니다 — 한 항목은 한 사람이 체크하며, 체크한 사람이 모두 통과하면 카드가 완료됩니다.",
  "manager.readbackHistory": "되읽기 확인 기록",
  "manager.noAttempts2": "아직 근로자의 되읽기 시도가 없습니다.",
  "manager.historyPassed": "통과",
  "manager.historyWrong": "오답 {k}개 감지 → 더 쉬운 말로 재설명",
  "manager.attemptFormat": "{name} · {lang} · {n}차 시도 · {result}",
  "manager.demoAuto": "데모 자동",
  "manager.qrTitle":
    "근로자 화면 즉시 열기 — 휴대폰으로 QR 스캔 (외부 서비스 없이 서버에서 생성)",
  "manager.qrAlt": "근로자 화면 QR (Tiếng Việt)",
  "manager.openVi": "🇻🇳 Tiếng Việt 근로자 화면 열기 →",
  "manager.openZh": "🇨🇳 中文 근로자 화면 열기 →",
  "manager.awsTrace": "이번 지시에서 AWS가 한 일",
  "manager.awsStructure": "구조화: {v}",
  "manager.awsBedrock": "Amazon Bedrock + 가드 통과",
  "manager.awsBedrockBlocked": "Bedrock 차단(fail-closed) → 규칙",
  "manager.awsRules": "결정적 규칙 파서",
  "manager.awsTranslate": "번역: {v}",
  "manager.awsPending": "대기",
  "manager.awsGuard": "환각 가드: {v}",
  "manager.awsGuardBlocked": "{n}건 차단",
  "manager.awsGuardClean": "위반 0건",
  "manager.awsData": "데이터: {v}",
  "manager.awsDataAmplify": "Amplify Data API (RLS)",
  "manager.awsDataFile": "로컬 파일 저장소",
  "manager.questionsTitle": "근로자 질문 (한국어 번역)",
  "manager.questionsEmpty":
    "아직 도착한 질문이 없습니다. 근로자 화면에서 질문하면 여기에 한국어로 표시됩니다.",
  "manager.answered": "답변 완료",
  "manager.pendingAnswer": "답변 대기",
  "manager.original": "원문: “{text}”",
  "manager.myAnswer": "내 답변: {a}",
  "manager.workerShows": "근로자 화면 표시: “{a}”",
  "manager.answerPlaceholder": "한국어로 답변 입력",
  "manager.answerAria": "질문 답변",
  "manager.btnSendAnswer": "답변 보내기",
  "manager.audit": "감사 로그 (audit) · {n}건",

  "worker.loading": "…",
  "worker.eyebrow": "근로자 화면 · Worker",
  "worker.langGroupAria": "Language",
  "worker.errLoad": "failed to load state",
  "worker.errSave": "failed to save",
  "worker.errAnswerAll": "Hãy trả lời tất cả các câu hỏi. / 请回答所有问题。",
  "worker.errSubmit": "failed to submit",
  "worker.errAsk": "failed to send question",
  "worker.emptyGloss": "Chưa có chỉ dẫn nào được gửi. / 还没有收到指令。",
  "worker.emptySubGloss":
    "Bếp trưởng cần gửi chỉ dẫn từ màn hình quản lý trước. / 主厨需要先从管理端发送指令。",
  "worker.goManager": "주방장 화면으로 이동 (Manager)",
  "worker.noTrGloss": "Nội dung chưa sẵn sàng. / 内容尚未准备好。",
  "worker.gHeadline": "Chỉ dẫn của bếp trưởng",
  "worker.gProgress": "Đã xong",
  "worker.gSafety": "Cảnh báo an toàn",
  "worker.gChecklist": "Danh sách kiểm tra",
  "worker.gLocked": "Hoàn thành phần xác nhận hiểu bên dưới trước khi đánh dấu. / 请先完成下方的复述确认，再勾选清单。",
  "worker.gAllDone": "Đã hoàn thành tất cả các mục ✅",
  "worker.gReadbackTitle": "Xác nhận hiểu (đọc lại)",
  "worker.gPassed": "Đã xác nhận hiểu ✅",
  "worker.gPassedNote":
    "Bạn đã trả lời đúng các câu hỏi xác nhận hiểu. Bếp trưởng thấy trạng thái “Đã xác nhận hiểu ✅”.",
  "worker.gReadbackHint":
    "Trả lời các câu hỏi bên dưới. Nếu sai, ứng dụng sẽ giải thích lại bằng câu ngắn hơn.",
  "worker.gWrongTitle": "Chưa đúng — giải thích lại",
  "worker.gCorrectAnswer": "Đáp án đúng / 正确答案",
  "worker.gRetry": "Thử lại",
  "worker.gAskTitle": "Hỏi bếp trưởng",
  "worker.gAskPlaceholder": "Viết câu hỏi bằng tiếng Việt...",
  "worker.gAskSend": "Gửi câu hỏi",
  "worker.gAnswerFrom": "Trả lời của bếp trưởng",
  "worker.gWaitingAnswer": "Đã gửi — đang chờ bếp trưởng trả lời",
  "worker.gAnswerWillShow": "Câu trả lời sẽ hiện ở đây.",
  "worker.gOriginalKo": "Nguyên văn tiếng Hàn",
  "worker.gTextOnly":
    "Chỉ văn bản · Chữ lớn + biểu tượng + danh sách kiểm tra (Amazon Polly không hỗ trợ tiếng Việt)",
  "worker.gListenZh": "Nghe hướng dẫn (中文)",
  "worker.gListenVi": "Nghe (giọng thiết bị · vi-VN)",
  "worker.gNoticePolly": "Amazon Polly (cmn-CN) 재생 중",
  "worker.gNoticeWebZh": "Web Speech (zh-CN) 재생 중",
  "worker.gNoticeWebVi": "Web Speech (vi-VN · thiết bị) 재생 중",
  "worker.gListenFallback": "Thiết bị này không có giọng đọc phù hợp — hãy đọc chữ lớn bên dưới.",
  "worker.gQuestionLabel": "Câu hỏi của nhân viên",
  "worker.gKoOriginal": "KO",
  "worker.gSubmit": "Kiểm tra câu trả lời",
};

export const UI_STRINGS: Record<UiLang, Record<StrKey, string>> = { en, ko };

export type TranslateFn = (key: StrKey, vars?: Record<string, string | number>) => string;

export function formatTemplate(s: string, vars?: Record<string, string | number>): string {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Render `**bold**` markers inside a translated string as <b> elements. */
export function rich(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? <b key={i}>{p.slice(2, -2)}</b> : <Fragment key={i}>{p}</Fragment>,
  );
}

// ------------------------------ context ------------------------------------

interface UiContextValue {
  lang: UiLang;
  setLang: (l: UiLang) => void;
  t: TranslateFn;
  /** Translate a server-generated Korean message into English when the UI is EN. */
  tr: (koText: string) => string;
}

const UiContext = createContext<UiContextValue | null>(null);

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

export function UiProvider({ initialLang, children }: { initialLang: UiLang; children: ReactNode }) {
  const [lang, setLangState] = useState<UiLang>(initialLang);

  const apply = useCallback((l: UiLang, syncUrl: boolean) => {
    setLangState(l);
    try {
      window.localStorage.setItem(UI_STORAGE_KEY, l);
      document.cookie = `${UI_COOKIE}=${l}; path=/; max-age=31536000; SameSite=Lax`;
      document.documentElement.lang = l === "ko" ? "ko" : "en";
      if (syncUrl) {
        const url = new URL(window.location.href);
        url.searchParams.set("ui", l);
        window.history.replaceState(null, "", url.toString());
      }
    } catch {
      /* storage/cookie may be blocked — the in-memory state still switches */
    }
  }, []);

  // On first load: `?ui=en|ko` wins (and is persisted); otherwise a stored choice from
  // localStorage (same browser) is restored if it differs from the SSR cookie.
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const q = normalizeUiLang(url.searchParams.get("ui"));
      if (q) {
        apply(q, false);
        setLangState(q);
        return;
      }
      const stored = normalizeUiLang(window.localStorage.getItem(UI_STORAGE_KEY));
      if (stored && stored !== initialLang) {
        setLangState(stored);
        document.cookie = `${UI_COOKIE}=${stored}; path=/; max-age=31536000; SameSite=Lax`;
        document.documentElement.lang = stored === "ko" ? "ko" : "en";
      } else if (readCookie(UI_COOKIE) !== initialLang) {
        document.cookie = `${UI_COOKIE}=${initialLang}; path=/; max-age=31536000; SameSite=Lax`;
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLang = useCallback(
    (l: UiLang) => {
      apply(l, true);
    },
    [apply],
  );

  const value = useMemo<UiContextValue>(
    () => ({
      lang,
      setLang,
      t: (key, vars) => formatTemplate(UI_STRINGS[lang][key] ?? UI_STRINGS.en[key] ?? key, vars),
      tr: (koText) => (lang === "en" ? translateServerKo(koText) : koText),
    }),
    [lang, setLang],
  );

  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export function useUi(): UiContextValue {
  const ctx = useContext(UiContext);
  if (!ctx) {
    // Should not happen inside the app, but keep a safe EN fallback for isolated renders/tests.
    return {
      lang: "en",
      setLang: () => {},
      t: (key, vars) => formatTemplate(UI_STRINGS.en[key] ?? key, vars),
      tr: (s) => translateServerKo(s),
    };
  }
  return ctx;
}

// ===========================================================================
// English glosses for Korean data (server messages, scenarios, structured tasks)
// ===========================================================================

const EN_ALLERGEN: Record<string, string> = {
  땅콩: "peanut",
  견과류: "tree nuts",
  아몬드: "almond",
  호두: "walnut",
  잣: "pine nut",
  대두: "soy",
  콩: "soy",
  밀가루: "wheat flour",
  밀: "wheat",
  계란: "egg",
  달걀: "egg",
  난류: "egg",
  우유: "milk",
  유제품: "dairy",
  치즈: "cheese",
  버터: "butter",
  생선: "fish",
  고등어: "mackerel",
  연어: "salmon",
  참치: "tuna",
  조개류: "shellfish",
  조개: "clam",
  게: "crab",
  새우: "shrimp",
  오징어: "squid",
  문어: "octopus",
  낙지: "octopus",
  복숭아: "peach",
  토마토: "tomato",
  메밀: "buckwheat",
  참깨: "sesame",
  아황산: "sulfite",
  돼지고기: "pork",
  닭고기: "chicken",
  쇠고기: "beef",
  소고기: "beef",
  키위: "kiwi",
  바나나: "banana",
};

export function enAllergen(ko: string | null | undefined): string {
  if (!ko) return "";
  return EN_ALLERGEN[ko.trim()] ?? enItemName(ko);
}

const EN_ITEM: Record<string, string> = {
  양념재료: "seasoning ingredients",
  "양념 재료": "seasoning ingredients",
  새우볶음밥: "shrimp fried rice",
  "새우 볶음밥": "shrimp fried rice",
  볶음밥: "fried rice",
  김치찌개: "kimchi stew",
  갈비: "galbi",
  돼지고기: "pork",
  양파: "onion",
  땅콩: "peanut",
  새우: "shrimp",
  양념: "seasoning",
  간장: "soy sauce",
  설탕: "sugar",
  마늘: "garlic",
  소금: "salt",
  후추: "pepper",
  참기름: "sesame oil",
  주방바닥: "kitchen floor",
  "주방 바닥": "kitchen floor",
  바닥: "floor",
  반찬: "side dish",
  김치: "kimchi",
  냉동고: "freezer",
  냉장고: "fridge",
  찬물: "cold water",
  물: "water",
  밥: "rice",
  국: "soup",
  고기: "meat",
  감자: "potato",
  배추: "napa cabbage",
  대파: "green onion",
  당근: "carrot",
  계란: "egg",
  달걀: "egg",
  우유: "milk",
  밀가루: "flour",
  호두: "walnut",
  견과류: "tree nuts",
  생선: "fish",
  조개: "clam",
  복숭아: "peach",
  토마토: "tomato",
  메밀: "buckwheat",
  참깨: "sesame",
  콩: "soy",
  리터: "L",
};

export function enItemName(ko: string | null | undefined): string {
  if (!ko) return "";
  const key = ko.replace(/\s+/g, " ").trim();
  if (EN_ITEM[key]) return EN_ITEM[key];
  let out = key;
  const keys = Object.keys(EN_ITEM).sort((a, b) => b.length - a.length);
  for (const k of keys) if (out.includes(k)) out = out.split(k).join(EN_ITEM[k]);
  return out;
}

const EN_ACTION: Record<string, string> = {
  slice: "slice",
  chop: "chop",
  put_in: "put in",
  boil: "boil",
  stirfry: "stir-fry",
  fry: "fry",
  blanch: "blanch",
  thaw: "thaw",
  marinate: "marinate",
  portion: "portion",
  take_out: "take out",
  wash: "wash",
  wipe: "wipe",
  prepare: "prepare",
  cook: "cook",
  heat: "reheat",
  turn_on: "turn on",
  turn_off: "turn off",
};

const EN_ACTION_KO: Record<string, string> = {
  썰기: "slice",
  다지기: "chop",
  끓이기: "boil",
  "염지·재우기": "marinate",
  재우기: "marinate",
  해동하기: "thaw",
  소분하기: "portion",
  볶기: "stir-fry",
  튀기기: "fry",
  데치기: "blanch",
  준비하기: "prepare",
  만들기: "make",
  조리하기: "cook",
  데우기: "reheat",
  씻기: "wash",
  닦기: "wipe",
  꺼내기: "take out",
  넣기: "put in",
  켜기: "turn on",
  끄기: "turn off",
};

const EN_UNIT_SINGULAR: Record<string, string> = {
  박스: "box",
  봉지: "bag",
  솥: "pot",
  인분: "serving",
  개: "piece",
  모: "tray",
  판: "tray",
  바가지: "scoop",
  꼬집: "pinch",
  줌: "handful",
  스푼: "spoon",
  컵: "cup",
  통: "tub",
  망: "net bag",
  케이스: "case",
  포: "pack",
  마리: "fish",
  쪽: "piece",
  근: "geun (600 g)",
  접시: "plate",
  시간: "hour",
  분: "min",
  리터: "L",
  kg: "kg",
  g: "g",
  ml: "ml",
  L: "L",
  box: "box",
  bag: "bag",
  pot: "pot",
  serving: "serving",
  piece: "piece",
  tray: "tray",
  pack: "pack",
  cup: "cup",
  spoon: "spoon",
  pinch: "pinch",
  handful: "handful",
  bunch: "bunch",
  bottle: "bottle",
  can: "can",
  tub: "tub",
  case: "case",
  plate: "plate",
  pan: "pan",
  bowl: "bowl",
};

const EN_UNIT_PLURAL: Record<string, string> = {
  박스: "boxes",
  봉지: "bags",
  솥: "pots",
  인분: "servings",
  개: "pcs",
  모: "trays",
  판: "trays",
  바가지: "scoops",
  꼬집: "pinches",
  줌: "handfuls",
  스푼: "spoons",
  컵: "cups",
  통: "tubs",
  망: "net bags",
  케이스: "cases",
  포: "packs",
  마리: "fish",
  쪽: "pieces",
  근: "geun",
  접시: "plates",
  시간: "hours",
  분: "min",
  리터: "L",
  kg: "kg",
  g: "g",
  ml: "ml",
  L: "L",
  box: "boxes",
  bag: "bags",
  pot: "pots",
  serving: "servings",
  piece: "pieces",
  tray: "trays",
  pack: "packs",
  cup: "cups",
  spoon: "spoons",
  pinch: "pinches",
  handful: "handfuls",
  bunch: "bunches",
  bottle: "bottles",
  can: "cans",
  tub: "tubs",
  case: "cases",
  plate: "plates",
  pan: "pans",
  bowl: "bowls",
};

export function enUnit(unit: string | null | undefined, plural = false): string {
  if (!unit) return "";
  const table = plural ? EN_UNIT_PLURAL : EN_UNIT_SINGULAR;
  return table[unit] ?? unit;
}

const EN_NUM_WORD: Record<string, number> = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 };

function enUnitWord(n: number, unit: string | null | undefined): string {
  const word = enUnit(unit, n !== 1);
  return unit === "박스" && n !== 1 ? "boxes" : unit === "송" ? word : word;
}

/** "10kg" → "10 kg", "30인분" → "30 servings", "오늘 18:00 전" → "before 18:00 today". */
export function enAmount(raw: string): string {
  let s = raw.trim();
  s = s.replace(/^오늘\s+(\d{1,2}:\d{2})\s*전$/, "before $1 today");
  s = s.replace(/(\d+(?:\.\d+)?)\s*(kg|g|ml|mL|L)/g, (_m, n: string, u: string) => `${n} ${u === "mL" ? "ml" : u}`);
  s = s.replace(/(\d+(?:\.\d+)?)\s*(인분|박스|솥|개|봉지)/g, (_m, n: string, u: string) => `${n} ${enUnit(u, Number(n) !== 1)}`);
  s = s.replace(/(\d+)\s*시\s*전/g, "$1 o'clock");
  return s;
}

const EN_VAGUE: Record<string, string> = {
  적당히: "as needed",
  적당량: "as needed",
  조금: "a little",
  약간: "slightly",
  넉넉하게: "generously",
  넉넉히: "generously",
  알맞게: "appropriately",
  대충: "roughly",
  알아서: "as you see fit",
};

export function enLocation(loc: string | null | undefined): string {
  if (!loc) return "";
  let s = loc.trim();
  s = s.replace(/냉장고\s*(\d+)\s*층/, "fridge shelf $1");
  s = s.replace(/냉동고\s*(\d+)\s*층/, "freezer shelf $1");
  s = s.replace(/냉장고/g, "fridge").replace(/냉동고/g, "freezer");
  s = s.replace(/싱크대/g, "sink").replace(/조리대/g, "counter").replace(/선반/g, "shelf").replace(/창고/g, "storage");
  s = s.replace(/보온밥솥/g, "rice warmer").replace(/워머/g, "warmer").replace(/오븐/g, "oven").replace(/튀김기/g, "fryer");
  s = s.replace(/주방 바닥|주방바닥/g, "kitchen floor").replace(/바닥/g, "floor");
  s = s.replace(/(\d+)\s*층/g, "shelf $1");
  return s;
}

export function enDuration(d: string | null | undefined): string {
  if (!d) return "";
  return d
    .replace(/(\d+)\s*분/g, "$1 min")
    .replace(/(\d+)\s*시간/g, "$1 h")
    .replace(/(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*분/g, (_m, w: string) => `${EN_NUM_WORD[w] ?? w} min`)
    .replace(/(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*시간/g, (_m, w: string) => `${EN_NUM_WORD[w] ?? w} h`);
}

export function enDeadlineRaw(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.replace(/(\d{1,2})\s*시\s*전/g, "$1 o'clock").replace(/오전/g, "AM").replace(/오후/g, "PM");
}

export function enNote(note: string | null | undefined): string {
  if (!note) return "";
  const s = note.trim();
  if (s === "갈비 1kg당 양념 100g") return "100 g of seasoning per 1 kg of galbi";
  if (s === "1kg당 100g") return "100 g per 1 kg";
  if (s === "1kg당 간장 50ml · 설탕 20g · 마늘 10g") return "per 1 kg: soy sauce 50 ml · sugar 20 g · garlic 10 g";
  let out = enAmount(s);
  const keys = Object.keys(EN_ITEM).sort((a, b) => b.length - a.length);
  for (const k of keys) if (out.includes(k)) out = out.split(k).join(EN_ITEM[k]);
  return out;
}

export function enAction(code: string, ko?: string | null): string {
  return EN_ACTION[code] ?? (ko ? EN_ACTION_KO[ko] ?? "" : "");
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** One-line English gloss for a structured task item ("Slice onion — 2 boxes (= 20 kg) · by 18:00 · fridge shelf 2"). */
export function enTaskGloss(t: TaskItem): string {
  const action = cap(enAction(t.action_code, t.action_ko) || "handle");
  const item = enItemName(t.item ?? "") || enItemName(t.source_clause);
  const head = [action, item].filter(Boolean).join(" ");
  const bits: string[] = [];
  const q = t.quantity;
  if (q && q.value !== null && q.unit) {
    let qty = `${q.value} ${enUnit(q.unit, q.value !== 1)}`;
    if (q.normalized && q.normalized.note) qty += ` (= ${q.normalized.value} ${enUnit(q.normalized.unit, q.normalized.value !== 1)})`;
    if (q.clarified) qty += " (clarified)";
    bits.push(qty);
  } else if (q?.raw) {
    bits.push(enAmount(q.raw));
  }
  if (t.deadline) {
    if (t.deadline.time) bits.push(`by ${t.deadline.time}`);
    else bits.push(`by ${enDeadlineRaw(t.deadline.raw)}${t.deadline.needs_am_pm ? " (AM/PM unclear)" : ""}`);
  }
  if (t.duration_ko) bits.push(enDuration(t.duration_ko));
  if (t.location) bits.push(enLocation(t.location));
  if (t.note_ko) bits.push(enNote(t.note_ko));
  return bits.length ? `${head} — ${bits.join(" · ")}` : head;
}

/** English gloss for a worker checklist step (looked up by task item id). */
export function enStepGloss(task: PublicTaskRecord, taskItemId: string): string {
  const t = task.structured.tasks.find((x) => x.id === taskItemId);
  return t ? enTaskGloss(t) : "";
}

/** English gloss for a translated safety banner (matched by safety id). */
export function enSafetyGloss(task: PublicTaskRecord, safetyId: string): string {
  const s = task.structured.safety.find((x) => x.id === safetyId);
  return s ? translateServerKo(s.text_ko) : "";
}

export function scenarioTitleEn(key: string | null | undefined, koTitle?: string | null): string {
  if (key) {
    const sc = DEMO_SCENARIOS.find((s) => s.key === key);
    if (sc) return sc.en.title;
    if (key === COMPLETED_SAMPLE.key) return COMPLETED_SAMPLE.enTitle;
  }
  return koTitle ?? "";
}

export function scenarioSummaryEn(key: string | null | undefined): string {
  if (!key) return "";
  const sc = DEMO_SCENARIOS.find((s) => s.key === key);
  if (sc) return sc.en.source_summary;
  if (key === COMPLETED_SAMPLE.key) return COMPLETED_SAMPLE.enSummary;
  return "";
}

// ---------------------- server Korean text → English ----------------------

const EN_UNIT_DICT = "매장 단위 사전";

function translateIssue(s: string): string {
  return s
    .replace(/^단계 수 불일치 \((.+)\)$/, "step count mismatch ($1)")
    .replace(/^작업 누락: (.+)$/, (_m, t: string) => `missing task: ${enItemName(t)}`)
    .replace(/^수량 불일치: (.+)$/, (_m, t: string) => `quantity mismatch: ${enItemName(t)}`)
    .replace(/^단위 변환 불일치: (.+)$/, (_m, t: string) => `unit conversion mismatch: ${enItemName(t)}`)
    .replace(/^시간 불일치: (.+)$/, (_m, t: string) => `time mismatch: ${enItemName(t)}`)
    .replace(/^장소 불일치: (.+)$/, (_m, t: string) => `location mismatch: ${enItemName(t)}`)
    .replace(/^품목 불일치: (.+)$/, (_m, t: string) => `item mismatch: ${enItemName(t)}`)
    .replace(/^안전 항목 누락: (.+)$/, (_m, t: string) => `missing safety item: ${enSafetyText(t)}`)
    .replace(/^알레르기 번역 불일치: (.+)$/, (_m, t: string) => `allergen translation mismatch: ${enAllergen(t)}`)
    .replace(/^안전 항목 번역 불일치: (.+)$/, (_m, t: string) => `safety item translation mismatch: ${enSafetyText(t)}`);
}

/** Translate a parser safety text like "땅콩 알레르기 — 땅콩 함유 재료·메뉴 절대 금지". */
export function enSafetyText(koText: string): string {
  const t = koText.trim();
  const m = t.match(/^(.+?) 알레르기 — (.+?) 함유 재료·메뉴 절대 금지$/);
  if (m) {
    const a = enAllergen(m[1]);
    return `${cap(a)} allergy — NEVER use or serve any ingredient or dish containing ${a}`;
  }
  const map: Record<string, string> = {
    "알레르기 주의 — 원문에서 재료를 특정하지 못했습니다 (점주 확인 필요)":
      "Allergy caution — the allergen could not be identified in the source (manager confirmation needed)",
    "화기·가스 주의 — 불 조심, 사용 후 끄기": "Fire & gas — mind the flame; turn off after use",
    "칼 주의 — 베이지 않게 조심": "Knife — be careful not to cut yourself",
    "뜨거움 주의 — 화상 조심": "Hot — risk of burns",
    "위생 — 손 씻기·장갑 착용": "Hygiene — wash hands, wear gloves",
  };
  if (map[t]) return map[t];
  return t;
}

/**
 * Translate deterministic server-generated Korean UI text into English for the EN UI.
 * Unmatched text falls back to the original (the Korean source quote stays visible anyway).
 */
export function translateServerKo(input: string): string {
  if (!input) return input;
  const t = input.trim();

  // Safety texts
  if (t.includes("알레르기 — ") && t.endsWith("절대 금지")) return enSafetyText(t);
  if (t === "알레르기 주의 — 원문에서 재료를 특정하지 못했습니다 (점주 확인 필요)" ||
      t === "화기·가스 주의 — 불 조심, 사용 후 끄기" ||
      t === "칼 주의 — 베이지 않게 조심" ||
      t === "뜨거움 주의 — 화상 조심" ||
      t === "위생 — 손 씻기·장갑 착용") return enSafetyText(t);

  // Ambiguity questions
  if (t === "알레르기 주의 대상 재료가 무엇인가요? (원문에서 재료를 특정하지 못했습니다)") {
    return "Which ingredient is the allergy warning about? (The source does not name the allergen)";
  }
  {
    const m = t.match(/^(.+?) 1(.+?) = 몇 (.+?)인가요\? \(매장마다 단위가 다릅니다\)$/);
    if (m) {
      const item = enItemName(m[1]) || m[1];
      const unit = m[2];
      const base = enUnit(m[3], true) || m[3];
      return `How many ${base} is 1 ${enUnit(unit) || unit} (${unit}) of ${item}? (Store units vary)`;
    }
  }
  {
    const m = t.match(/^‘(.)’ — 매장 기준 수량을 알려 주세요\. \(예: 1kg당 몇 g 또는 몇 ml\)$/);
    if (m) {
      const term = m[1];
      const gloss = EN_VAGUE[term] ?? "";
      return `‘${term}${gloss ? ` (${gloss})` : ""}’ — please give the store's standard amount. (e.g. how many g or ml per 1 kg)`;
    }
  }
  {
    const m = t.match(/^‘(.+?)’ 작업의 수량이 원문에 없습니다\. 몇 개\/몇 인분인가요\?$/);
    if (m) return `The source gives no quantity for ‘${enItemName(m[1])}’. How many pieces / servings?`;
  }
  {
    const m = t.match(/^‘(.+?)’은 오늘 (.+?) 전인가요, 오늘 (.+?) 전인가요\?$/);
    if (m) return `Does ‘${enDeadlineRaw(m[1])}’ mean before ${m[2]} today, or before ${m[3]} today?`;
  }
  {
    const m = t.match(/^오늘 (\d{2}:\d{2}) 전$/);
    if (m) return `before ${m[1]} today`;
  }
  if (/^.+ 알레르기$/.test(t)) return `${cap(enAllergen(t.replace(/\s*알레르기$/, "")))} allergy`;
  {
    const m = t.match(/^확인 수량: (.+)$/);
    if (m) return `Confirmed quantity: ${enAmount(m[1])}`;
  }
  {
    // unit dictionary label: "1박스 = 10kg (양파)" / "1솥 = 30인분 (김치찌개)"
    const m = t.match(/^1(.+?) = ([\d.]+)(.+?)(?:\s*\((.+)\))?$/);
    if (m && EN_UNIT_SINGULAR[m[1]] !== undefined && /[가-힣]/.test(m[1])) {
      const unit = enUnit(m[1]);
      const baseUnit = enUnit(m[3], Number(m[2]) !== 1) || m[3];
      const item = m[4] ? ` (${enItemName(m[4])})` : "";
      return `1 ${unit} (${m[1]}) = ${m[2]} ${baseUnit}${item}`;
    }
  }
  if (t === EN_UNIT_DICT) return "Store unit dictionary";

  // Safety conflict message
  {
    const m = t.match(
      /^알레르기 경고\((.+?)\)와 같은 재료를 쓰는 작업 ‘(.+?)’이\(가\) 원문에 함께 있습니다\. 원문을 확인해 다시 보내야 합니다\.$/,
    );
    if (m) {
      const allergen = enAllergen(m[1]);
      const title = enKoreanPhrase(m[2]);
      return `The allergy warning (${allergen}) and a task using the same ingredient (‘${title}’) appear together in the source. Review the source and resubmit.`;
    }
  }

  // Gate reasons
  if (t === "작업이 감지되지 않았습니다. 지시를 다시 입력해 주세요.")
    return "No task could be detected. Please enter the instruction again.";
  {
    const m = t.match(/^원문에 없는 내용 (\d+)건이 감지되어 발송을 차단했습니다\.$/);
    if (m) return `${m[1]} item(s) not found in the source were detected — sending is blocked.`;
  }
  {
    const m = t.match(/^모호한 항목 (\d+)개를 먼저 확인해야 보낼 수 있습니다\.$/);
    if (m) return `${m[1]} ambiguous item(s) must be clarified before sending.`;
  }
  if (t === "안전·알레르기 항목을 확인했다고 체크해야 발송할 수 있습니다.")
    return "Please tick that you have reviewed the safety/allergy items before sending.";
  if (t === "번역·역번역 검증이 아직 완료되지 않았습니다.")
    return "Translation and back-translation verification are not complete yet.";
  {
    const m = t.match(/^역번역 검증 실패 — (.+)$/);
    if (m) {
      const issues = m[1].split(/,\s*/).map(translateIssue).join(", ");
      return `Back-translation verification failed — ${issues}`;
    }
  }

  // Read-back question prompts (prompt_ko)
  if (t === "몇 시 전까지 끝내야 하나요?") return "By what time must this be finished?";
  if (t === "오늘 절대 내보내면 안 되는 재료는 무엇인가요?")
    return "Which ingredient must NEVER be served today?";
  if (t === "화기·가스 사용 시 주의할 점은 무엇인가요?")
    return "What should you watch out for with fire / gas?";
  if (t === "칼을 사용할 때 주의할 점은 무엇인가요?")
    return "What should you watch out for when using a knife?";
  if (t === "뜨거운 것(화상) 주의사항은 무엇인가요?")
    return "What is the caution for hot items (burns)?";
  if (t === "위생을 위해 무엇을 해야 하나요?") return "What must you do for hygiene?";
  if (t === "오늘 꼭 주의해야 할 안전 항목은 무엇인가요?")
    return "Which safety item must you pay attention to today?";
  if (t === "가장 먼저 할 작업은 무엇인가요?") return "What is the task to do first?";
  {
    const m = t.match(/^‘(.+?)’은\(는\) 몇 (.+?)인가요\?$/);
    if (m) return `How many ${enUnit(m[2], true) || m[2]} of ‘${enItemName(m[1])}’?`;
  }

  // Read-back explanations (explain_ko)
  {
    const m = t.match(/^기한은 (.+?)까지입니다\.$/);
    if (m) return `The deadline is ${m[1]}.`;
  }
  {
    const m = t.match(/^(.+?) 알레르기: (.+?) 들어간 재료는 절대 사용·출품 금지입니다\.$/);
    if (m) {
      const a = enAllergen(m[1]);
      return `${cap(a)} allergy: never use or serve any ingredient containing ${a}.`;
    }
  }
  {
    const m = t.match(/^(.+?): (.+?)입니다\.$/);
    if (m) return `${cap(enItemName(m[1]))}: ${enAmount(m[2])}.`;
  }

  // Grounding guard verdicts / messages
  if (t === "BLOCKED — 원문에 없는 내용(fail-closed)") return "BLOCKED — content not in the source (fail-closed)";
  if (t === "PASSED — 원문과 일치") return "PASSED — matches the source";
  if (t === "AI 초안이 스키마 검증을 통과하지 못했습니다 (fail-closed).")
    return "The AI draft failed schema validation (fail-closed).";
  {
    const m = t.match(/^원문에 없는 식재료 ‘(.+)’$/);
    if (m) return `Ingredient not in the source ‘${enItemName(m[1]) || m[1]}’`;
  }
  {
    const m = t.match(/^원문에 없는 수량 ‘(.+)’$/);
    if (m) return `Quantity not in the source ‘${m[1]}’`;
  }
  {
    const m = t.match(/^원문에 없는 수량 값 ‘(.+)’$/);
    if (m) return `Quantity value not in the source ‘${m[1]}’`;
  }
  {
    const m = t.match(/^원문에 없는 단위 ‘(.+)’$/);
    if (m) return `Unit not in the source ‘${m[1]}’`;
  }
  {
    const m = t.match(/^원문에 없는 시각 ‘(.+)’$/);
    if (m) return `Time not in the source ‘${m[1]}’`;
  }
  {
    const m = t.match(/^시각 형식이 올바르지 않습니다 ‘(.+)’$/);
    if (m) return `Invalid time format ‘${m[1]}’`;
  }
  {
    const m = t.match(/^원문에 없는 장소 ‘(.+)’$/);
    if (m) return `Location not in the source ‘${enLocation(m[1])}’`;
  }
  {
    const m = t.match(/^제목의 숫자 ‘(.+)’이\(가\) 원문에 없습니다$/);
    if (m) return `Number in the title ‘${m[1]}’ is not in the source`;
  }

  // Known demo phrases (worker questions translated to Korean, canned answers)
  const phraseMap: Record<string, string> = {
    "양파를 얼마나 굵게 썰어요?": "How thick should the onions be sliced?",
    "양파는 5mm 정도로 썰어 주세요": "Slice the onions about 5 mm thick",
    "18시 전까지 끝내 주세요": "Please finish before 18:00",
    "설탕은 넣지 마세요": "Do not add sugar",
    "네, 그렇게 해 주세요": "Yes, please do it that way",
    "손은 싱크대 옆 세면대에서 씻어 주세요": "Wash your hands at the basin next to the sink",
    "양파를 5mm 정도로 썰어 주세요": "Slice the onions about 5 mm thick",
  };
  if (phraseMap[t]) return phraseMap[t];

  // Parser / pipeline error fallbacks (surfaced in alerts)
  const errMap: Record<string, string> = {
    "시각을 입력해 주세요. 예: 오늘 18:00 전": "Please enter a time. e.g. today before 18:00",
    "알레르기 대상 재료를 입력해 주세요. 예: 땅콩": "Please enter the allergen ingredient. e.g. peanut",
    "수량을 숫자로 입력해 주세요. 예: 10인분": "Please enter the quantity as a number. e.g. 10 servings",
    "숫자와 단위를 입력해 주세요. 예: 10kg": "Please enter a number and unit. e.g. 10kg",
    "0보다 큰 숫자를 입력해 주세요.": "Please enter a number greater than 0.",
    "지시 내용을 입력해 주세요.": "Please enter an instruction.",
    "답변을 입력해 주세요.": "Please enter an answer.",
    "확인 항목을 찾을 수 없습니다.": "Clarification item not found.",
    "되읽기 질문이 아직 준비되지 않았습니다.": "The read-back questions are not ready yet.",
    "주방장이 발송한 뒤에만 되읽기 확인을 할 수 있습니다.": "The read-back check is available only after the head chef sends the instruction.",
    "발송된 지시에서만 체크할 수 있습니다.": "You can tick items only on a sent instruction.",
    "되읽기 이해 확인을 통과한 뒤에만 체크할 수 있습니다.": "You can tick items only after passing your read-back check.",
    "다른 근로자가 체크한 항목은 해제할 수 없습니다.": "Another worker's ticked item cannot be unticked.",
    "작업 항목을 찾을 수 없습니다.": "Task item not found.",
    "작업을 찾을 수 없습니다.": "Task not found.",
    "질문을 찾을 수 없습니다.": "Question not found.",
    "주방장이 발송한 뒤에만 질문할 수 있습니다.": "Questions can be asked only after the head chef sends the instruction.",
    "자동 응답 모드는 시드된 데모 시나리오에서만 사용할 수 있습니다.": "Auto-answer mode is available only for seeded demo scenarios.",
    "질문 내용을 입력해 주세요.": "Please enter a question.",
    "발송 차단": "Send blocked",
  };
  if (errMap[t]) return errMap[t];

  // Phrases like a task title: "새우 볶음밥 10인분 만들기"
  return enKoreanPhrase(t);
}

/** Best-effort English gloss of a short Korean phrase (task titles, notes). */
export function enKoreanPhrase(ko: string): string {
  if (!ko) return ko;
  // Task-title shape: "새우 볶음밥 10인분 만들기" → "Make shrimp fried rice — 10 servings"
  {
    const m = ko.trim().match(/^(.+?)\s+((?:\d+|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:인분|박스|솥|개|봉지))\s+(.+)$/);
    if (m) {
      const act = EN_ACTION_KO[m[3].trim()] ?? m[3].trim();
      const numWord: Record<string, number> = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 };
      const qtyRaw = /^\d/.test(m[2]) ? m[2] : m[2].replace(/^(\S+)\s+/, (_s, w: string) => `${numWord[w] ?? w} `);
      return `${cap(act)} ${enItemName(m[1])} — ${enAmount(qtyRaw)}`;
    }
  }
  let out = ko;
  const itemKeys = Object.keys(EN_ITEM).sort((a, b) => b.length - a.length);
  for (const k of itemKeys) if (out.includes(k)) out = out.split(k).join(EN_ITEM[k]);
  const actionKeys = Object.keys(EN_ACTION_KO).sort((a, b) => b.length - a.length);
  for (const k of actionKeys) if (out.includes(k)) out = out.split(k).join(EN_ACTION_KO[k]);
  out = out
    .replace(/(\d+|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(인분|박스|솥|개|봉지)/g, (_m, n: string, u: string) => {
      const num = /^\d+$/.test(n) ? Number(n) : EN_NUM_WORD[n] ?? n;
      return `${num} ${enUnit(u, num !== 1)}`;
    })
    .replace(/(\d+(?:\.\d+)?)\s*(kg|g|ml|L)/g, "$1 $2")
    .replace(/두\s*박스/g, "2 boxes")
    .replace(/한\s*솥/g, "1 pot")
    .replace(/오늘/g, "today")
    .replace(/절대/g, "never")
    .replace(/조심/g, "careful")
    .replace(/그다음|그리고|먼저/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return out || ko;
}

/** English label for the grounding-diff field chips. */
export function enGuardFieldLabel(label: string): string {
  const map: Record<string, string> = { 재료: "Ingredient", 수량: "Quantity", 시간: "Time", 장소: "Location", 제목: "Title" };
  return map[label] ?? label;
}

// ------------------ reverse glosses for vi/zh worker options ------------------

const REVERSE_PHRASES: [string, string][] = [
  // full safety sentences (vi / zh)
  ["Cẩn thận lửa / bếp gas. Tắt bếp sau khi dùng.", "Fire & gas: turn off after use"],
  ["注意明火/燃气。使用后关闭炉火。", "Fire & gas: turn off after use"],
  ["Cẩn thận dao — tránh bị cắt.", "Knife: avoid cuts"],
  ["小心刀 — 避免切伤。", "Knife: avoid cuts"],
  ["Cẩn thận bỏng — đồ nóng.", "Hot: risk of burns"],
  ["小心烫伤 — 高温。", "Hot: risk of burns"],
  ["Vệ sinh: rửa tay sạch trước khi làm.", "Hygiene: wash hands before starting"],
  ["卫生：操作前先洗手。", "Hygiene: wash hands before starting"],
  ["Chú ý an toàn.", "Safety caution"],
  ["注意安全。", "Safety caution"],
  ["Cảnh báo dị ứng — tuyệt đối không đưa ra món có chất gây dị ứng.", "Allergy warning — never serve a dish containing an allergen"],
  ["过敏警告 — 绝对禁止出品含过敏原的菜品。", "Allergy warning — never serve a dish containing an allergen"],
  // phrases
  ["tuyệt đối KHÔNG dùng hoặc đưa ra món có", "never use or serve anything containing"],
  ["tuyệt đối KHÔNG dùng", "never use"],
  ["绝对禁止使用或出品含", "never use or serve anything containing"],
  ["的菜品", ""],
  ["Dị ứng", "Allergy:"],
  ["过敏：", "Allergy:"],
  ["Trước ", "before "],
  [" 前", " before"],
  // units
  ["thùng", "boxes"], ["túi", "bags"], ["nồi", "pots"], ["phần", "servings"], ["cái", "pcs"], ["khay", "tray"], ["gói", "packs"], ["lít", "L"], ["muỗng", "spoon"], ["bát", "cup"],
  ["箱", "boxes"], ["袋", "bags"], ["锅", "pots"], ["份", "servings"], ["个", "pcs"], ["板", "tray"], ["包", "packs"], ["公斤", "kg"], ["克", "g"], ["毫升", "ml"], ["升", "L"],
  // items
  ["nguyên liệu gia vị", "seasoning ingredients"], ["gia vị", "seasoning"], ["hành tây", "onion"], ["canh kimchi", "kimchi stew"], ["sườn nướng", "galbi"], ["cơm rang tôm", "shrimp fried rice"], ["cơm rang", "fried rice"], ["đậu phộng", "peanut"], ["tôm", "shrimp"], ["thịt heo", "pork"], ["nước tương", "soy sauce"], ["đường", "sugar"], ["tỏi", "garlic"], ["muối", "salt"], ["tiêu", "pepper"], ["dầu mè", "sesame oil"], ["khoai tây", "potato"], ["cà rốt", "carrot"], ["trứng", "egg"], ["sữa", "milk"], ["bột mì", "flour"], ["nước", "water"], ["sàn bếp", "kitchen floor"], ["tủ đông", "freezer"], ["tủ lạnh", "fridge"], ["cá", "fish"], ["thịt", "meat"], ["cơm", "rice"], ["canh", "soup"], ["kimchi", "kimchi"], ["rau", "vegetables"],
  ["调料材料", "seasoning ingredients"], ["调料", "seasoning"], ["洋葱", "onion"], ["泡菜汤", "kimchi stew"], ["烤排骨", "galbi"], ["虾仁炒饭", "shrimp fried rice"], ["炒饭", "fried rice"], ["花生", "peanut"], ["虾", "shrimp"], ["猪肉", "pork"], ["酱油", "soy sauce"], ["白糖", "sugar"], ["大蒜", "garlic"], ["盐", "salt"], ["胡椒", "pepper"], ["香油", "sesame oil"], ["土豆", "potato"], ["胡萝卜", "carrot"], ["鸡蛋", "egg"], ["牛奶", "milk"], ["面粉", "flour"], ["水", "water"], ["厨房地板", "kitchen floor"], ["冷冻室", "freezer"], ["冰箱", "fridge"], ["鱼", "fish"], ["肉", "meat"], ["米饭", "rice"], ["汤", "soup"], ["泡菜", "kimchi"],
  // actions
  ["cắt thái", "slice"], ["băm nhỏ", "chop"], ["nấu chín", "boil"], ["xào", "stir-fry"], ["chiên", "fry"], ["trần", "blanch"], ["rã đông", "thaw"], ["ướp gia vị", "marinate"], ["chia phần", "portion"], ["lấy ra", "take out"], ["rửa", "wash"], ["lau", "wipe"], ["chuẩn bị", "prepare"], ["nấu", "cook"], ["hâm nóng", "reheat"], ["bật", "turn on"], ["tắt", "turn off"], ["cho vào", "put in"],
  ["切片", "slice"], ["切碎", "chop"], ["煮", "boil"], ["炒", "stir-fry"], ["油炸", "fry"], ["焯水", "blanch"], ["解冻", "thaw"], ["腌制", "marinate"], ["分装", "portion"], ["取出", "take out"], ["清洗", "wash"], ["擦拭", "wipe"], ["准备", "prepare"], ["烹调", "cook"], ["加热", "reheat"], ["打开", "turn on"], ["关闭", "turn off"], ["放入", "put in"],
];

const QUICK_Q_EN: Record<string, string> = {
  "Hành tây cắt dày bao nhiêu?": "How thick should I slice the onion?",
  "Tôi có thể rửa tay ở đâu?": "Where can I wash my hands?",
  "Bao giờ thì xong?": "When is it due?",
  "Có được cho thêm đường không?": "Can I add sugar?",
  "洋葱要切多厚？": "How thick should the onion be sliced?",
  "洗手在哪里？": "Where should I wash my hands?",
  "几点前要完成？": "By what time must it be finished?",
  "可以加糖吗？": "Can I add sugar?",
};

/** English gloss for a canned worker question (vi/zh). */
export function enQuickQuestion(q: string): string {
  return QUICK_Q_EN[q] ?? enWorkerLabel(q);
}

const OPTION_UNIT_EN: Record<string, [string, string]> = {
  thùng: ["box", "boxes"], túi: ["bag", "bags"], nồi: ["pot", "pots"], phần: ["serving", "servings"],
  cái: ["piece", "pieces"], khay: ["tray", "trays"], gói: ["pack", "packs"], lít: ["L", "L"],
  箱: ["box", "boxes"], 袋: ["bag", "bags"], 锅: ["pot", "pots"], 份: ["serving", "servings"],
  个: ["piece", "pieces"], 板: ["tray", "trays"], 包: ["pack", "packs"], 升: ["L", "L"],
  公斤: ["kg", "kg"], 克: ["g", "g"], 毫升: ["ml", "ml"],
};

/** Best-effort English gloss for a Vietnamese/Chinese read-back option label. */
export function enWorkerLabel(label: string): string {
  if (!label) return "";
  let out = label;
  if (/^Trước\s+\d{2}:\d{2}$/.test(out)) return out.replace(/^Trước\s+/, "Before ");
  if (/^\d{2}:\d{2}\s*前$/.test(out)) return "Before " + out.replace(/\s*前$/, "");
  // Quantity options: "1 thùng (10 kg)" → "1 box (10 kg)", "2箱 (20公斤)" → "2 boxes (20 kg)"
  {
    const mu = out.match(/^(\d+)\s*(thùng|túi|nồi|phần|cái|khay|gói|lít|箱|袋|锅|份|个|板|包|升|公斤|克|毫升)(.*)$/);
    if (mu) {
      const n = Number(mu[1]);
      const pair = OPTION_UNIT_EN[mu[2]];
      if (pair) {
        let rest = mu[3]
          .replace(/（/g, "(")
          .replace(/）/g, ")")
          .replace(/公斤/g, "kg")
          .replace(/份/g, "servings")
          .replace(/克/g, "g")
          .replace(/毫升/g, "ml")
          .replace(/升/g, "L")
          .replace(/phần/g, "servings")
          .replace(/(\d)(kg|g|ml|L)\b/g, "$1 $2")
          .replace(/\(/g, " (")
          .replace(/\s+/g, " ")
          .trim();
        return `${n} ${n === 1 ? pair[0] : pair[1]}${rest ? ` ${rest}` : ""}`;
      }
    }
  }
  if (out === "Cẩn thận lửa / bếp gas. Tắt bếp sau khi dùng.") return "Fire & gas: turn off after use";
  if (out === "注意明火/燃气。使用后关闭炉火。") return "Fire & gas: turn off after use";
  for (const [needle, eng] of REVERSE_PHRASES) {
    if (needle === "tuyệt đối KHÔNG dùng hoặc đưa ra món có" || needle === "绝对禁止使用或出品含") {
      out = out.split(needle).join(eng);
      continue;
    }
    if (out.includes(needle)) out = out.split(needle).join(eng);
  }
  // clean up remaining connector words from the allergy templates
  out = out
    .replace(/Dị ứng\s*/g, "Allergy: ")
    .replace(/过敏：/g, "Allergy: ")
    .replace(/\s*的菜品。?/g, "")
    .replace(/\.\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return out;
}
