# KitchenBridge 심화 검수 회의록 — 2026-12-18 (Round 2)

- **대상:** `projects/kitchenbridge` · 커밋 `fb9f601` (라운드 1 반영 후)
- **심사 기준:** AWS Amplify Your Ideas — ① 기술 혁신·독창성(동점 시 우선) ② 완성도·실행력 ③ 유용성·임팩트 ④ 창의성·스토리텔링 (각 25%)
- **참석:** 매트(PM·통합·기록) · **Claude (CTO)** · **ChatGPT (CMO)**
- **진행:** 기존 세션을 그대로 사용 (브라우저 로그인 유지 확인 후 `browser_close`로 세션 닫음)
  - Claude: <https://claude.ai/chat/31a436e3-74e3-3a7f-97ad-735a46fdd333> (Opus 5.5, 라운드 1 CTO 검수 스레드 후속)
  - ChatGPT: <https://chatgpt.com/c/6b2504fb-7fc4-83e8-a6a1-1b2cdd032121> (`공모전 정보 확인` 스레드 — NeuraViz·KitchenBridge CMO 검수 스레드 후속)
- **회의 시작 상태:** `npm test` 13/13 · Playwright E2E 20/20 · 스크린샷 32장 · 오답 감지 0.8초(데스크톱)/0.4초(모바일) · AWS 계정 미연결(라이브 URL 없음)
- **질의 범위:** A1~A4 남은 기술·보안 한계 해결안, B 심사위원 "I haven't seen that before" 후보 6개, C 과장 금지 원칙, 배포 전 TOP 5

---

## 1. Claude (CTO) 검토 — 원문 요지

> 결론: **"가장 큰 구멍: Amplify에 배포하면 A1에서 숨긴 정답이 다시 새고, 근로자가 되읽기 없이 상태를 바꿀 수 있습니다."**
> "근로자 브라우저가 Data API를 직접 부를 수 있다면 Next 서버에서 막는 것만으로는 부족하고, DB에서도 막아야 합니다."

### A1. 서버측 채점 — 방향은 맞음, 다만
- `task_translations.readback`에 정답(`correct`)이 그대로 있어 회원이면 Data API로 조회 가능 → **정답을 근로자가 조회할 수 없는 별도 표**(manager-only RLS)에 두고 채점을 서버에서.
- **`correct_option_id`는 빼라** — 재설명에는 정답 문구(`correct_label`)면 충분하고, **재시도 때 보기 순서와 id를 서버에서 다시 섞으라**.
- SSR/감사 로그 detail 등 **모든 응답이 `publicTask()`를 거쳐야** 한다.
- 데모 자동 모드는 구멍이 될 수 있음: Amplify 부트스트랩이 시드 과제를 실제 매장에 넣기 때문 → `DEMO_MODE` env(기본 꺼짐) + `store.demo === true` + 서버가 시드한 과제에서만 허용, `POST /api/tasks`로 `scenario_key` 직접 주입 금지, 자동 확인 기록에는 "데모 자동" 배지.

### A2. `/api/health` — 좋음
- `/api/state` 자동 시드는 **파일 모드에서만**. Amplify 모드에서 GET이 쓰기를 일으키면 크롤러·미리불러오기로 데이터가 생기고, 동시 첫 조회 시 시드가 두 번 들어갈 수 있음.
- health 규칙: 초기화 전에는 503이 아니라 **`200` + `initialized:false`**. 모델 id·지역 같은 설정 정보는 노출하지 말 것.

### A3. 근로자별 진행 — **완료 기준을 바꾸라**
- "한 명이 다 체크하면 완료"는 주방 현실과 맞지 않음. 양파는 한 번만 썰면 되는데 근로자마다 체크리스트를 따로 두면 같은 일을 두 번 세게 됨.
- 권장 모델:
  - **이해 확인은 근로자별**(안전 문제라 사람마다).
  - **체크는 작업 항목별**: `checks[taskItemId] = {worker_id, at}` — 누가 언제 했는지만 남김.
  - **규칙: 되읽기를 통과하지 않은 근로자는 항목을 체크할 수 없다.**
  - **완료: 모든 항목이 체크되고, 체크한 근로자가 모두 통과한 상태.**
  - *"데모에서 가장 인상적인 한 줄이 이 규칙입니다: '이해를 확인받지 않은 사람은 체크할 수 없습니다.'"*
- `localStorage` id는 사람이 아니라 **기기 기준** — 매장 태블릿 공유 시 섞임. 화면에서 이름을 고르게 하거나 README에 "기기 기준" 명시; Amplify 모드에서는 로그인 회원 기준.
- 체크 구조가 바뀌면 이전 `.data/state.json`이 zod 검증에서 실패 → **상태 버전과 마이그레이션**.

