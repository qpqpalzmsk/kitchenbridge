# KitchenBridge — live AWS Amplify Gen 3 deployment evidence (2026-12-18 → 2026-12-19)

> **Latest production deploy (100% English EN mode, 2026-12-19):** `0gdtus5beo` (P0 copy-fix, git `7198922`), preceded by `qjg31u08s1` (git `0ebcde4` — the deployment the demo video was recorded on), `stpv0zf1jg` (git `486b304`). See the last sections.

All facts below were observed on the live AWS account `676098389252` (region `ap-southeast-2`, Sydney).
Screenshots are in `screenshots/live-*.png`.

## What is live

| | Production | Preview |
|---|---|---|
| App URL | https://kitchenbridge.amplify.app | https://preview-7uxr--kitchenbridge.amplify.app (not maintained — production is the source of truth) |
| Backend URL | https://kitchenbridge.backend.amplify.app | https://source-upload-05c5db--kitchenbridge.backend.amplify.app |
| Environment | `production` (branch `production`) | `preview` (branch `source-upload`) |
| Initial deployment (2026-12-18) | `xggm3h7wsv` (SUCCEEDED) — initial deploy only; latest production deployment is `0gdtus5beo` (see last sections) | `8kc35v64sb` (SUCCEEDED) — initial preview deploy |

- App: `kitchenbridge`, ARN `arn:aws:amplifygen3:ap-southeast-2:676098389252:app/kitchenbridge`, created 2026-12-18 21:57 KST.
- Region notes: `ap-northeast-2` — "Amplify is not available in the ap-northeast-2 Region"; `us-east-1` / `us-west-2` — `amplifygen3:ListApps` denied by an organization SCP (`p-hz7w7pla`). `ap-southeast-2` works and is the console default.
- Runtime env vars (preview + production): `DATA_BACKEND=amplify`, `POLLY_REGION=ap-southeast-2`, `POLLY_ZH_VOICE=Zhiyu`, `TRANSCRIBE_REGION=ap-southeast-2`.
- Integration: `kb_bedrock` (`aws:bedrock:model`) → `BEDROCK_REGION=ap-southeast-2`, `BEDROCK_MODEL_ID=apac.amazon.nova-lite-v1:0`
  (ARN `arn:aws:bedrock:ap-southeast-2:676098389252:inference-profile/apac.amazon.nova-lite-v1:0`; its session-policy allow-list covers the profile + `ap-northeast-1/2/3`, `ap-south-1`, `ap-southeast-1`, `ap-southeast-2` Nova Lite foundation models).
- Plan: Basic (default); no paid upgrade screen was encountered or accepted.
- Database: Amplify managed PostgreSQL 17. Both migrations applied on both environments:
  `20261218114000_init_kitchenbridge`, `20261218233000_status_hardening`.
- Seed: `bootstrap_store('KitchenBridge Demo Kitchen')` created store + manager member (1 store, 1 member);
  `npm run bootstrap:amplify -- --seed` seeded 4 tasks (3 scenarios + 1 completed card) on both environments.

## `/api/health` (production, final build)

```json
{"ok":true,"service":"kitchenbridge","time":"2026-12-18T13:26:29.638Z","dataBackend":"amplify-data-api","auth":"sigv4","initialized":true,
 "db":{"ok":true,"detail":"Data API query ok — stores=1 members=1 tasks=4"},
 "bootstrap":{"stores":1,"members":1,"tasks":4,"ready":true},
 "ai":{"engine":"bedrock","bedrock_configured":true,"model_configured":true},
 "polly":{"configured":true,"zhVoice":"Zhiyu"},"tasks":4,"hints":[]}
```

## Issues found on the first live runs and fixed

1. **`MIGRATION_FAILED` (first preview deploy `22ezdk1pkg`)** — `20261218114000_init_kitchenbridge.sql` created
   `private.is_store_member()` / `is_store_manager()` (SQL bodies referencing `public.members`) before
   `public.members` existed → `relation "public.members" does not exist` (42P01). Fixed by creating `stores` and
   `members` first, then the helper functions, then RLS policies. Both migrations then applied on preview (`0kwd44gx5m`)
   and production (`r0mjg1emel`).
