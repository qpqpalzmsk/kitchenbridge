# When "Yes, Chef" Isn't Enough — Building KitchenBridge on AWS Amplify

> **Alternate title:** Beyond Translation: Building KitchenBridge
> **Draft for AWS Builder Center (≥500 words)** · category **`#workplace-efficiency`** · requires final links before publishing.
> Demo Kitchen notice: all stores, workers and scenarios below are **fictional / synthetic** ("Demo Kitchen",
> "Nguyễn Văn A (가상)"). Numbers are local test measurements; costs are public list-price **estimates**.

## (a) Build overview — why this matters and what problem it solves

In our fictional demo kitchen, a head chef gives a 15-second Korean instruction: *"Slice two boxes of onions…
finish before six… today there's a peanut allergy guest."* A Vietnamese cook nods. Thirty minutes later, the
onions were cut two **bags** instead of two **boxes**, and the peanut-allergy warning sat in a chat message nobody
re-read. Nobody lied. The instruction was *translated* — but **understanding was never confirmed**.

That gap is the problem KitchenBridge addresses. Existing translation tools deliver words; they cannot tell a
manager whether the person on the other side actually understood the quantity, the deadline or the allergy rule.
KitchenBridge is a closed-loop kitchen shift communication app for Korean restaurants with multilingual staff.
The live app ships three fictional scenarios: **Scenario A — Galbi** (*"갈비 5kg 냉동고에서 꺼내서 찬물에 해동하고,
양념 재료는 적당히 넣어서 30분 재워…"* → thaw 5 kg of galbi, marinate for 30 minutes, portion per serving, stored on
fridge shelf 1) where the vague *"season as needed"* must be confirmed against the store's standard — 100 g of
seasoning per 1 kg of galbi; **Scenario B — onions 2 boxes · kimchi stew 1 pot · peanut allergy** (the
15-second aha demo below); and **Scenario C — a shrimp-allergy warning that conflicts with a shrimp fried-rice
task**, where the send gate fails closed. The loop works like this:


1. A manager's typed (or voice, via Amazon Transcribe) Korean instruction becomes a **structured task card**.
2. An **ambiguity and unit guard** asks the manager back — *how many kg is a box? is 6 o'clock morning or
   evening?* — and blocks sending (HTTP 409, fail-closed) until the answer is in. Answers are remembered in a
   store unit dictionary (1박스 = 10kg → `2 thùng (20 kg)`).
3. The worker receives a **large-type checklist in Vietnamese or Chinese**, with the Korean original visible,
   action icons, safety banners, and — for Chinese — listening via **Amazon Polly** (`cmn-CN`, neural voice
   `Zhiyu`; live at `/api/speech/polly`, returning mp3 audio). Amazon Polly has no Vietnamese voice, so the
   Vietnamese screen offers the phone's own voice (Web Speech `vi-VN`) and says so honestly when the device has
   none.
4. Before ticking anything, **each worker must pass a 3-question teach-back (read-back) quiz**. A wrong answer
   returns a simpler re-explanation and reshuffles the options. Understanding is confirmed **per worker**; a
   checklist item can only be ticked by a worker whose own read-back passed. A card completes when every item
   is checked **and** every checker has passed.
5. Workers can ask questions in their own language — the manager sees a Korean translation and answers, and
   the answer comes back translated.
6. **English-first UI for global judges.** Every screen is English by default with an `EN | 한국어` switch in
   the header (`?ui=en|ko`, cookie + localStorage). The Korean chef source text and the Vietnamese/Chinese
   worker checklists stay exactly as the kitchen uses them, paired with plain-English glosses for every
   scenario, checklist step, safety banner and read-back question so a judge reading only English can follow
   and click through the whole loop.

## (b) Key insights — the "aha" moment

**The moment we stopped trusting the LLM blindly.** We use Amazon Bedrock (Amazon Nova Lite) to help structure
instructions and translate, but every LLM draft is checked by a deterministic **grounding guard** against the
Korean source text. If the model adds something that is not literally in the source — say `돼지고기 2kg`,
`20분` or `20:00`, `냉장고 2층` — the guard discards the draft (fail-closed) and keeps the rule-based result.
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
  variables. That let us ship, test (19 smoke tests + 60 Playwright E2E checks at 1440 and 390 px, English UI
  default + `EN | 한국어` toggle) and record screenshots before the AWS account was even connected.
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
  server-side only — a member JWT lasts 15 minutes, so it is not durable for a demo); per-user Amplify Auth
  sign-in, a DB-side grading RPC, and field tests with real owners/workers are roadmap items. On the live
  account, Bedrock on-demand quota in ap-southeast-2 is still 0 (new account under verification), so the
  deterministic fail-closed engine carries the live demo. Amazon Polly is live: the production environment
  role runs with full permissions, the Chinese listen button (`听指令 (中文)`) returns mp3 from
  `/api/speech/polly` (voice `Zhiyu`) and the UI shows "Playing Amazon Polly (cmn-CN)" — no Web Speech
  fallback. Copy numbers as they are: "0.8 s" is a **local E2E UI response time**, not LLM latency.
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
- **Demo video (<3 min, 2:38, English narration, recorded live on the deployed app):** `deliverables/kitchenbridge-demo-en.mp4` — upload link to paste after upload (YouTube/Vimeo; description first line `#AWSAmplifyCompetition`)
- **15-second local demo:** `npm install && npm run dev` → open `/demo` → "⚡ Start the 15-second aha demo"
- **Architecture & test evidence:** `README.md` · `docs/deep-review-meeting-2026-12-18.md` · `screenshots/e2e-report.json`
