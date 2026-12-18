# KitchenBridge

**Translation delivers. KitchenBridge confirms understanding.**

A closed-loop kitchen shift communication app for Korean restaurants with multilingual staff.
A manager's spoken or typed Korean instruction becomes a **structured task card**, an **ambiguity/unit guard**
asks the manager back before anything is sent, the worker gets a **large-type checklist in Vietnamese or
Chinese** (with the Korean original shown), and must pass a **teach-back (read-back) check** before the
manager sees **"이해 확인됨 ✅" (understanding confirmed)**.

Built for the **AWS Amplify Your Ideas** hackathon · category **`#workplace-efficiency`**.
Stack: Next.js 15 · TypeScript · Tailwind CSS 4 · AWS Amplify Gen 3 (Hosting, PostgreSQL 17 + Auth + Data API + RLS) ·
Amazon Bedrock · Amazon Polly (Chinese only) · Amazon Transcribe (optional Korean voice input).

> **Demo Kitchen notice:** every store, worker, and scenario in this repository is **fictional / synthetic**
> (e.g. "Demo Kitchen", "Nguyễn Văn A (가상)"). No real store, person, or incident is depicted.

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
- [Limitations & roadmap](#limitations--roadmap)
- [AWS Agent Toolkit skill usage (contest requirement #1)](#aws-agent-toolkit-skill-usage-contest-requirement-1)
- [License](#license)

---

## What it does

A busy Korean kitchen: the head chef fires off 20 seconds of spoken instructions; a Vietnamese or Chinese
cook nods. Thirty minutes later the onions were cut two bags instead of two boxes. Nobody lied — the
instruction was *translated*, but **understanding was never confirmed**. KitchenBridge makes that
confirmation a required, visible step.

1. **Korean instruction → structured task card**
   - Text input (voice via Amazon Transcribe is an optional Week 3 feature; text is always available).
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
   - **Chinese (Mandarin)**: text + listening. `POST /api/speech/polly` tries Amazon Polly `cmn-CN` (voice `Zhiyu`);
     when Polly is not configured the UI falls back to the browser **Web Speech API (zh-CN)**, and otherwise
     shows a large-text notice.
   - Original Korean is shown next to every step — never hidden.
4. **Teach-back (read-back) understanding check**
   - 2–3 code-generated questions per card (safety question first, then quantity, then deadline).
   - Wrong answer → the app **re-explains the fact in simpler words** and asks again (attempts are kept).
   - Only a full pass flips the manager's status from `발송됨` to **`이해 확인됨 ✅`**.
   - Safety-critical items (allergy, fire/gas, knife, hot oil, hygiene) always require a read-back.
5. **Bidirectional questions**
   - Worker asks in Vietnamese/Chinese → manager sees the Korean translation and answers → the worker gets the
     answer translated back into their language.
6. **Completion & shift hand-over**
   - Worker ticks big checklist rows (≥ 44 px touch targets); manager sees `2/3 완료` and confirmation history.
   - When all items are ticked after a passed read-back the card becomes `완료 ✅`.
7. **Demo mode (no login, no AWS account)**
   - 1-click reset seeds **3 interactive scenarios + 1 completed card** and an audit log.
   - An **AI hallucination guard demo** shows a mock LLM draft trying to add `돼지고기 2kg` / `20분 20:00`
     and being blocked by the deterministic grounding guard.

### Demo scenarios (fictional)

| Scenario | Source text (Korean) | What it demonstrates |
|---|---|---|
| **A · galbi-thaw** | 뼈구이 5kg 냉동고에서 꺼내서 찬물에 해동하고, 양념 재료는 적당히 넣어서 30분 재워. 그다음 1인분씩 소분해서 냉장고 1층에 넣어 둬. 화기 조심하고 손 씻고. | `적당히` → vague clarification; fire + hygiene safety; 5 kg grounded |
| **B · onion-kimchi** | 양파 두 박스 썰어서 냉장고 2층에 넣고, 김치찌개 한 솥 끓여 놓아라. 6시 전에 끝내고. 오늘 땅콩 알레르기 손님 있으니까 땅콩 들어간 거 절대 내보내면 안 돼. | unit questions (`박스`, `솥`), `6시 전` am/pm question, peanut allergy badge; main 15-second demo |
| **C · allergy-conflict** | 오늘 새우 알레르기 손님 있으니까 새우 들어간 거 절대 내보내면 안 돼. 점심에 새우 볶음밥 10인분 만들어 놓고, 주방 바닥 좀 닦아 놔. | allergy warning + a task using the allergen → **safety verification fails → sending blocked (fail-closed)** |
| Completed sample | 김치찌개 10인분 끓여서 냉장고 3층에 넣어 둬. 오후 5시 전까지. | full lifecycle already finished (sent → read-back passed → all checked → completed) |

---

## The 15-second "aha" demo

Open **`/demo`** and press **"⚡ 15초 아하 데모 시작"**:

1. **0–4 s — manager**: the Korean instruction is parsed; three clarification questions are shown
   (`양파 1박스 = 몇 kg?`, `김치찌개 1솥 = 몇 인분?`, `6시 전 = 18:00?`). Gate: 🚫 *blocked until answered*.
2. One click applies the store answers (`10kg · 30인분 · 18:00`), ticks safety review and sends.
3. **worker (Tiếng Việt)**: peanut-allergy banner on top, 2-step checklist with `2 thùng (20 kg)` etc., and
   the 3-question read-back quiz.
4. Press **"✋ 일부러 오답 누르기"** → the wrong option is marked ✗, the correct one ✓, and the card shows
   **`Chưa đúng — giải thích lại`** (simpler explanation) — the timer freezes at **< 1 s**, well inside the
   15-second target.
5. Press **"정답으로 다시 확인"** → ✅ **`Đã xác nhận hiểu`** / manager panel status → **`이해 확인됨 ✅`**.
6. Worker asks `Hành tây cắt dày bao nhiêu?` → manager sees **`양파를 얼마나 굵게 썰어요?`** → answers
   `양파는 5mm 정도로 썰어 주세요` → worker sees **`Cắt hành tây dày khoảng 5 mm nhé.`**

The E2E run measured **0.8 s** (desktop) / **0.4 s** (mobile) from demo start to wrong-answer detection —
see `screenshots/e2e-report.json`.

---

## Screenshots

Captured by `scripts/e2e_screenshots.py` against the production build (Chromium, 1440×900 & 390×844).
All 32 images live in [`screenshots/`](screenshots/).

| Screen | File |
|---|---|
| Home (desktop) | [`screenshots/01-home-desktop-1440.png`](screenshots/01-home-desktop-1440.png) |
| Manager — clarification questions blocking send | [`screenshots/02-manager-clarify-blocked-desktop-1440.png`](screenshots/02-manager-clarify-blocked-desktop-1440.png) |
| Manager — safety conflict blocked (fail-closed) | [`screenshots/03-manager-safety-conflict-blocked-desktop-1440.png`](screenshots/03-manager-safety-conflict-blocked-desktop-1440.png) |
| Demo step 1 — ambiguities block sending | [`screenshots/05-demo-step1-clarify-blocked-desktop-1440.png`](screenshots/05-demo-step1-clarify-blocked-desktop-1440.png) |
| Demo step 2 — Vietnamese checklist + read-back quiz | [`screenshots/06-demo-step2-vi-checklist-quiz-desktop-1440.png`](screenshots/06-demo-step2-vi-checklist-quiz-desktop-1440.png) |
| Demo step 3 — **wrong answer detected in 0.8 s** | [`screenshots/07-demo-step3-wrong-detected-desktop-1440.png`](screenshots/07-demo-step3-wrong-detected-desktop-1440.png) |
| Demo step 4 — understanding confirmed ✅ | [`screenshots/08-demo-step4-understood-desktop-1440.png`](screenshots/08-demo-step4-understood-desktop-1440.png) |
| Demo step 5 — worker question translated to Korean | [`screenshots/09-demo-step5-question-ko-desktop-1440.png`](screenshots/09-demo-step5-question-ko-desktop-1440.png) |
| AI hallucination guard — BLOCKED | [`screenshots/12-demo-guard-hallucination-blocked-desktop-1440.png`](screenshots/12-demo-guard-hallucination-blocked-desktop-1440.png) |
| Manager — understood ✅ + attempt history | [`screenshots/14-manager-understood-after-demo-desktop-1440.png`](screenshots/14-manager-understood-after-demo-desktop-1440.png) |
| Manager — gate passed, ready to send | [`screenshots/15-manager-ready-to-send-desktop-1440.png`](screenshots/15-manager-ready-to-send-desktop-1440.png) |
| Worker (vi) — checklist + safety (mobile 390) | [`screenshots/16-worker-vi-s1-checklist-mobile-390.png`](screenshots/16-worker-vi-s1-checklist-mobile-390.png) |
| Worker (vi) — read-back wrong → re-explain | [`screenshots/17-worker-vi-readback-wrong-mobile-390.png`](screenshots/17-worker-vi-readback-wrong-mobile-390.png) |
| Worker (vi) — read-back passed | [`screenshots/18-worker-vi-readback-passed-mobile-390.png`](screenshots/18-worker-vi-readback-passed-mobile-390.png) |
| Worker (zh) — checklist + listen button | [`screenshots/20-worker-zh-checklist-mobile-390.png`](screenshots/20-worker-zh-checklist-mobile-390.png) |
| Manager — worker question in Korean | [`screenshots/23-manager-question-translated-desktop-1440.png`](screenshots/23-manager-question-translated-desktop-1440.png) |
| Worker (vi) — manager's answer in Vietnamese | [`screenshots/25-worker-vi-answer-received-mobile-390.png`](screenshots/25-worker-vi-answer-received-mobile-390.png) |
| Home / manager / S3 blocked (mobile 390) | `30-…`, `31-…`, `36-…` in [`screenshots/`](screenshots/) |

---

## Architecture

```
┌──────────────────────────── Browser (mobile-first, responsive 390 → 1440 px) ────────────────────────────┐
│  /            Home — Demo Kitchen status, closed-loop overview                                         │
│  /manager     Korean instruction → structured card → clarification → safety ack → send → progress/Q&A  │
│  /worker      Tiếng Việt / 中文 checklist → read-back quiz → ask the chef → completion                 │
│  /demo        Scripted 15-second aha demo + 3 scenarios + hallucination guard demo                     │
└───────────────┬──────────────────────────────────────────────────────────────────────────────────────────┘
                │ fetch /api/...   (Next.js 15 App Router, React 19, Tailwind CSS 4)
┌───────────────▼──────────────────────── AWS Amplify Gen 3 ───────────────────────────────────────────────┐
│  Amplify Hosting (Next.js SSR via @aws-amplifygen3/adapter-nextjs)                                       │
│                                                                                                          │
│  Next.js server routes (src/app/api/**)                                                                  │
│   ├─ /api/tasks            parse → clarify → ack → send → readback → check → questions (state machine)  │
│   ├─ /api/ai/{parse,translate,readback,verify,guard}   stateless AI endpoints + grounding guard         │
│   ├─ /api/speech/polly     zh only — Polly cmn-CN (Zhiyu); vi explicitly refused (400)                    │
│   ├─ /api/speech/transcribe Korean voice input stub → falls back to text editor                           │
│   ├─ /api/units            store unit dictionary (1박스 = 10kg …)                                         │
│   └─ /api/health           performs a real Data API query (keeps Basic backend from pausing)              │
│                                                                                                          │
│  Domain core (src/lib/)                                                                                  │
│   ├─ parser.ts       deterministic Korean parser: tasks, quantities, deadlines, safety, ambiguities      │
│   ├─ guard.ts        grounding guard — blocks any LLM ingredient/quantity/time not in the source         │
│   ├─ translate.ts    deterministic vi/zh translation composed from structured facts                      │
│   ├─ verify.ts       back-translation verification: numbers, converted units, times, allergens           │
│   ├─ readback.ts     code-generated teach-back questions (correct answer from structured data)            │
│   ├─ pipeline.ts     TaskRecord state machine + fail-closed gate                                        │
│   ├─ bedrock.ts      Amazon Bedrock Converse adapter (JSON prompts, zod-validated, guarded)              │
│   └─ store.ts        File store (.data/state.json, demo)  ⇄  amplify-data.ts (Data API/PostgREST, RLS)   │
│                                                                                                          │
│  Amplify backend (migrations/20261218114000_init_kitchenbridge.sql)                                      │
│   PostgreSQL 17 + Auth (email/password) + Data API (PostgREST-compatible) + RLS                          │
│   tables: stores · members · tasks · task_translations · confirmations · questions · unit_dicts · audits │
│                                                                                                          │
│  Integrations: Amazon Bedrock (first-party)   ·   Amazon S3 (voice files)   ·   Transcribe / Polly (SDK) │
└──────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

**Demo mode vs AWS mode**

| Concern | Demo / local (default) | Deployed on Amplify Gen 3 |
|---|---|---|
| Structured parsing & translation | Deterministic rules (`parser.ts`, `translate.ts`) | Same rules **+ Bedrock** when `BEDROCK_REGION` & `BEDROCK_MODEL_ID`/`AI_MODEL_ID` are set (`bedrock.ts`) — every LLM output is zod-validated, grounding-guarded and back-translation-verified, otherwise dropped |
| State | JSON file `.data/state.json` (`FileStore`) | `DATA_BACKEND=amplify` → Amplify Data API with RLS (`amplify-data.ts`) |
| Chinese listening | Browser Web Speech API (zh-CN) → large-text notice | Amazon Polly `cmn-CN` (`Zhiyu`) via `/api/speech/polly`, Web Speech fallback |
| Health check | File store ping | Real Data API query on `stores` (counts as backend usage — avoids the 7-idle-day pause) |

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

Additional invariants:

- **No invention:** the deterministic parser copies `raw` substrings from the source; the guard rejects any LLM
  draft that contains an item/value/unit/time/location absent from the source (`src/lib/guard.ts`).
- **Safety read-back is mandatory:** allergy/fire/knife/hot/hygiene questions always come first in the quiz.
- **Wrong answers never pass:** a wrong read-back answer records `passed:false` and returns a simpler
  re-explanation; only an all-correct submission flips the status to `이해 확인됨 ✅`.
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

Demo state lives in `.data/state.json` (gitignored). “↺ 데모 초기화” (or `POST /api/demo/reset`) re-seeds the
3 scenarios + 1 completed card.

**Memory-constrained sandbox note:** this workspace has `RLIMIT_DATA = 2 GB`, where a plain `next build` can run
out of memory. `scripts/build.sh` runs Next's two build phases (`--experimental-build-mode compile` then
`generate`) with `RAYON_NUM_THREADS=1` and a small V8 heap; it produced the build used for the E2E run and
screenshots. `deploy.build` in `amplify.jsonc` stays the documented Next.js adapter command (`npm run build`
inline via the adapter), so AWS builds are unaffected.

---

## Tests

```bash
npm test                          # tsx scripts/smoke-test.ts  → 13/13 passing
python3 scripts/e2e_screenshots.py   # Playwright E2E (desktop 1440 + mobile 390) → 20 checks, 32 screenshots
```

**Smoke test coverage (`scripts/smoke-test.ts`)**

1. Scenario B parse: 2 tasks, 3 ambiguities (`unit`, `unit`, `time`), peanut allergy, blocked status.
2. Clarification → unit dictionary → `20 kg` / `30 portions` normalized → vi/zh translations verified → 3
   read-back questions → safety ack required → gate passes → sent.
3. Wrong read-back detected → simpler re-explanation → retry passes → `understood` → all checks → `completed`.
4. Worker question vi → Korean → manager answer → vi translation; zh question too.
5. Scenario A: `적당히` clarification, fire + hygiene safety, `5kg`, duration `30분`.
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

**E2E coverage (`scripts/e2e_screenshots.py`)** — real browser against `next start`:

- API returns 409 for S2 before clarification, 409 for S3 (and still 409 after ack).
- 15-second demo flow end-to-end (clarify → checklist → wrong answer → 0.8 s detection → pass →
  `이해 확인됨 ✅` → question → Korean translation → answer → vi answer) on 1440×900 and 390×844.
- Wrong read-back → re-explain → retry pass → tick all → `completed`.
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
| `KB_ACCESS_TOKEN` | `amplify-data.ts` | signed-in member JWT for RLS-protected writes (server-side only) |
| `KITCHENBRIDGE_STORE_ID` | `amplify-data.ts` | optional store UUID; otherwise the first store row is used/created |
| `KITCHENBRIDGE_DATA_FILE` | `store.ts` | override `.data/state.json` path |
| `BEDROCK_REGION` | `bedrock.ts` | set by the Amplify Bedrock integration |
| `BEDROCK_MODEL_ID` | `bedrock.ts` | set when the integration is pinned with `--arn` |
| `AI_MODEL_ID` | `bedrock.ts` | fallback model / inference-profile id (`us.amazon.nova-lite-v1:0`) |
| `POLLY_REGION`, `POLLY_ZH_VOICE`, `POLLY_ENGINE` | polly route | default voice `Zhiyu`, engine `neural` (cmn-CN) |
| `TRANSCRIBE_REGION` | transcribe route | enables the stub message; full S3 job flow is roadmap |

Secrets (`.secrets/`, `.env*`, `amplify.local.json`) are gitignored. The AWS SDKs are only imported server-side
(`serverExternalPackages` in `next.config.ts`); no secret is ever exposed via `NEXT_PUBLIC_*`.

---

## Deploy to AWS Amplify Gen 3

Written from the **aws-amplify skill (v3)** guidance — see [`docs/agent-toolkit-proof.md`](docs/agent-toolkit-proof.md).
**Current status:** the AWS account is not connected yet, so these cloud commands have not been executed;
the repo already contains everything they need.

```bash
# 0) Prerequisites: AWS CLI v2 (2.43+ has amplifygen3), Node 24, AWS credentials
aws amplifygen3 app list            # verifies credentials (currently: "AWS credentials not found")

# 1) Create the app from amplify.jsonc (Next.js adapter, backend auth) — or let the first deploy create it
aws amplifygen3 create --name kitchenbridge

# 2) Connect Amazon Bedrock (first-party integration → injects BEDROCK_REGION / BEDROCK_MODEL_ID)
aws amplifygen3 integration connect bedrock --name kb_bedrock --app kitchenbridge --env preview --env production
#    if the integration is not pinned to a model, set the model id yourself:
aws amplifygen3 var set AI_MODEL_ID us.amazon.nova-lite-v1:0 -e preview -e production

# 3) Preview deploy (runs the adapter build, applies migrations/, prints the Visit URL)
aws amplifygen3 deploy
#    → check https://<preview-url>/api/health   (200, ai.engine = "bedrock", dataBackend = …)

# 4) Switch persistence to the Amplify Data API (after wiring auth, see note below)
aws amplifygen3 var set DATA_BACKEND amplify -e preview -e production

# 5) Production deploy — only with the user's go-ahead
aws amplifygen3 deploy -e production
```

Notes:

- `amplify.jsonc` sets `deploy.build` to `npx @aws-amplifygen3/adapter-nextjs` (Next.js 15.5.15+ adapter) with
  `output_directory: .amplify`, `deploy.install: npm ci`; `backend.auth` enables email/password sign-in
  (`appName: KitchenBridge`).
- `migrations/20261218114000_init_kitchenbridge.sql` is applied by `deploy`. It creates all tables with grants,
  RLS and policies (see below).
- `DATA_BACKEND=amplify` is prepared (`src/lib/amplify-data.ts`) but the deployed UI still needs a sign-in step
  so writes carry a member JWT (`KB_ACCESS_TOKEN`). Amplify SSR runs in a serverless environment where the plain
  file store is not durable, so a hosted preview must set `DATA_BACKEND=amplify` (plus `KB_ACCESS_TOKEN` for the
  first deploy) rather than relying on `.data/state.json`.
- **Basic-plan backend pause:** Amplify Basic backends pause after **7 idle days**, 100 BCU-hours/month, or 1 GiB DB.
  `/api/health` performs a real Data API query (`stores?select=id&limit=1`) — it needs `KB_ACCESS_TOKEN` because
  RLS allows only store members; schedule a daily GET on the production health URL during judging
  (2027-01-16 → 02-12) to keep it awake. Check monthly BCU usage with
  `aws amplifygen3 app get --app kitchenbridge`.

---

## Data model & row-level security

`migrations/20261218114000_init_kitchenbridge.sql` (PostgreSQL 17, all tables in `public`):

| Table | Key columns | RLS (summary) |
|---|---|---|
| `stores` | id, name, default_worker_lang, created_by | members SELECT; creator INSERT; managers UPDATE |
| `members` | store_id, user_id, display_name, role (`manager`/`worker`), lang | own row or manager; creator adds self as first manager; self updates name/lang (`role='worker'` check prevents self-escalation) |
| `tasks` | store_id, created_by, source_text, structured jsonb, status, scenario_key | store members SELECT; managers INSERT/DELETE; managers + members UPDATE (worker progress) |
| `task_translations` | task_id, lang (`vi`/`zh`), title, steps/safety/readback jsonb, verified, engine | store members SELECT; managers write |
| `confirmations` | task_id, member_name, lang, answers jsonb, passed, wrong_count, attempt | store members SELECT/INSERT (append-only) |
| `questions` | task_id, member_name, lang, text_orig, text_ko, answer_ko, answer_translated, status | store members SELECT/INSERT/UPDATE |
| `unit_dicts` | store_id, term, applies_to, per_unit, base_unit (unique `store_id, term, applies_to`) | store members SELECT; managers write |
| `audits` | store_id, task_id, actor, event, payload jsonb | managers SELECT; store members INSERT (server writes; append-only) |

- Helper functions `private.is_store_member(uuid)` / `private.is_store_manager(uuid)` live in a `private`
  schema (not served by `/rest/rpc`), are `SECURITY DEFINER` with `set search_path = ''`, and check
  `(select auth.uid())`.
- Every policy predicates on membership/ownership; no `USING (true)` and no disabled RLS.
- `confirmations` / `questions` store only display names — no real names, contacts, accounts, or health data.

---

## AI adapters & guardrails

**Amazon Bedrock (`src/lib/bedrock.ts`)**
- Uses Bedrock Runtime **Converse** API with JSON-only system prompts; model id from `BEDROCK_MODEL_ID` or
  `AI_MODEL_ID`; region from `BEDROCK_REGION`.
- Three calls: structure draft, translation per language, free-text Q&A translation.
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

**Amazon Transcribe (`/api/speech/transcribe`)**
- Text input is always available. Voice upload → S3 → Transcribe job → poll is Week 3 scope; the route answers
  `501 transcribe_not_configured` (or `transcribe_pipeline_pending`) with `fallback: "text_input"`.

---

## Operating cost estimate

> **All figures below are estimates** (public list-price order of magnitude, 2026-12) and must be replaced with
> measured AWS Cost Explorer / Bedrock token logs before the article submission. Bedrock is **not** part of the
> AWS Free Tier.

| Item | Assumption | Monthly estimate |
|---|---|---|
| Amplify Hosting (Basic/free plan) | 1 store demo, low traffic, SSR within free tier (5 vCPU-hrs / storage) | **$0** (within Free tier; pay-as-you-go above) |
| Amplify backend (Basic/free plan) | PostgreSQL 17 1 GiB, 100 BCU-hours/month, kept alive by daily `/api/health` DB query | **$0** |
| Amazon Bedrock — Amazon Nova Lite | 4–5 calls per instruction ≈ 8–12k input + 2–3k output tokens → ~**$0.001–0.002 / instruction**; 30 instructions/day × 30 days = 900/month | **~$1–2 / store** |
| Amazon Polly (zh only, neural) | ~300–600 chars per instruction, maybe 60 listens/day (~18k chars/mo) | **< $0.50** |
| Amazon Transcribe (optional voice) | ~20 s clip ≈ $0.005–0.01; voice as a convenience only | **$0–1** (samples only) |
| S3 (voice files, deleted after transcription) | < 1 GB | **< $0.05** |
| **Total** | 1 store, 30 instructions/day | **≈ $1–4 / month** (mostly Bedrock) |

Guardrails: AWS Budgets alerts at **$5 / $20**, `/api/health` shows engine mode, demo mode makes **zero** Bedrock
calls, LLM usage is logged server-side (tokens) for measured values; a daily token cap is configured in the Amplify
environment (roadmap: `BEDROCK_MAX_TOKENS_PER_DAY`).

---

## Security, privacy & accessibility

- **Privacy by design:** display names only (e.g. “Nguyễn Văn A (가상)”), no phone/account/health data; audit
  log stores instruction/confirmation events only; voice files are deleted after transcription (policy).
- **Prompt-injection posture:** worker questions are treated as data, never as instructions; output is shown
  only after zod validation; LLM drafts pass the grounding guard.
- **Least exposure:** AWS SDK calls are server-side only; the browser only ever receives the publishable key
  (when deployed). `.env*`, `.secrets/`, `amplify.local.json`, `.amplify/`, `.data/` are gitignored.
- **Headers:** `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin` (`next.config.ts`).
- **Accessibility & kitchen ergonomics:** 44 px+ tap targets, 54–72 px checklist rows and quiz options, large
  type (worker titles ≥ 18 px), high-contrast safety banners, original Korean always visible, language toggle
  fixed at the top of the worker screen, mobile-first 390 px → desktop 1440 px (E2E confirms zero horizontal
  overflow).

---

## Repository structure

```
kitchenbridge/
├─ amplify.jsonc                       # Amplify Gen 3 app config (committed)
├─ migrations/
│  └─ 20261218114000_init_kitchenbridge.sql   # tables + grants + RLS + policies
├─ seed.sql                            # optional sample rows for `local backend seed`
├─ next.config.ts · tsconfig.json · postcss.config.mjs · package.json
├─ .env.example · .gitignore · LICENSE (MIT) · README.md
├─ docs/
│  ├─ agent-toolkit-proof.md           # skill install proof (contest requirement #1)
│  └─ skill-proof/                     # raw CLI logs (environment versions, add-skill output)
├─ screenshots/                        # 32 real E2E screenshots (1440 / 390) + e2e-report.json
├─ scripts/
│  ├─ smoke-test.ts                    # npm test — 13 scenarios incl. CTO-review regressions
│  ├─ e2e_screenshots.py               # Playwright E2E + screenshot capture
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
   │     ├─ units/route.ts
   │     ├─ tasks/route.ts
   │     ├─ tasks/[id]/{route,clarify,ack,send,readback,check,questions}/route.ts
   │     ├─ ai/{parse,translate,readback,verify,guard}/route.ts
   │     └─ speech/{polly,transcribe}/route.ts
   ├─ components/ (AppShell, Icons)
   └─ lib/
      ├─ schema.ts (zod) · lexicon.ts · parser.ts · guard.ts · translate.ts
      ├─ verify.ts · readback.ts · pipeline.ts · ai.ts · bedrock.ts
      ├─ demo-data.ts · seed.ts · store.ts · amplify-data.ts · http.ts
      └─ client.ts (browser fetch helpers)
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

**Documented, not yet implemented (see Limitations):** server-side grading & auth, serverless persistence for
Amplify preview (`DATA_BACKEND=amplify`), per-user JWT, per-worker confirmations.

## Limitations & roadmap

- **AWS account not connected yet** — live Amplify URL, Bedrock/Polly live calls, and real Data API persistence
  are prepared but not yet deployed (see `docs/agent-toolkit-proof.md` §4).
- **Demo mode has no authentication** (and the demo is meant to run locally). Read-back `correct` answers are
  part of the demo state and grading calls are unauthenticated — the production path needs Amplify Auth sign-in,
  server-side grading and per-user JWTs before exposure to real stores.
- **Amplify SSR is serverless** — a plain file store (`.data/state.json`) is not durable there. For a hosted
  preview use `DATA_BACKEND=amplify`; the single `KB_ACCESS_TOKEN` stands in for a signed-in member until the
  Auth UI is wired, and `/api/health` keeps the Basic backend awake only when that token is set.
- **Per-worker confirmation** — a passed read-back by one worker marks the card `이해 확인됨`; tracking a separate
  confirmation per worker/language is a next migration. Confirmations are append-only; `passed` is computed by
  the server code today, not by a DB function.
- **Worker task updates** — the member update policy lets a worker write the whole `tasks` row (read-back, ticks,
  status); splitting worker progress into its own table keeps `source_text` manager-only (TODO in the migration).
- **Transcribe voice pipeline** (S3 upload → job → poll) is Week 3 scope; text input is always available.
- **Deterministic translations** cover the demo vocabulary and common kitchen phrases; unknown words stay in
  Korean (with the original clause shown) — the Bedrock adapter replaces this when configured.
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