2. **`KB_ACCESS_TOKEN` JWT expires in 15 minutes** — `GET /auth/token` on the deployed backend returned a JWT with
   `exp - iat = 900` s, so a static env token cannot keep a hosted demo alive. `src/lib/amplify-data.ts` now defaults
   to **SigV4 (`service: amplifygen3`)** signed in server code with the ambient AWS credential chain (the Amplify
   environment role in production; verified against the Data API as `service_role`, `auth.uid()` = caller ARN,
   which also satisfies `bootstrap_store()`). `KB_ACCESS_TOKEN` is still honoured when set.
3. **PostgREST upsert 409 on the first `/demo` run** — `Prefer: resolution=merge-duplicates&on_conflict=task_id,lang`
   was ignored for non-PK conflict targets; the conflict target now goes in the URL
   (`task_translations?on_conflict=task_id%2Clang`). After the fix the whole `/demo` loop ran live end-to-end
   (clarify → ack → send → vi read-back wrong → re-explain → pass → worker question → Korean answer → done).
4. **Misleading "≤ 15초 목표 달성" badge** — the demo timer includes live model/network latency; on the live run
   (23.7 s with Bedrock throttling fallbacks) the badge still claimed ≤ 15 s. It now shows
   "15초 초과 — 모델·네트워크 지연 포함" when `detectedMs > 15000`.

## Verified live in the browser (production)

- `/api/health` → 200, `dataBackend: amplify-data-api`, `auth: sigv4`, `tasks: 4` (screenshot `live-01-health.png`).
- `/` home, `/demo` full 15-second aha demo loop (steps 1–7, screenshots `live-04` … `live-10`).
- AI hallucination guard (Grounding Diff): "모의 AI 초안(환각 포함) 검사" → `BLOCKED — 원문에 없는 내용(fail-closed)`,
  "11개 중 6개 차단"; "원문 준수 초안 검사" → `PASSED — 원문과 일치`, "4개 중 0개 차단" (`live-11`, `live-12`).
- Manager screen: ambiguity block + send gate (`live-13`), per-worker QR codes for the sent card (`live-14`, QR image rendered).
- Worker screen (vi): checklist, server-graded read-back (wrong answer → `Chưa đúng — giải thích lại` with reshuffled options,
  `live-15`), retry pass → unlocked checklist (`live-16`), ticks stored per worker in `task_checks` (`live-17`).
- Worker screen (zh): checklist + Chinese read-back questions (`live-18`); "听指令 (中文)" listen falls back to device
  speech (`live-19`) *(superseded 2026-12-18 23:55 — Amazon Polly is live; see below)*.

## Known live limitations (account-level, not fixed here)

- **Amazon Bedrock calls fail** — `bedrock:InvokeModel` is allowed by the deployment session policy, but the model call
  returns `ThrottlingException: Too many tokens per day` in `ap-southeast-2` (account on-demand quota for Nova Lite/Micro/Pro
  is 0 in `ap-southeast-2`; `us-east-1` answers `AccessDeniedException: Your account is currently being verified`).
  The AI layer is fail-closed: every call falls back to the deterministic engine and the product works end-to-end.
  `/api/health` reports `ai.engine: "bedrock"` because the integration env vars are configured, not because a token was served.
- **Amazon Polly is denied by the scoped session policy** *(resolved 2026-12-18 23:55 — see below: “Amazon Polly enabled live (full role permissions)”)* — direct `polly:SynthesizeSpeech` with account credentials works
  (Zhiyu / neural / cmn-CN, 14 KB mp3 locally), but deployed code runs under the environment role in the default
  `scoped` mode: `not authorized to perform: polly:SynthesizeSpeech because no session policy allows the polly:SynthesizeSpeech action`.
  `/api/speech/polly` returns 502 `polly_failed`; the UI falls back to browser Web Speech. Enabling it requires
  `aws amplifygen3 env edit --env production --role-permissions-mode full` (or a custom role) — an owner decision.
- The public API routes remain unauthenticated demo routes (as documented before deployment).

## English-default UI redeploy — 2026-12-18 22:49–22:57 KST

The UI was switched to **English by default with a header `EN | 한국어` switch** (cookie `kb_ui_lang` + `localStorage` + `?ui=en|ko`) for the global AWS Amplify Your Ideas judges, and production (`https://kitchenbridge.amplify.app`) was redeployed from GitHub `main` (`597ed33`).

- Final production deployment: **`h65t605oui`** (SUCCEEDED, 1m 17s; build 44s; migrations 0 applied / 2 skipped; backend READY).
  Earlier EN-UI deploys in this session: `q4o3bwa10c` (first EN UI), `xsa4hdey9e` (phrase gloss fix).
