# When "Yes, Chef" Isn't Enough — Building KitchenBridge on AWS Amplify

> **Alternate title:** Beyond Translation: Building KitchenBridge
> **Draft for AWS Builder Center (≥500 words)** · category **`#workplace-efficiency`** · requires final links before publishing.
> Demo Kitchen notice: all stores, workers and scenarios below are **fictional / synthetic** ("Demo Kitchen",
> "Nguyễn Văn A (demo)"). Numbers are local test measurements; costs are public list-price **estimates**.
> **Update 2026-12-19 — 100% English mode.** The live app now runs **English by default with zero Hangul on
> screen** (only the `한국어` label of the `EN | 한국어` switch is Korean). English instructions are parsed for
> real: ambiguity (box · pot · 6 o'clock · as needed), allergies (peanut · shrimp) and task splitting work on
> English source text, and the worker screen shows Vietnamese/Chinese + an English gloss only. Korean-source
> instructions still work when you switch to 한국어 and reset the demo (`POST /api/demo/reset {lang:"ko"}`).

## (a) Build overview — why this matters and what problem it solves

In our fictional demo kitchen, a head chef gives a 15-second instruction — in Korean or in English:
*"Slice two boxes of onions… finish before six… today there's a peanut allergy guest."* A Vietnamese cook nods. Thirty minutes later, the
onions were cut two **bags** instead of two **boxes**, and the peanut-allergy warning sat in a chat message nobody
re-read. Nobody lied. The instruction was *translated* — but **understanding was never confirmed**.

That gap is the problem KitchenBridge addresses. Existing translation tools deliver words; they cannot tell a
manager whether the person on the other side actually understood the quantity, the deadline or the allergy rule.
KitchenBridge is a closed-loop kitchen shift communication app for Korean restaurants with multilingual staff.
The live app ships three fictional scenarios in English (and the same three in Korean when the UI is switched):
**Scenario A — Galbi** (*"Take 5 kg of galbi out of the freezer and thaw it in cold water. Add the seasoning
ingredients as needed and marinate for 30 minutes. Then portion it into 1-serving packs and put them on fridge
shelf 1…"* → thaw 5 kg of galbi, marinate for 30 minutes, portion per serving) where the vague *"as needed"*
must be confirmed against the store's standard — 100 g of seasoning per 1 kg of galbi; **Scenario B — onions
2 boxes · kimchi stew 1 pot · peanut allergy** (the 15-second aha demo below); and **Scenario C — a
shrimp-allergy warning that conflicts with a shrimp fried-rice task**, where the send gate fails closed. The
loop works like this:


1. A manager's typed (or voice, via Amazon Transcribe) instruction — **Korean or English** — becomes a
   **structured task card** (English text is parsed by a deterministic rule parser: quantities, units,
   deadlines, locations, safety rules, phrasal verbs and pronouns included).
2. An **ambiguity and unit guard** asks the manager back — *how many kg is a box? is 6 o'clock morning or
   evening?* — and blocks sending (HTTP 409, fail-closed) until the answer is in. Answers are remembered in a
   store unit dictionary (1박스 = 10kg → `2 thùng (20 kg)`).
3. The worker receives a **large-type checklist in Vietnamese or Chinese** with an English gloss beside every
   step (the source-language original stays visible only in 한국어 UI mode), action icons, safety banners, and —
   for Chinese — listening via **Amazon Polly** (`cmn-CN`, neural voice
   `Zhiyu`; live at `/api/speech/polly`, returning mp3 audio). Amazon Polly has no Vietnamese voice, so the
   Vietnamese screen offers the phone's own voice (Web Speech `vi-VN`) and says so honestly when the device has
   none.
4. Before ticking anything, **each worker must pass a 3-question teach-back (read-back) quiz**. A wrong answer
   returns a simpler re-explanation and reshuffles the options. Understanding is confirmed **per worker**; a
   checklist item can only be ticked by a worker whose own read-back passed. A card completes when every item
   is checked **and** every checker has passed.
5. Workers can ask questions in their own language — the manager sees it in the chef's language (English for
   an English-source instruction) and answers; the answer comes back translated on the worker's screen.
6. **100% English EN mode for global judges.** Every screen is English by default with an `EN | 한국어` switch
   in the header (`?ui=en|ko`, cookie + localStorage). In EN mode `/, /demo, /manager, /worker` contain **zero
   Hangul** — checked automatically by a Playwright DOM scanner that reads visible text, input values,
   placeholders, aria-labels, titles, alt text, SVG text, `document.title` and meta description, and allows
   exactly one exception: the `한국어` label of the toggle itself. The scanner runs after interactions too
   (clarify, wrong answer, guard diff, QR, mobile 390 px, browser locale `ko-KR`) — 186 E2E checks, 28 smoke
   tests. The data language and the UI language are separate: the default seed is English, resetting with
   `{lang:"ko"}` seeds the Korean originals, and switching the UI language never deletes data.

## (b) Key insights — the "aha" moment

**The moment we stopped trusting the LLM blindly.** We use Amazon Bedrock (Amazon Nova Lite) to help structure
Korean-source instructions and draft translations, but every LLM draft is checked by a deterministic
**grounding guard** against the source text. If the model adds something that is not literally in the source —
say `2 kg of pork`, `20 minutes` or `20:00`, `fridge shelf 2` — the guard discards the draft (fail-closed) and
keeps the rule-based result. An **English-source** instruction is structured and translated by the
deterministic rule engine (no LLM call), and the UI says so honestly in the "What AWS did for this instruction"
trace (`Structuring: deterministic rule parser`, `VI=deterministic · ZH=deterministic`). The demo's
hallucinated draft is labelled **"Simulated AI draft (untrusted)"**.
On the `/demo` page we visualize that as a field-level **Grounding Diff**: source words highlighted in green,
invented fields struck through in red ("11 fields, 6 blocked"). Judges and managers see *why* the AI was not
trusted. That "show the guardrail, don't just claim it" idea became the identity of the project.

**The second insight: make the rule visible.** *"If you haven't confirmed your understanding, you cannot tick
a single item."* It is enforced in the API (`409 readback_required`), in the UI (locked rows), and in
PostgreSQL (`task_checks_confirmation_guard` trigger). It is one sentence a judge can remember — and it is what
separates "another translator" from a closed loop.

## (c) Tips and resources for the builder community

- **Start with the AWS Agent Toolkit skill.** `aws agent-toolkit add-skill --skill-name aws-amplify` installed
  the `aws-amplify` v3 guidance; we used it to write `amplify.jsonc`, the PostgreSQL 17 schema with row-level
  security, and the Data API (PostgREST-compatible) and Bedrock adapters. Proof is committed in
  `docs/agent-toolkit-proof.md`.
- **Make the demo run with zero cloud credentials.** The deterministic engine (parser, translator, read-back
  generator, verifier) runs offline; Bedrock, Polly and the Data API are adapters swapped in by environment
  variables. That let us ship, test (now **28 smoke tests + 186 Playwright E2E checks** at 1440 and 390 px, EN
  default + `EN | 한국어` toggle, 0-Hangul scanner) and record screenshots before the AWS account was even
  connected.
- **Keep the answer key on the server.** Every API response goes through `publicTask()`/`publicState()` which
  strip `correct`/`explain`; on Amplify the key lives in a manager-only table (`task_readback_keys`), while
  workers cannot update `tasks` or insert `confirmations`.
- **Fail closed on safety.** Allergy conflicts, an allergy mention with no identifiable allergen, ambiguous
  units/times, and back-translation mismatches (a number missing from the translation) all block sending.
- **Reverse the RLS bootstrap trap.** Use one `bootstrap_store()` RPC (SECURITY DEFINER) to create the store and
  the caller's manager member row in one transaction — otherwise the first insert fails its own SELECT policy.

## (d) What I learned / what I would do differently

- **Review twice.** A second, stricter review (CTO on code/RLS, CMO on story) caught real holes: the read-back
  answer key was exposed by the state API, one worker's pass marked the whole card understood, and the Amplify
  bootstrap never created the manager membership row. Build in a review round *before* deployment, not after.
- **Connect the AWS account earlier.** We deployed late; the migrations, `bootstrap_store()` and `auth.uid()` behaviour
  only got verified on a real AWS deploy (ap-southeast-2, Amplify Gen 3). A live URL is worth more than any
  extra feature — I would wire it on day one.
- **Say what is not done.** The hosted demo's server signs its Data API calls with AWS SigV4 (`service_role`,
  server-side only — a member JWT lasts 15 minutes, so it is not durable for a demo); per-user demo sessions
  (the demo store is shared, so a reviewer's input can land in the next reviewer's view — the store is reset to
  the English seed before recording and for submission), per-user Amplify Auth sign-in, a DB-side grading RPC,
  and field tests with real owners/workers are roadmap items. **Bedrock path:** Korean-source instructions use
  Bedrock (fallback: deterministic rules); English-source instructions are deterministic; the live health check
  reports `ai.engine: bedrock` configured and the deterministic engine carries every path as fallback.
  Amazon Polly is live: the production environment
  role runs with full permissions, the Chinese listen button (`听指令 (中文)`) returns mp3 from
  `/api/speech/polly` (voice `Zhiyu`) and the UI shows "Playing Amazon Polly (cmn-CN)" — no Web Speech
  fallback. Copy numbers as they are: the live **"Wrong answer caught"** timer measures real detection latency
  (submit → re-explanation): **1.1 s** on the live recording, **~0.2 s** for live English parse → 3 ambiguity
  questions (200–700 ms over 5 runs); local E2E UI response is not LLM latency.
