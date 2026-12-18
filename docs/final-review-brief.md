# KitchenBridge — 제출 직전 3인 최종 검수 브리프 (2026-12-19)

**대상:** AWS Amplify Your Ideas 해커톤 최종 제출 직전 상태 — "지금 이 상태로 YouTube 업로드 및 AWS Builder Center 최종 제출을 눌러도 감점·실격·오해 소지가 없는가?"
**심사 기준(각 25%):** ① Technical innovation & originality ② Craft & execution ③ Usefulness & impact ④ Creativity & storytelling
**참석:** 매트(PM) · ChatGPT(CMO) · Claude(CTO) · **방식:** 1라운드 독립 검수 → 2라운드 서로의 P0 교차검증 → 판정

---

## 1. 제출물 현황 (2026-12-19 02:50 KST 기준, 매트 확인)

| 항목 | 상태 |
|---|---|
| 라이브 | https://kitchenbridge.amplify.app · 프로덕션 배포 **`qjg31u08s1`** (git `0ebcde4`, 2026-12-19 02:0x KST) · Amplify Gen 3 `ap-southeast-2` · Basic(무료) · Polly role FULL 유지 |
| GitHub | https://github.com/qpqpalzmsk/kitchenbridge · 공개 · MIT · `main` = **`83c39c8`** (docs+video 커밋) · 코드는 `0ebcde4` |
| 데모 영상 v3 | `deliverables/kitchenbridge-demo-en.mp4` · **174.32초(2:54.3)** · 11.9 MB · H.264 yuv420p 1440×900 25fps + AAC 48 kHz stereo · `ftyp(0) → moov(32) → free(133905) → mdat(133913)` = faststart 정상 · 영어 내레이션 17구간(Charon, 147.9s) · 챕터 배너 7 · 무음 대기 컷 13 |
| 아티클 초안 | `docs/article-draft.md` · **2,018단어**(wc -w) · (a)~(g) 7항목 · 카테고리 `#workplace-efficiency` |
| 검증 패키지 | `deliverables/video-assets/verification/` — `VERIFICATION.md`, `grid.png`(16프레임), `boundary_grid.png`(8 컷 경계), `polly_grid.png`(6프레임), `keyframe-01~05*.png`, `live-hangul-scan.json`, `live-record-scan.json` |
| 문서 | `docs/live-deploy-evidence.md`, `docs/agent-toolkit-proof.md`, `docs/en-mode-meeting-2026-12-19.md`, `README.md`, `docs/demo-video-script.md` |
| 이전 회의록 | `docs/deep-review-meeting-2026-12-18.md`(Round 2) · `docs/en-mode-meeting-2026-12-19.md`(EN 모드 개편, APPROVE WITH FIXES → 전건 반영) |

### 라이브 실측 (매트가 방금 직접 확인)
- `GET /api/health` → 200 · `dataBackend: amplify-data-api` · `auth: sigv4` · `initialized: true` · `tasks: 4` · `ai.engine: "bedrock"` · `polly.configured: true, zhVoice: "Zhiyu"`
- `GET /api/state` → 4 tasks: `galbi-thaw` needs_clarification · `onion-kimchi` needs_clarification · `allergy-conflict` blocked · `completed-sample` completed · **상태 JSON 한글 0자**
- 홈 HTML(`GET /`) → 한글은 토글의 `한국어` 1개뿐 · title `KitchenBridge — Translation delivers. KitchenBridge verifies understanding.`
- 라이브 EN 파싱 5회: 702 ms(cold) → 209 / 209 / 198 / 201 ms (max 0.70 s)
- 라이브 데모 타이머: `⏱ Wrong answer caught 1.1s` · Polly 클릭 시 `Playing Amazon Polly (cmn-CN)` (voice Zhiyu, neural)
- 한국어 원문을 `POST /api/ai/parse`로 넣었을 때 실측: audit `parser=deterministic` (Bedrock 호출은 계정 쿼터 0으로 폴백됨 — 문서에 정직 표기)
- 테스트: `npx tsc --noEmit` clean · `npm test` 28/28(한국어 경로 19 + 영어 9) · Playwright E2E **186/186**, 33회 한글 스캔 0 leaks, 40장 EN 스크린샷