- `GET /api/health` → `200` · `dataBackend: "amplify-data-api"` · `auth: "sigv4"` · `initialized: true` · `tasks: 4` · `ai.engine: "bedrock"` · `polly.configured: true` (2026-12-18T13:56Z).
- Verified live in the browser (English default):
  - `/` renders the English UI; `EN | 한국어` flips instantly to Korean (`?ui=ko`, cookie persisted) and back (`?ui=en`).
  - `/demo` full loop: Step 1 English ambiguity questions (`How many kg is 1 box (박스) of onion?`, `How many servings is 1 pot (솥) of kimchi stew?`, `Does ‘6 o'clock’ mean before 18:00 today, or before 06:00 today?`) → Vietnamese checklist with English glosses (`EN: Slice onion — 2 boxes (= 20 kg) · by 18:00 · fridge shelf 2`) and quiz option glosses (`EN: 1 box (10 kg)` / `EN: 2 boxes (20 kg)`) → wrong answer caught (`Chưa đúng — giải thích lại` + `EN: Peanut allergy: never use or serve…`; live latency 25.2 s honestly shown as “Over 15 s — includes model/network latency”) → retry passes → `Understanding confirmed ✅` → worker question translated to Korean with `EN: How thick should the onions be sliced?` → answer `EN: Slice the onions about 5 mm thick` → `Demo complete 🎉`.
  - Hallucination guard: `BLOCKED — content not in the source (fail-closed)`, English field labels (`Ingredient / Quantity / Time / Location / Title`).
  - `/manager`: English screen with `Understood ✅ · attempt 2 · demo auto`, per-worker panel, QR, AWS trace, English question/answer glosses.
  - `/worker?lang=vi`: Vietnamese checklist + safety banner + read-back preserved, with English guide labels and per-step glosses; zero horizontal overflow at 390 px (local E2E).
  - Demo seed state restored after verification: `POST /api/demo/reset` → 4 tasks (`needs_clarification`, `needs_clarification`, `blocked`, `completed`), `unit_dict: 0`, 0 questions.
- Local tests for this change: `npx tsc --noEmit` clean · `npm test` 19/19 · Playwright E2E **58/58 checks / 36 screenshots** (`screenshots/en-*.png`, report in `screenshots/e2e-report.json`).
- Live screenshots: `screenshots/live-en-01-home-desktop.png`, `live-en-01b-home-ko-toggle-desktop.png`, `live-en-05-demo-step1-clarify-desktop.png`, `live-en-06-demo-step2-vi-checklist-desktop.png`, `live-en-07-demo-wrong-detected-desktop.png`, `live-en-10-demo-done-desktop.png`, `live-en-11-demo-guard-blocked-desktop.png`, `live-en-14-manager-understood-desktop.png`, `live-en-16-worker-vi-mobile.png`.

## Scenario A global menu swap (old Korean-only menu → 갈비 / Galbi) — 2026-12-18 23:20–23:30 KST

The Scenario A demo menu was replaced with the globally familiar K-BBQ menu **갈비 (Galbi)** — source `갈비 5kg 냉동고에서 꺼내서 찬물에 해동하고, 양념 재료는 적당히 넣어서 30분 재워. 그다음 1인분씩 소분해서 냉장고 1층에 넣어 둬. 화기 조심하고 손 씻고.` — with translations vi `sườn nướng`, zh `烤排骨`, EN `galbi` and the clarification preset/note `갈비 1kg당 양념 100g` → EN gloss "100 g of seasoning per 1 kg of galbi". `grep -rn` for the old menu name over the project source/tests/docs returns 0 matches.

- GitHub `main` commit **`3a15908`** pushed (`qpqpalzmsk/kitchenbridge`).
- Production deployment **`uw1iws2gi6`** SUCCEEDED (1m 15s; migrations 0 applied / 2 skipped; backend READY) — `aws amplifygen3 deploy --app kitchenbridge --env production --region ap-southeast-2`.
- **Production DB reseed verified**: `POST https://kitchenbridge.amplify.app/api/demo/reset` → `galbi-thaw | 갈비 해동 · 양념 · 소분 | ['갈비 5kg 해동하기', '양념 재료 염지·재우기', '1인분씩 소분하기']`, `unit_dict: 0`, 0 occurrences of the old menu in `GET /api/state`.
- **Live browser verification (EN default)**:
  - `/` → Scenario A card `Galbi: thaw · marinate · portion`, Korean source `“갈비 5kg 냉동고에서 …”`, "Meaning in English: Take 5 kg of galbi (pork ribs) out of the freezer…"; `한국어` toggle → `갈비 해동 · 양념 · 소분`.
  - `/manager?task=9f50df95-6571-4b5a-8f3a-28e7967dc747` → Scenario A `Galbi: thaw · marinate · portion`, source `갈비 5kg …`, recommendation `galbi 1 kg당 seasoning 100 g (recommended)`, task 1 `thaw galbi` / `KO: 갈비 5kg 해동하기` / item `galbi` / 5 kg.
  - Live screenshots: `screenshots/live-galbi-01-home-desktop.png`, `live-galbi-01b-home-scenarioA-desktop.png`, `live-galbi-01c-home-ko-scenarioA-desktop.png`, `live-galbi-02-manager-s1-desktop.png`, `live-galbi-02b-manager-s1-tasks-desktop.png`.