- **Don't separate "understanding" from "checking".** Our first design had one shared checklist per card; a
  kitchen checks each task once, but every person must confirm their own understanding.

## (e) App operating cost

Public list-price **estimates** (December 2026; to be replaced with measured Cost Explorer / Bedrock token
logs before submission):

| Item | Assumption | Monthly estimate |
|---|---|---|
| Amplify Hosting (Basic/free) | 1 demo store, low traffic, SSR within free tier | **$0** (within free tier) |
| Amplify backend — PostgreSQL 17 + Auth + Data API (Basic/free) | 1 GiB DB, 100 BCU-hours/month, kept awake by a daily `/api/health` SELECT ping | **$0** |
| Amazon Bedrock — Amazon Nova Lite | ~4–5 calls per instruction ≈ 8–12k input + 2–3k output tokens → ~$0.001–0.002/instruction; 30/day × 30 days | **~$1–2 per store** |
| Amazon Polly (Chinese only, neural) | ~300–600 chars per instruction, ~60 listens/day (~18k chars/month) | **< $0.50** |
| Amazon Transcribe (optional voice) | ~20 s clip ≈ $0.01; convenience only | **$0–1** |
| S3 (voice files, deleted after transcription) | < 1 GB | **< $0.05** |
| **Total** | 1 store, 30 instructions/day | **≈ $1–4 / month** (mostly Bedrock) |

