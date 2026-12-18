# KitchenBridge — Demo Video Script (< 3:00)

**Final length target: 2:50** · Format: 1440×900 screen recording + 390×844 phone cut-ins (picture-in-picture).
**Narration language:** English (judges are AWS staff) · **verbal competition mention required** at 0:15–0:25.
**Description first line (required):** `#AWSAmplifyCompetition`

> ## Video description (paste as the first line)
>
> `#AWSAmplifyCompetition`
>
> KitchenBridge — Don't just translate. Verify the handoff.
> A closed-loop kitchen instruction app for multilingual restaurant staff, built on **AWS Amplify Gen 3**
> (Hosting · PostgreSQL 17 + Auth + Data API + RLS), **Amazon Bedrock** and **Amazon Polly**.
> Live app: `<Amplify URL — fill after deploy>` · Code: https://github.com/qpqpalzmsk/kitchenbridge
> Demo Kitchen data is fictional (Demo Kitchen / Nguyễn Văn A (가상)). Performance numbers are local test
> measurements; costs are public list-price estimates. Category: `#workplace-efficiency`.

---

## Storyboard

| Time | Screen / Shot | On-screen text | Narration (read calmly) |
|---|---|---|---|
| **0:00–0:05** | Black → the read-back quiz on a phone (390 px). Tap a wrong option; red ✗ appears. | **Delivered doesn't mean understood.** | "A translated order was delivered. That doesn't mean it was understood." |
| **0:05–0:15** | Cut to the manager phone: the same card flips to **"이해 확인됨 ✅"** only after the retry passes. | 0.8 s wrong-answer detection (local E2E UI) → re-explain → pass | "In a busy kitchen, 'two boxes' can become two bags — and nobody lied. The instruction was translated, but understanding was never confirmed." |
| **0:15–0:25** | Title card: **KitchenBridge** · AWS Amplify Your Ideas Competition · `#workplace-efficiency`. | KitchenBridge — Don't just translate. Verify the handoff. | "Hi, I'm Matt. This is KitchenBridge, my entry for the **AWS Amplify Your Ideas Competition**, in the workplace-efficiency category." *(verbal mention — say the competition name clearly)* |
| **0:25–0:40** | `/manager` desktop: type the Korean instruction `양파 두 박스 썰어서… 6시 전에 끝내고… 땅콩 알레르기…`. Press **구조화 · 모호성 검사**. | Korean instruction → structured card | "A chef gives a 15-second Korean instruction. KitchenBridge turns it into a structured task card — and refuses to send it until the ambiguities are resolved." |
| **0:40–0:55** | Clarification questions block sending (🚫 409). Answer `1박스 = 10kg`, `1솥 = 30인분`, `18:00`; tick the allergy ack; gate turns green. | Ambiguity → ask back → unit dictionary remembers | "How big is a box? Is six o'clock morning or evening? The store's answers are remembered as a unit dictionary — 2 boxes becomes 20 kg automatically next time." |
| **0:55–1:05** | Scenario C: `새우 알레르기 손님 … 새우 볶음밥 10인분` → **발송 차단 (fail-closed)** even after the safety ack. | Fail-closed: allergy conflict blocks the send | "And if an allergy warning conflicts with a task using the same ingredient, the send is blocked — fail-closed." |
| **1:05–1:20** | `/demo` → **AI 환각 가드**: press **모의 AI 초안(환각 포함) 검사**. Grounding Diff appears: source words green, `돼지고기`, `2kg`, `20분`, `20:00`, `냉장고 2층` struck through in red; "11개 중 6개 차단". | Trust the source, not the guess. · AI 초안 필드 diff — 11개 중 6개 차단 | "We use Amazon Bedrock to structure and translate — but we never trust it blindly. Every LLM field is compared against the Korean source. Here, three injected errors are blocked in a simulated test, field by field, before any worker sees them." |
| **1:20–1:30** | Manager screen: **QR code** + "🇻🇳 Tiếng Việt 근로자 화면 열기". Scan it on a phone; the worker screen opens for this task. | Scan → worker screen in one tap | "When the gate is green, the manager shows a QR code. A cook scans it and the checklist opens in their language — no app install, no login." |
| **1:30–1:50** | Worker phone (vi): big-type checklist with **action icons** 🔪🍲💧🥣🥡, safety banner, Korean original under each step. Tap **Nghe (giọng thiết bị)** → honest fallback notice ("Amazon Polly does not support Vietnamese — read the large text"). | Tiếng Việt · big text + icons · original Korean kept | "Vietnamese gets large text, icons and the original Korean. Amazon Polly has no Vietnamese voice, so we offer the phone's own voice and say so honestly instead of hiding the limit." |
| **1:50–2:05** | Worker phone: checklist rows are **locked** ("완료 전 체크 불가" banner). Try ticking — disabled. Then the 3-question read-back: answer Q1 wrong → ✗ / ✓, simpler re-explanation, **retry with reshuffled options** → pass → rows unlock. | Read-back → re-explain → pass → now you can tick | "Here's the rule we're proud of: if you haven't confirmed your understanding, you cannot tick a single item. A wrong answer gets a simpler explanation — the answer key never leaves the server. Once you pass, the checklist unlocks." |
| **2:05–2:20** | Tick all items → ✅ Đã hoàn thành. Cut to manager: **per-worker panel** (`Nguyễn Văn A · VI · 이해 확인됨 ✅ · 2차 시도 · 2/2 완료`), confirmation history, "이번 지시에서 AWS가 한 일" trace. A Chinese-speaking worker (王伟 · ZH) shows as "되읽기 대기" until they confirm. | Understanding is per worker · completion = every item checked + every checker confirmed | "Understanding is tracked per worker, and items are ticked once — by the person who did them. The card completes only when every item is checked and every checker has passed." |
| **2:20–2:35** | Architecture slide (from README): Amplify Hosting → Next.js routes → PostgreSQL 17 + Auth + Data API with RLS (`task_readback_keys`, `task_checks` + trigger, `bootstrap_store()`) → Bedrock / Polly. | AWS Amplify Gen 3 · PostgreSQL + RLS · Amazon Bedrock · Amazon Polly · Amazon Transcribe (stub) | "Under the hood: AWS Amplify Gen 3 hosting, a PostgreSQL 17 backend with row-level security — the answer key is manager-only and a database trigger enforces the pass-before-tick rule — plus Amazon Bedrock, Polly and optional Transcribe. The Amplify skill from the AWS Agent Toolkit scaffolded the config, schema and adapters." |
| **2:35–2:50** | End card: **Don't just translate. Verify the handoff.** · live URL · GitHub `qpqpalzmsk/kitchenbridge` · `#workplace-efficiency` · Demo Kitchen disclaimer. | Try it: `<live URL>` · github.com/qpqpalzmsk/kitchenbridge | "It has no live users or measured savings yet — the impact I'm testing next is simple: how many expensive instruction mistakes get caught before the shift starts. Try it at the link below. Thanks for watching." |

---

## Recording checklist

- [ ] Use the production build (`bash scripts/build.sh` or `npm run build` then `npm start`) — **not** dev mode.
- [ ] Reset the demo before takes: press **↺ 데모 초기화** (or `POST /api/demo/reset`).
- [ ] Record desktop at 1440×900 (browser zoom 100%) and phone at 390×844 (Playwright/device toolbar).
- [ ] Say **"AWS Amplify Your Ideas Competition"** aloud in the 0:15–0:25 intro (required).
- [ ] Put `#AWSAmplifyCompetition` on the **first line** of the video description.
- [ ] No third-party music or logo; the synthetic names are visibly marked `(가상)`.
- [ ] Show the **local E2E** timer label ("0.8 s" is a local UI round-trip, not LLM latency) and say "local test".
- [ ] Keep it under 3:00 (target 2:50 — judges do not watch past 3 minutes).
- [ ] After recording: upload publicly to YouTube/Vimeo/Facebook/Youku, then paste the URL into
      `docs/article-draft.md` (g) and the submission form.