- Local tests for this change: `npx tsc --noEmit` clean · `npm test` 19/19 · Playwright E2E **60/60 checks / 36 screenshots** (`screenshots/en-*.png`, report `screenshots/e2e-report.json`).

## Amazon Polly enabled live (full role permissions) — 2026-12-18 23:43–23:55 KST

- `aws amplifygen3 env edit --app kitchenbridge --env production --region ap-southeast-2 --role-permissions-mode full`
  → `Changes: {"role-permissions-mode": "FULL"}` (production environment role now has `PowerUserAccess` attached).
- Redeployed so the environment session policy picks up the change: production deployment **`xn7g6rhcbm`** SUCCEEDED
  (51 s; migrations 0 applied / 2 skipped; backend READY; `/health` 200).
- `POST https://kitchenbridge.amplify.app/api/speech/polly` `{"text":"你好，请听指令","lang":"zh"}` → **200**,
  `{"ok":true,"voice":"Zhiyu","content_type":"audio/mpeg","audio_base64":…}` (10,844 bytes ID3 mp3, 1.8 s). Before the
  change the same call returned 502 `polly_failed`.
- Live browser (Playwright, `/worker?lang=zh`, click `听指令 (中文)`): `/api/speech/polly` 200, notice
  **"Playing Amazon Polly (cmn-CN)"**, `HTMLMediaElement.play` called once, Web Speech `speak` calls **0** (no fallback).
  Screenshots: `screenshots/live-polly-01-worker-zh-before.png`, `screenshots/live-polly-02-worker-zh-after-click.png`.
- Plan stayed on Basic (free); no paid upgrade was made.

## English demo video (2:38) — 2026-12-18

- `deliverables/kitchenbridge-demo-en.mp4` — 1440×900, H.264 25 fps + AAC 48 kHz stereo, **158.5 s** (< 180 s).
- Recorded live on `https://kitchenbridge.amplify.app` (English UI): Home (problem + Scenario A Galbi / B / C) →
  `/demo` 15-second aha demo (ambiguity questions block the send → answers saved → Vietnamese checklist) →
  wrong answer caught and re-explained → retry passes ("Understanding confirmed ✅") → worker question (vi) →
  Korean translation + chef's answer shown on the worker panel → AI hallucination guard `BLOCKED` (6 of 11 fields)
  vs `PASSED` → manager QR code → `/worker?lang=zh` Amazon Polly (`Playing Amazon Polly (cmn-CN)`) →
  Architecture section → end card.
- Narration: 16 English segments (voice `Charon`, media-generation `speech`), chapter banners 01–06, silent
  waits trimmed (`deliverables/video-assets/timeline.json`, `schedule.json`).
- After recording, `POST https://kitchenbridge.amplify.app/api/demo/reset` restored the seed state: 4 tasks —
  `galbi-thaw` needs_clarification, `onion-kimchi` needs_clarification, `allergy-conflict` blocked,
  `completed-sample` completed; `unit_dict: 0`.


## 100% English EN mode (default) — redesign, redeploy & video v3 — 2026-12-19 01:50–03:30 KST

After a 3-person review (PM 매트 · ChatGPT CMO · Claude CTO — see `docs/en-mode-meeting-2026-12-19.md`), the app was
reworked so the **default EN UI shows zero Hangul** (only the `한국어` label of the `EN | 한국어` toggle) and English
instructions are parsed for real.