### A4. Amplify 부트스트랩·RLS
- 매장 생성 직후 회원 INSERT: `stores_select`에 `created_by = auth.uid()`가 있으면 통과(조건부).
  - 남는 위험 ① `text = auth.uid()` 비교 — `auth.uid()`가 uuid면 연산자 오류 → 실제 백엔드에서 마이그레이션 1회 실행 필요.
  - 남는 위험 ② 원자성 — 매장만 생기고 회원 추가 실패 시 고아 매장, 동시 실행 시 매장 2개 → **`public.bootstrap_store(name)` RPC로 한 트랜잭션**(이미 있으면 기존 매장 반환).
- 트리거 설계 구멍: `source_text`/`structured`만 막아도 근로자가 `status`를 `understood`/`completed`로 바꿀 수 있고, `meta`에 `ack`·`gate`·`verification`·`sent_at`이 함께 있으면 그것도 바꿀 수 있음 → **근로자는 `tasks`를 아예 수정하지 않게**: 근로자 활동은 `confirmations`(채점 RPC로만)와 `task_checks`(자기 행만)에; 상태는 트리거나 뷰가 계산.
- DB측 `passed` 계산: **과하지 않음** — 근로자가 `confirmations`에 `passed=true`를 직접 넣을 수 있으면 서버 채점이 무의미. 트리거보다 채점 RPC 하나가 단순하며 정답 표 문제도 함께 해결.
- `KB_ACCESS_TOKEN` 하나 구조라면 근로자 RLS는 실제로 안 쓰이는 연출 → 출품 시점에 사용자별 로그인을 못 붙이면 README에 정직하게: "배포 데모는 데모 관리자 계정 하나로 동작, 사용자별 인증은 로드맵."

### B. 심사 아이디어 순위 (Claude)
| 순위 | 후보 | 움직이는 기준 | 이유 |
|---|---|---|---|
| 0 | (목록에 없음) **실제 배포 URL** | 완성도 | AWS 해커톤에서 배포가 없으면 크게 깎이고, Amplify Gen 3 미지수도 배포해야 드러남 |
| 1 | **AI Grounding Diff** | 혁신(동점 시 우선) | 보이지 않던 안전장치가 화면에 보임. "그런 건 처음 본다"에 가장 가까움 |
| 2 | **A3 근로자별 확인 패널 + "확인 전 체크 불가"** | 혁신·유용성 | 폐쇄 루프라는 핵심이 한 화면으로 설명됨 |
| 3 | 영상·아티클 | 스토리텔링 | 필수 출품 조건 |
| 4 | README 첫인상 | 완성도 | 심사위원이 가장 먼저 보는 곳 |
| 5 | QR 진입 | 완성도 | 심사위원이 직접 해 볼 때 막히는 지점 제거 |
| 6 | 동작 아이콘 | 유용성 | 비용 적고 점수 영향도 적음 (칼 이모지가 안전 맥락과 혼동되지 않게) |
| 7 | 베트남어 Web Speech | 유용성 | 기기마다 음성 유무가 달라 데모 현장 실패 위험 → 넣는다면 "기기 음성, 없으면 큰 글씨" 정직 표시 |

- **빠진 quick win:** ① **"이번 요청에서 AWS가 한 일" 패널** — 결정적 처리/Bedrock/가드 차단/폴백 중 무엇이 실행됐는지 표시(기술 점수 직결) ② **장애 주입 토글** — "Bedrock이 돼지고기 2kg을 지어낸다"를 켜면 가드 화면으로 ③ 임팩트 수치는 공식 통계 출처가 있을 때만.
- 한 줄 카피 대안: **"Translated isn't understood."** / "Don't just translate the order — confirm it was understood." / "Lost in translation stops at the pass." / 한국어 "번역은 전달까지. 이해 확인은 키친브릿지가."
- 과장 점검: "0.8초 오답 감지"는 로컬 E2E UI 응답 시간 → 표현 수정; "fail-closed"는 반례 테스트 수와 함께; 비용은 공개 가격표 추정치 표시.
- 배포 전 반드시 고칠 보안 결함: Data API 정답 노출 / 되읽기 우회(상태·meta 수정, passed 직접 삽입) / 공개 API 공유 토큰(IP 요청 제한·Bedrock 일일 상한·Budgets·데모 자동 기본 꺼짐) / 조회가 쓰기 일으킴 / **git 이력 비밀 스캔(gitleaks)**·토큰 만료 확인.
- **배포 전 TOP 5:** ① AWS 계정 연결·미리보기 배포 ② DB 차원 우회 경로 차단(정답 표·채점 RPC·근로자 상태 수정 금지) ③ `bootstrap_store` RPC + 실제 백엔드 마이그레이션 테스트 ④ 공개 API 남용 방지 ⑤ 근로자 모델("항목 단위 체크 + 근로자별 이해 확인 + 미확인자 체크 불가") + Grounding Diff.

