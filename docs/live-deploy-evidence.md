# KitchenBridge — live AWS Amplify Gen 3 deployment evidence (2026-12-18)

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