### 해커톤 필수 요건 대조 (`contests/global-aws-amplify/requirements-verified.md`)
1. AWS Agent Toolkit `aws-amplify` 스킬 설치·사용 — `docs/agent-toolkit-proof.md` (v3, 100 files, AWS CLI 2.44.3, Node 24.24.0)
2. Amplify Gen 3 라이브 공개 URL — 위 URL, 200 OK. **무료 Basic은 7일 미사용 시 백엔드 정지**(요청으로 안 깨고 `backend resume` 필요) → 심사 기간 2027-01-16~02-12
3. 카테고리 태그 1개 — `#workplace-efficiency` (아티클 (f), 홈 헤더, README)
4. 공개 GitHub + OSI 라이선스 — MIT
5. 데모 영상 <3분 — 174.32 s · 대회명 **구두 언급** 내레이션 c1a("my entry for the AWS Amplify Your Ideas Competition, in workplace efficiency") · 업로드 시 설명 첫머리 `#AWSAmplifyCompetition`
6. Builder Center 아티클 ≥500단어 — 2,018단어, (a)~(g) 포함

---

## 2. 영상 v3 타임라인 (최종 컷 기준 초)

| 구간 | 시작–끝 | 장면 |
|---|---|---|
| c1a | 1.26–15.44 | Home hero(EN) — 대회명 구두 언급, "no Korean needed" |
| c1b | 16.29–27.07 | 시나리오 A·B·C 카드(영어 원문) |
| c2b | 29.39–40.97 | `/manager` 시나리오 B 모호성 질문 3개(영어) + blocked |
| c1c | 42.09–50.82 | 직접 수정 `two boxes → 4 kg` 재파싱 → box 질문 소멸 (46.6 s: 2 pending / 2 total) |
| c2a | 52.14–62.12 | `/demo` idle "A wrong answer is caught in 15 seconds" → Start → clarify |
| c2d | 65.95–73.24 | 발송 → 베트남어 체크리스트(+EN gloss) |
| c3a | 73.36–86.14 | 오답 → 재설명 → **caught in 1.1s** (76.6 s) |
| c3b | 88.23–93.61 | 재시도 통과 → Understanding confirmed |
| c2c | 94.35–99.86 | 단위 사전(1 box = 10 kg · 1 pot = 30 servings · 18:00) |
| c4a | 100.38–107.76 | 영어로 올라온 근로자 질문 |
| c4b | 108.88–115.08 | 주방장 답변 → 근로자 화면 |
| c5a | 117.42–127.26 | 시뮬레이션 AI 초안 → **BLOCKED 6/11** (화면 표시는 ~128–130 s) |
| c5b | 129.94–132.28 | 원문 준수 초안 → PASSED (화면 ~131 s) |
| c5c | 133.84–139.80 | QR 코드 |
| c5d | 140.72–147.13 | `/worker?lang=zh` Polly — `听指令 (中文)` → `Playing Amazon Polly (cmn-CN)` |
| c6a | 149.13–161.77 | 아키텍처 (AWS Amplify Gen 3 · PostgreSQL 17 · Bedrock = Korean-source path 정직 표기 · Polly) |
| c6b | 162.89–173.77 | 엔드카드 "Translation is only the first step. Understanding is what matters." + URL + GitHub |

---

## 3. 매트(PM) 사전 점검에서 나온 후보 항목 — 동의/반대/심각도 판단 요청