Guardrails to configure: AWS Budgets alerts at $5 / $20, a daily Bedrock call cap, and a scheduled daily
`GET /api/health` during judging (Amplify Basic pauses a backend after 7 idle days). Demo mode makes **zero**
Bedrock calls.

## (f) Category

**`#workplace-efficiency`**

## (g) Links

- **Live app (Amplify Gen 3, English UI by default with `EN | 한국어` toggle):** https://kitchenbridge.amplify.app (preview: https://preview-7uxr--kitchenbridge.amplify.app)
- **Code repository (MIT):** https://github.com/qpqpalzmsk/kitchenbridge
- **Demo video (<3 min, 2:54, English narration, recorded live on the 100% English app, 1440×900 H.264 + AAC):** `deliverables/kitchenbridge-demo-en.mp4` — upload link to paste after upload (YouTube/Vimeo; description first line `#AWSAmplifyCompetition`). Scenes: Home EN → ambiguity gate on Head chef screen → typed edit `two boxes → 4 kg` re-parse → 15-second aha demo (wrong answer caught in 1.1 s) → read-back pass → head-chef unit answers → English worker question → chef answer → simulated-draft guard (6 of 11 fields blocked) → QR → Chinese Polly → architecture → end card ("Translation is only the first step. Understanding is what matters."). Key frames in `deliverables/video-assets/verification/`.
- **15-second local demo:** `npm install && npm run dev` → open `/demo` → "⚡ Start the 15-second aha demo"
- **Architecture & test evidence:** `README.md` · `docs/en-mode-meeting-2026-12-19.md` (3-person review: PM · CMO · CTO) · `docs/live-deploy-evidence.md` · `screenshots/e2e-report.json` · `screenshots/en-*.png` (40 EN screenshots, desktop 1440 + mobile 390)