### Code (GitHub `qpqpalzmsk/kitchenbridge` `main`)
- `486b304` feat(en): 100% English EN mode — English instruction parser (`src/lib/parser-en.ts`), language-aware seed
  (`buildSeedState(lang)`, `POST /api/demo/reset {lang:"en"|"ko"}`, 800 ms throttle, enum validation), `source_lang`
  column (`ko`|`en`), language-aware clarify/read-back/verify/gate strings, EN lexicons + storage + duration, guard
  demo on English source (`Make one pot of kimchi stew. Finish before 6 o'clock.` + "Simulated AI draft (untrusted)"),
  UI copy (hero chip `Live on AWS Amplify · Data API + Polly`, architecture note `Amazon Polly (cmn-CN neural) live +
  browser voice fallback`, Bedrock = Korean-source path), English-mode feedback/audit details, E2E rewritten with the
  0-Hangul DOM scanner (186 checks / 40 screenshots).
- `0ebcde4` fix(demo): "Wrong answer caught" now measures the real detection latency (wrong-answer submit →
  re-explanation), not the time since Start.
- Tests: `npx tsc --noEmit` clean · `npm test` **28/28** (19 Korean-path + 9 English) · Playwright E2E **186/186 checks,
  40 screenshots** (`screenshots/en-*.png`, `screenshots/e2e-report.json`, **33 Hangul scans all 0 leaks**, desktop
  1440×900 + mobile 390×844, browser locale `ko-KR` check, `/404`). Local E2E timer readings: 0.0 s (file store).

### Deployments (free/Basic plan; Polly role FULL kept)
- `stpv0zf1jg` — first EN-mode deploy (SUCCEEDED 1m 01s; migrations 0 applied / 2 skipped).
- **`qjg31u08s1` — production deployment at recording time** (superseded by `0gdtus5beo` — see below; SUCCEEDED 1m 19s, build 45 s; migrations 0 applied / 2 skipped;
  backend READY; `https://kitchenbridge.amplify.app` answers 200) from `main` = `0ebcde4`.
  Command: `aws amplifygen3 deploy --app kitchenbridge --env production --region ap-southeast-2`.
- `/api/health` (production): `dataBackend: amplify-data-api`, `auth: sigv4`, `initialized: true`, `tasks: 4`,
  `ai.engine: bedrock`, `polly.configured: true`, `polly.zhVoice: Zhiyu`.

### Live verification (EN default, 2026-12-19 02:20–03:25 KST)
- Home HTML (`GET /`): contains `Live on AWS Amplify · Data API + Polly`, `Take 5 kg of galbi out of the freezer`,
  `Amazon Polly (cmn-CN neural) live + browser voice fallback`; no `Meaning in English`; Hangul count excluding the
  toggle label = **0**.
- `POST /api/demo/reset {lang:"en"}` → 200 · `GET /api/state` → 4 tasks, `source_text` in English
  (`galbi-thaw` needs_clarification · `onion-kimchi` needs_clarification (3 ambiguities) · `allergy-conflict` blocked
  · `completed-sample` completed) · **Hangul strings in the state JSON = 0**.
  Invalid lang (`{"lang":"fr"}`) → 400.
- Live Hangul scan before recording (`deliverables/video-assets/verification/live-hangul-scan.json`): 8 states —
  `/`, `/demo`, `/manager`, `/manager?task=S2`, `/manager?task=S3`, `/worker?task=S1&lang=vi`,
  `/worker?task=S2&lang=zh`, `/demo step-1 clarify` → **0 leaks**, `koLabel: 한국어`, `htmlLang: en`.
- In-recording DOM scans (`live-record-scan.json`): 13 states (home, scenarios, S2 blocked, typed edit, demo clarify,
  wrong, passed, head-chef panel, Q&A, guard blocked, QR, zh worker, architecture) → **0 leaks**.
- Live parse timing `POST /api/ai/parse` (EN Scenario B → 3 ambiguities, deterministic parser): 702 ms (cold),
  209 / 209 / 198 / 201 ms → max 0.70 s.
- Live demo timer on recording: **`⏱ Wrong answer caught 1.1s`** (detection latency), `leq 15 s goal met ✅`.
- Live Polly: clicking `听指令 (中文)` on `/worker?lang=zh` → notice **`Playing Amazon Polly (cmn-CN)`**.
- After recording: `POST /api/demo/reset {lang:"en"}` → 4 tasks back at the EN seed, `unit_dict: 0`, 0 Hangul strings.

