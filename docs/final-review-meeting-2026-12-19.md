# KitchenBridge — 제출 직전 3인 최종 검수 회의록 (2026-12-19)

- **참석:** 매트(PM·의장·기록) · ChatGPT(CMO, <https://chatgpt.com/c/6b256488-4958-83ec-b272-4c21d6359f6c>) · Claude(CTO, <https://claude.ai/chat/fbae87de-5df6-3adb-ba1a-1574f8821586>)
- **방식:** 1라운드 독립 검수(첨부: `final-review-brief.md`, `article-draft.md`, `VERIFICATION.md`, `grid.png`, `boundary_grid.png`, `polly_grid.png`, `keyframe-05-guard-blocked.png`) → 2라운드 서로의 1라운드 요약을 교차 첨부해 동의·반대·보완 확인 → 매트 최종 정리
- **브리프:** [`docs/final-review-brief.md`](final-review-brief.md)
- **검수 대상 스냅샷:** 2026-12-19 02:50 KST — 라이브 <https://kitchenbridge.amplify.app> (프로덕션 배포 **`qjg31u08s1`**, git `0ebcde4`), GitHub 공개 `main` **`83c39c8`**(문서·영상 커밋), 데모 영상 v3 174.32초(2:54.3), 아티클 초안 2,018단어
- **질문:** "지금 이 상태로 YouTube 업로드 및 AWS Builder Center 최종 제출을 눌러도 감점·실격·오해 소지가 없는가?"

---

## 0. 최종 판정 — **조건부 GO (Conditional GO)** · 양측 만장일치

> 프로젝트 완성도는 제출 가능한 수준. 그러나 **현재 상태 그대로 제출은 반대**. 가장 큰 위험은 기능 부족이 아니라 **제출물 간 사실 불일치**와 **심사 기간 중 라이브 중단·오염**이다.
>
> - **영상 재렌더: 불필요** (양측 합의). 174.32초 파일은 Polly 구간 오디오 청취 확인만 통과하면 그대로 업로드 가능.
> - **코드 카피 수정 + 최소 재배포: 필요** (2라운드 합의). 라이브 홈의 통계 오류(18.4%)와 절대 표현 2곳은 코드라서 텍스트 전용 커밋 후 재배포 필요.
> - **문서·증빙 최신화: 필수** (P0). 아티클·README·agent-toolkit-proof·VERIFICATION 에 사실과 다른 서술 5~6군데.
> - **심사 기간 운영 체계: 필수** (P0). 제출(12/19)~심사 시작(1/16) 28일 유휴 → 매일 `/api/health` 핑 없으면 Basic 백엔드 정지.
> - P0 완료 후 **추가 기능 개발 없이** 최종 제출찬성. P0는 대부분 문서·운영·확인 작업(재배포 포함 1~2시간).

| 구분 | 내용 |
|---|---|
| 양측 공통 판정 | 조건부 GO |
| 영상 | 재렌더 불필요 · Polly 구간 청취 확인(P0) · keyframe-05 재추출(P0) |
| 아티클 | 재계산·정직 표기·메타 삭제·링크 삽입 (P0) |
| README·증빙 | 전면 EN 일관성 수정 (P0) |
| 라이브 | 홈 18.4% 통계·절대 표현·미구현 음성 표현 수정 → 텍스트 전용 커밋 + 재배포 (P0) |
| 운영 | 매일 health 핑 + reset(en) 잡, reset 토큰, gitleaks (P0) |

---

## 1. 검수 대상 상태 (매트 확인, 2026-12-19 02:50 KST)

| 항목 | 확인값 |
|---|---|
| 라이브 `/api/health` | 200 · `dataBackend: amplify-data-api` · `auth: sigv4` · `initialized: true` · `tasks: 4` · `ai.engine: bedrock`(설정값) · `polly.configured: true, zhVoice: Zhiyu` |
| 라이브 `/api/state` | 4 tasks (`galbi-thaw` needs_clarification · `onion-kimchi` needs_clarification · `allergy-conflict` blocked · `completed-sample` completed) · **한글 0자** |
| 라이브 홈 HTML | 한글은 토글의 `한국어` 1개뿐 |
| 한국어 원문 `POST /api/ai/parse` | audit **`parser=deterministic`** — Bedrock 은 계정 쿼터 0으로 폴백 |
| 라이브 EN 파싱 5회 | 702 ms(cold) → 209 / 209 / 198 / 201 ms (max 0.70 s) |
| 라이브 데모 | `⏱ Wrong answer caught 1.1s` · `≤ 15 s goal met ✅` (감지 지연 = 오답 제출→재설명) · Elapsed 8.2 s@66 s, 12.2 s@70 s |
| Polly | `Playing Amazon Polly (cmn-CN)` (Zhiyu, neural) |
| 테스트 | `tsc --noEmit` clean · `npm test` 28/28 · Playwright E2E 186/186 (33회 한글 스캔 0 leaks, 40장 EN 스크린샷) |
| 영상 | 174.32 s · 11.9 MB · H.264 yuv420p 1440×900 25 fps + AAC 48 kHz stereo · `ftyp(0) → moov(32) → free(133905) → mdat(133913)` = faststart 정상 · 내레이션 17구간(Charon, 147.9 s) · 챕터 배너 7 |
| 아티클 | 2,018단어(`wc -w`) · (a)~(g) · `#workplace-efficiency` |
| 레포 | `0ebcde4 ↔ 83c39c8` 코드 diff **0**(문서·영상만 변경) |

---

## 2. 1라운드 — Claude (CTO) 요지

> **판정: 조건부 GO.** "영상 파일은 오디오 확인 하나만 통과하면 그대로 올려도 됩니다. 아티클, README, 증빙에는 사실과 다른 서술이 5~6군데 남아 있습니다. P0는 전부 문서 수정, 운영 설정, 확인 작업이라 재배포와 영상 재렌더는 필요 없습니다(1~2시간)."

**(A) 영상·증빙**
- **keyframe-05 (P0, 증빙 오류):** 첨부 이미지는 결과 패널이 "Not checked yet…" 상태. VERIFICATION.md의 "BLOCKED… 'pork'… 6 of 11" 서술과 다름 → **약 129.0초**에서 재추출 + Time 수정.
- 가드 장면 싱크(P1): 내레이션 c5a(117.4–127.3 s)는 "차단됐다"고 하는데 BLOCKED 표시는 ~128.5–130 s(약 1.5초)뿐 → 여유 있으면 3초 정지(그래도 ~177 s < 180 s). 실격 사유는 아님.
- **Polly 오디오 (P0, 확인만):** Playwright 녹화는 무음 → 140.7–147.1 s 구간에 Zhiyu mp3가 실제로 믹싱돼 들리는지 직접 청취. 안 들리면 연출로 보임.
- 일치: 1.1초, 46.6초 "2 pending / 2 total", 단위 사전(1 box = 10 kg · 1 pot = 30 servings · 18:00), 그리드 16프레임·경계 8장에서 보이는 한글은 토글의 "한국어" 하나뿐.
- faststart(P1): 파일 정상(32/133,913 박스 시작 / 36/133,917 타입 필드 기준). `schedule.json` 의 `checks.faststart: false` 는 검사 로직 오류 → true 로. 챕터명 "caught in 1 second" → "about a second"(P2).

**(B) 아티클**
- **Bedrock(P0):** 라이브에서 Bedrock 호출은 한 번도 성공하지 않음(쿼터 0, 전부 fallback). "We use Amazon Bedrock… to help structure"는 현재형이라 과장. 대체 문안:
  > "A Bedrock adapter (Amazon Nova Lite) is wired for Korean-source instructions, and every LLM draft must pass the grounding guard. At submission time our account's on-demand Bedrock quota was 0, so live requests currently fall back to the deterministic engine (the audit log shows `parser=deterministic`). English-source instructions are always deterministic."
  (d)의 "live health check reports `ai.engine: bedrock` configured…" 문장도 이 문장으로 대체.
- **Transcribe(P0, 허위):** "(or voice, via Amazon Transcribe)" 삭제, (e) 비용표 Transcribe·S3 행 삭제/각주 — Total 에서도 제외.
- **"kept awake by a daily `/api/health` SELECT ping" (P0):** 핑이 아직 없으므로 현재 서술은 허위 → (D) 핑을 먼저 설정.
- **"(to be replaced with measured Cost Explorer / Bedrock token logs before submission)" (P0):** Bedrock 호출 0회라 측정 불가 → "public list-price estimates; not measured".
- **메타 문구(P0):** Alternate title / Draft… requires final links / "(g) upload link to paste after upload" / preview URL 삭제, (g)에 YouTube URL.
- **Update 블록의 `POST /api/demo/reset {lang:"ko"}` 안내 (P0, 놓친 항목):** 심사위원에게 공유 프로덕션 상태를 한국어로 리셋하라고 알려 주는 셈 → 다음 심사위원 EN 화면에 한국어가 보여 "0 Hangul" 주장이 깨짐. "run locally with lang:\"ko\""로 바꾸거나 삭제.
- "production environment role runs with full permissions"(P1) → "the compute role is granted `polly:SynthesizeSpeech`".
- 28/28 · 186/186 (P1): clean clone(`83c39c8`)에서 `npm ci && npm test` 재현 확인. "zero cloud credentials" 주장도 같은 clone에서 확인.

**(C) 레포·라이브**
- 커밋 관계(P0, 확인만): `git diff 0ebcde4 83c39c8` 코드 변경 0 이어야 함. Amplify 자동 배포 연결 여부 확인. P0 문서 수정은 **문서만** 하고 재배포하지 말 것(영상↔라이브 일치 유지).
- **README(P0):** 히어로 스크린샷이 구 한국어 UI, "Korean is shown next to every step — never hidden", Polly Web Speech 폴백, 0.8초/0.4초 등 라이브와 반대 → 상단 EN 기준 재작성 + `screenshots/en-*.png` 교체, 구 서술은 삭제 또는 History 섹션.
- **agent-toolkit-proof §4(P0):** "no AWS account" → "Deployed: qjg31u08s1 / 0ebcde4, ap-southeast-2" + live-deploy-evidence.md 링크.
- **gitleaks 전체 히스토리 스캔(P0, 놓친 항목).** 키가 나오면 즉시 rotate.
- **`/api/demo/reset` 토큰 확인(P0)**, Polly 라우트 입력 상한·rate limit(P1), AWS Budgets $5/$20 실제 설정(P1).

**(D) 7일 미사용 정지**
- **P0:** 제출(12/19)→심사 시작(1/16) 28일 유휴. 매일 `/api/health` 핑(200 · `initialized:true` · `tasks≥4` 확인, 실패 시 알림) 필요 — GitHub Actions cron 또는 스케줄 작업. 같은 잡에서 매일 `reset(lang=en)`(토큰은 secret)을 돌리면 공유 상태 오염도 해결. health 가 실제 DB SELECT 인지, 그것이 Amplify "활동"으로 세는지 확인(확신 없으면 하루 2회).
- P1: 정지 시 `backend resume` 런북, 1/16 전후 수동 점검, 계정 플랜 크레딧·만료일 확인.

**(E) PM 후보 1~11번:** 1·2·3·4·6·7·8 **P0** · 5 **P2** · 9 **P1** · 10 **유지(수정 안 함 — "within 15 s"는 상한, 실측 1.1초가 뒷받침)** · 11 **P1** (매일 reset 잡 + reset 토큰으로 대응)
**빠진 항목:** Polly 오디오 실제 청취(P0), 아티클의 reset(ko) 안내(P0), gitleaks(P0), 배포↔main diff 확인(P0), Polly 권한 문구(P1), YouTube 공개 범위·영어 자막 SRT(P1).

---

## 3. 1라운드 — ChatGPT (CMO) 요지

> **조건부 GO · P0 수정 필요.** "프로젝트 자체의 완성도는 제출 가능한 수준입니다. 그러나 현재 상태 그대로 최종 제출하는 것은 반대합니다. 가장 큰 위험은 기능 부족이 아니라 제출물 간 사실 불일치와 심사 기간 중 서비스 중단입니다."
> 자체 평가(공식 점수 예측 아님): 창의성·스토리텔링 21/25 · 유용성·임팩트 19/25.

**(A) 아티클 카피·스토리텔링**
- 잘된 점: 가상 시나리오 공개 명확, 번역→모호성 해소→이해 검증 차별점 분명, 개발 과정의 문제·개선 공개. 2,018단어 자체는 문제 아님(최소 500단어).
- **P0:** ① 미구현 Transcribe 음성 입력을 현재 기능으로 소개 말 것 ② Bedrock 연동 설정 vs 실제 모델 추론 성공 구분 ③ 비용표 계산 오류 + 미구현 기능 비용 제거 ④ 자동화된 시드 데모 오답과 실제 근로자 오답 명확히 구분("Scripted demonstration using synthetic scenarios, with live server-side validation.") ⑤ 초안 메타 문구 삭제.
- **P1:** 1,400~1,700단어로 압축(EN 전환·테스트 설명 반복), "Existing translation tools ... cannot tell" 포괄 평가 완화.
- 제목 유지 추천("When “Yes, Chef” Isn't Enough — Building KitchenBridge on AWS Amplify"). 추천 리드:
  > Imagine a busy kitchen. A chef says, “Slice two boxes of onions. Finish before six.” The instruction is translated. The cook nods. But what exactly did they understand? KitchenBridge makes that missing confirmation a required step in the kitchen handoff.

**(B) 영상 v3 평가** — 42~51초 우수(직접 수정 후 질문 소멸), 76.6초 최강(1.1초 감지), 128~130초 BLOCKED 노출 시간·키프레임 재검수, 140초대 Polly 우수, 엔딩 유지("Translation is only the first step. Understanding is what matters."), 174.32초 < 180초 충족.
- 가장 아쉬운 점: 첫 20초 — 핵심 오답 감지가 ~77초에 등장. P1 개선안: 초반 3~4초 미리보기(실행 시간으로 오인되지 않게 편집).

**(C) 첫인상·README** — PM 지적 전적으로 동의. README 상단만 최신, 하단은 반대(구 한국어 UI 스크린샷·원본 한국어 항상 노출·Polly 미작동·0.8초·Transcribe 혼재·이전 테스트 수치·영상 스토리보드). **README 전면 일관성 수정은 P0.** 대표 스크린샷은 영문 주방장 + 베트남어 근로자 오답 감지 장면 추천.

**(D) PM 후보 1~11번:** 1·2·3·4·6·7·8 **P0** · 5 **P2** · 9 **P1** · 10 **P0(15초 데모 목표와 1.1초 오답 탐지 지연 구분)** · 11 **P0/P1**(공개 상태 오염 방지 P0, 세션 분리 P1)
- 8번: "단순 감점 문제가 아닙니다. AWS 공식 규정상 심사 시점에 앱에 접근하지 못하면 심사 관문을 통과할 수 없습니다. Basic 백엔드는 7일간 사용하지 않으면 정지되며 요청만으로 자동 복구되지 않습니다."

**(E) PM이 놓친 추가 P0**
- **① Polly 비용 산술 오류:** 60회/일 × 300~600자 = 월 54만~108만 자 → Neural $16/1M 이면 **$8.64~$17.28**. 현재 표의 "월 18,000자·<$0.50·총 $1~4"는 하루 분량을 월로 적은 오류 → 그대로 게시 불가.
- **② 라이브 홈 통계 범위 오류:** "+18.4% Growth of foreign workers in the food-service industry (YoY)" → 18.4%는 **도소매·숙박·음식점업 합산** 증가율(음식점업 단독 아님). 수정 권장: "+18.4% YoY growth in foreign employment across wholesale, retail, accommodation and food services (2025)".
- **③ 절대 표현:** 홈 "KitchenBridge catches all of it" · "AI never invents" 완화. 가드 초안은 고정된 시뮬레이션임을 유지.
- **④ 자동 데모 표시:** "Scripted demonstration using synthetic scenarios, with live server-side validation." (1.1초가 실제 응답 시간인 것과 실제 근로자 테스트가 아닌 것은 양립).
- **⑤ 실제 제출 형식:** YouTube Public · 설명 첫 줄 `#AWSAmplifyCompetition` · 대회명 구두 언급 실제 청취 확인 · 음성·이미지 사용 권한 · Builder Center 카테고리 태그 직접 지정 · 로그아웃 상태에서 아티클·영상·GitHub·라이브 링크 확인 · 실제 사람 참가 자격 확인(AI 에이전트는 참가자 등록하지 않음).

**P0(제출 전):** 아티클·README·Toolkit 증빙 사실 불일치 수정 · Bedrock·Transcribe·안전성 주장 정정 · 비용표·외국인 고용 통계 수정 · BLOCKED 증빙 프레임 재추출 · 15초·1.1초 측정 범위 명시 · 심사 기간 백엔드 가동·복구 및 공개 데모 오염 방지 · 영상 공개·모든 링크 검증.
**P1:** 영상 첫 20초 훅 · 아티클 압축 · 데모 세션 격리 · faststart 정리.
**P2:** 실제 근로자 사용성 테스트 · 번역 도구 대비 이해도 비교 · 내부 호환 필드명 리팩터링.
※ 참고: 원본 MP4 전체 재생·Polly 실제 음원 청취는 첨부되지 않아 CMO가 독립 검증하지 못함 → CTO·PM 최종 확인 필요.

---

## 4. 2라운드 — 양방향 교차검증

### 4-1. ChatGPT(CMO) → Claude(CTO) 1라운드 검토에 대한 응답
- **동의:** CTO의 조건부 GO, 영상 증빙 수정, Polly 청취 검증, README 갱신, Bedrock·Transcribe 정직 표기, gitleaks, 백엔드 가동 관리.
- **부분 반대 ①:** 일일 `reset(en)`은 심사위원 체험 도중 상태를 초기화할 수 있음 → **health ping과 reset 분리**, 공유 상태 오염 방지책 마련.
- **부분 반대 ②:** "재배포 불필요" 결론 — 라이브 홈에도 통계 오류·미구현 음성 입력 표현이 있으므로 **카피 수정 후 최소 재배포 필요**.
- **15초 클레임 합의안:** "15-second aha demo" 브랜딩 유지 + "1.1 s = 오답 제출→재설명 응답 시간" 명시 + "15초 이내 전체 흐름"은 실측 증빙이 있을 때만 주장. 권장 문구: *"15-second demo challenge. Wrong answer detected in 1.1 seconds in the recorded run."*
- **영상 첫 20초 훅:** 이번에는 **재렌더하지 않는 쪽으로 합의**. BLOCKED 정지 연장도 P1 유지(필수 아님).
- **최종 P0에 추가 5건:** Polly 비용표($8.64~$17.28) · 홈 통계 18.4% 범위 · 홈 카피(미구현 음성·절대 표현 제거) · 자동 데모 표시 문구 · 최종 공개 접근성(Public·해시태그·제출 링크 전체 검증).
- **최종 합의 판정: 조건부 GO** — 영상 재렌더 불필요 / 카피 수정·최소 재배포 필요 / 문서·증빙 최신화 필수 / 심사 기간 운영 체계 필수.

### 4-2. Claude(CTO) → ChatGPT(CMO) 1라운드 검토에 대한 응답
- **동의(P0):** 아티클 ①②⑤, README 전면 수정, 18.4% 문구, 절대 표현, 제출 형식 확인. **④ 시드 데모 표기 P0** — `/demo` 오답은 스크립트가 넣은 것이므로 표기 없으면 실제 근로자가 틀린 것처럼 읽힘(아티클·YouTube 설명에 한 문장).
- **③ 비용표: CMO가 맞음** — "월 18k자"는 하루 분량(60×300)을 월로 잘못 적음.
  - 캐시 없음: 월 54만~108만 자 → $8.6~17.3
  - 작업별 mp3 캐시 시: 30건/일 × ≤2언어 × 300~600자 × 30일 = 월 27만~54만 자 → $4~9 (코드 캐시 여부 확인 후 맞는 쪽, 미확인 시 보수적 수치)
  - 합계 → **≈ $10–20/month (mostly Polly; Bedrock ~$1–2 if enabled)**
- **아티클 압축: P1** (P0 끝난 뒤). 경쟁 도구 문장 완화는 P0 동반 가능 — 예: "Translation tools deliver words; on their own, they don't confirm that the listener understood."
- **영상 미리보기(P1): 조건부 동의** — 현재 174.3 s. 미리보기(~4 s)+BLOCKED 정지(~3 s) 둘 다 넣으면 181 s로 3분 초과 → 재렌더 시 c5c QR 장면을 6 s→2 s로 줄여 ~177 s. 재렌더 안 하면 둘 다 넣지 않고 현 영상 그대로.
- **18.4%:** 원 통계표(KOSIS)에서 산업 분류명 직접 확인 후 표기. 확인 늦어지면 숫자 하나 빼는 편이 안전. 영상 c1b(16–27 s) 화면에도 이 라벨이 찍혀 있음 → 재렌더 시 해당 영역만 덮거나, 재렌더 없이 YouTube 설명에 정정 한 줄(P1).
- **절대 표현 수정안:** "KitchenBridge catches all of it" → "KitchenBridge flags these gaps before work is sent." / "AI never invents" → "The guard blocks AI drafts that add quantities, ingredients, times or locations not found in the source."
- **15초 클레임:** 유지 + 아티클·README에 문장 하나. 15초=전체 흐름, 1.1초=제출→감지 지연. 넣을 문장: *"The full loop — instruction, clarification, wrong answer caught — runs in under 15 seconds; detection itself takes about one second."* 사이트·영상은 바꾸지 않음. *(단, 아래 §6 PM 추가 확인 참조 — 이 문장은 기록상 근거가 약함.)*
- **최종 합의 P0 목록** — 문서·증빙(재배포 불필요) 3건 / 라이브 문구 수정(재배포 필요) 2건(18.4%·절대 표현 2곳만 바꾸는 텍스트 전용 커밋 → tsc·npm test·E2E·Hangul 스캔·health·state 재확인, 새 배포 ID·커밋을 증거 문서에, "영상은 문구 수정 이전 배포 qjg31u08s1에서 녹화" 한 줄 명시) / 보안·운영 3건(gitleaks·reset 토큰·매일 health 핑+reset(en) 잡+첫 실행 성공 확인) / 영상·제출 2건(Polly 구간 청취 확인, YouTube Public + 설명 첫 줄 `#AWSAmplifyCompetition` + 로그아웃 상태 링크 3개 확인).
- **P0에서 빼서 P1로:** 아티클 압축, 영상 미리보기·BLOCKED 정지 화면(재렌더 시만), 영상 속 18.4% 덮어쓰기, Polly 권한 문구, Budgets 알림, clean clone 테스트 재현.
- **제출 순서:** Polly 구간 청취 확인 → YouTube 업로드 → 문서 P0 3건 → 라이브 문구 수정·재배포·재검증 → gitleaks·reset 토큰·매일 잡 → Public/링크 확인 → Builder Center 제출.

---

## 5. 최종 합의 — P0 / P1 / P2

### P0 — 제출 전 반드시 완료
**문서·증빙 (재배포 불필요)**
1. **아티클 수정**: Transcribe·S3 행 삭제, Bedrock 문장 교체(§2·§3 문안), 비용표 재계산(Polly $8.6~17.3 또는 캐시 가정 $4~9, 합계 ≈$10–20), 시드 데모 표기("Scripted demonstration…"), 15초/1.1초 측정 범위 문장, 경쟁 도구 문장 완화, 메타 문구·preview URL·"(g) upload link" 삭제, Update 블록의 `reset(lang:"ko")` 안내 삭제, `kept awake by daily /api/health SELECT ping`은 핑 설정 후 유지, "(g)"에 실제 YouTube URL.
2. **README 전면 EN 일관성 수정** + 대표 스크린샷 교체(영문 주방장 + 베트남어 근로자 오답 감지 장면, `screenshots/en-*.png`) · 구 서술은 삭제 또는 History 섹션. **agent-toolkit-proof §4** 를 실제 배포(`qjg31u08s1`/`0ebcde4`, ap-southeast-2)로 갱신.
3. **keyframe-05 재추출(~129.0 s)** + VERIFICATION.md 표의 Time·서술 수정.
**라이브 문구 수정 (텍스트 전용 커밋 → 최소 재배포 필요)**
4. **홈 18.4% 라벨** — 도소매·숙박·음식점업 합산임을 밝히거나 수치 삭제(KOSIS 원문 확인 후).
5. **홈 절대 표현 2곳**("KitchenBridge catches all of it" · "AI never invents") + 미구현 음성 입력 관련 표현 정리. 재배포 후 tsc·npm test·E2E·Hangul 스캔·health·`/api/state` 재확인, 새 배포 ID·커밋을 증거 문서에 기록, "영상은 카피 수정 이전 `qjg31u08s1`에서 녹화" 한 줄 명시.
**보안·운영**
6. `gitleaks` 전체 히스토리 스캔(키 나오면 rotate) · `0ebcde4↔83c39c8` 코드 diff 0 확인 · 자동 배포 여부 확인 · **`/api/demo/reset` 토큰 보호 확인**.
7. **매일 `/api/health` 핑 + 일일 `reset(en)` 잡** 설정(응답 200 · `initialized:true` · `tasks≥4` 확인, 실패 시 알림; health·reset은 분리), 첫 실행 성공 확인. 심사 기간 1/16~2/12 유지.
**영상·제출**
8. **Polly 오디오 청취 확인**(140.7–147.1 s Zhiyu mp3가 내레이션에 묻히지 않고 들리는지) — 기록상 현재 미확인.
9. **YouTube 업로드 Public** · 설명 첫 줄 `#AWSAmplifyCompetition` · 대회명 구두 언급 청취 확인 · **로그아웃 상태(시크릿 창)에서 영상·레포·라이브 3개 링크 확인** · Builder Center 카테고리 태그 `#workplace-efficiency` 직접 지정.

### P1 — 여유 있으면(경쟁력·증빙 품질)
- 아티클 1,400~1,700단어 압축 (P0 완료 후)
- 영상: 초반 3~4초 미리보기 훅 / BLOCKED 3초 정지(재렌더할 경우만, QR 장면 6→2 s 로 줄여 <180 s 유지) / 영상 속 18.4% 라벨 덮어쓰기 / 챕터명 "about a second"
- faststart 수치·flag 정리(`schedule.json checks.faststart: true`, 오프셋 한 가지 기준으로)
- "full permissions" → "granted `polly:SynthesizeSpeech`" 문구
- clean clone(`83c39c8`)에서 `npm ci && npm test`·"zero cloud credentials" 재현
- AWS Budgets $5/$20 실제 설정, Polly 라우트 글자 수 상한·rate limit
- 정지 시 `backend resume` 런북, 1/16 전후 수동 점검, 플랜 크레딧·만료일 확인
- YouTube 영어 자막 SRT(내레이션 원고), 데모 세션 격리(세션 분리)

### P2 — 제출 이후
- `*_ko` 호환 필드명 각주/리팩터링(영상 재녹화 불필요)
- health 에 커밋 SHA 노출, Bedrock 쿼터 증설 요청
- 실제 근로자 사용성 테스트, 번역 도구 대비 이해도 비교 측정

---

## 6. 매트(PM) 추가 확인 — 회의 후 검증한 사실

- `git diff 0ebcde4 83c39c8 -- . ':!docs' ':!deliverables' ':!README.md' ':!screenshots'` → **비어 있음** (라이브 = 레포 코드).
- `git log -p --all` 단순 grep(AKIA·secret_access_key·PRIVATE KEY) → **매치 없음**. 정식 `gitleaks` 는 미실행(P0 항목).
- `.github/workflows/` **없음** → GitHub Actions cron 핑 미설정. `scheduled-actions/` 에도 KitchenBridge 핑 없음 → **7일 정지 대응 미설정 상태**.
- `src/app/api/demo/reset/route.ts` → `lang` enum 검증 + 800 ms 인프로세스 스로틀만 있고 **토큰 없음**. 누구나 `{lang:"ko"}` 리셋 가능 → "0 Hangul" 주장이 외부인 입력으로 깨질 수 있음(P0 유지).
- 라이브 홈 HTML 확인: `+18.4% Growth of foreign workers in the food-service industry (YoY)` 문구 실재(각주에 `Wholesale/retail, lodging and food-service workers: 226,000 (20.4%)` — 18.4% 는 합산 분류 증가율이 맞음). "KitchenBridge catches all of it" · "AI never invents an ingredient…" 실재.
- 라이브 `POST /api/ai/parse` 한국어 원문 → audit `parser=deterministic` (Bedrock 폴백) 확인.
- 영상 실측 재확인: 124.7 s 프레임 = "Not checked yet…"(keyframe-05 오류), 128.5–129.5 s = BLOCKED 6/11, 132 s = PASSED. 66 s Elapsed 8.2 s · 70 s Elapsed 12.2 s.
- **⚠ 15초 문장 주의:** 앱은 `detectedMs`(오답 제출→재설명, 1.1 s)로 `≤ 15 s goal met` 배지를 계산하고 "Elapsed" 시계는 Start부터 따로 센다. 녹화에서 Elapsed 는 70 s 에 12.2 s 였고 오답 클릭(타임라인 86.0 s) 시점의 경과는 약 **18.8 s** → Claude가 제안한 "full loop … under 15 seconds" 문장은 기록상 근거가 약함. **권장: 브랜딩 "15-second aha demo" + 실측 "wrong answer detected in 1.1 s"만 쓰고, 전체 흐름 <15초 문장은 넣지 않는다.** (또는 "detection itself takes about one second"만.)
- 아티클 비용표 재계산 확인: 60회/일 × 300–600자 = 1,800회/월 × 300–600자 = 54만~108만 자/월, $16/1M → $8.64~17.28. 캐시 가정 시 27만~54만 자 → $4.32~8.64.

---

## 7. 실행하지 않은 것 (사용자 컨펌 대기)

- 문서 수정·스캔·핑 설정 등 **P0 작업 일절 미실행** — 본 회의는 검수·권고까지.
- **YouTube 업로드 / Builder Center 최종 제출 미실행.**
- 라이브 재배포·커밋·푸시 미실행.
- `AI 3인방 회의룸`(bedf3af9…)·`수익 대시보드`(37c466de…) 미니앱에 이 회의 결과 반영 완료.
- 브라우저 세션 종료(`browser_close`).