---

## 2. ChatGPT (CMO) 검토 — 원문 요지

1. **우선순위: A > F > E > B > C > D**
   - A: 독창성·스토리텔링 핵심. F: 심사위원 첫인상·제출 완성도. E: 실제 제품 수준 신뢰성. B·C: 현장 사용성·접근성. D: 기기 호환성 문제로 생략 가능.
   - **Quick win:** 동일 가상 지시 3건을 일반 번역과 비교해 오류 탐지 차이를 실측.
   - ※ 모든 기능보다 **AWS 라이브 배포가 최우선**.
2. **데모 영상 (2분 50초)**
   - 0:00–0:15 오답 차단 — "Delivered doesn't mean understood."
   - 0:15–0:25 앱 소개 + **"AWS Amplify Your Ideas Competition" 구두 언급**
   - 0:25–1:05 AI 초안 오류 3개 차단 — "Trust the source, not the guess."
   - 1:05–1:45 QR·다국어 카드·이해도 재확인
   - 1:45–2:10 근로자별 완료 현황·번역 비교
   - 2:10–2:35 Amplify 배포·아키텍처·검증
   - 2:35–2:50 임팩트 목표·라이브 URL·GitHub
3. **아티클:** 제목 후보 *Beyond Translation: Building KitchenBridge* / *When "Yes, Chef" Isn't Enough*. 첫 문단 훅: "In our fictional demo kitchen, a worker receives an instruction but selects the wrong quantity. Translation alone cannot reveal that misunderstanding." / "KitchenBridge is designed to catch such mismatches before work begins. Our demo shows the workflow, not proven real-world safety outcomes."
4. **태그라인:** "Don't just translate. Verify the handoff." / "From instructions to checked understanding."
5. **감점 방지 문구:** "AI blocked three hallucinations." → "Three injected errors were blocked in a simulated test." / "Understood in 0.4s." → "Answer validation took 0.4s in a local mobile test." / "Prevents kitchen accidents." → "Designed to flag instruction mismatches."
- **최종 판단:** **A를 대표 기술로, 오답 감지를 대표 스토리로** 밀어야 한다.

---

## 3. 합의 → 실제 반영