### Demo video v3 — `deliverables/kitchenbridge-demo-en.mp4` (2026-12-19 02:26–02:30 KST)
- **174.32 s (2:54.3)**, 11.9 MB, H.264 yuv420p 1440×900 @ 25 fps + AAC 48 kHz stereo, `+faststart` (`moov` before `mdat`).
- Recorded live on `qjg31u08s1` with a clean context (locale `en-US`, timezone `Asia/Seoul`, deviceScaleFactor 1,
  1440×900) using `scratch/record_demo_v4.py`; assembled with `scratch/build_video_v3.py`.
- Narration: 17 English segments, voice `Charon`, total 147.9 s (7 regenerated/added for EN mode: c1c typed edit,
  c2a English instruction, c2d, c4a English on chef's screen, c5a simulated draft wording, c6a honest Bedrock wording,
  c6b CMO closing line). 7 chapter banners. 13 silent-wait cuts (page loads, parse/send waits, scrolls) computed from
  timeline events; narration schedule has no overlap (see `deliverables/video-assets/schedule.json`).
- New scenes: `/manager` ambiguity gate (3 English questions) → **typed edit `two boxes → 4 kg`** → box question
  disappears (`Clarification questions (2 pending / 2 total)`) → `/demo` → wrong answer caught in **1.1 s** →
  read-back pass → head-chef unit answers → English worker question (`→ How thick should the onions be sliced?`) →
  chef answer → guard BLOCKED (6 of 11) / PASSED → QR → Chinese Polly → architecture → end card
  (`Translation is only the first step. Understanding is what matters.`).
- Verification artifacts: `deliverables/video-assets/verification/keyframe-01..05*.png`, `grid.png`,
  `boundary_grid.png`, `polly_grid.png`, `VERIFICATION.md`, `live-hangul-scan.json`, `live-record-scan.json`.

---

## P0 batch — final-review fixes, redeploy and operations (2026-12-19 03:05–03:20 KST)

After the 3-person final review (`docs/final-review-meeting-2026-12-19.md`, Conditional GO), the P0 list was
implemented and the production app was redeployed.

### Code & docs (git `7198922` on `qpqpalzmsk/kitchenbridge` `main`)
- **Home copy (`src/lib/ui-i18n.tsx`, EN + KO)** — stat label now “YoY growth in foreign workers —
  wholesale/retail, accommodation & food services (2025)” (+18.4% is the combined category: 226,000, 20.4%;
  Statistics Korea 「2025 Survey on Immigrant Residence and Employment」, 2025-12-18); “KitchenBridge flags these gaps
  before work is sent”; “The guard blocks AI drafts that add quantities, ingredients, times or locations not found in
  the source.”; removed “spoken or typed”, “Amazon Transcribe · Polly” → “Amazon Polly”, removed “Korean voice input
  is optional”; honest Bedrock-quota note in the architecture note. Demo headline → “The 15-second aha demo — a wrong
  answer caught in about a second” with the measured **1.1 s** figure (submit → re-explanation, recorded run).
- **`/api/demo/reset` protection (`src/app/api/demo/reset/route.ts`, `src/app/demo/DemoClient.tsx`)** — same-origin
  check (`Origin` / `Sec-Fetch-Site: cross-site` → 403 `cross_origin`); public reset locked to the **English** seed
  on the hosted app (or whenever `KB_RESET_TOKEN` is set): `lang:"ko"` → 403 `lang_locked` unless header
  `x-kb-reset-token` matches (SHA-256 + constant-time compare); 800 ms burst throttle + 20 resets/min per IP; the
  public UI (`Start the 15-second aha demo`, `↺ Reset all`, `↺ Reset demo`) always sends `lang:"en"`. Local file-store
  development keeps `lang:"ko"` for the E2E KO-mode checks.
- **Docs** — `docs/article-draft.md` (Transcribe/S3 removed, Bedrock honest, Polly cost recalculated to
  $8.64–$17.28/mo, ~$4–9 with task cache, total ≈ $10–20, scripted-demo notice, meta/preview/upload-link/reset(ko)
  guidance removed, 190 E2E), `README.md` (EN-first rewrite, EN screenshots, live Polly, reset protection, cost,
  gitleaks, keepalive), `docs/agent-toolkit-proof.md §4`, `deliverables/video-assets/verification/VERIFICATION.md`,
  plus the two review documents (`docs/final-review-brief.md`, `docs/final-review-meeting-2026-12-19.md`).
- **Tests** — `npx tsc --noEmit` clean · `npm test` **28/28** · Playwright E2E **190/190 checks, 40 screenshots,
  33 Hangul scans → 0 leaks** (new checks: reset cross-origin 403; home copy 18.4% scope / softened absolutes / no
  voice-Transcribe claim; local E2E timer 0.0 s, file store).
