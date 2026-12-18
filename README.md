# KitchenBridge

![Next.js 15](https://img.shields.io/badge/Next.js-15-000?logo=nextdotjs&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white) ![AWS Amplify Gen 3](https://img.shields.io/badge/AWS%20Amplify-Gen%203-FF9900?logo=awsamplify&logoColor=white) ![Amazon Bedrock](https://img.shields.io/badge/Amazon-Bedrock-232F3E?logo=amazonaws&logoColor=white) ![tests 28/28](https://img.shields.io/badge/tests-28%2F28%20passing-1b6b45) ![E2E 190/190](https://img.shields.io/badge/Playwright%20E2E-190%2F190%20passing-1b6b45) ![License MIT](https://img.shields.io/badge/license-MIT-1b6b45)

**번역은 전달한다. KitchenBridge는 이해됐는지 확인한다.**
**Don't just translate. Verify the handoff.**

A closed-loop kitchen shift communication app for Korean restaurants with multilingual staff.
A manager's typed **Korean or English** instruction becomes a **structured task card** (English text is parsed
by a deterministic rule parser — `src/lib/parser-en.ts`), an **ambiguity/unit guard** asks the manager back
before anything is sent, the worker gets a **large-type checklist in Vietnamese or Chinese** with an English
gloss (the source-language original is shown only in 한국어 UI mode), and must pass a **teach-back (read-back)
check** before the manager sees **"Understanding confirmed ✅"**.

