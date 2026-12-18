# CTO code review — Claude (claude.ai) — 2026-12-18

- **Session:** https://claude.ai/chat/31a436e3-74e3-3a7f-97ad-735a46fdd333 (saved Claude session, Opus 5.5)
- **Bundle sent:** `kitchenbridge-cto-review.md` (4,910 lines — README, amplify.jsonc, migration SQL, `src/lib/*`, key API routes, smoke tests)
- **Requested:** fail-closed / safety gaps, SQL & RLS security, parser accuracy bugs, Next.js/Amplify deployment risks, TOP 5 improvements
- **Verdict (verbatim summary):** *"로컬 데모는 시연할 수 있지만, 지금 상태로 배포하면 안 됩니다. … 데모 모드에서도 '막아야 하는데 발송되는' 안전 허점이 3개 있습니다."*

## Findings → resolution

| # | Finding (Claude) | Resolution in this repo |
|---|---|---|
| 1.1 | **Same-clause allergy conflict missed** — a task clause containing "알레르기" was exempt from conflict check, so "새우 알레르기 손님 있는데 새우 볶음밥 10인분 만들어" shipped | **Fixed** — exemption removed (`recomputeConflicts` checks every task against every allergen); warning clauses never merge into item names; regression test 11 |
| 1.2 | **Allergen phrasing** — only "땅콩 알레르기" matched; "땅콩에 알레르기" failed; list missing 오징어·고등어·돼지고기·닭고기·쇠고기·잣·조개류 | **Fixed** — regex accepts particle/reversed phrasing, list expanded with synonym overlap suppression; **unspecified allergy now creates a blocking `safety` clarification question**; test 11 |
| 1.3 | **Bedrock merge** — LLM `note_ko` unguarded, `title_ko` checked only for numbers, order pairing | **Fixed** — `note_ko` never merged; titles must be aligned per item and consist only of source words/numbers; mismatches → deterministic fallback; safety texts always deterministic (`translateSmart`) |
| 1.4 | **Verifier substring matching** — "2" passed "12 thùng (20 kg)"; allergy text without prohibition passed | **Fixed** — token-boundary number regex; allergy requires prohibition (KHÔNG / 禁止); test 13 |
| 2.1 | **Stores SELECT policy blocks first-store bootstrap** (creator is not a member yet) | **Fixed** — `stores_select_member` allows `created_by = auth.uid()` |
| 2.2 | **confirmations append-only but `amplifySaveState` upserts** (UPDATE grant missing) | **Fixed** — adapter posts confirmations with `resolution=ignore-duplicates` |
| 2.3 | **confirmations: member_id / passed forgeable; questions editable by any member; audits.actor forgeable; workers cannot update tasks** | **Fixed** — member_id must be caller's member row; questions update limited to owner or manager; `audits.actor = auth.uid()`; `tasks_update_member` policy + column grants. DB-side `passed` computation remains on the roadmap (README Limitations) |
| 3 | **Parser accuracy** — `500g`→"00g", `120인분`→20인분, `6시 30분`/`밤 12시`, `네모`→4모, `양파 2kg, 감자 3kg 썰어` / `양파 썰고 감자 볶아` task loss, origin location `냉동고` as destination | **Fixed** — digit regex `\d+`, minute-aware deadline + 밤 12시→00:00, Korean numeral spacing/boundary, multi-quantity & multi-action splitting, destination-only location; tests 12 |
| 4.1 | **File store won't work on Amplify SSR (serverless)**; README suggested it for preview | **README fixed** — hosted preview must use `DATA_BACKEND=amplify`; documented in Limitations |
| 4.2 | **Single `KB_ACCESS_TOKEN` = same user for everyone; APIs unauthenticated (AI cost leak)** | **Documented** — README Limitations; Auth sign-in + per-user JWT is the #1 roadmap item (blocked on AWS account connection) |
| 4.3 | **/api/health anonymous query fails under RLS; GET caused a store write** | **Partly fixed** — health detail now names `KB_ACCESS_TOKEN` requirement; store write-on-read remains (documented). Pending AWS deployment to verify |
| 4.4 | **No Bedrock timeout** | **Fixed** — `AbortSignal.timeout(25_000)` → deterministic fallback |
| 4.5 | **Polly enabled by `AWS_REGION` fallback** | **Fixed** — only `POLLY_REGION` enables Polly |
| 5 | **Read-back can pass too easily** — 1-option action question, correct answer shaped differently `(20 kg)`, correct answers in state API, single worker pass marks card understood | **Fixed** — 3 options guaranteed, distractors mirror converted format, safety prompts differ by kind (tests 13), distance-bearing `correct` exposure documented as demo-mode limitation, per-worker confirmation listed as roadmap |

**Remaining known gaps after the review** (all listed in README → *Limitations & roadmap*): authentication /
server-side grading, Amplify preview persistence via Data API, single token → per-user JWT, per-worker
confirmation, DB-side `passed` computation, splitting worker progress out of `tasks`.

Tests after fixes: `npm test` **13/13** · Playwright E2E **20/20**, 32 screenshots (1440/390) — see
`screenshots/e2e-report.json`.