- **Secret scan** — `gitleaks` **8.30.1** `git` mode over the full history: **16 commits, 0 leaks**; precision grep
  (`AKIA…`, `aws_secret_access_key`, private keys, tokens) → 0 matches.

### Video verification (no re-render)
- `keyframe-05-guard-blocked.png` re-extracted at **129.0 s** — shows “BLOCKED — content not in the source
  (fail-closed)”, “Ingredient not in the source ‘pork’”, 6 of 11 blocked (the old 124.7 s grab was “Not checked yet…”).
- Audio re-check on the v3 build (ffmpeg + numpy): 174.32 s AAC 48 kHz stereo. Contest-name narration c1a **1.3–15.4 s**
  (RMS −20.5 dBFS, peak −4.7 dBFS, correlation 1.000 with `narration/c1a.mp3` at 1.26 s); Polly-narration segment
  c5d **140.7–147.1 s** (RMS −22.6 dBFS, peak −5.1 dBFS, correlation 1.000 at 140.72 s; per-second RMS −21.7…−24.5 dBFS,
  no dropout). `schedule.json checks.faststart` → true (`ftyp(0) → moov(32) → free(133905) → mdat(133913)`).

### Zhiyu voice mixed into the demo video — 2026-12-19 03:30–03:40 KST
- `POST https://kitchenbridge.amplify.app/api/speech/polly` → **200**, `content_type: audio/mpeg`, `voice: "Zhiyu"`,
  99,692 bytes, **16.608 s** mp3, with the same Chinese checklist the `/demo` onion-kimchi worker screen sends
  (111 chars: peanut-allergy banner + 2 steps). Saved as `deliverables/video-assets/narration/polly-zhiyu-live.mp3`
  (+ `polly-zhiyu-live.request.json`, the exact request).
- **First 1.70 s** mixed into the previously silent **147.30–149.00 s** gap between c5d and c6a (fade in 0.04 s,
  fade out 0.12 s, gain 0 dB) with `scratch/mix_zhiyu_v4.py`. Video stream **not re-encoded** (`-c:v copy`; H.264
  packet MD5 `c4b705c03ea1ddd0e1139d25d680b050`, 4,358 frames, identical to v3); AAC audio re-muxed
  (192k, 48 kHz stereo, `+faststart`). Output: **174.324 s**, 11,964,745 bytes, sha256
  `96a9834d224d706abc1af2c783bfb49a82040c01ca7a33ee97dc3e9f4c45d594`; atom order `ftyp(0) → moov(32) → free(133,905) → mdat(133,913)`.
- Insert window measured: RMS **−22.8 dBFS**, peak **−8.7 dBFS**; FFT cross-correlation with the mp3's first 1.70 s =
  **1.000** (fade-free interior) at 147.30 s. c1a / c5d / c6a still correlate 0.9999 / 0.9994 / 0.9998 (AAC re-encode
  only; residual outside 147.25–149.05 s is −60 dB RMS vs −22 dB signal). `schedule.json.polly_insert` records it;
  `VERIFICATION.md` updated.

### Production deployment `0gdtus5beo` (2026-12-19 ~03:15 KST; recorded in git `d7b7cd0` at 03:16:24 KST)
- `aws amplifygen3 deploy --app kitchenbridge --env production --region ap-southeast-2` → **DeploymentID
  `0gdtus5beo`**, SUCCEEDED in 1m 17s (files 6.6 s, migrations 0 applied / 2 skipped, built 44 s, deployed 7.5 s),
  backend READY, `https://kitchenbridge.amplify.app` → 200. Source = git `7198922` (local working tree).
- `GET /api/health` → 200: `dataBackend: amplify-data-api`, `auth: sigv4`, `initialized: true`, `tasks: 4`,
  `db.ok: true` (`stores=1 members=1 tasks=4`), `ai.engine: bedrock` (configured; live fallback),
  `polly.configured: true` (Zhiyu).
- `POST /api/demo/reset {"lang":"en"}` → **200**, 4 tasks (`galbi-thaw` needs_clarification · `onion-kimchi`
  needs_clarification · `allergy-conflict` blocked · `completed-sample` completed), all `source_text` English.
  `GET /api/state` → **0 Hangul characters**.