**100% English EN mode (default).** With the default `EN` UI language and the default English seed, `/`, `/demo`,
`/manager` and `/worker` show **zero Hangul** in the verified test flow — the only exception is the `한국어` label of the `EN | 한국어` toggle (verified by a
Playwright DOM scanner: 190 E2E checks, 33 scans, 0 leaks). Data language and UI language are separate: the
default seed is English, the public `POST /api/demo/reset` always restores the **English** seed (the Korean
`{"lang":"ko"}` seed is operator-token only on the hosted app and open only on a local file store), and
switching the UI language never resets data. `*_ko` field names hold the source-language text (`tasks.source_lang` =
`ko`|`en`). English-source instructions run on the deterministic rule engine; Amazon Bedrock is configured for the
Korean-source path only and currently falls back to the deterministic rules (the account's on-demand quota is 0; said so honestly in the "What AWS did" trace).

> ### ⚡ Try the 15-second aha demo — live now
> **Live app (AWS Amplify Gen 3):** https://kitchenbridge.amplify.app → **`/demo`** → press **"⚡ Start the 15-second aha demo"**.
> **UI language:** English by default (`EN`) for the global AWS Amplify Your Ideas judges — flip **`EN | 한국어`** in the header (top right) to switch the whole UI to Korean instantly (cookie + localStorage + `?ui=en|ko`). In EN mode the seeded chef instructions are English (the Korean originals appear only in the operator-seeded 한국어 demo); the Vietnamese/Chinese worker checklists stay as written, paired with plain-English glosses.
> Local: `npm install && npm run dev` → `/demo`. (The earlier preview URL is not maintained.)
> The live demo's **"Wrong answer caught"** timer measured **1.1 s** from submitting the wrong answer to the re-explanation in the recorded live run; the live 1.1 s measurement and waveform checks are recorded in `deliverables/video-assets/verification/VERIFICATION.md` (the local E2E report `screenshots/e2e-report.json` covers local round-trip timings only).
> The live deployment runs on Amplify Data API (PostgreSQL 17 + RLS, server-side SigV4) with the deterministic engine (the Bedrock integration is connected, but the account's on-demand Bedrock quota was 0 at submission, so every live LLM call falls back to the rules engine; English instructions are always deterministic).

<p align="center">
  <img src="screenshots/en-07-demo-step3-wrong-detected-desktop-1440.png" alt="15-second aha demo (EN) — wrong read-back answer caught and re-explained" width="820" />
</p>

**What makes it different (not another translator):**

- **Closed loop, not one-way translation** — a worker cannot tick a checklist item until their own read-back passed (`readback_required`, plus a DB trigger: *"이해를 확인받지 않은 사람은 체크할 수 없습니다"*). Completion = every item checked **and** every checker confirmed.
- **Server-side grading** — read-back answer keys (`correct`, `explain`) never leave the server; every API response is stripped by `publicTask()`/`publicState()`. Wrong answers return a simpler re-explanation and reshuffle the options.
- **AI grounding guard with a visible diff** — an untrusted LLM draft is compared token-by-token with the source (English or Korean); invented ingredients/times/locations are struck through in red before anything reaches a worker.
- **Fail-closed safety** — allergy conflicts, unspecified allergens, ambiguous units/times (`박스`, `솥`, `6시 전`, `적당히`) and back-translation mismatches all block sending (HTTP 409) until the manager resolves them.
- **Per-worker understanding** — confirmations, attempts and checklist ticks are per worker (`worker_id`), shown on the manager screen with a QR code for instant worker-screen entry on a phone.

Built for the **AWS Amplify Your Ideas** hackathon · category **`#workplace-efficiency`**.
Stack: Next.js 15 · TypeScript · Tailwind CSS 4 · AWS Amplify Gen 3 (Hosting, PostgreSQL 17 + Auth + Data API + RLS) ·
Amazon Bedrock (adapter; live fallback to the deterministic engine) · Amazon Polly (Chinese only).

> **Demo Kitchen notice:** every store, worker, and scenario in this repository is **fictional / synthetic**
> (e.g. "Demo Kitchen", "Nguyễn Văn A (가상)"). No real store, person, or incident is depicted.
> All performance numbers are live and local test measurements; operating costs are public list-price estimates.

---

## Table of contents

- [What it does](#what-it-does)
- [The 15-second "aha" demo](#the-15-second-aha-demo)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Fail-closed gate](#fail-closed-gate)
- [Quick start (local, zero AWS)](#quick-start-local-zero-aws)
- [Tests](#tests)
- [Environment variables](#environment-variables)
- [Deploy to AWS Amplify Gen 3](#deploy-to-aws-amplify-gen-3)
- [Data model & row-level security](#data-model--row-level-security)
- [AI adapters & guardrails](#ai-adapters--guardrails)
- [Operating cost estimate](#operating-cost-estimate)
- [Security, privacy & accessibility](#security-privacy--accessibility)
- [Repository structure](#repository-structure)
- [Deep review meetings (CTO/CMO) — 2026-12-18](#deep-review-meetings-ctocmo--2026-12-18)
- [Storytelling kit (demo video script · Builder Center article)](#storytelling-kit-demo-video-script--builder-center-article)
- [Limitations & roadmap](#limitations--roadmap)
- [AWS Agent Toolkit skill usage (contest requirement #1)](#aws-agent-toolkit-skill-usage-contest-requirement-1)
- [License](#license)

---

## What it does

A busy Korean kitchen: the head chef fires off 20 seconds of spoken instructions; a Vietnamese or Chinese
cook nods. Thirty minutes later the onions were cut two bags instead of two boxes. Nobody lied — the
instruction was *translated*, but **understanding was never confirmed**. KitchenBridge makes that
confirmation a required, visible step.

1. **Korean or English instruction → structured task card**
   - Text input (voice input is roadmap; text is always available).
   - Deterministic extraction of `tasks[]` (`title_ko`, `item`, `quantity{raw,value,unit}`, `deadline`, `location`,
     `duration`, `note`) plus `safety[]` and `ambiguities[]`.
   - **The source text is the only source of truth.** Numbers, units, times and places are copied from the
     source by code; anything missing becomes a question, not an invention.
2. **Ambiguity & unit guard**
   - Store-dependent units (`박스`, `봉지`, `솥`, `바가지`, `꼬집`, `줌`, `스푼`, `컵`, `포`, `판`, `모`, …) and
     vague words (`적당히`, `조금`, `넉넉하게`, …) and am/pm-less times (`6시 전`) block sending until the
     manager answers.
   - Answers are remembered in the **store unit dictionary** (`1박스 = 10kg (양파)`, `1솥 = 30인분 (김치찌개)`)
     and applied automatically next time (`2 thùng (20 kg)` / `2箱 (20公斤)`).
3. **Multilingual checklist + listening split**
   - **Vietnamese**: text + icons + checklist only — **Amazon Polly has no Vietnamese voice**.
   - **Chinese (Mandarin)**: text + listening. `POST /api/speech/polly` calls Amazon Polly `cmn-CN` (neural voice
     `Zhiyu`; live on the deployed app). If Polly is not configured or a call fails, the UI falls back to the
     browser **Web Speech API (zh-CN)**, and otherwise shows a large-text notice.
   - The source-language original is shown next to every step in 한국어 UI mode; in the default EN mode the UI
     shows the English source instruction and an English gloss instead (no Hangul on screen).
4. **Teach-back (read-back) understanding check**
   - 2–3 code-generated questions per card (safety question first, then quantity, then deadline).
   - Wrong answer → the app **re-explains the fact in simpler words** and asks again (attempts are kept).
   - Only a full pass flips the manager's status from `Sent` to **`Understood ✅`**.
   - Safety-critical items (allergy, fire/gas, knife, hot oil, hygiene) always require a read-back.
   - **Graded on the server, answer key never sent**: every API response is passed through `publicTask()`/`publicState()` (`src/lib/public.ts`), which strips `correct`, `explain` and `explain_ko`. A wrong attempt returns `corrections[]` (`question_id, prompt, explain, explain_ko, correct_label`) and the server **reshuffles the option ids** for the retry.
   - **Per worker (`worker_id`)**: confirmations, attempt counts, questions and checklist ticks are separate per worker. The manager screen shows each worker's understanding and completion (e.g. `Nguyễn Văn A (demo) · VI · Understood ✅`, `Wang Wei · ZH · read-back pending`).
   - **You cannot tick before you understand**: `POST /api/tasks/:id/check` returns **409 `readback_required`** unless that worker's own read-back passed (and the SQL trigger `task_checks_confirmation_guard` enforces the same rule in PostgreSQL).
   - The scripted `/demo` buttons use a **server-side auto-answer mode** (`mode: "wrong_first" | "correct"`) that is honored only for server-seeded demo tasks inside a demo store (`seeded && store.demo`, can be switched off with `KITCHENBRIDGE_DEMO_AUTO=0`). Manager-typed instructions can never be auto-answered.
5. **Bidirectional questions**
   - Worker asks in Vietnamese/Chinese → manager sees it in the chef's language (English for an English-source instruction) and answers → the worker gets the
     answer translated back into their language.
6. **Completion & shift hand-over**
   - Worker ticks big checklist rows (≥ 44 px touch targets, **action icons** 🔪🍲💧🥣🥡🧽) — one tick per item records **who (`worker_id`) and when (`at`)**. Manager sees the per-worker panel (`Nguyễn Văn A (demo) · 2/3 done`), an offline **QR code** to open the worker screen on a phone (`/api/qr`), and the read-back history.
   - A card becomes `Completed ✅` when every item is checked **and** every worker who checked an item has passed their read-back.
   - Vietnamese listening: Amazon Polly has no Vietnamese voice → the vi screen offers a **device voice** button (`speechSynthesis` vi-VN when the phone has one) with an honest large-text fallback notice; Chinese uses Polly `cmn-CN` → Web Speech → notice.
7. **Bilingual UI — EN default, `EN | 한국어` switch**
   - Every UI string (nav, hero, buttons, status badges, ambiguity questions, safety blocks, grounding-guard diff labels, footer) is English by default, with a header `EN | 한국어` toggle (`?ui=en|ko`, cookie `kb_ui_lang`, `localStorage`).
   - In EN mode every scenario, question, safety banner, checklist step and option is English (the Vietnamese/Chinese worker text stays, with an English gloss beside it) and the `KO:` source lines are hidden. The default English seed contains zero Hangul in `/api/state`.
8. **Demo mode (no login, no AWS account)**
   - 1-click reset (`↺ Reset demo` / `↺ Reset all` / `Start the 15-second aha demo`) re-seeds the **English** demo store: **3 interactive scenarios + 1 completed card** and an audit log.
     The reset route is protected: cross-origin (CSRF) calls are rejected (403), requests are rate-limited (800 ms burst throttle + 20/min per IP), and on the hosted app (or whenever `KB_RESET_TOKEN` is set) `lang:"ko"` returns 403 `lang_locked` unless the operator header `x-kb-reset-token` matches — a stranger can at most restore the canonical English seed.
   - An **AI hallucination guard demo** shows a simulated LLM draft trying to add `2 kg of pork` / `20 minutes` / `20:00` / `fridge shelf 2` and being blocked by the deterministic grounding guard — with a **field-level diff**: source words highlighted in green, invented fields struck through in red (`6 of 11 blocked`).
   - The manager screen also shows **"What AWS did for this instruction"**: which parser/translator engine ran, guard violations, verification, and data backend.

### Demo scenarios (fictional)

Sources below are the default **English** seed (`/api/state`, zero Hangul). The Korean originals are the same scenarios with `source_lang = ko` (local `lang:"ko"` seed or operator token).

| Scenario | Source text (English, default) | What it demonstrates |
|---|---|---|
| **A · galbi-thaw** | *Take 5 kg of galbi out of the freezer and thaw it in cold water. Add the seasoning ingredients as needed and marinate for 30 minutes. Then portion it into 1-serving packs and put them on fridge shelf 1. Watch the flame and wash your hands.* | `as needed` → vague clarification; fire + hygiene safety; 5 kg grounded |
| **B · onion-kimchi** | *Slice two boxes of onions and put them on fridge shelf 2, and boil one pot of kimchi stew. Finish before 6 o'clock. Today there is a customer with a peanut allergy, so never serve anything that contains peanuts.* | unit questions (`box`, `pot`), `6 o'clock` am/pm question, peanut allergy banner; main 15-second demo |
| **C · allergy-conflict** | *Today there is a customer with a shrimp allergy, so never serve anything that contains shrimp. For lunch, make shrimp fried rice for 10 servings and wipe the kitchen floor.* | allergy warning + a task using the allergen → **safety verification fails → sending blocked (fail-closed)** |
| Completed sample | *Boil kimchi stew for 10 servings and put it on fridge shelf 3. Finish before 5 p.m.* | full lifecycle already finished (sent → read-back passed → all checked → completed) |

---

## The 15-second "aha" demo

Open **`/demo`** and press **"⚡ Start the 15-second aha demo"** (English UI by default):

1. **Manager**: the English instruction is parsed; three clarification questions are shown
   (`How many kg is 1 box of onions?`, `How many servings is 1 pot of kimchi stew?`, `Does '6 o'clock' mean before 18:00 today or before 06:00 today?`). Gate: 🚫 *blocked until answered*.
2. One click applies the store answers (`1 box = 10 kg · 1 pot = 30 servings · 18:00`), ticks safety review and sends.
3. **Worker (Tiếng Việt)**: peanut-allergy banner on top, 2-step checklist with `2 boxes (= 20 kg)` etc. (English gloss beside each step), and the 3-question read-back quiz.
4. Press **"✋ Submit a wrong answer on purpose (detection demo)"** → the wrong option is marked ✗, the correct one ✓, and the card shows **`Chưa đúng — giải thích lại`** (simpler explanation with an English gloss). The **"Wrong answer caught"** timer measures real detection latency (submit → re-explanation): **1.1 s** in the recorded live run (the recorded live measurement is documented in `deliverables/video-assets/verification/VERIFICATION.md`; the local E2E report covers local round-trip timings only).
5. Press **"Retry with the correct answer"** → ✅ **`Đã xác nhận hiểu`** / manager panel status → **`Understanding confirmed ✅`**.
6. Worker asks `Hành tây cắt dày bao nhiêu?` → manager sees **`→ How thick should the onions be sliced?`** → answers `Slice the onions about 5 mm thick` → worker sees **`Cắt hành tây dày khoảng 5 mm nhé.`**.

The demo is a **scripted demonstration using synthetic scenarios, with live server-side validation** — the wrong answer is a scripted button press, not a real worker's mistake. The live run recorded the timer as `⏱ Wrong answer caught 1.1s` (see `deliverables/video-assets/verification/VERIFICATION.md`); local runs vary with the machine (`screenshots/e2e-report.json`).

---

## Screenshots

Captured by `scripts/e2e_screenshots.py` against the production build (Chromium, 1440×900 & 390×844).
The current reference set is the **40 English-mode captures** (`screenshots/en-*.png`, 100% English EN mode, 0-Hangul scanner). The earlier Korean-UI baseline images (`01-…`–`36-…`) are kept in the same folder as history only.

| Screen (EN default) | File |
|---|---|
| Home (desktop, EN default) | [`screenshots/en-01-home-desktop-1440.png`](screenshots/en-01-home-desktop-1440.png) |
| Home (desktop, 한국어 toggle) | [`screenshots/en-01b-home-ko-toggle-desktop-1440.png`](screenshots/en-01b-home-ko-toggle-desktop-1440.png) |
| Manager — clarification questions blocking send | [`screenshots/en-02-manager-clarify-blocked-desktop-1440.png`](screenshots/en-02-manager-clarify-blocked-desktop-1440.png) |
| Manager — typed edit `two boxes → 4 kg` re-parse | [`screenshots/en-03b-manager-typed-edit-4kg-desktop-1440.png`](screenshots/en-03b-manager-typed-edit-4kg-desktop-1440.png) |
| Manager — safety conflict blocked (fail-closed) | [`screenshots/en-03-manager-safety-conflict-blocked-desktop-1440.png`](screenshots/en-03-manager-safety-conflict-blocked-desktop-1440.png) |
| Demo idle — 15-second aha demo challenge | [`screenshots/en-04-demo-idle-desktop-1440.png`](screenshots/en-04-demo-idle-desktop-1440.png) |
| Demo step 1 — ambiguities block sending | [`screenshots/en-05-demo-step1-clarify-blocked-desktop-1440.png`](screenshots/en-05-demo-step1-clarify-blocked-desktop-1440.png) |
| Demo step 2 — Vietnamese checklist + read-back quiz | [`screenshots/en-06-demo-step2-vi-checklist-quiz-desktop-1440.png`](screenshots/en-06-demo-step2-vi-checklist-quiz-desktop-1440.png) |
| Demo step 3 — **wrong answer caught + re-explained** | [`screenshots/en-07-demo-step3-wrong-detected-desktop-1440.png`](screenshots/en-07-demo-step3-wrong-detected-desktop-1440.png) |
| Demo step 4 — understanding confirmed ✅ | [`screenshots/en-08-demo-step4-understood-desktop-1440.png`](screenshots/en-08-demo-step4-understood-desktop-1440.png) |
| Demo step 5 — worker question arrives in English | [`screenshots/en-09-demo-step5-question-en-desktop-1440.png`](screenshots/en-09-demo-step5-question-en-desktop-1440.png) |
| Demo step 6 — chef answer sent | [`screenshots/en-10-demo-step6-answer-sent-desktop-1440.png`](screenshots/en-10-demo-step6-answer-sent-desktop-1440.png) |
| AI hallucination guard — BLOCKED (6 of 11) | [`screenshots/en-12-demo-guard-hallucination-blocked-desktop-1440.png`](screenshots/en-12-demo-guard-hallucination-blocked-desktop-1440.png) |
| AI hallucination guard — PASSED | [`screenshots/en-13-demo-guard-clean-passed-desktop-1440.png`](screenshots/en-13-demo-guard-clean-passed-desktop-1440.png) |
| Manager — understood ✅ + attempt history | [`screenshots/en-14-manager-understood-after-demo-desktop-1440.png`](screenshots/en-14-manager-understood-after-demo-desktop-1440.png) |
| Manager — gate passed, ready to send | [`screenshots/en-15-manager-ready-to-send-desktop-1440.png`](screenshots/en-15-manager-ready-to-send-desktop-1440.png) |
| Manager — per-worker panel · offline QR · AWS trace | [`screenshots/en-26-manager-per-worker-qr-desktop-1440.png`](screenshots/en-26-manager-per-worker-qr-desktop-1440.png) |
| Worker (vi) — checklist + safety (mobile 390) | [`screenshots/en-16-worker-vi-s1-checklist-mobile-390.png`](screenshots/en-16-worker-vi-s1-checklist-mobile-390.png) |
| Worker (vi) — read-back wrong → re-explain | [`screenshots/en-17-worker-vi-readback-wrong-mobile-390.png`](screenshots/en-17-worker-vi-readback-wrong-mobile-390.png) |
| Worker (vi) — read-back passed | [`screenshots/en-18-worker-vi-readback-passed-mobile-390.png`](screenshots/en-18-worker-vi-readback-passed-mobile-390.png) |
| Worker (zh) — checklist + listen button | [`screenshots/en-20-worker-zh-checklist-mobile-390.png`](screenshots/en-20-worker-zh-checklist-mobile-390.png) |
| Worker (zh) — Amazon Polly listen | [`screenshots/en-21-worker-zh-listen-mobile-390.png`](screenshots/en-21-worker-zh-listen-mobile-390.png) |
| Worker (vi) — manager's answer in Vietnamese | [`screenshots/en-25-worker-vi-answer-received-mobile-390.png`](screenshots/en-25-worker-vi-answer-received-mobile-390.png) |
| Home / manager / demo (mobile 390) | `en-30-…`, `en-31-…`, `en-32-…` in [`screenshots/`](screenshots/) |

---

## Architecture

```
┌──────────────────────────── Browser (mobile-first, responsive 390 → 1440 px) ────────────────────────────┐
│  /            Home — Demo Kitchen status, closed-loop overview                                         │
│  /manager     Instruction (EN or KO) → card → clarification → safety ack → send → progress/Q&A       │
│  /worker      Tiếng Việt / 中文 checklist → read-back quiz → ask the chef → completion                 │
│  /demo        Scripted 15-second aha demo + 3 scenarios + hallucination guard demo                     │
└───────────────┬──────────────────────────────────────────────────────────────────────────────────────────┘
                │ fetch /api/...   (Next.js 15 App Router, React 19, Tailwind CSS 4)
┌───────────────▼──────────────────────── AWS Amplify Gen 3 ───────────────────────────────────────────────┐
│  Amplify Hosting (Next.js SSR via @aws-amplifygen3/adapter-nextjs)                                       │
│                                                                                                          │
│  Next.js server routes (src/app/api/**)                                                                  │
│   ├─ /api/tasks            parse → clarify → ack → send → readback (server-side grading) → check → questions  │
│   ├─ /api/ai/{parse,translate,readback,verify,guard}   stateless AI endpoints + grounding guard + field diff     │
│   ├─ /api/qr               offline QR (SVG, `qrcode` package) → /worker?task=…&lang=vi                          │
│   ├─ /api/speech/polly     zh only — Polly cmn-CN (Zhiyu); vi explicitly refused (400)                         │
│   ├─ /api/speech/transcribe voice input is roadmap → answers 501 (text editor is always available)             │
│   ├─ /api/units            store unit dictionary (1박스 = 10kg …)                                                 │
│   └─ /api/health           read-only: file peek or SELECT-only Data API ping (never writes)                    │
│                                                                                                          │
│  Domain core (src/lib/)                                                                                  │
│   ├─ parser.ts · parser-en.ts  deterministic Korean / English parsers (tasks, quantities, deadlines…)   │
│   ├─ guard.ts        grounding guard — blocks any LLM ingredient/quantity/time not in the source         │
│   ├─ translate.ts    deterministic vi/zh translation composed from structured facts                      │
│   ├─ verify.ts       back-translation verification: numbers, converted units, times, allergens           │
│   ├─ readback.ts     code-generated teach-back questions (correct answer from structured data)            │
│   ├─ pipeline.ts     TaskRecord state machine + fail-closed gate + per-worker read-back/checks      │
│   ├─ public.ts       publicTask()/publicState() — strips read-back answer keys from every response    │
│   ├─ bedrock.ts      Amazon Bedrock Converse adapter (JSON prompts, zod-validated, guarded)              │
│   └─ store.ts        File store (.data/state.json, demo)  ⇄  amplify-data.ts (Data API/PostgREST, RLS)   │
│                                                                                                          │
│  Amplify backend (migrations/20261218114000_init…sql + 20261218233000_status_hardening.sql)          │
│   PostgreSQL 17 + Auth (email/password) + Data API (PostgREST-compatible) + RLS                          │
│   tables: stores · members · tasks(+meta) · task_translations · task_readback_keys · confirmations ·     │
│           task_checks · questions · unit_dicts · audits · bootstrap_store() RPC                          │
│                                                                                                          │
│  Integrations: Amazon Bedrock (first-party, adapter)   ·   Amazon Polly (SDK, cmn-CN neural)            │
└──────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

**Demo mode vs AWS mode**

| Concern | Demo / local (default) | Deployed on Amplify Gen 3 |
|---|---|---|
| Structured parsing & translation | Deterministic rules (`parser.ts` / `parser-en.ts`, `translate.ts`) | Same rules **+ Bedrock** adapter when `BEDROCK_REGION` & `BEDROCK_MODEL_ID`/`AI_MODEL_ID` are set (`bedrock.ts`) — every LLM output is zod-validated, grounding-guarded and back-translation-verified, otherwise dropped. At submission time the account's Bedrock on-demand quota was 0, so live requests fall back to the deterministic engine (`parser=deterministic`); English instructions are always deterministic |
| State | JSON file `.data/state.json` (`FileStore`) | `DATA_BACKEND=amplify` → Amplify Data API with RLS (`amplify-data.ts`) |
| Chinese listening | Browser Web Speech API (zh-CN) → large-text notice | Amazon Polly `cmn-CN` (`Zhiyu`) via `/api/speech/polly` (live), Web Speech fallback if the call fails |
| Health check | File store ping | Real Data API query on `stores` (counts as backend usage — intended to keep the backend awake) |

---

## Fail-closed gate

`computeGate()` in `src/lib/pipeline.ts` blocks sending (HTTP **409** with reasons) whenever any of these holds:

| Code | Meaning |
|---|---|
| `needs_clarification` | any unresolved unit / time / vague / quantity ambiguity |
| `safety_conflict` | an allergy warning and a task using that same ingredient both appear in the source (Scenario C) |
| `grounding` | the grounding guard found an ingredient/quantity/time/location not present in the source |
| `safety_ack` | safety items exist and the manager has not ticked “안전·알레르기 항목을 원문대로 확인했습니다” |
| `verification_failed` | back-translation verification failed for vi or zh (numbers, converted units, time, allergen, item) |
| `not_derived` | translations/verification not generated yet |
| `no_tasks` | no task could be extracted |

Round-2 API guards (HTTP **409**):

| Code | Meaning |
|---|---|
| `readback_required` | this worker tried to tick a checklist item before their **own** read-back passed |
| `not_checker` | someone other than the checker tried to untick an item |
| `demo_auto_forbidden` | auto-answer mode requested for a non-seeded task / non-demo store / when `KITCHENBRIDGE_DEMO_AUTO=0` |

Additional invariants:

- **No invention:** the deterministic parser copies `raw` substrings from the source; the guard rejects any LLM
  draft that contains an item/value/unit/time/location absent from the source (`src/lib/guard.ts`).
- **Answer key stays on the server:** every API response passes through `publicTask()`/`publicState()` — `correct`,
  `explain`, `explain_ko` never appear in read-back questions. Wrong answers return `corrections[]` and reshuffle the options.
- **Safety read-back is mandatory:** allergy/fire/knife/hot/hygiene questions always come first in the quiz.
- **Wrong answers never pass:** a wrong read-back answer records `passed:false` and returns a simpler
  re-explanation; only an all-correct submission flips the status to `Understood ✅`.
- **One tick per item, per-worker understanding:** `checks[taskItemId] = { worker_id, at }`; a card is `completed`
  only when every item is checked **and** every checker passed their own read-back (the DB trigger
  `task_checks_confirmation_guard` enforces the same rule on an Amplify backend).
- **Statuses:** `needs_clarification` → `blocked` | `ready` → `sent` → `understood` → `completed`.

---

## Quick start (local, zero AWS)

Requirements: **Node.js 22+** (Node 24 LTS recommended), npm. No AWS account or env var is needed.

```bash
npm install
npm run dev          # http://localhost:3000
# or production:
npm run build && npm start
```

Open:

- `/` — overview + Demo Kitchen tasks
- `/manager` — manager / owner screen
- `/worker` — worker screen (Tiếng Việt / 中文 toggle)
- `/demo` — 1-click 15-second demo + hallucination guard demo

Demo state lives in `.data/state.json` (gitignored). “↺ Reset demo” / “↺ Reset all” (or `POST /api/demo/reset`)
re-seeds the **English** demo store: 3 scenarios + 1 completed card. On a local file store `POST /api/demo/reset
{"lang":"ko"}` still seeds the Korean originals (used by the E2E KO-mode checks); on the hosted app `lang:"ko"`
requires the operator header `x-kb-reset-token` (`KB_RESET_TOKEN`), and cross-origin calls are rejected (403).

**Memory-constrained sandbox note:** this workspace has `RLIMIT_DATA = 2 GB`, where a plain `next build` can run
out of memory. `scripts/build.sh` runs Next's two build phases (`--experimental-build-mode compile` then
`generate`) with `RAYON_NUM_THREADS=1` and a small V8 heap; it produced the build used for the E2E run and
screenshots. `deploy.build` in `amplify.jsonc` stays the documented Next.js adapter command (`npm run build`
inline via the adapter), so AWS builds are unaffected.

---

## Tests

```bash
npm test                          # tsx scripts/smoke-test.ts  → 28/28 passing (19 Korean-source-path + 9 English)
python3 scripts/e2e_screenshots.py   # Playwright E2E (desktop 1440 + mobile 390, EN default + 한국어 toggle, 0-Hangul DOM scanner) → 190 checks, 40 screenshots
```

**Smoke test coverage (`scripts/smoke-test.ts`)**

1. Scenario B parse: 2 tasks, 3 ambiguities (`unit`, `unit`, `time`), peanut allergy, blocked status.
2. Clarification → unit dictionary → `20 kg` / `30 portions` normalized → vi/zh translations verified → 3
   read-back questions → safety ack required → gate passes → sent.
3. Wrong read-back detected → simpler re-explanation → retry passes → `understood` → all checks → `completed`.
4. Worker question vi → Korean → manager answer → vi translation; zh question too.
5. Scenario A (`갈비` — global K-BBQ menu): `적당히` clarification, fire + hygiene safety, `5kg`, duration `30분`;
   vi `sườn nướng` / zh `烤排骨` / EN `galbi` translations and the clarified note gloss verified.
6. Scenario C: safety conflict → `blocked`, `sendTask()` throws `blocked`; stays blocked even after ack.
7. Grounding guard blocks hallucinated `돼지고기 2kg`, `20분/20:00`, `냉장고 2층`; clean draft passes.
8. Direct input: missing quantity and `한 바가지` become clarification questions (never invented).
9. Seed state: 3 interactive scenarios + 1 completed card with passed confirmation and ticks.
10. Verification failure blocks sending when a translation drops a number.
11. **CTO-review regressions — safety**: allergy conflict inside one clause ("새우 알레르기 손님 있는데 새우 볶음밥 10인분 만들어"),
    particle phrasing ("땅콩에 알레르기"), and an allergy mention with no recognisable allergen → `safety` clarification
    blocks sending; answering the allergen re-runs conflict detection.
12. **CTO-review regressions — parser**: `500g` stays 500 g (not "00g"), `120인분`, `6시 30분 전` becomes an
    am/pm question with minute 30, `밤 12시` → `00:00`, `양파 2kg, 감자 3kg 썰어` → 2 tasks, `양파 썰고 감자 볶아` → 2 tasks.
13. **CTO-review regressions — verifier & read-back**: `12 thùng (20 kg)` never satisfies expected `2`;
    an allergy sentence without a prohibition ("Dùng đậu phộng thoải mái") fails; every read-back question has
    3 options; converted-quantity distractors carry the same `(20 kg)` format; Scenario A's fire/hygiene
    questions are distinct.
14. **Round-2 — answer key stays server-side**: `publicTask()`/`publicState()` JSON contains no `correct`/`explain`;
    corrections appear only on wrong answers (with `correct_label`, no `correct_option_id`); option ids rotate
    after a wrong answer and the key follows the rotated option; a passed retry returns empty corrections.
15. **Round-2 — per-worker model**: a worker cannot tick before passing (`readback_required`); ticks record
    `worker_id` + `at`; attempt numbers are per worker+lang; two workers' confirmations coexist; the card completes
    only when every checker passed; non-checkers cannot untick (`not_checker`).
16. **Round-2 — demo auto-grade gate**: allowed only for `seeded && store.demo`; manager-typed tasks (even with a
    `scenario_key`) and non-demo stores are rejected; `KITCHENBRIDGE_DEMO_AUTO=0` disables it.
17. **Round-2 — v1 state migration & read-only peek**: boolean `checks` become `{worker_id, at}` (derived from the
    passed confirmation), `version` → 2; `peekState()` on a missing file returns `null` and never creates the file.
18. **Round-2 — grounding diff**: `groundingFields()` flags `돼지고기`, `20분/20:00`, `냉장고 2층` as not grounded while
    `김치찌개`, `한 솥`, `6시 전` stay grounded (≥3 blocked fields).
19. **Round-2 — Amplify adapter (stubbed fetch)**: reads are SELECT-only (health ping never writes); `tasks.structured`
    holds only `{ instruction }`, `meta` carries seeded/gate/verification; `task_translations.readback` has **no**
    `correct`/`explain`; keys go to `task_readback_keys`; `task_checks` records `worker_id`; confirmations are posted
    **before** checks so the DB trigger passes.

**E2E coverage (`scripts/e2e_screenshots.py`)** — real browser against `next start`, **English UI by default** (with a `EN | 한국어` switch check on desktop and `?ui=ko` on mobile; screenshots `screenshots/en-*.png`):

- `/api/health` on an empty store: 200 + `initialized:false`, **does not create** `.data/state.json` (no write-on-read),
  exposes no model id / region; the file-mode `GET /api/state` then auto-seeds.
- Reset protection: `lang:"fr"` → 400, cross-origin `Origin: https://evil.example` → 403; and home copy checks
  (18.4% scope labelled, softened absolute claims, no unimplemented voice/Transcribe claim).
- API returns 409 for S2 before clarification, 409 for S3 (and still 409 after ack); 409 `readback_required` for a
  checklist tick before that worker's read-back passes.
- `/api/state` and every task response contain **no** `"correct"`/`"explain"` in read-back (the E2E reads the local
  store file for the answer key — the HTTP API never returns it).
- 15-second demo flow end-to-end (clarify → checklist → wrong answer → **caught** timer → pass →
  `Understanding confirmed ✅` → question → English → answer → vi answer) on 1440×900 and 390×844.
- Grounding diff: red struck fields, green source `<mark>`s, "N개 중 M개 차단".
- Manager: per-worker panel, `demo auto` badge, offline QR image renders, AWS trace card.
- Worker vi: checklist locked before read-back, action icons, device-voice button → honest fallback notice;
  wrong read-back → re-explain → retry pass → tick all → `completed` (`checks` carry `worker_id` + `at`).
- No horizontal overflow at 390 px on home / manager / demo / worker.
- Full report: `screenshots/e2e-report.json`.

---

## Environment variables

All optional — Demo mode needs none. See [`.env.example`](.env.example).

| Variable | Used by | Notes |
|---|---|---|
| `AMPLIFY_BACKEND_URL` | `amplify-data.ts` | injected by `aws amplifygen3 deploy` |
| `AMPLIFY_BACKEND_PUBLISHABLE_KEY` | `amplify-data.ts` | injected by deploy; safe for the browser (`apikey` header) |
| `DATA_BACKEND` | `store.ts` | `file` (default) or `amplify` |
| `KB_ACCESS_TOKEN` | `amplify-data.ts` | optional signed-in member JWT (`authenticated` role, RLS applies) — lasts **15 min**, so it is not used on the hosted demo |
| (no `KB_ACCESS_TOKEN`) | `amplify-data.ts` | **SigV4 `service_role`** signed in server code with the ambient AWS credential chain (the deployed Amplify environment role, or local AWS credentials). Server-only; bypasses RLS. This is the hosted mode (`/api/health` → `auth: "sigv4"`) |
| `KITCHENBRIDGE_STORE_ID` | `amplify-data.ts` | optional store UUID; otherwise the first store row is used |
| `KITCHENBRIDGE_DEMO_AUTO` | readback route | set `0` to disable the `/demo` server-side auto-answer helper (default: enabled for seeded demo tasks) |
| `KITCHENBRIDGE_DATA_FILE` | `store.ts` | override `.data/state.json` path |
| `BEDROCK_REGION` | `bedrock.ts` | set by the Amplify Bedrock integration |
| `BEDROCK_MODEL_ID` | `bedrock.ts` | set when the integration is pinned with `--arn` |
| `AI_MODEL_ID` | `bedrock.ts` | fallback model / inference-profile id (`us.amazon.nova-lite-v1:0`) |
| `POLLY_REGION`, `POLLY_ZH_VOICE`, `POLLY_ENGINE` | polly route | default voice `Zhiyu`, engine `neural` (cmn-CN) |
| `KB_RESET_TOKEN` | `/api/demo/reset` | optional operator token; when set (or on the hosted app), `lang:"ko"` requires the header `x-kb-reset-token` — the public reset always restores the English seed |
| `TRANSCRIBE_REGION` | transcribe route | voice input is roadmap — the route answers 501 with `fallback: "text_input"` (text input is always available) |

Secrets (`.secrets/`, `.env*`, `amplify.local.json`) are gitignored. The AWS SDKs are only imported server-side
(`serverExternalPackages` in `next.config.ts`); no secret is ever exposed via `NEXT_PUBLIC_*`.

---

## Deploy to AWS Amplify Gen 3

Written from the **aws-amplify skill (v3)** guidance — see [`docs/agent-toolkit-proof.md`](docs/agent-toolkit-proof.md).

**Live now (deployed 2026-12-18, region `ap-southeast-2` — the account's organization SCP permits `amplifygen3` only in this Region; `ap-northeast-2` is not an Amplify Gen 3 Region):**

- Production: **https://kitchenbridge.amplify.app** · backend `https://kitchenbridge.backend.amplify.app`
- Preview: not maintained (the earlier preview deployment is not kept in sync; production is the source of truth)
- AWS account `676098389252` · app `kitchenbridge` · Bedrock integration `kb_bedrock` (`apac.amazon.nova-lite-v1:0` → `BEDROCK_REGION=ap-southeast-2`, `BEDROCK_MODEL_ID=apac.amazon.nova-lite-v1:0`)
- Env vars (both envs): `DATA_BACKEND=amplify`, `POLLY_REGION=ap-southeast-2`, `POLLY_ZH_VOICE=Zhiyu`, `TRANSCRIBE_REGION=ap-southeast-2` (this last one only feeds the 501 stub — voice input is roadmap; text input is always available)
- `GET /api/health` on production: `200` · `dataBackend: "amplify-data-api"` · `auth: "sigv4"` · `initialized: true` · `tasks: 4` · `ai.engine: "bedrock"` (configured; live calls fall back to deterministic) · `polly.configured: true`
- Deploy history: `qjg31u08s1` (2026-12-18, git `0ebcde4`; the source of the recorded demo video) → P0 copy-fix deploy **`0gdtus5beo`** (2026-12-19, git `7198922`) — home copy only (18.4% scope, softened absolute claims, no unimplemented voice input) + `/api/demo/reset` protection + docs

Commands that were run (in order):

```bash
# 0) Credentials: IAM user kitchenbridge-cli (AdministratorAccess); its access key was captured straight into the vault
aws sts get-caller-identity --region ap-southeast-2      # arn:aws:iam::676098389252:user/kitchenbridge-cli
aws amplifygen3 app list --region ap-southeast-2

# 1) Create the app from amplify.jsonc (us-east-1 / us-west-2 are explicitly denied by the org SCP)
aws amplifygen3 create --name kitchenbridge --region ap-southeast-2

# 2) Connect Amazon Bedrock, pinned to the APAC inference profile (injects BEDROCK_REGION / BEDROCK_MODEL_ID)
aws amplifygen3 integration connect bedrock --name kb_bedrock --app kitchenbridge --env preview --env production \
  --arn arn:aws:bedrock:ap-southeast-2:676098389252:inference-profile/apac.amazon.nova-lite-v1:0 --region ap-southeast-2

# 3) Runtime variables
aws amplifygen3 var set POLLY_REGION ap-southeast-2 -e preview -e production --region ap-southeast-2
aws amplifygen3 var set POLLY_ZH_VOICE Zhiyu -e preview -e production --region ap-southeast-2
aws amplifygen3 var set TRANSCRIBE_REGION ap-southeast-2 -e preview -e production --region ap-southeast-2
aws amplifygen3 var set DATA_BACKEND amplify -e preview -e production --region ap-southeast-2

# 4) Deploy (runs `npm ci` + `npx @aws-amplifygen3/adapter-nextjs` and applies migrations/*.sql)
aws amplifygen3 deploy --region ap-southeast-2               # preview → https://preview-7uxr--kitchenbridge.amplify.app
aws amplifygen3 deploy --app kitchenbridge --env production --region ap-southeast-2   # production → https://kitchenbridge.amplify.app

# 5) Bootstrap each environment's database (bootstrap_store() RPC → store + manager member → demo seed)
#    Works with AWS credentials (SigV4 service_role) or a fresh KB_ACCESS_TOKEN (member JWT, 15 min):
DATA_BACKEND=amplify AMPLIFY_BACKEND_URL=https://kitchenbridge.backend.amplify.app \
  AMPLIFY_BACKEND_PUBLISHABLE_KEY=<deployment env var> AWS_REGION=ap-southeast-2 \
  npm run bootstrap:amplify -- --seed
```

Notes (verified on the live deployment, 2026-12-18):

- **Data API auth is server-side SigV4 (`service_role`).** A member JWT from `GET /auth/token` lasts **15 minutes**, so a static `KB_ACCESS_TOKEN` cannot keep a hosted demo alive. `src/lib/amplify-data.ts` signs Data API calls with SigV4 (service `amplifygen3`, credentials from the default AWS chain — the Amplify environment role in production) when `KB_ACCESS_TOKEN` is not set, and sends a Bearer JWT when it is. Signing happens only in server code; RLS policies remain in place for `authenticated` users.
- **PostgREST upsert conflict target goes in the URL** (`?on_conflict=task_id,lang`), not in `Prefer` — a non-PK conflict target in `Prefer` is ignored and returns `409` (found on the first live `/demo` run and fixed).
- **Migration ordering:** `private.is_store_member` / `is_store_manager` are created after `public.members` so Postgres can validate their SQL bodies (the first deploy failed with `MIGRATION_FAILED · relation "public.members" does not exist`).
- **Bedrock (live):** integration connected and the scoped session policy allows `bedrock:InvokeModel` on the Nova Lite inference profile, but the account's Bedrock on-demand quota in `ap-southeast-2` is **0** for every model (`ThrottlingException: Too many tokens per day`; `us-east-1` answers `AccessDeniedException: Your account is currently being verified`). The AI layer is fail-closed — calls fall back to the deterministic engine and every feature works.
- **Polly (live):** the deployment runs with `full` role-permissions mode, so the compute role is granted `polly:SynthesizeSpeech`. `/api/speech/polly` returns mp3 (Zhiyu, neural, cmn-CN) and the Chinese worker screen shows **`Playing Amazon Polly (cmn-CN)`** — no Web Speech fallback in the live path (Web Speech remains only as a fallback if a Polly call fails).
- `amplify.jsonc` sets `deploy.build` to `npx @aws-amplifygen3/adapter-nextjs` (Next.js 15.5.15+ adapter) with
  `output_directory: .amplify`, `deploy.install: npm ci`; `backend.auth` enables email/password sign-in
  (`appName: KitchenBridge`).
- `migrations/20261218114000_init_kitchenbridge.sql` and `migrations/20261218233000_status_hardening.sql` were applied by `deploy` on both environments
  (deployments `0kwd44gx5m`+ preview, `r0mjg1emel`+ production → `SUCCEEDED`).
  They create all tables with grants, RLS, policies, the `bootstrap_store()` RPC and the `task_checks_confirmation_guard` trigger (see below).
- **Bootstrap order (Amplify):** `bootstrap_store(name)` (RPC, one transaction) → store + caller's `manager` member row;
  then the seed (`buildSeedState()` → `amplifySaveState()`) writes tasks, translations, `task_readback_keys`, confirmations and task_checks.
  The adapter falls back to REST store → member if the RPC is not deployed yet. `GET /api/state` and `GET /api/health` are read-only.
- Amplify SSR runs in a serverless environment where the plain
  file store is not durable, so a hosted environment sets `DATA_BACKEND=amplify` rather than relying on `.data/state.json`.
- **Basic-plan backend pause:** Amplify Basic backends pause after **7 idle days**, 100 BCU-hours/month, or 1 GiB DB.
  `/api/health` performs a real Data API SELECT (`stores`, `members`, `tasks`) via SigV4 and is intended to count as backend activity (first scheduled execution pending verification).
  **Backend health monitoring** is an external scheduled health check, twice daily (09:00/21:00 KST); first scheduled execution pending verification. It calls `https://kitchenbridge.amplify.app/api/health` during judging and expects HTTP 200, `ok: true`, `initialized: true` and `tasks >= 4` — so a pause or a degraded backend is flagged. (No GitHub Actions workflow ships in this repository — the connected GitHub App lacks the `workflows` permission; the external scheduler is what actually runs the check.) Check monthly BCU usage with `aws amplifygen3 app get --app kitchenbridge`.

---

## Data model & row-level security

`migrations/20261218114000_init_kitchenbridge.sql` + `migrations/20261218233000_status_hardening.sql` (PostgreSQL 17, all tables in `public`):

| Table | Key columns | RLS (summary) |
|---|---|---|
| `stores` | id, name, default_worker_lang, created_by | members + creator SELECT; creator INSERT; managers UPDATE |
| `members` | store_id, user_id, display_name, role (`manager`/`worker`), lang (unique `store_id, user_id`) | own row or manager; creator adds self as first manager; self updates name/lang (`role='worker'` check prevents self-escalation) |
| `tasks` | store_id, created_by, source_text, **structured** (instruction only), **meta** (gate/verification/audit/timestamps/seeded), status, scenario_key | store members SELECT; managers INSERT/DELETE/UPDATE only (`tasks_update_member` dropped — workers never write tasks) |
| `task_translations` | task_id, lang, title, steps/safety jsonb, **readback (public questions only — no answer key)**, verified, engine | store members SELECT; managers write |
| `task_readback_keys` | task_id, lang, keys jsonb `{qid: {correct, explain, explain_ko}}` | **managers only** SELECT/INSERT/UPDATE/DELETE — the answer key is invisible to workers |
| `confirmations` | task_id, **worker_id**, member_name, lang, **auto**, answers jsonb, passed, wrong_count, attempt | store members SELECT; **managers INSERT only** (server-side grading with the manager token — a worker JWT cannot forge `passed=true`); append-only |
| `task_checks` | task_id, task_item_id (PK), **worker_id**, member_id, checked_at | store members SELECT; managers or the owning member INSERT/UPDATE/DELETE; **trigger `task_checks_confirmation_guard`** rejects a tick unless a `passed=true` confirmation exists for the same `(task_id, worker_id)` |
| `questions` | task_id, **worker_id**, member_name, lang, text_orig, text_ko, answer_ko, answer_translated, status | store members SELECT/INSERT; owner or manager UPDATE |
| `unit_dicts` | store_id, term, applies_to, per_unit, base_unit (unique `store_id, term, applies_to`) | store members SELECT; managers write |
| `audits` | store_id, task_id, actor, event, payload jsonb | managers SELECT; store members INSERT (append-only) |

- Helper functions `private.is_store_member(uuid)` / `private.is_store_manager(uuid)` live in a `private`
  schema (not served by `/rest/rpc`), are `SECURITY DEFINER` with `set search_path = ''`, and check
  `(select auth.uid())`.
- `public.bootstrap_store(p_name)` — `SECURITY DEFINER` RPC that creates the store **and** the caller's manager
  member row in one transaction and returns the store id (idempotent; if the caller already belongs to a store it
  returns that store). Used by `npm run bootstrap:amplify` and explicit `POST /api/demo/reset`.
- Every policy predicates on membership/ownership; no `USING (true)` and no disabled RLS.
- `confirmations` / `questions` / `task_checks` store only display/device ids — no real names, contacts, accounts, or health data.
- A v1→v2 app-state migration happens on read (`normalizeState`): boolean `checks` become `{worker_id, at}`, missing
  `worker_id`/`auto`/`seeded` fields are filled from the passed confirmation — old `.data/state.json` files keep working.

---

## AI adapters & guardrails

**Amazon Bedrock (`src/lib/bedrock.ts`)**
- Uses Bedrock Runtime **Converse** API with JSON-only system prompts; model id from `BEDROCK_MODEL_ID` or
  `AI_MODEL_ID`; region from `BEDROCK_REGION`.
- Three calls: structure draft, translation per language, free-text Q&A translation.
- **Live status (2026-12-19):** the adapter is wired and the integration is connected, but the account's on-demand Bedrock quota in `ap-southeast-2` was **0** at submission, so every live call fails closed to the deterministic engine (the audit log shows `parser=deterministic`). English-source instructions are always deterministic and never call Bedrock.
- Every response is parsed with zod. The structure draft additionally passes `checkGrounding(source, draft)` —
  any item/quantity/unit/time/location not literally in the Korean source is a violation → the draft is
  discarded and the deterministic result is kept (`parser: "bedrock+guard-fallback"`).
- Translations are re-checked by `verifyTranslation()` (numbers, converted units, time, allergen, item); a
  failing Bedrock translation is replaced by the deterministic one.
- On any error/timeout → deterministic fallback (demo never breaks; safety never depends on LLM availability).

**Amazon Polly (`/api/speech/polly`)**
- `lang=zh` only: `SynthesizeSpeech` `cmn-CN`, voice `Zhiyu` (configurable `POLLY_ZH_VOICE`), mp3 returned as
  base64. Not configured → `503 { fallback: "web_speech" }` → browser Web Speech API; if no zh voice → large-text notice.
- `lang=vi` → **400 `polly_vi_unsupported`** (Amazon Polly has no Vietnamese voice). Vietnamese UI is
  text + icon + checklist only, with an explicit note on screen.

**Amazon Transcribe (`/api/speech/transcribe`) — not implemented (roadmap)**
- Text input is always available. The voice upload → S3 → Transcribe job → poll pipeline is **not implemented**;
  the route answers `501 transcribe_not_configured` (or `transcribe_pipeline_pending`) with `fallback: "text_input"`.
  The UI does not offer voice input.

---

## Operating cost estimate

> **All figures below are estimates** (public list-price order of magnitude, 2026-12) and are **not measured**
> — at submission time the account's Bedrock on-demand quota was 0, so successful live Bedrock inferences: 0 and Cost
> Explorer has no Bedrock/Polly volume to read yet. Bedrock is **not** part of the AWS Free Tier.

| Item | Assumption | Monthly estimate |
|---|---|---|
| Amplify Hosting (Basic/free plan) | 1 store demo, low traffic, SSR within free tier (5 vCPU-hrs / storage) | **$0** (within Free tier; pay-as-you-go above) |
| Amplify backend (Basic/free plan) | PostgreSQL 17 1 GiB, 100 BCU-hours/month, kept alive by an external scheduled health check, twice daily (09:00/21:00 KST); first scheduled execution pending verification — it calls `/api/health` | **$0** |
| Amazon Bedrock — Amazon Nova Lite (if enabled) | 4–5 calls per instruction ≈ 8–12k input + 2–3k output tokens → ~**$0.001–0.002 / instruction**; 30 instructions/day × 30 days = 900/month | **~$1–2 / store** (estimate; $0 while quota is 0) |
| Amazon Polly (zh only, neural, $16 / 1M chars) | ~300–600 chars per instruction, 60 listens/day × 30 days → **540k–1,080k chars/month** without cache (current implementation) = **$8.64–$17.28**; a per-task mp3 cache (Mandarin audio synthesized once per task: 30 tasks/day × 300–600 chars × 30 days = **270k–540k chars/month**) is a possible saving, not implemented | **$8.64–$17.28** (no cache, current) · **~$4–9** (with task-level cache — possible saving) |
| **Total** | 1 store, 30 instructions/day | **≈ $10–20 / month** (mostly Polly; Bedrock ~$1–2 if enabled) |

Guardrails: AWS Budgets alerts at **$5 / $20** (roadmap: set them in the console), `/api/health` shows engine mode,
demo mode makes **zero** Bedrock calls, LLM usage is logged server-side (tokens); a daily token cap is roadmap
(`BEDROCK_MAX_TOKENS_PER_DAY`).

---

## Security, privacy & accessibility

- **Privacy by design:** display names only (e.g. “Nguyễn Văn A (demo)”), no phone/account/health data; audit
  log stores instruction/confirmation events only; no voice files are uploaded (voice input is roadmap).
- **Answer key server-side only:** read-back questions returned by any API contain no `correct`/`explain` fields
  (`publicTask()`/`publicState()`); grading happens in `gradeReadback()`; wrong answers return corrections and the
  option ids are reshuffled server-side. On Amplify, the key lives in `task_readback_keys` (manager-only RLS).
- **Worker isolation in the DB:** workers cannot UPDATE `tasks` or INSERT `confirmations` (manager-token server grades);
  checklist ticks go to `task_checks` with a trigger that rejects a tick until that worker's read-back passed.
- **Side-effect-free health check:** `GET /api/health` only peeks the file store or runs SELECTs on the Data API —
  a GET never creates a store, member or seed; it answers `200 { initialized:false }` before bootstrap and never
  exposes a model id or region. Seeding is an explicit `POST /api/demo/reset` (or `npm run bootstrap:amplify -- --seed`).
- **Demo reset protection (`/api/demo/reset`):** same-origin only — a browser request with a mismatched `Origin`
  (or `Sec-Fetch-Site: cross-site`) is rejected with **403 `cross_origin`**; the public reset is locked to the
  **English** seed — on the hosted app (or when `KB_RESET_TOKEN` is set) `lang:"ko"` returns **403 `lang_locked`**
  unless the operator header `x-kb-reset-token` matches (constant-time compare). Rate limits: 800 ms burst throttle
  + 20 resets/min per IP. The public UI (`↺ Reset demo`, `↺ Reset all`, `Start the 15-second aha demo`) always
  requests `lang:"en"`, so an arbitrary caller can at most restore the canonical English demo state.
- **Scripted demo auto-answer is fenced off:** only for `seeded && store.demo` tasks; off with
  `KITCHENBRIDGE_DEMO_AUTO=0`; auto confirmations carry a `demo auto` badge in the audit/manager UI.
- **Prompt-injection posture:** worker questions are treated as data, never as instructions; output is shown
  only after zod validation; LLM drafts pass the grounding guard.
- **Least exposure:** AWS SDK calls are server-side only; the browser only ever receives the publishable key
  (when deployed). `.env*`, `.secrets/`, `amplify.local.json`, `.amplify/`, `.data/` are gitignored.
- **Headers:** `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin` (`next.config.ts`).
- **Secret scan:** `gitleaks` **8.30.1** over the full git history (16 commits, ~1.09 MB) and a precision grep
  (`AKIA…`, `aws_secret_access_key`, private keys, tokens) — **0 findings** (2026-12-19). No secret is committed;
  `.env*`, `.secrets/`, `.amplify/`, `.data/` are gitignored.
- **Accessibility & kitchen ergonomics:** 44 px+ tap targets, 54–72 px checklist rows and quiz options, **per-action
  icons** (🔪🍲💧🥣🥡🧽) on each checklist row, large
  type (worker titles ≥ 18 px), high-contrast safety banners, source original visible in 한국어 UI mode and an
  English gloss beside every worker step in the default EN mode, language toggle fixed at the top of the worker
  screen, Vietnamese device-voice button with honest text fallback, mobile-first 390 px → desktop 1440 px
  (E2E confirms zero horizontal overflow, and 0 Hangul outside the toggle label across 33 EN DOM scans).

---

## Repository structure

```
kitchenbridge/
├─ amplify.jsonc                       # Amplify Gen 3 app config (committed)
├─ migrations/
│  ├─ 20261218114000_init_kitchenbridge.sql        # tables + grants + RLS + policies
│  └─ 20261218233000_status_hardening.sql          # tasks.meta, worker isolation, task_checks + trigger, task_readback_keys, bootstrap_store()
├─ seed.sql                            # optional sample rows for `local backend seed`
├─ next.config.ts · tsconfig.json · postcss.config.mjs · package.json
├─ .env.example · .gitignore · LICENSE (MIT) · README.md
├─ docs/
│  ├─ agent-toolkit-proof.md           # skill install proof (contest requirement #1) + live deployment status
│  ├─ article-draft.md                 # Builder Center article draft ≥500 words (all 7 required items)
│  ├─ live-deploy-evidence.md          # deployments, live checks, evidence log
│  ├─ final-review-brief.md            # pre-submission 3-person final review brief
│  ├─ final-review-meeting-2026-12-19.md # final CTO/CMO/PM review → P0/P1/P2 + resolutions
│  ├─ en-mode-meeting-2026-12-19.md     # EN-mode review notes
│  ├─ cto-review-claude-2026-12-18.md  # round-1 Claude CTO review → resolution table
│  ├─ deep-review-meeting-2026-12-18.md # round-2 CTO (Claude) + CMO (ChatGPT) review, decisions, resolutions
│  ├─ demo-video-script.md             # <3 min demo video script (timed, verbal competition mention)
│  └─ skill-proof/                     # raw CLI logs (environment versions, add-skill output)
├─ deliverables/
│  ├─ kitchenbridge-demo-en.mp4        # English demo video v3 (2:54, recorded live on qjg31u08s1) + 1.7 s live Zhiyu excerpt (147.30–149.00 s)
│  └─ video-assets/                    # narration, timeline, schedule, verification keyframes
├─ screenshots/                        # 40 EN E2E screenshots (1440 / 390) + e2e-report.json (+ KO-era archive)
├─ scripts/
│  ├─ smoke-test.ts                    # npm test — 19 Korean-path scenarios + 9 English tests (28 total) incl. CTO round-1/2 regressions
│  ├─ e2e_screenshots.py               # Playwright E2E + screenshot capture
│  ├─ amplify-bootstrap.ts             # npm run bootstrap:amplify [-- --seed]  (store → manager member → demo seed)
│  └─ build.sh                         # split-phase build for memory-constrained sandboxes
└─ src/
   ├─ app/
   │  ├─ page.tsx / HomeClient.tsx
   │  ├─ manager/page.tsx / ManagerClient.tsx
   │  ├─ worker/page.tsx / WorkerClient.tsx
   │  ├─ demo/page.tsx / DemoClient.tsx
   │  ├─ layout.tsx · globals.css
   │  └─ api/
   │     ├─ health/route.ts
   │     ├─ state/route.ts
   │     ├─ demo/reset/route.ts
   │     ├─ qr/route.ts
   │     ├─ units/route.ts
   │     ├─ tasks/route.ts
   │     ├─ tasks/[id]/{route,clarify,ack,send,readback,check,questions}/route.ts
   │     ├─ ai/{parse,translate,readback,verify,guard}/route.ts
   │     └─ speech/{polly,transcribe}/route.ts
   ├─ components/ (AppShell, Icons)
   └─ lib/
      ├─ schema.ts (zod) · lexicon.ts · parser.ts · guard.ts · translate.ts
      ├─ verify.ts · readback.ts · pipeline.ts · public.ts · ai.ts · bedrock.ts
      ├─ demo-data.ts · seed.ts · store.ts · amplify-data.ts · http.ts
      ├─ client.ts (browser fetch helpers + per-language device worker id)
      ├─ ui-i18n.tsx (EN default UI dictionaries, `EN | 한국어` provider, English glosses for server Korean text + vi/zh steps)
      └─ ui-lang.ts (server-safe cookie/locale helpers)
```

---

## CTO code review (Claude) — 2026-12-18

A CTO review of the full MVP code (parser, guard, verifier, read-back, pipeline, RLS migration, AI adapters,
Amplify config) was run on claude.ai; the verbatim findings and how each was handled are recorded in
[`docs/cto-review-claude-2026-12-18.md`](docs/cto-review-claude-2026-12-18.md).

**Fixed in code (with regression tests 11–13):**

- same-clause allergy conflict was skipped when the clause also mentioned "알레르기" → conflict detection no
  longer exempts such clauses (Scenario C works without a comma too);
- allergen phrasing with a particle ("땅콩에 알레르기") missed; allergen list extended (오징어·고등어·돼지고기·닭고기·쇠고기·잣·조개류 등);
  an unspecified allergy could pass silently → now produces a blocking `safety` clarification question;
- Bedrock merge: LLM `note_ko` is no longer used, LLM titles must be aligned by item and made only of source words,
  and safety texts are always taken from the deterministic translator;
- verifier substring matching ("2" matched "12"/"20") → token-boundary matching; allergy translations must also
  contain a prohibition (KHÔNG / 禁止);
- parser: `500g` → `500 g` (was "00g"), `120인분`, `6시 30분 전` (minutes), `밤 12시` → `00:00`,
  location only when it is a destination (not "냉동고에서 꺼내서"), multi-quantity / multi-action clauses split
  into separate tasks, Korean-numeral boundary ("네모" is not 4모), safety/warning clauses no longer leak into items;
- read-back: wrong quantity options mirror the `(20 kg)` converted format, single-task action questions padded to
  3 options, safety prompts differentiated by kind;
- RLS migration: creator can read their store row (first-store bootstrap), workers can update task progress
  (member update policy), confirmations append-only with `ignore-duplicates` upsert removed, spoof-able
  `member_id`/`actor` checks added, question edits limited to owner/manager;
- Amplify: Polly enabled only by `POLLY_REGION`, Bedrock 25 s timeout before deterministic fallback,
  `/api/health` explains the `KB_ACCESS_TOKEN` requirement.

**Documented after round 1 — since implemented in round 2 (see below):** server-side grading, per-worker
confirmations, Amplify preview persistence bootstrap (`DATA_BACKEND=amplify`), worker task-write isolation.
**Still roadmap:** per-user JWT sign-in, DB-side grading RPC.

## Deep review meetings (CTO/CMO) — 2026-12-18

After round 1 was merged, a **second, stricter cross-check** was run with the same sessions
(Claude = CTO, ChatGPT = CMO) against the 4 judging criteria (technical innovation · craft · usefulness · storytelling).
Full minutes: **[`docs/deep-review-meeting-2026-12-18.md`](docs/deep-review-meeting-2026-12-18.md)**.

**What the round-2 review caught → what changed in this commit**

| Review finding | Shipped in code / docs |
|---|---|
| Read-back `correct` / `explain` were exposed by `/api/state`; Amplify members could read the answer key directly; demo auto buttons needed the key | `publicTask()`/`publicState()` strip `correct`/`explain`/`explain_ko` from **every** API response; wrong answers → `corrections[]` + server-side option reshuffle; Amplify stores keys in `task_readback_keys` (manager-only RLS); `/demo` uses server-side `mode: wrong_first\|correct` fenced to `seeded && store.demo` (`KITCHENBRIDGE_DEMO_AUTO=0` disables); auto confirmations carry `데모 자동` |
| `/api/health` GET seeded `.data/state.json` / could POST a store (write-on-read) | health uses read-only `peekState()` / SELECT-only `amplifyHealthPing()`; returns `200 initialized:false` before bootstrap, no model id/region; `/api/state` auto-seeds only the file store; Amplify seeding is an explicit POST |
| One worker's pass marked the whole card understood; one shared checklist | per-worker `worker_id` on confirmations/questions/checks; `checks[itemId] = {worker_id, at}`; **cannot tick before your own read-back passes** (409 `readback_required` + DB trigger); completed = all items checked **and** every checker passed; manager per-worker panel; `attempt` per worker+lang; v1 state file migrates on read |
| Amplify bootstrap never created the creator's manager member row; no seed path; worker could UPDATE the whole task row; no token check | `bootstrap_store()` RPC (store + manager member, one transaction); `amplifySeedDemo()` + `scripts/amplify-bootstrap.ts`; `tasks.meta` separated from `tasks.structured`; `tasks_update_member` dropped (manager-only writes); `confirmations` INSERT manager-only; `task_checks` + `task_checks_confirmation_guard` trigger; clear `amplify_auth_required` error |
| "I haven't seen that before" differentiators (CTO #1, CMO top pick A) | **AI Grounding Diff** in the guard demo: source words highlighted green, invented fields struck in red, `N개 중 M개 차단`; **QR** (`/api/qr`, offline SVG) + worker links on the manager screen; **per-action icons** on the checklist; **vi device voice** button with honest fallback notice; **"이번 지시에서 AWS가 한 일"** trace; "완료 전 체크 불가" rule made visible |
| Craft & storytelling | README hero screenshot + badges + one-line differentiators; `docs/demo-video-script.md` (2:50 timed, verbal *AWS Amplify Your Ideas* mention); `docs/article-draft.md` (Builder Center ≥500 words, 7 required items); over-claim wording fixed ("local E2E UI response time", "simulated test", "estimate") |

**Honest notes carried into Limitations (updated 2026-12-19)** — the live deployment is up at https://kitchenbridge.amplify.app (Amplify Gen 3, `ap-southeast-2`) with Amplify Data API persistence; Bedrock on-demand quota for this new account is still 0 in `ap-southeast-2` (account verification pending), so live AI calls fail closed to the deterministic engine; **Amazon Polly is live** (role permissions `full` → `polly:SynthesizeSpeech`, `Playing Amazon Polly (cmn-CN)` on the Chinese worker screen); server-side Data API auth is SigV4 `service_role` (per-user Amplify Auth sign-in is roadmap), worker ids are device-local in the demo,
grading is server code (a DB grading RPC was considered overkill for now — but `confirmations` insert is manager-only),
and no real-user field test / measured AWS bill exists yet. The 2026-12-18 review rows above are kept as the
historical record; the current state is the **Final review (2026-12-19)** section.

## Final review (2026-12-19) — submission readiness

A 3-person final review (PM · CMO ChatGPT · CTO Claude) against the judging criteria produced a **Conditional GO**
with a P0 list; every P0 is now implemented: see
[`docs/final-review-meeting-2026-12-19.md`](docs/final-review-meeting-2026-12-19.md) and
[`docs/final-review-brief.md`](docs/final-review-brief.md). Summary of what changed after that review:

- **Live copy & security:** home hero/stat/architecture copy corrected (18.4% labelled as the wholesale/retail,
  accommodation & food-service combined category; "flags these gaps" instead of "catches all of it"; the guard
  blocks AI drafts instead of "AI never invents"; no Transcribe / voice-input claim; honest Bedrock-quota note);
  demo headline is now "The 15-second aha demo — a wrong answer caught in about a second" with the measured
  **1.1 s** figure; `/api/demo/reset` is same-origin only, locked to the English seed on the hosted app, and rate-limited.
- **Docs & evidence:** article-draft.md (Transcribe/S3 removed, Bedrock wording honest, Polly cost recalculated
  to $8.64–$17.28 / ~$4–9 cached, total ≈ $10–20, scripted-demo notice, meta/preview/upload-link/reset(ko) guidance
  removed), this README (EN-first rewrite), `agent-toolkit-proof.md §4` (live deployment), `VERIFICATION.md`
  (keyframe-05 re-extracted at **129.0 s**, audio checks, copy-fix note).
- **Video verification:** keyframe-05 = the actual BLOCKED frame at 129.0 s; audio re-checked for the contest-name
  narration (1.3–15.4 s) and the Polly segment (140.7–147.1 s) — narration present, aligned and audible; note the
  video's audio track is the English narration plus a 1.7 s excerpt of the live Polly Zhiyu mp3 at 147.30–149.00 s (retrieved from the live `/api/speech/polly` for the same Chinese checklist after recording; Playwright captures no page audio, so it is not the page's own playback).
- **Secret scan:** gitleaks 8.30.1 full history — 0 findings.
- **Keep-alive:** external scheduled health check, twice daily (09:00/21:00 KST); first scheduled execution pending verification — it calls `/api/health` during judging and flags an unhealthy backend.

## Storytelling kit (demo video script · Builder Center article)

- **Demo video (YouTube, public): https://youtu.be/HW_tYf-6HJs** — 2:54, 100% EN mode, recorded live on deployment
  `qjg31u08s1`; description first line `#AWSAmplifyCompetition` (same file: `deliverables/kitchenbridge-demo-en.mp4`).
- [`docs/demo-video-script.md`](docs/demo-video-script.md) — earlier 2:50 storyboard; see
  `deliverables/video-assets/verification/VERIFICATION.md` for the shipped video's verification.
- [`docs/article-draft.md`](docs/article-draft.md) — ≥500 words covering (a) overview, (b) aha moment, (c) tips, (d) lessons,
  (e) operating cost (marked *estimate*, not measured), (f) category `#workplace-efficiency`, (g) live URL / GitHub / video links.

## Limitations & roadmap

- **Live deployment (2026-12-18)** — https://kitchenbridge.amplify.app (production) runs on AWS Amplify Gen 3 in `ap-southeast-2` (the earlier preview deployment is not maintained). Both migrations, `bootstrap_store()` and the Data API were exercised on the live backend (`/api/health` → `200`, `dataBackend: "amplify-data-api"`, `initialized: true`). Verified live: `/demo` full loop (ambiguity block → clarify → send → vi read-back wrong → re-explain → pass → question/answer → done), Grounding Diff guard, manager ambiguity block + per-worker QR, worker vi/zh checklists, server-graded read-back and `task_checks` ticks (screenshots `screenshots/live-*.png`).
- **Amazon Bedrock live calls blocked by account quota** — integration `kb_bedrock` is connected (`BEDROCK_REGION=ap-southeast-2`, `BEDROCK_MODEL_ID=apac.amazon.nova-lite-v1:0`) and the session policy allows `bedrock:InvokeModel`, but the account's on-demand quota in `ap-southeast-2` is **0** for every model (`ThrottlingException: Too many tokens per day`; `us-east-1` answers “account is currently being verified”). The AI layer fails closed to the deterministic engine; `/api/health` shows `ai.engine: "bedrock"` because the integration is configured, not because a token was served.
- **Amazon Polly is live** — role permissions `full` grants `polly:SynthesizeSpeech`; `POLLY_REGION=ap-southeast-2`, `POLLY_ZH_VOICE=Zhiyu` (neural, cmn-CN). The Chinese worker screen shows `Playing Amazon Polly (cmn-CN)`; Web Speech is only a fallback if a Polly call fails. Vietnamese has no Polly voice (device voice only).
- **Hosted demo Data API auth is server-side SigV4 `service_role`** (no 15-minute JWT to expire; see Deploy notes). Per-user Amplify Auth sign-in and per-request JWTs are
  roadmap; the public demo API is therefore unauthenticated by design (a shared synthetic demo store). `/api/demo/reset`
  is protected (same-origin, English-seed lock, rate limit) so an outside caller can only restore the canonical English
  seed, not switch the store to Korean or inject data. No real store data is held here — every scenario is synthetic.
- **Worker identity in the demo is device-local** (`localStorage` `kb_worker_id_vi/zh`), i.e. per browser/per language, not per
  person; the UI says so. Production would derive `worker_id` from the signed-in member.
- **Grading is server code, not a DB RPC** — confirmation rows are inserted only with the manager token (`confirmations_insert_manager`)
  and the `task_checks` trigger enforces the "pass first, then tick" rule, but a `SECURITY DEFINER grade_readback()` RPC
  would move the whole computation into the DB (roadmap).
- **Demo mode has no authentication**; the scripted `/demo` auto-answer mode is limited to `seeded && store.demo` tasks
  (auto confirmations are labelled `demo auto`) and can be disabled with `KITCHENBRIDGE_DEMO_AUTO=0`.
- **Amplify SSR is serverless** — a plain file store (`.data/state.json`) is not durable there; a hosted environment sets
  `DATA_BACKEND=amplify`, and `/api/health` performs a real Data API SELECT via SigV4 — intended to keep the Basic backend awake (first scheduled execution pending verification).
  An external scheduled health check calls that health endpoint twice daily (09:00/21:00 KST); first scheduled execution pending verification, and it flags an
  unhealthy or uninitialised response.
- **Demo timer** — the live demo's "Wrong answer caught" timer measured **1.1 s** (submit → re-explanation) in the
  recorded run; the local E2E timer is a local round-trip, not AI/LLM latency. All costs are public list-price **estimates** (not measured).
- **Voice input (Amazon Transcribe) is not implemented** (roadmap) — the route answers 501 and the UI does not offer voice input; text input is always available.
- **Deterministic translations** cover the demo vocabulary and common kitchen phrases; unknown words stay in
  the source language (with the original clause shown) — the Bedrock adapter replaces this when its quota allows it.
- **Field testing** with real owners/workers (5–10 people) and SUS/understanding comparisons is planned in
  Week 3 of the roadmap; no real-user data is claimed here.
- Possible extensions: more languages (Thai, Khmer, Uzbek), shift-handover summary export, franchise HQ
  distribution, offline mode.

---

## AWS Agent Toolkit skill usage (contest requirement #1)

- Installed: `aws agent-toolkit add-skill --skill-name aws-amplify` → **aws-amplify v3** at
  `~/.claude/skills/aws-amplify` (100 files) on AWS CLI **2.44.3** + Node **24.24.0**.
- Used the skill's `SKILL.md` + references to produce `amplify.jsonc`, the PostgreSQL/RLS migration,
  `src/lib/amplify-data.ts` (Data API adapter) and `src/lib/bedrock.ts` (Bedrock integration env & adapter).
- Full evidence, command outputs and file list: **[`docs/agent-toolkit-proof.md`](docs/agent-toolkit-proof.md)**.

---

## License

[MIT](LICENSE) © 2026 KitchenBridge contributors.