### 3.1 서버측 채점·정답 비노출 (A1)
- `src/lib/public.ts` 신설: `publicTask()`/`publicState()`가 모든 응답에서 `readback[].correct`, `explain`, `explain_ko` 제거. state·tasks·clarify·ack·send·readback·check·questions·ai/*·demo/reset 전 라우트에 적용.
- `gradeReadback()`: 오답일 때만 `corrections[]`(`question_id, prompt, explain, explain_ko, correct_label`) 반환 — **`correct_option_id` 없음**(Claude 지적 수용). 오답 직후 **옵션 id/순서를 서버에서 회전**(`rotateOptions`)해 재시도 때 같은 id가 재사용되지 않음. 통과 시 `corrections: []`.
- `/demo`의 "일부러 오답"/"정답으로 다시 확인"은 서버 `mode: "wrong_first" | "correct"`로 처리. 허용 조건: `record.seeded === true && store.demo === true && KITCHENBRIDGE_DEMO_AUTO !== "0"` (`canAutoGrade()`), 그 외엔 400 `demo_auto_forbidden`. 자동 확인 기록에는 `auto: true` → 매니저 화면에 **`데모 자동`** 배지.
- Amplify: `task_readback_keys`(manager-only RLS) 신설 — `task_translations.readback`에는 공개 문항만 저장. 어댑터가 저장 시 분리, 로드 시 병합.
- 회귀 테스트: 스모크 14 · E2E `"API response never contains read-back answer keys"`, `"/api/state never contains read-back answer keys"`.

### 3.2 `/api/health` write-on-read 제거 (A2)
- `store.peekState()` — 파일 읽기만(없으면 `null`, 파일 생성 안 함). `amplifyHealthPing()` — SELECT만(`stores`, `members`, `tasks`) 후 `bootstrap` 상태 보고.
- 응답: `200 { ok, initialized, bootstrap, db, hints }`, 초기화 전엔 `200 + initialized:false`(503은 DB 오류일 때만), 모델 id·지역 값 비노출(`bedrock_configured`, `model_configured`, `polly.configured`만).
- `/api/state` 자동 시드는 **파일 모드만**; Amplify GET은 읽기 전용. 시드는 `POST /api/demo/reset` 또는 `npm run bootstrap:amplify -- --seed`로만.
- 회귀: 스모크 17(peekState), E2E 4개 체크(빈 스토어 health 200/initialized:false/파일 미생성/설정 비노출 → `/api/state` GET 후 파일 생성).

### 3.3 근로자별 `worker_id` · 항목 단위 체크 (A3)
- `Confirmation.worker_id`, `Question.worker_id`, `Confirmation.auto` 추가. `TaskRecord.seeded` 추가.
- `checks`를 `Record<taskItemId, {worker_id, at}>`로 변경(한 항목 = 한 사람·한 시각).
- 규칙: **되읽기 통과 전 체크 불가** — `toggleTaskCheck`가 `readback_required`(409), 다른 사람 체크 해제는 `not_checker`(409).
- 상태: 첫 통과 시 `understood`; `completed`는 **모든 항목 체크 + 체크한 사람 전원 통과**(`completedByRule`). `attempt`는 worker+lang별.
- 클라이언트: `localStorage` `kb_worker_id_vi` / `kb_worker_id_zh`(기기·언어별) 발급해 readback/check/questions에 전송. 데모는 고정 `demo-vi` / `demo-zh`, 시드 완료 카드는 `vi-seed-worker`.
- 매니저 화면: **근로자별 패널**(이름·언어·통과/대기·시도 횟수·`n/m 완료`·`데모 자동`) + 확인 기록 + **QR**(`/api/qr`, `qrcode` 패키지로 서버 SVG 생성) + 근로자 화면 링크 2개(vi/zh).
- 워커 화면: 통과 전 잠금 배너("Hoàn thành phần xác nhận hiểu bên dưới trước khi đánh dấu."), 통과 후 체크 가능, 체크 시각 표시.
- v1→v2 마이그레이션: `normalizeState()` — 불리언 checks를 통과한 확인의 `worker_id`로 변환, `version: 2`.
- 회귀: 스모크 15 · E2E("check rows are locked…", "409 readback_required", "checks record who & when").

### 3.4 Amplify 부트스트랩·RLS 강화 (A4)
- 새 마이그레이션 `migrations/20261218233000_status_hardening.sql`:
  - `tasks.meta` 추가 + 기존 `structured.meta` 이관; `structured`는 `{instruction}`만.
  - `tasks_update_member` 정책 삭제 → **근로자는 tasks 수정 불가**(manager-only).
  - `confirmations_insert_member` 삭제 → **`confirmations_insert_manager`**(서버가 manager 토큰으로만 채점 기록; 근로자 JWT의 `passed=true` 위조 차단). `worker_id`, `auto` 컬럼.
  - `task_checks` 테이블(복합 PK `task_id, task_item_id`) + RLS + **트리거 `task_checks_confirmation_guard`**: 같은 `(task_id, worker_id)`의 `passed=true` 확인이 없으면 체크 INSERT/UPDATE 거부(42501).
  - `task_readback_keys`(manager-only RLS).
  - `members(store_id, user_id)` 유니크 인덱스 + **`public.bootstrap_store(p_name)` SECURITY DEFINER RPC**(store+manager member 원트랜잭션, 기존 매장 반환, `on conflict do nothing`).
  - `questions.worker_id` 컬럼·인덱스.
- 어댑터(`amplify-data.ts`): `KB_ACCESS_TOKEN` 필수(`amplify_auth_required` → 503/400). 읽기 전용 로드(빈 백엔드면 `initialized:false` 상태 반환, 쓰기 없음). 저장 시 tasks(`structured:{instruction}`, `meta`), 공개 readback + keys 분리, **confirmations를 task_checks보다 먼저** 저장(트리거 순서), `task_checks`는 delete 후 insert.
- `scripts/amplify-bootstrap.ts` (`npm run bootstrap:amplify -- --seed`) — bootstrap_store RPC(실패 시 REST 매장→회원 폴백) → 시드 → SELECT 전용 헬스 JSON 출력.
- 회귀: 스모크 19(스텁 fetch로 읽기 SELECT-only, structured instruction-only, readback 키 분리, confirmations→task_checks 순서 검증). **실제 백엔드 테스트는 AWS 계정 연결 후 수행 필요**(남은 일).
- Claude가 지적한 `text = auth.uid()` 타입·DB측 채점 RPC·사용자별 JWT는 **미이행/Roadmap**으로 README Limitations에 정직하게 기록.

### 3.5 심사 기준 공략 (B)
- **AI Grounding Diff**(1순위): `/api/ai/guard`가 `diff[]`(field·label·value·grounded)와 `summary` 반환 → `/demo`에서 원문의 근거 단어를 초록 `<mark>`로, 지어낸 필드(돼지고기·2kg·20분·20:00·냉장고 2층…)를 빨간 취소선 칩으로 표시 + "AI 초안 필드 diff — 11개 중 6개 차단". 스크린샷 `12-…` 갱신.
- **근로자별 패널 + "확인 전 체크 불가"** 규칙: 매니저 화면·워커 화면·API·DB 트리거 4중으로 표시·강제. 스크린샷 `26-…`.
- **QR 즉시 진입**: 매니저 화면 QR(외부 서비스 없음) + 큰 열기 링크 2개.
- **동작 아이콘**: 체크리스트 행마다 큰 이모지(💧🥣🥡 등 19개 매핑).
- **베트남어 기기 음성**: "Nghe (giọng thiết bị · vi-VN)" 버튼, 기기에 vi-VN 음성이 있으면 재생, 없으면 "Thiết bị này không có giọng đọc tiếng Việt — hãy đọc chữ lớn bên dưới (Amazon Polly không hỗ trợ tiếng Việt)." 정직 안내(스크린샷 `27-…`).
- **"이번 지시에서 AWS가 한 일"** 패널(파서·번역 엔진·환각 가드·데이터 백엔드) — Claude quick win 반영.
- **README 첫인상**: 배지 7개 + 히어로 스크린샷 + "⚡ Try the 15-second aha demo — no login, no AWS account" + 차별점 5줄. 한 줄 태그라인 **"Don't just translate. Verify the handoff."** 추가(CMO 제안).
- **스토리텔링 산출물**: `docs/demo-video-script.md`(2:50 타임코드, 0:15–0:25 구두 대회명 언급, 첫 줄 `#AWSAmplifyCompetition`), `docs/article-draft.md`(≥500단어, (a)~(g) 7항목, 비용 추정·가상 사례 표기).
- **과장 표현 수정**: "0.8초"는 로컬 E2E UI 응답 시간으로 명시, 비용은 공개 가격표 추정치, 실사용자 테스트 없음 명시.

---

## 4. 검증 결과 (반영 후)

| 항목 | 결과 |
|---|---|
| `npm test` (스모크) | **19/19 통과** (기존 13 + 라운드2 회귀 6) |
| `bash scripts/build.sh` (프로덕션 빌드) | 성공 (`/api/qr` 포함 라우트 빌드) |
| `python3 scripts/e2e_screenshots.py` | **35/35 체크 통과**, 스크린샷 **34장** (1440×900 / 390×844), 오답 감지 0.8초(데스크톱)·0.4초(모바일), 가로 넘침 0px |
| `/api/state`·태스크 응답 정답 키 | `"correct"`·`"explain"` 없음 (스모크 14, E2E) |
| `/api/health` GET 부작용 | 빈 스토어에서 파일 미생성·`initialized:false` (E2E) |
| 체크 전 되읽기 | 409 `readback_required` (스모크 15, E2E) |

---

## 5. 미완 / 다음 결정 (정직하게 남김)

1. **AWS 계정 연결 → Amplify Gen 3 미리보기 배포 (양쪽 모두 0순위)** — 라이브 URL이 없으면 완성도 점수가 크게 깎임. 마이그레이션 2개 적용·`bootstrap_store()`·`auth.uid()` 타입·Data API 실동작은 배포 후 1회 검증 필요.
2. **호스팅 데모는 데모 관리자 토큰 1개**로 동작 — 사용자별 Amplify Auth 로그인/JWT는 로드맵(README Limitations에 명시).
3. **DB측 채점 RPC(`grade_readback`)** — 현재는 서버 코드 채점 + `confirmations` manager-only INSERT + `task_checks` 트리거로 방어. RPC는 로드맵.
4. 공개 API 요청 제한·Bedrock 일일 상한·AWS Budgets 알림·`gitleaks` 이력 스캔 — 배포 전 체크리스트.
5. 실사용자 필드 테스트(5~10명)·일반 번역 대비 비교 실측(CMO quick win) — 아직 없음, "계획/가설"로만 표기.
6. 데모 영상 녹화·YouTube 업로드, Builder Center 아티클 게시, 라이브 URL·영상 링크를 `docs/article-draft.md`의 링크 자리에 채우기.