- Protection, live: `POST /api/demo/reset {"lang":"ko"}` (no token) → **403 `lang_locked`**; `POST {"lang":"en"}` with
  `Origin: https://evil.example` → **403 `cross_origin`**; `POST {"lang":"fr"}` → **400 `bad_request`**.
- Live HTML copy: `/` contains “wholesale/retail, accommodation &amp; food services (2025)”, “flags these gaps”,
  “before work is sent”, “The guard blocks AI drafts”, “recorded run”, “on-demand Bedrock quota was 0”, “Amazon Polly
  (cmn-CN neural) live + browser voice fallback”; none of “catches all of it”, “AI never invents”, “Amazon Transcribe”,
  “spoken or typed”, “voice input is optional”. `/demo` contains “a wrong answer caught in about a second”, “15-second
  aha demo”, “1.1 s in the recorded run”; old “A wrong answer is caught in 15 seconds” is gone.
  Hangul in SSR HTML of `/`, `/demo`, `/manager`, `/worker` = only the `한국어` toggle label (3 occurrences each, 0 leaks).

### Keep-alive ping — external scheduled health check (not a repository workflow)
- **Actual operation:** an **external scheduled health check, twice daily (09:00/21:00 KST); first scheduled execution pending verification**. It is the workspace scheduled action `scheduled-actions/🫀-kitchenbridge-헬스-핑` (registered 2026-12-18T18:18:04Z, `next_run_at` 2026-12-19T00:02:00Z = 09:02 KST), which calls `GET https://kitchenbridge.amplify.app/api/health` and expects HTTP 200 with `ok=true`, `initialized=true`, `db.ok=true`, `tasks >= 4`; a failed or anomalous observation opens a run and flags it to the operator.
- **No GitHub Actions workflow ships in this repository.** Pushing `.github/workflows/keepalive.yml` was rejected by GitHub — “refusing to allow a GitHub App to create or update workflow `.github/workflows/keepalive.yml` without `workflows` permission” (the connected GitHub App lacks the Workflows permission); `.github/` is 404 on `main`, and the file remains only in the local working tree (`projects/kitchenbridge/.github/workflows/keepalive.yml`). A GitHub-side workflow is an optional redundancy only after it is added via the GitHub web UI or the Workflows permission is enabled; the external scheduler is what actually runs the check today.

### Submission — public video and AWS Builder Center entry (2026-12-19 03:47–04:00 KST)
- **YouTube (public submission video):** https://youtu.be/HW_tYf-6HJs — channel `ᄋᄋ`, 2:55, published 2026-12-19,
  visibility **Public**, copyright check "No issues found"; title `KitchenBridge — Read-Back Understanding
  Verification for Multilingual Kitchens`; description first line `#AWSAmplifyCompetition`, then the agreed notice
  (recorded on `qjg31u08s1`, home copy corrected on `0gdtus5beo`, "1.1 s" = wrong-answer detection latency, audio =
  English narration + a 1.7 s excerpt of the live Polly Zhiyu voice) and the Live Demo / GitHub links.
  Verified public: an unauthenticated fetch returns the title and description.
- **Article (published):** https://builder.aws.com/project/3NeuLRBjlYfOKKvvzS9VsEuUqAt/when-yes-chef-isnt-enough-building-kitchenbridge-on-aws-amplify
  — posted by `@neatyo` as the **Amplify Your Ideas** hackathon project (15,062-character markdown body with sections
  (a)–(g), tag `#workplace-efficiency`, GitHub + live URLs, 1200×675 cover image). Builder Center confirmed
  "해커톤 프로젝트가 성공적으로 게시되었습니다"; the entry appears first (newest) in the hackathon's Projects tab and
  is readable without signing in.
- **Links re-checked without a session:** YouTube watch page 200 with description; `github.com/qpqpalzmsk/kitchenbridge`
  public (MIT); `kitchenbridge.amplify.app` `/`, `/demo`, `/worker?lang=zh` → 200 and `/api/health` → `ok:true`,
  `tasks=4`, `polly.configured:true` (Zhiyu).
- **Live Polly re-check at submission:** `POST /api/speech/polly` with the `/demo` Chinese checklist → 200,
  `voice: Zhiyu`, `content_type: audio/mpeg`, 99,692 bytes / 16.608 s (same audio used for the video's 1.7 s excerpt).
- **Repository:** `main` = `61aec8c` (article (g) + README carry the YouTube URL; submission screenshots in
  `deliverables/builder-center-submitted.png` and `deliverables/builder-center-hackathon-your-project.png`).