1. **keyframe-05-guard-blocked.png**: 124.7 s(=c5a 시작+7.5 s)에서 추출돼 **가드 버튼 클릭 전 화면**("Not checked yet…")이 찍혀 있음. BLOCKED 결과는 128.5–130 s에 표시됨. `VERIFICATION.md` 표는 이 키프레임이 "BLOCKED — content not in the source"를 보여준다고 서술 → 추출 시각 오류(재추출 ~131 s 필요).
2. **README.md 본문이 한국어 모드 시절 서술을 다수 포함**: 히어로 스크린샷이 구 한국어 UI(`screenshots/06-demo-step2-vi-checklist-quiz-desktop-1440.png`, "0.7초"·"모의 AI 초안"), "Korean is shown next to every step — never hidden", "0.8 s (desktop) / 0.4 s (mobile)", 시나리오 표가 한국어 원문, "Polly는 scoped 정책에 막혀 Web Speech로 폴백", "15-second aha demo: 한국어 지시 파싱·양파 1박스=몇 kg?" 등. 상단 배지·EN 문단만 12-19 개편 반영.
3. **docs/agent-toolkit-proof.md 4장** "Cloud deployment status (why create/deploy has not run yet) — no AWS account"가 낡음(이미 배포·Polly·Bedrock 연결 완료).
4. **article-draft.md 머리말·본문 메타 문구**: "Draft for AWS Builder Center (≥500 words) · requires final links before publishing", "(to be replaced with measured Cost Explorer / Bedrock token logs before submission)", "(g) upload link to paste after upload (YouTube/Vimeo…)", preview URL — 게시 전에 그대로 남으면 어색.
5. **가드 JSON 키가 `title_ko` / `action_ko`** (값은 영어) — 영문 데모 화면에 남는 호환 필드명. README엔 "호환 설계로 문서화"라고 있으나 영상 124–130 s에 클로즈업됨.
6. **아티클 (a) "typed (or voice, via Amazon Transcribe) instruction"** — Transcribe 라우트는 501 스텁(로드맵). (e) 비용 표에도 Transcribe $0–1 행이 있음. "Make the demo run with zero cloud credentials" 등 다른 기술 주장도 확인 요청.
7. **Bedrock 정직성**: 라이브 계정 쿼터가 0(ThrottlingException)이라 한국어 원문도 실측 `parser=deterministic` 폴백. 아티클은 "We use Amazon Bedrock (Amazon Nova Lite) to help structure Korean-source instructions…" + "(d) … live health check reports `ai.engine: bedrock` configured and the deterministic engine carries every path as fallback"으로 표기. 이 표현이 과장인지, 더 정직하게 고칠 문장이 있는지.
8. **7일 미사용 정지**: `scheduled-actions/`에 KitchenBridge `/api/health` 데일리 핑이 아직 없음. 제출 후 심사 기간(1/16~2/12) 동안 라이브가 살아 있어야 하는데 방치하면 정지 위험.
9. **schedule.json `checks.faststart: false`**로 찍혀 있으나 실제 파일은 moov(32 B)→mdat(133913 B)로 faststart 정상. VERIFICATION.md의 "moov @ 36 bytes < mdat @ 133,917" 수치도 실제와 소폭 다름.
10. **아티클 15초 클레임**: "See a misunderstanding detected in under 15 seconds" 계열 문구가 홈("Wrong answer caught (within 15 s)")·`/demo` 헤드라인("A wrong answer is caught in 15 seconds")에 남아 있음. 라이브 실측은 1.1 s(EN 결정적 경로). OK인지.
11. **데모 상태 전역 공유** — 심사위원 A가 남긴 입력이 B에게 보임. 제출 직전 reset(en)은 되어 있음(활성 태스크 4개·unit_dict 0 확인). 별도 세션 분리 없음(문서화).

## 4. 각자에게 요청하는 것 (1라운드)

- **공통**: "지금 이 상태로 YouTube 업로드 + AWS Builder Center 최종 제출을 눌러도 되는가?" — **판정: GO / 조건부 GO / NO-GO** + **P0(제출 전 필수) / P1(여유 있으면) / P2** 항목을 짧은 불릿으로. 위 1~11번에 대한 동의/반대와 놓친 것을 추가.
- **CTO(Claude)**: 영상 실화면·검증 증빙의 사실 일치(키프레임·수치·증빙 링크), 라이브 URL·레포 상태, 아티클 수치의 정확성·정직성(Bedrock/Transcribe/테스트 수), 0-Hangul 주장, 7일 정지 대응.
- **CMO(ChatGPT)**: 아티클의 카피·톤·스토리텔링(심사 25%×2), 첫인상(README 히어로), 영상의 설득력·타이밍·엔딩, 과장/허위 인상 표현, 심사 기준 관점에서 아쉬운 점.
- **2라운드 예고**: 두 분의 답을 서로에게 첨부해 교차검증한 뒤, 합의된 최종 권고안을 회의록(`docs/final-review-meeting-2026-12-19.md`)에 저장합니다. **실제 수정·업로드·제출은 사용자 컨펌 전에 하지 않습니다.**
