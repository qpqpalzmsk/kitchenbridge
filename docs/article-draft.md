# When "Yes, Chef" Isn't Enough — Building KitchenBridge on AWS Amplify

> **Published on AWS Builder Center (Amplify Your Ideas hackathon entry, 2026-12-19):**
> https://builder.aws.com/project/3NeuLRBjlYfOKKvvzS9VsEuUqAt/when-yes-chef-isnt-enough-building-kitchenbridge-on-aws-amplify

> Demo Kitchen notice: all stores, workers and scenarios below are **fictional / synthetic** ("Demo Kitchen",
> "Nguyễn Văn A (demo)"). Numbers are local/live test measurements; costs are public list-price **estimates**.
> **Scripted demonstration using synthetic scenarios, with live server-side validation** — the wrong read-back
> answer on `/demo` is a scripted button press, not a real worker's mistake.
> **Update 2026-12-19 — 100% English mode.** The live app runs **English by default with zero Hangul outside the language toggle in the verified default English-seed flows** (only the `한국어` label of the `EN | 한국어` switch is Korean). English instructions are parsed for
> real: ambiguity (box · pot · 6 o'clock · as needed), allergies (peanut · shrimp) and task splitting work on
> English source text, and the worker screen shows Vietnamese/Chinese + an English gloss only. Korean-source
> instructions still work when you switch the UI to 한국어; the Korean seed is a local/operator action, while
> the public reset on the hosted app always restores the English seed (so a stranger cannot flip the shared
> demo to Korean).

## (a) Build overview — why this matters and what problem it solves

In our fictional demo kitchen, a head chef gives a 15-second instruction — in Korean or in English:
*"Slice two boxes of onions… finish before six… today there's a peanut allergy guest."* A Vietnamese cook nods. Thirty minutes later, the
onions were cut two **bags** instead of two **boxes**, and the peanut-allergy warning sat in a chat message nobody
re-read. Nobody lied. The instruction was *translated* — but **understanding was never confirmed**.

That gap is the problem KitchenBridge addresses. Translation tools deliver words; on their own, they don't
confirm that the listener understood the quantity, the deadline or the allergy rule.
KitchenBridge is a closed-loop kitchen shift communication app for Korean restaurants with multilingual staff.
The live app ships three fictional scenarios with English instructions by default (and the same three with
Korean originals when seeded in Korean for a local demo):
**Scenario A — Galbi** (*"Take 5 kg of galbi out of the freezer and thaw it in cold water. Add the seasoning
ingredients as needed and marinate for 30 minutes. Then portion it into 1-serving packs and put them on fridge
shelf 1…"* → thaw 5 kg of galbi, marinate for 30 minutes, portion per serving) where the vague *"as needed"*
must be confirmed against the store's standard — 100 g of seasoning per 1 kg of galbi; **Scenario B — onions
2 boxes · kimchi stew 1 pot · peanut allergy** (the 15-second aha demo below); and **Scenario C — a
shrimp-allergy warning that conflicts with a shrimp fried-rice task**, where the send gate fails closed. The
loop works like this:


1. A manager's typed instruction — **Korean or English** — becomes a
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
   is checked **and** every checker has passed. "15-second aha demo" is the demo's name; the measured figure is
   the wrong-answer **detection** latency — **1.1 s** from submitting the wrong answer to the re-explanation in
   the recorded live run.
5. Workers can ask questions in their own language — the manager sees it in the chef's language (English for
   an English-source instruction) and answers; the answer comes back translated on the worker's screen.
6. **100% English EN mode for global judges.** Every screen is English by default with an `EN | 한국어` switch
   in the header (`?ui=en|ko`, cookie + localStorage). In EN mode `/, /demo, /manager, /worker` contain **zero
   Hangul outside the language toggle in the verified default English-seed flows** — checked automatically by a Playwright DOM scanner that reads visible text, input values,
   placeholders, aria-labels, titles, alt text, SVG text, `document.title` and meta description, and allows
   exactly one exception: the `한국어` label of the toggle itself. The scanner runs after interactions too
   (clarify, wrong answer, guard diff, QR, mobile 390 px, browser locale `ko-KR`) — 190 E2E checks, 28 smoke
   tests. The data language and the UI language are separate: the default seed is English, the public reset
   always restores the English seed (the Korean `lang:"ko"` seed is operator-only on the hosted app and open
   only in local file-store development), and switching the UI language never deletes data.

## (b) Key insights — the "aha" moment

**The moment we stopped trusting the LLM blindly.** A Bedrock adapter (Amazon Nova Lite) is wired for
Korean-source instructions, and every LLM draft must pass a deterministic **grounding guard** against the source
text. At submission time our account's on-demand Bedrock quota was 0, so live requests currently fall back to
the deterministic engine (the audit log shows `parser=deterministic`); English-source instructions are always
deterministic. If a draft adds something that is not literally in the source — say `2 kg of pork`,
`20 minutes` or `20:00`, `fridge shelf 2` — the guard discards it (fail-closed) and keeps the rule-based
result. An **English-source** instruction is structured and translated by the deterministic rule engine (no LLM
call), and the UI says so honestly in the "What AWS did for this instruction" trace (`Structuring: deterministic
rule parser`, `VI=deterministic · ZH=deterministic`). The demo's hallucinated draft is labelled **"Simulated AI
draft (untrusted)"**.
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
  variables. That let us ship, test (now **28 smoke tests + 190 Playwright E2E checks** at 1440 and 390 px, EN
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
  and field tests with real owners/workers are roadmap items. **Bedrock path:** A Bedrock adapter (Amazon Nova
  Lite) is wired for Korean-source instructions, and every LLM draft must pass the grounding guard. At
  submission time our account's on-demand Bedrock quota was 0, so live requests currently fall back to the
  deterministic engine (the audit log shows `parser=deterministic`). English-source instructions are always
  deterministic. **Amazon Polly is live:** the compute role is granted `polly:SynthesizeSpeech` (via Amplify full role-permissions mode), the Chinese
  listen button (`听指令 (中文)`) returns mp3 from `/api/speech/polly` (voice `Zhiyu`) and the UI shows
  "Playing Amazon Polly (cmn-CN)" — Web Speech only if a Polly call fails. Copy numbers as they are: the live **"Wrong answer
  caught"** timer measures real detection latency (submit → re-explanation): **1.1 s** on the live recording,
  **~0.2 s** for live English parse → 3 ambiguity questions (200–700 ms over 5 runs); local E2E UI response is
  not LLM latency.
- **Don't separate "understanding" from "checking".** Our first design had one shared checklist per card; a
  kitchen checks each task once, but every person must confirm their own understanding.

## (e) App operating cost

Public list-price **estimates** (December 2026; **not measured** — at submission time the account's Bedrock
on-demand quota was 0, so successful live Bedrock inferences: 0):

| Item | Assumption | Monthly estimate |
|---|---|---|
| Amplify Hosting (Basic/free) | 1 demo store, low traffic, SSR within free tier | **$0** (within free tier) |
| Amplify backend — PostgreSQL 17 + Auth + Data API (Basic/free) | 1 GiB DB, 100 BCU-hours/month, kept awake by an external scheduled health check, twice daily (09:00/21:00 KST); first scheduled execution pending verification (it calls `GET /api/health`) | **$0** |
| Amazon Bedrock — Amazon Nova Lite (if enabled) | ~4–5 calls per instruction ≈ 8–12k input + 2–3k output tokens → ~$0.001–0.002/instruction; 30/day × 30 days | **~$1–2 per store** (estimate; $0 while quota is 0) |
| Amazon Polly (Chinese only, neural, $16 / 1M chars) | ~300–600 chars per instruction, 60 listens/day × 30 days → **540k–1,080k chars/month** without cache (current implementation); a per-task mp3 cache (Mandarin audio synthesized once per task: 30 tasks/day × 300–600 chars × 30 days = **270k–540k chars/month**) is a possible saving, not implemented | **$8.64–$17.28** without cache (current) · **~$4.32–$8.64** with task-level mp3 cache (possible saving) |
| **Total** | 1 store, 30 instructions/day | **≈ $10–20 / month** (mostly Polly; Bedrock ~$1–2 if enabled) |

Guardrails to configure: AWS Budgets alerts at $5 / $20, a daily Bedrock call cap, and a health check during
judging — external scheduled health check, twice daily (09:00/21:00 KST); first scheduled execution pending
verification (Amplify Basic pauses a backend after 7 idle days, so the check calls `GET /api/health`). Demo mode makes
**zero** Bedrock calls.

## (f) Category

**`#workplace-efficiency`**

## (g) Links

- **Live app (Amplify Gen 3, English UI by default with `EN | 한국어` toggle):** https://kitchenbridge.amplify.app
- **Code repository (MIT):** https://github.com/qpqpalzmsk/kitchenbridge
- **Demo video on YouTube (public, <3 min — 2:54, description first line `#AWSAmplifyCompetition`, English narration + the first 1.7 s of the live Amazon Polly Zhiyu mp3 at 147.3–149.0 s, recorded live on the 100% English app, 1440×900 H.264 + AAC):** https://youtu.be/HW_tYf-6HJs (the same file is committed in the repository as `deliverables/kitchenbridge-demo-en.mp4`). It was recorded on production deployment `qjg31u08s1`; the home-page copy was corrected afterwards (18.4% statistic scope, softened absolute claims, no unimplemented voice input) and redeployed without re-recording. Scenes: Home EN → ambiguity gate on Head chef screen → typed edit `two boxes → 4 kg` re-parse → 15-second aha demo (wrong answer caught in 1.1 s) → read-back pass → head-chef unit answers → English worker question → chef answer → simulated-draft guard (6 of 11 fields blocked) → QR → Chinese Polly → architecture → end card ("Translation is only the first step. Understanding is what matters."). The soundtrack is the English narration plus a 1.7 s excerpt (fade in/out) of the real Zhiyu mp3 returned by the live `/api/speech/polly` for the same Chinese checklist, inserted in the gap between the Polly narration and the closing chapter; the in-app playback is not played in full. Key frames in `deliverables/video-assets/verification/`.
- **15-second local demo:** `npm install && npm run dev` → open `/demo` → "⚡ Start the 15-second aha demo"
- **Architecture & test evidence:** `README.md` · `docs/en-mode-meeting-2026-12-19.md` (3-person review: PM · CMO · CTO) · `docs/final-review-meeting-2026-12-19.md` · `docs/live-deploy-evidence.md` · `screenshots/e2e-report.json` · `screenshots/en-*.png` (EN screenshots, desktop 1440 + mobile 390)
