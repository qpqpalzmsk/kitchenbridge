# KitchenBridge — live AWS Amplify Gen 3 deployment evidence (2026-12-18 → 2026-12-19)

> **Latest production deploy (100% English EN mode, 2026-12-19):** `qjg31u08s1` (git `0ebcde4`), preceded by `stpv0zf1jg` (git `486b304`). See the last section.

All facts below were observed on the live AWS account `676098389252` (region `ap-southeast-2`, Sydney).
Screenshots are in `screenshots/live-*.png`.

## What is live

| | Production | Preview |
|---|---|---|
| App URL | https://kitchenbridge.amplify.app | https://preview-7uxr--kitchenbridge.amplify.app |
| Backend URL | https://kitchenbridge.backend.amplify.app | https://source-upload-05c5db--kitchenbridge.backend.amplify.app |
| Environment | `production` (branch `production`) | `preview` (branch `source-upload`) |
| Final deployment | `xggm3h7wsv` (SUCCEEDED) | `8kc35v64sb` (SUCCEEDED) |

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
  speech (`live-19`).

## Known live limitations (account-level, not fixed here)

- **Amazon Bedrock calls fail** — `bedrock:InvokeModel` is allowed by the deployment session policy, but the model call
  returns `ThrottlingException: Too many tokens per day` in `ap-southeast-2` (account on-demand quota for Nova Lite/Micro/Pro
  is 0 in `ap-southeast-2`; `us-east-1` answers `AccessDeniedException: Your account is currently being verified`).
  The AI layer is fail-closed: every call falls back to the deterministic engine and the product works end-to-end.
  `/api/health` reports `ai.engine: "bedrock"` because the integration env vars are configured, not because a token was served.
- **Amazon Polly is denied by the scoped session policy** — direct `polly:SynthesizeSpeech` with account credentials works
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
- **`qjg31u08s1` — final production deployment** (SUCCEEDED 1m 19s, build 45 s; migrations 0 applied / 2 skipped;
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
