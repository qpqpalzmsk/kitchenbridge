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

---

## 8. P0 수정본 3인 최종 사인오프 회의 (2026-12-19 03:20–03:45 KST)

- **참석:** 매트(PM·의장·기록) · ChatGPT(CMO, <https://chatgpt.com/c/6b256488-4958-83ec-b272-4c21d6359f6c>) · Claude(CTO, <https://claude.ai/chat/fbae87de-5df6-3adb-ba1a-1574f8821586>)
- **방식:** 1라운드 독립 확인(첨부: `final-signoff-brief.md`, `article-draft.md`(2,195단어), `README.md`(778줄), `live-deploy-evidence.md`, `VERIFICATION.md`, `keyframe-05-guard-blocked.png`(129.0 s 새 프레임)) → 2라운드 서로의 1라운드 요지 교차검증 → PM 최종 정리
- **브리프:** [`docs/final-signoff-brief.md`](final-signoff-brief.md)
- **검수 대상 스냅샷:** 2026-12-19 03:30 KST — 라이브 <https://kitchenbridge.amplify.app> 프로덕션 **`0gdtus5beo`**(git `7198922`), GitHub 공개 `main` **`d7b7cd0`**, 영상 v3 174.32초(재렌더 없음, 녹화 시점 `qjg31u08s1`), 아티클 2,195단어, 워크스페이스 예약 작업 `scheduled-actions/🫀-kitchenbridge-헬스-핑` 등록 완료(`next_run_at 2026-12-19T00:02:00Z` = 09:02 KST)
- **질문:** "이전 회의의 P0 전건이 실제로 해소되어 이제 **무조건 GO**(YouTube 업로드 + Builder Center 최종 제출)해도 되는가?"

### 8.0 최종 판정 — **조건부 GO → P0 완료 후 GO** · 양측 만장일치

> **무조건 GO는 아니다.** 이전 회의 P0 9건 중 **7건은 해소 확인**(라이브 카피·재배포 `0gdtus5beo`, `/api/demo/reset` 보호 실측, keyframe-05 129.0 s 실제 BLOCKED 프레임, gitleaks 0, tsc·28/28·E2E 190/190, Transcribe/절대 표현 제거, Bedrock 정직 표기, faststart flag). 그러나 P0 수정본에서 **문서 사실 불일치 5건**(Polly 글자 수 10배 오류, 존재하지 않는 GitHub Actions 워크플로 서술, README 구버전 잔여 문장, `live-deploy-evidence.md` 자체 모순, 사소한 권한·fallback 문구)이 새로 발견되거나 남아 있고, **사람이 직접 들어야 하는 청취 2건**(영상 대회명·라이브 Polly 실제 재생)과 **예약 작업 첫 실행 확인(09:02 KST)**·**YouTube 공개 제출 게이트**가 아직 실행 전이다.
>
> - **재배포·영상 재렌더: 불필요**(양측 합의). 남은 P0는 **전부 문서 수정(docs 커밋, 약 30~45분)**과 확인 작업.
> - **신규 기능 개발: 중단**(CMO). **아티클 압축(2,195단어): 현 상태 승인**, 제출 전 대규모 편집은 새 오류 위험이 있어 하지 않음(CTO).
> - **양측 확답:** "P0(문서 5건 + 청취 2건 + 첫 예약 실행 확인 + 공개 제출 게이트)을 마치면 무조건 GO로 바꿔도 된다. 추가 검수 라운드 없이 대표님 승인 후 최종 제출에 동의한다."

### 8.1 1라운드 — ChatGPT (CMO) 요지

> **조건부 GO · 최종 정정 필요.** "이전 검수에서 지적한 핵심 문제는 대부분 해소됐습니다. 다만 수정된 문서에서 새로운 수치 오류와 운영 증빙 불일치를 발견했습니다. 아직 무조건 GO에는 동의하지 않습니다." (새 129.0 s keyframe의 `BLOCKED`·`6 of 11 blocked` 확인, 승인.)

- **P0 ① Polly 비용표 10배 단위 오류** — 아티클 (e)·README 543행: 캐싱 없이 월 **54k–108k → 540k–1,080k 자**, 캐싱 가정 **27k–54k → 270k–540k 자**. 금액($8.64–17.28 / $4.32–8.64)은 정상. 캐싱은 "중국어 음성을 작업당 한 번만 합성한다는 가정"으로 명시하고, 실제 캐싱 미구현이면 향후 절감 가능성으로 구분.
- **P0 ② 존재하지 않는 GitHub Actions 워크플로 서술** — 아티클·README·`live-deploy-evidence.md`를 실제 운영 방식으로 통일: "Backend health monitoring is scheduled twice daily through an external workspace scheduler. The first scheduled execution is pending verification." 예약 등록 완료 ≠ 정상 실행 완료 → 09:02 KST 첫 실행 결과·장애 알림 동작 확인 후 최종 사인오프 권장.
- **P0 ③ README 증빙 문구 잔여 오류** — `All performance numbers are local test measurements`(49행) → 라이브·로컬 측정 모두 포함 / `The local E2E report … keeps the timer text from that run`(28행) → 라이브 1.1 s 증빙은 `VERIFICATION.md`로 연결(로컬 E2E와 혼용 금지) / `Bedrock assists the Korean-source path` → `is configured for …; currently falls back to deterministic rules` / `live Bedrock calls were 0`(535행) → 호출 시도는 있었으므로 `successful live Bedrock inferences: 0` / `zero Hangul`(16행) → EN 기본 시드·검증된 테스트 흐름에서의 결과로 한정.
- **P0 ④ 영상 옛 카피·Polly 음원** — 재촬영 불요. YouTube 설명에 고지 필수: `#AWSAmplifyCompetition` / 스크립트 데모 + 촬영 후 카피 정정 / "Correction at 0:16–0:27: the 18.4% statistic covers wholesale, retail, accommodation and food services combined." / "1.1 s is wrong-answer detection latency, not the duration of the entire demo. The video contains English narration; the live Polly-generated Mandarin audio is not included." **파형 검증 ≠ 청취 검증** → 대회명 구두 언급 직접 듣기 + 최신 라이브에서 Polly 실제 중국어 재생 확인.
- **P0 ⑤ 최종 공개 제출 게이트** — YouTube Public · 아티클 (g)에 실제 YouTube URL · 로그아웃 상태에서 영상·라이브·GitHub 접근 확인 · Builder Center 카테고리 `#workplace-efficiency` 적용 확인 · 공개 데모 유료 API 사용량 제한·운영 모니터링.
- **P1(지금 손보면 좋은 것):** 아티클 2,195 → 1,600–1,800단어 압축(필수 아님) · (b) 제목 `The moment we stopped trusting the LLM blindly` → `The aha moment: treat every AI draft as untrusted input` · README 최상단 한국어 태그라인을 영문 아래로 · Budgets 알림·Polly 사용량 제한 · VERIFICATION faststart 오프셋 통일 · 데모 세션 분리(장기).

### 8.2 1라운드 — Claude (CTO) 요지

> **조건부 GO. 남은 P0는 전부 문서 수정이고 재배포는 필요 없습니다(30~45분).** "이전 P0 9건 중 실제로 해소된 것은 7건입니다. 다만 keepalive 서술, Polly 비용의 글자 수, README와 증빙 문서의 낡은 문장 때문에 새로 생기거나 남은 사실 불일치가 있습니다. 심사위원이 레포를 열면 바로 보이는 것들입니다. 그리고 영상은 YouTube에 올리고 나면 파일을 교체할 수 없으므로 Zhiyu 음성 문제는 업로드 전에 결정해야 합니다."
- **해소 확인:** keyframe-05(BLOCKED·'pork'·6 of 11·초록 하이라이트), reset 보호 403 `lang_locked`·403 `cross_origin` 실측, gitleaks, 라이브 카피, Bedrock 정직 표기, Transcribe 삭제, faststart flag.
- **P0 ① keepalive 서술 불일치** — 실제 핑은 워크스페이스 예약 작업, 레포에 `.github/workflows/keepalive.yml` 없음(`.github/` 404). “repository ships a workflow” 서술 위치: 아티클 (e) 비용표 행·Guardrails 문단 **2곳**, README **241·471·541·601·724·752행 6곳**. 해결: (a) 사용자가 GitHub 웹 UI에서 워크플로 파일을 직접 추가(그러면 기존 문장이 사실이 됨, 권장) 또는 (b) 문장을 "an external scheduled health check (09:00/21:00 KST); a GitHub Actions version is provided in `docs/keepalive.yml.example`"로 바꾸고 파일을 docs로 이동.
- **P0 ② Polly 글자 수 10배 오류** — 60회/일 × 300~600자 × 30일 = **54만~108만 자**(표에는 54k–108k). 캐시 식의 `≤2 languages`는 CTO 본인 식 오류(Polly는 중국어만) — 올바른 식 30건 × 300~600자 × 30일 = **27만~54만 자, $4.32–8.64**. 금액은 맞고 글자 수·식만 틀림. 아티클 (e)·README 543행 수정.
- **P0 ③ README에 EN 모드 이전 문장 잔존** — 26행(`The Korean chef instructions… stay as written` — EN 시드는 영어 지시문), 39행(`compared… with the Korean source` — 가드 데모는 영어 원문), 113행(`manager sees the Korean translation` — EN 원문이면 영어) · **preview URL 27·414·736행**은 삭제 또는 "not maintained" 표시(preview는 보호 장치 이전 옛 코드일 수 있음).
- **P0 ④ `live-deploy-evidence.md` 자체 모순** — 3행 머리말 최신 배포 `qjg31u08s1`(실제 `0gdtus5beo`) · 15행 표 `Final deployment xggm3h7wsv` · 77–81행 "Known live limitations"에 "Polly is denied… UI falls back to Web Speech"가 해결 표시 없이 남음(114행 이후는 Polly live — 모순) → `(resolved 2026-12-18 23:55 — see below)` 표시·머리말 갱신.
- **P0 ⑤ 배포 소스 "local working tree"(확인만)** — `git diff 7198922 d7b7cd0` 코드 0, `git status` untracked는 `.github/`뿐임을 확인 → 충분한 증거.
- **운영 P0 ⑥ 예약 작업 알림 조건** — exit 2(관측 실패)에 알림이 가는지 불분명, 백엔드 정지 시 타임아웃·연결 실패로 나타나 그 경우를 놓칠 수 있음 → 타임아웃·5xx·연결 실패도 런이 열려 알림 가도록. 09:02·21:02 첫 두 번 실행 기록 확인(제출을 막는 조건은 아님).
- **사람이 직접 듣기 P0:** 영상 c1a(1~15 s) 대회명, 최신 `0gdtus5beo` `/worker?lang=zh` Polly 실제 재생.
- **업로드 후:** 아티클 (g)에 YouTube URL, 시크릿 창에서 영상·레포·라이브 3개 링크 확인.
- **지금 바로 손볼 포인트(P1, 업로드 전 결정):** **Zhiyu 음성 믹싱(권장)** — 라이브 `/api/speech/polly`에서 같은 지시문 mp3를 받아 147.3–149.0 s 무음 구간에 Zhiyu 첫 ~1.7 s 삽입(또는 내레이션 끝 아래 −12 dB), `-c:v copy`로 오디오만 재생성(길이 174.32 s 유지, ~15분) · YouTube 설명에 "Recorded on deployment qjg31u08s1; home copy (statistic scope, wording) corrected afterwards on 0gdtus5beo." · 권한 문구에 "(via Amplify full role-permissions mode)" 덧붙임 · 아티클 "no Web Speech fallback" → "Web Speech only if a Polly call fails" · README 240행 "avoids the 7-idle-day pause" → "intended to keep… awake".
- **P2:** 아티클 압축, README 한국어 인용, Budgets, 서버리스 인스턴스별 rate limit 표기, smoke 테스트 목록 19개 vs 28개 불일치, 심사 후 CLI Admin 키 비활성화, 세션 분리.

### 8.3 2라운드 — 교차검증 합의

- **CMO → CTO:** "전 항목 동의합니다. 추가 재배포나 전면 재렌더는 필요하지 않습니다. 다만 예약 작업의 실패 알림 구조가 확인됐더라도, 첫 예약 실행 성공까지는 검증해야 합니다."
  - Zhiyu 음원 믹싱은 P1 유지 — 미포함 사실을 공개하면 현재 영상 제출에 동의. · Preview URL 삭제 권장(실격 사유 아님). · 아티클 2,195단어 현 상태 승인(추가 축약을 필수 조건으로 삼지 않음). · 추가 기능 개발 중단.
  - **CMO 최종 판정:** `P0 완료 후 GO — CMO 승인`. "조건부인 이유는 제품 완성도 문제가 아니라 문서의 사실 일치, 첫 예약 실행 및 공개 제출 요건 확인이 남아 있기 때문입니다. 위 8개 항목의 완료 증빙이 확인되면 추가 검수 라운드 없이 대표님 승인 후 최종 제출에 동의합니다."
- **CTO → CMO:** "모두 동의하고, P0를 마치면 GO입니다."
  - 캐시는 "작업당 1회 합성 가정"으로 명시, 코드에 캐시가 실제 구현됐는지 미확인 → 표에는 **without cache(현재 구현)를 기준 금액**으로, 캐시는 possible saving으로 구분(중국어만 기준, ≤2 languages는 CTO 오류).
  - keepalive 문구는 "external scheduled health check, twice daily; first run pending verification"으로 통일. 사용자 GitHub 웹 추가는 이중화 선택 사항(P1).
  - `live Bedrock calls were 0` → `successful live inferences: 0` 정정 동의(호출 시도는 있었고 쓰로틀에 막힘). README 26·39·113행·preview URL도 같은 커밋.
  - 파형 검증 ≠ 청취 검증 동의 — 사람이 직접 들어야 할 두 항목을 P0로 둠(영상 c1a 대회명, 최신 `0gdtus5beo` `/worker?lang=zh` Polly 실제 소리).
  - 매트 확인(exit 2 → 첫 실패에 repair turn 열려 알림 / `7198922↔d7b7cd0` 코드 diff 0) 수용.
  - **CTO 최종 판정:** "‘P0를 마치면 GO’ 판정에 동의합니다." 남은 조건은 P0 1~7 완료. 아티클 압축은 제출 전에 하지 말 것(방금 고친 수치가 다시 틀어질 위험). VERIFICATION.md 4행 faststart 오프셋(36/133,917)과 하단(32/133,913)을 이번 docs 커밋에서 한 줄로 통일(P2).
- **YouTube 설명 고지문 초안(CTO, CMO 문안 통합):**
  > #AWSAmplifyCompetition
  > Scripted demonstration with synthetic scenarios and live server-side validation. Recorded on deployment `qjg31u08s1`; home copy was corrected afterwards on `0gdtus5beo` (0:16–0:27 statistic now labelled wholesale/retail, accommodation & food services). "1.1 s" is wrong-answer detection latency. Audio is English narration only; the in-app Amazon Polly (Zhiyu) playback is not in the soundtrack.

### 8.4 최종 합의 P0 — 제출 전 완료 (전부 문서 수정·확인, **재배포 없음**)

| # | 항목 | 대상/위치 | 조치 |
|---|---|---|---|
| 1 | **Polly 글자 수·캐시 식 정정** | 아티클 (e), README 543행 | without cache(현재 구현) **540k–1,080k 자/월** (60회/일×300–600자×30일) = $8.64–17.28 · 캐시는 "작업당 1회 합성(중국어만)" 가정 **270k–540k 자/월** (30건/일×300–600자×30일) = $4.32–8.64, 실제 캐시 미구현이면 possible saving으로 표기 · `≤2 languages` 삭제 · 합계 ≈ $10–20 유지 |
| 2 | **keepalive 서술을 실제 운영 방식으로 통일** | 아티클 (e) 2곳, README 241·471·541·601·724·752행, `live-deploy-evidence.md` keep-alive 섹션 | "external scheduled health check, twice daily (09:00/21:00 KST); first scheduled execution pending verification" — 09:02 KST 첫 실행 성공 후 실제 결과로 갱신. (사용자가 GitHub 웹에서 워크플로 파일을 직접 추가하는 것은 선택·P1 이중화) |
| 3 | **README 잔여 문장 정정** | README 16·26·28·39·49·113·240·535행 + preview URL 27·414·736행 | zero Hangul → EN 기본 시드·검증 흐름 한정 · Korean chef instructions → 영어 지시문 · Korean source → English source(가드) · Korean translation → English · All performance numbers → live+local · local E2E timer 문장 → VERIFICATION.md 연결 · Bedrock assists → configured…falls back · live Bedrock calls were 0 → successful live inferences: 0 · avoids → intended to keep… awake · preview URL 삭제 또는 "not maintained" |
| 4 | **`live-deploy-evidence.md` 자체 모순 정리** | 3행 머리말, 15행 표, 77–81행 | 머리말 최신 배포 `0gdtus5beo`(git `7198922`) · 표의 `xggm3h7wsv`는 초기 배포임을 명시 · Polly denied 한계 항목에 `(resolved 2026-12-18 23:55 — see below)` 표시 |
| 5 | **사소한 문구 정정** | 아티클, VERIFICATION.md 4행 | "no Web Speech fallback" → "Web Speech only if a Polly call fails" · 권한 문구에 "(via Amplify full role-permissions mode)" 병기(권장) · faststart 오프셋 32/133,913 기준으로 통일(P2) |
| 6 | **사람이 직접 듣기(청취)** | 영상 c1a 1.3–15.4 s, 라이브 `0gdtus5beo` `/worker?lang=zh` | 대회명 구두 언급이 들리는지 직접 청취 · 최신 라이브에서 Polly(Zhiyu) 중국어 음성이 실제로 나는지 확인 (파형 상관 1.000은 대체하지 못함) |
| 7 | **예약 작업 첫 실행 확인** | `scheduled-actions/🫀-kitchenbridge-헬스-핑` | **2026-12-19 09:02 KST** 첫 실행(그리고 21:02)이 quiet로 정상 확인되는지 확인. exit 2(관측 실패)도 스케줄 체크 계약상 첫 실패에 repair turn이 열려 매트에게 알림(타임아웃·5xx 커버) — 매트 확인 |
| 8 | **공개 제출 게이트** | YouTube·아티클 (g)·Builder Center | YouTube **Public** 업로드 · 설명 첫 줄 `#AWSAmplifyCompetition` + §8.3 고지문 · 아티클 (g)에 실제 YouTube URL 추가 · 로그아웃(시크릿) 상태에서 영상·레포·라이브 3개 링크 확인 · Builder Center 카테고리 `#workplace-efficiency` 적용 확인 · 공개 데모 유료 API 사용량 제한·모니터링 |

### 8.5 업로드 전에 결정할 마지막 포인트 (P1 — "지금 바로 손보면 좋은 것")

1. **Zhiyu 음성 믹싱(CTO 권장, CMO는 고지하면 현 영상 제출 동의):** 내레이션은 "Amazon Polly reads the instruction aloud — the Zhiyu voice"라고 말하지만 중국어 음성은 한 번도 들리지 않음 → 연출처럼 들릴 수 있음. 라이브 `/api/speech/polly`에서 같은 지시문 mp3를 받아 147.3–149.0 s 무음 구간에 Zhiyu 첫 ~1.7 s 삽입(또는 내레이션 끝 아래 −12 dB). `-c:v copy`로 오디오만 remux → 길이 174.32 s 유지, faststart·길이 ffprobe 재확인, ~15분. 하지 않으면 현 영상 그대로 업로드 + VERIFICATION의 정직 표기·YouTube 고지 유지. **업로드 뒤에는 교체 불가라 지금 결정 필요.**
2. **YouTube 설명 고지문**(§8.3 초안) — 옛 18.4% 라벨(0:16–0:27)·옛 /demo 헤드라인·1.1 s 감지 지연·영문 내레이션만 포함 사실.
3. **아티클 압축(2,195 → 1,600–1,800단어):** CMO P1 제안이나 CTO는 제출 전 대규모 편집 반대, CMO도 2라운드에서 현 상태 승인 → **하지 않음.**
4. **기타 P1:** (b) 제목 `The moment we stopped trusting the LLM blindly` → `The aha moment: treat every AI draft as untrusted input` · README 한국어 태그라인을 영문 아래로 · AWS Budgets $5/$20·Polly 사용량 제한 · faststart 오프셋 통일 · 세션 분리(장기).
5. **P2:** smoke 테스트 목록 19개 vs 28개 불일치, 서버리스 인스턴스별 rate limit 표기, 심사 후 CLI Admin 키 비활성화.

### 8.6 실행 순서 (양측 합의)

1. (결정) Zhiyu 음성 믹싱 여부 → 하면 오디오 remux·재검증
2. YouTube **Public** 업로드(설명 첫 줄 `#AWSAmplifyCompetition` + 고지문)
3. P0 1~5를 **하나의 docs 커밋**으로 반영 + 아티클 (g)에 YouTube URL 추가 (**재배포 없음**)
4. 시크릿 창에서 영상·레포·라이브 링크 3개 확인
5. Builder Center 최종 제출(카테고리 `#workplace-efficiency`)
6. **09:02·21:02 KST** 예약 핑 실행 기록 확인(제출을 막는 조건은 아님)

### 8.7 매트(PM) 사전·사후 재확인 사실

- Polly 글자 수 10배 오류 실재(아티클 (e)·README 543행 `54k–108k`·`27k–54k`·`≤2 languages`), 금액은 정상.
- keepalive 서술 불일치 실재 — `.github/`는 GitHub 원격에서 404, `keepalive.yml`은 로컬 untracked. README 6곳·아티클 2곳 서술 확인.
- README 지적 행(16·26·27·28·39·49·113·240·414·535·543·736행) 및 `live-deploy-evidence.md` 3·15·77–81행 실재 확인.
- `git diff --stat 7198922 d7b7cd0 -- . ':!docs' ':!deliverables' ':!README.md' ':!screenshots'` → **비어 있음**. `git status --porcelain` untracked = `.github/`, `docs/final-signoff-brief.md`. GitHub 원격 `main` = `d7b7cd0`.
- 예약 작업 스케줄 체크 계약: exit 0 조건 성립(런 열림) / exit 1 quiet / 그 외(2) 관측 실패 — **첫 실패가 repair turn을 열어 알림** → 타임아웃·5xx·연결 실패도 알림이 감(CTO 우려 해소). `meta.json`: `registered_at 2026-12-18T18:18:04Z`, `next_run_at 2026-12-19T00:02:00Z`.
- 라이브 재확인(03:20–03:40 KST): `/api/health` 200(`initialized:true`, `tasks:4`, `db.ok:true`) · `/api/state` 4 EN tasks·한글 0자 · `POST /api/demo/reset {"lang":"ko"}` → 403 `lang_locked` · 악성 `Origin` → 403 `cross_origin`(이후 state 불변) · 홈 SSR 새 카피 6종 실재·구 문구 5종 0건 · `/demo` "a wrong answer caught in about a second"·"Wrong answer detected in 1.1 s in the recorded run" 실재 · SSR 한글은 토글 `한국어`뿐.

### 8.8 실행하지 않은 것 (사용자 컨펌 대기)

- P0 1~5 문서 수정·커밋·푸시 **미실행** — 본 회의는 사인오프·권고까지.
- **YouTube 업로드 / Builder Center 최종 제출 / Zhiyu remux 미실행.**
- 라이브 재배포 없음(`0gdtus5beo` 유지).
- `AI 3인방 회의룸`(bedf3af9…) 미니앱 `kbfinal` 탭에 이 사인오프 결과 반영.
- 브라우저 세션 종료(`browser_close`).

---

## 9. P0 해소 기록 — 사용자 승인 후 실행 (2026-12-19 03:30–03:40 KST)

사용자가 **P0 문서 5건 + 영상 Zhiyu 음성 믹싱**을 승인해 실행했다. 라이브 코드·배포는 그대로(`0gdtus5beo`, git `7198922`, 재배포 없음).

### 9.1 문서 P0 1~5 — 해소 완료

| # | 항목 | 반영 위치 · 내용 |
|---|---|---|
| 1 | **Polly 글자 수·캐시 식** | 아티클 (e) 표·README 비용표: without cache(현재 구현) **540k–1,080k자/월** (60회/일 × 300–600자 × 30일) = **$8.64–$17.28** · 캐시 가정(작업당 1회 합성, Mandarin만) **270k–540k자/월** (30건/일 × 300–600자 × 30일) = **$4.32–$8.64** — **possible saving(미구현)**으로 표기 · `≤2 languages` 식 삭제 · 합계 ≈ $10–20 유지 |
| 2 | **keepalive 서술 통일** | 아티클 (e) 2곳(비용표 Amplify 행·Guardrails 문단) · README 471·541·601·724·752행 · `docs/live-deploy-evidence.md` Keep-alive 절: **"external scheduled health check, twice daily (09:00/21:00 KST); first scheduled execution pending verification"**로 통일. README 471행에 "No GitHub Actions workflow ships in this repository — the connected GitHub App lacks the `workflows` permission; the external scheduler is what actually runs the check" 명시. 저장소 구조 트리에서 `.github/workflows/keepalive.yml` 줄 삭제 |
| 3 | **README 잔여 문장** | 16행 zero Hangul → EN 기본 시드·검증된 테스트 흐름 한정 · 22–23행 Bedrock → configured…currently falls back · 26행 Korean chef instructions → EN 시드는 영어 지시문 · 27행 preview URL → not maintained · 28행 local E2E timer 문장 → VERIFICATION.md 연결(로컬 E2E는 로컬 왕복 측정만) · 39행 Korean source → source (English or Korean) · 49행 → live and local test measurements · 113행 → manager sees it in the chef's language · 240행 → intended to keep the backend awake · 414·736행 preview → not maintained |
| 4 | **`live-deploy-evidence.md` 자체 모순** | 3행 머리말 최신 배포 **`0gdtus5beo`**(git `7198922`), 직전 `qjg31u08s1`(영상 녹화 배포)·`stpv0zf1jg` 명시 · 15행 표 `xggm3h7wsv` → "Initial deployment (2026-12-18) — initial deploy only; latest is `0gdtus5beo`" · Polly denied 한계 항목에 *(resolved 2026-12-18 23:55 — see below)* 표시 |
| 5 | **사소한 문구** | 아티클 (d) `no Web Speech fallback` → `Web Speech only if a Polly call fails` · 권한 문구 `polly:SynthesizeSpeech`에 `(via Amplify full role-permissions mode)` 병기 · VERIFICATION.md faststart 오프셋 `moov @ 32 < mdat @ 133,913`(`ftyp(0) → moov(32) → free(133,905) → mdat(133,913)`) 한 줄로 통일 · Bedrock 문장 `successful live Bedrock inferences: 0` |

### 9.2 Zhiyu 음성 믹싱 — 해소 (P1 권고 실행)

- `POST https://kitchenbridge.amplify.app/api/speech/polly` → **200** · `voice: "Zhiyu"` · `audio/mpeg` · 99,692 bytes · **16.608 s** mp3. 요청문은 `/demo` onion-kimchi 작업의 `/worker?lang=zh` 화면이 실제로 보내는 중국어 체크리스트(111자, 알레르기 배너 + 2단계). 저장: `deliverables/video-assets/narration/polly-zhiyu-live.mp3` + `polly-zhiyu-live.request.json`.
- **첫 1.70 s**를 147.30–149.00 s 무음 구간(c5d 끝 147.127 ~ c6a 시작 149.131)에 fade in 0.04 s / fade out 0.12 s, gain 0 dB로 믹싱. `-c:v copy`(H.264 패킷 MD5 `c4b705c03ea1ddd0e1139d25d680b050`, 4,358프레임 — v3와 동일) · AAC 192k 48 kHz 스테레오 · `+faststart`. **174.324 s**, 11,964,745 bytes, sha256 `96a9834d224d706abc1af2c783bfb49a82040c01ca7a33ee97dc3e9f4c45d594`.
- 검증(ffmpeg + numpy): 삽입 구간 RMS **−22.8 dBFS** · peak **−8.7 dBFS** · mp3 첫 1.70 s와 FFT 상호상관 **1.000**(fade 없는 내부 147.34–148.88 s, offset 147.30 s); c1a 0.9999 · c5d 0.9994 · c6a 0.9998(AAC 재인코딩 오차); 147.25–149.05 s 밖의 v3 대비 잔차 −60 dB RMS. `schedule.json.polly_insert` 기록, `VERIFICATION.md` 갱신(위 9.1 #5 포함).

### 9.3 아직 남은 P0 (이번 작업 범위 밖 — 사용자/매트 확인 필요)

- **#6 사람이 직접 듣기:** 영상 c1a 1.3–15.4 s의 대회명 구두 언급, 최신 `0gdtus5beo` `/worker?lang=zh`의 Polly(Zhiyu) 실제 재생 — 파형 상관 1.000은 대체하지 못한다.
- **#7 예약 작업 첫 실행 확인:** `scheduled-actions/🫀-kitchenbridge-헬스-핑` 09:02 KST(및 21:02) 첫 실행 결과 확인.
- **#8 공개 제출 게이트:** YouTube Public 업로드(설명 첫 줄 `#AWSAmplifyCompetition` + §8.3 고지문을 **Zhiyu 1.7 s 삽입 반영**으로 수정: "Audio is English narration plus a 1.7 s excerpt of the live Amazon Polly Zhiyu voice — the in-app playback is not played in full"), 아티클 (g)에 YouTube URL 추가, 로그아웃 상태 3개 링크 확인, Builder Center 카테고리·유료 API 사용량 모니터링.

---

## 10. 최종 GO 확인 회의 — P0 문서 5건·Zhiyu 믹싱 후 3인 최종 확인 (2026-12-19 03:36–03:43 KST)

- **참석:** 매트(PM·의장·기록) · ChatGPT(CMO, <https://chatgpt.com/c/6b256488-4958-83ec-b272-4c21d6359f6c>) · Claude(CTO, <https://claude.ai/chat/fbae87de-5df6-3adb-ba1a-1574f8821586>)
- **방식:** 1라운드 독립 확인(첨부: `final-go-brief.md`, `article-draft.md`, `README.md`, `live-deploy-evidence.md`, `VERIFICATION.md`) → 2라운드 서로의 1라운드 요지 교차검증 → PM 최종 정리
- **브리프:** [`docs/final-go-brief.md`](final-go-brief.md)
- **질문:** "P0 문서 5건(커밋 `2c31f36`)과 Zhiyu 1.7초 믹싱이 완료된 지금, 추가로 고칠 것 없이 **무조건 GO**(YouTube 업로드 → Builder Center 최종 제출)해도 되는가?"

### 10.0 최종 판정 — **만장일치 GO (무조건 GO)** · 남은 P0 0건

> **문서·영상에 제출 전 수정할 P0는 0건.** 양측 만장일치로 **GO** — 대표님 승인 후 YouTube 업로드·Builder Center 최종 제출 절차 진행에 동의한다. 추가 검수 라운드는 없다.
> - 1라운드에서 ChatGPT(CMO)가 **기존 문서 P0 잔여 문구 2건**(아티클 zero Hangul 일반화, README 149행 local E2E 문장)을 지적 → 매트가 CTO P1과 함께 커밋 **`acb8d54`**(`2c31f36` → `acb8d54`, origin `main`, 코드·영상 변경 없음)으로 반영·푸시 → 2라운드에서 CMO·CTO 모두 "추가 P0 0건, 확정 GO" 확인.
> - 남은 것은 실행 게이트뿐: ① **영상 직접 청취**(1–15초 대회명, 140–150초 Zhiyu 음성 + 그 구간이 중국어 근로자 화면인지 화면 확인) — YouTube 업로드 전 필수 ② 라이브 `0gdtus5beo` `/worker?lang=zh` Polly 실제 재생 — Builder Center 제출 전(업로드와 병행 가능) ③ YouTube Public 업로드 + 설명 고지문 → 아티클 (g) URL 커밋 → 시크릿 창 링크 3개 확인 → Builder Center 제출 → 09:02/21:02 예약 핑 확인(09:02 전 제출 시 제출 후 확인) → 당일 AWS Budgets $5/$20 알림 설정.

### 10.1 1라운드 — ChatGPT (CMO) 요지

> **조건부 GO — 잔여 문구 2건.** "신규 기능 개발, 재배포, 영상 재렌더가 필요한 P0는 0건입니다. 다만 이전에 지적한 문서 표현 두 곳이 아직 남아 있습니다."

- **승인:** Polly 문자 수·비용·캐싱 가정 · keepalive 실제 운영 방식 · 배포 증빙 정리 · Bedrock·Polly·faststart 표현 · **Zhiyu 1.70초 믹싱 및 고지**(별도 API 요청 음원 공개 동의, 174.324초 제한 충족) — README 사실관계만 "잔여 1건".
- **남은 P0 문구 — 정확히 2건 (기존 P0의 잔여, 새 결함 아님):**
  1. **아티클의 zero Hangul 범위** — 머리말("zero Hangul on screen")과 (a)-6("contain zero Hangul")이 모든 EN 화면으로 일반화됨 → **"Zero Hangul outside the language toggle in the verified default English-seed flows."**로 통일.
  2. **README 149행** — "the local E2E report stores the timer text from that run." 잔존 → **"The recorded live measurement is documented in VERIFICATION.md."**로 교체.
- **P1:** `live-deploy-evidence.md` 배포 시각 03:45 KST가 브리프 기준 03:40보다 뒤 — 실제 로그로 시각 일치.
- **외부 게이트 판정:** 대회명 직접 청취 = 업로드 전 필수·제출 필수 · 라이브 Polly 청취 = 병행 가능·제출 전 확인 권장 · 09:02 예약 첫 실행 = 병행 가능·기존 합의대로 성공 확인 후 제출(내부 승인 조건) · Public·해시태그·고지·URL·로그아웃 접근 = 업로드 과정에서 처리·필수.
- **최종 판정:** 추가 기술적 P0 0건 · 추가 영상 수정 P0 0건 · 기존 문서 P0 잔여 2건 · 재배포·재렌더 불필요 · 조건부 GO(잔여 2건 및 외부 게이트 완료 후 최종 승인). "이번이 문서 수정의 마지막 라운드가 되어야 합니다."

### 10.2 1라운드 — Claude (CTO) 요지

> **GO — 추가 P0 0건.** "문서와 영상에 제출 전 수정할 P0는 0건이고, 남은 것은 실행 게이트뿐입니다."

- **해소 확인:** Polly 비용(아티클 141행·README 543행 540k–1,080k / 270k–540k, possible saving·Mandarin만 기준 계산 재확인) · keepalive(아티클 139·145행, README 471·541·723·751행, 증빙 281–283행 통일, 트리 `.github` 줄 삭제) · README 26·39·113·240·414·535·735행 정정(513행 "Korean source"는 Bedrock 한국어 전용 경로 설명이라 사실·수정 불필요) · live-deploy-evidence 3·15·77행 · Zhiyu 믹싱(정직 고지 3곳 일치, 영상 스트림 MD5 동일·174.324초 유지).
- **P1(제출 비차단):** ① 증빙 타임스탬프 모순 — 262행 "03:45 KST"·209행 "03:05–03:55"는 03:26 reset 실측보다 뒤라 불가능; Zhiyu 취득 03:32 vs VERIFICATION 03:35 ② 증빙 옛 기록 — 12–13행 preview URL "not maintained" 없음, 67–68행 live-19 resolved 없음, 166행 qjg31u08s1 "final production deployment" ③ README 470·750행 "counts as backend activity"·"keeps… awake" 단정 → "intended to" 완화 ④ P2: README 617행 "19 scenarios" vs 28개.
- **외부 게이트:** ① 영상 직접 청취 = **업로드 전 필수**(1~15초 대회명, **140~150초 구간은 영상과 함께** — 147.3–149.0초 Zhiyu 음성 때 화면이 중국어 근로자 화면인지, 챕터 07 배너·아키텍처로 넘어가 있으면 어색) · 라이브 Polly 실제 재생 = Builder Center 제출 전, 병행 가능 · 09:02 첫 실행 = **제출을 막지 않음**(제출 후 확인, 09:02·21:02 기록을 회의록에 남김) · 공개 제출 게이트 = 제출 절차 그 자체 · 유료 API 모니터링 = 막지 않음, 오늘 안 권장(`/api/speech/polly`는 임의 텍스트를 받는 공개 엔드포인트 → AWS Budgets $5/$20 콘솔 설정, 5분).
- **최종 판정:** **GO.** 순서: ① 영상 청취·140~150초 화면 확인 → ② YouTube Public 업로드 → ③ (g) URL 커밋 → ④ 링크 3개 확인 → ⑤ Builder Center 제출. Budgets 알림·09:02 핑 확인은 제출 후 오늘 안.

### 10.3 매트 조치 — 잔여 문구·P1 정리 커밋 `acb8d54` (2026-12-19 03:41 KST)

`2c31f36` → **`acb8d54`** · `qpqpalzmsk/kitchenbridge` `main` 푸시 완료 · **코드·영상 변경 없음**(문서만).

| # | 지적 | 반영 |
|---|---|---|
| CMO ① | 아티클 zero Hangul 일반화 | 머리말·(a)-6 → **"zero Hangul outside the language toggle in the verified default English-seed flows"** |
| CMO ② | README 149행 local E2E 문장 | → **"…1.1 s in the recorded live run (the recorded live measurement is documented in `deliverables/video-assets/verification/VERIFICATION.md`; the local E2E report covers local round-trip timings only)."** |
| CTO P1 | 증빙 시각 모순 | `live-deploy-evidence.md` 209행 03:05–03:20 KST · 262행 "~03:15 KST; recorded in git `d7b7cd0` at 03:16:24 KST"(커밋 7198922 03:13:58~d7b7cd0 03:16:24 사이, 배포 1m17s) · VERIFICATION Zhiyu 03:35 → **03:32 KST**(mp3·request mtime 03:32:30) |
| CTO P1 | 증빙 옛 기록 | 12–13행 preview URL "(not maintained — production is the source of truth)" · 67–68행 live-19 *(superseded 2026-12-18 23:55 — Amazon Polly is live; see below)* · 166행 qjg31u08s1 "production deployment at recording time (superseded by `0gdtus5beo`)" |
| CTO P1 | README 470·750 완화 | "is intended to count as backend activity (first scheduled execution pending verification)" · "intended to keep the Basic backend awake (first scheduled execution pending verification)" |
| CTO P2 | README 617행 | → "19 Korean-path scenarios + 9 English tests (28 total) incl. CTO round-1/2 regressions" |

### 10.4 2라운드 — 교차검증 합의

- **ChatGPT (CMO) → Claude (CTO):** "전 항목 동의합니다. README의 `Korean source` 역시 Bedrock 한국어 전용 경로 설명이므로 수정할 필요 없습니다."
  - **최종 잔여:** 문서 P0 **0건** · 기술 P0 **0건** · 영상 P0 **0건** · 추가 재배포·재렌더 불필요. "매트가 보고한 `acb8d54` 반영 내용을 기준으로 기존 지적 사항이 모두 해소됐다고 판단합니다."
  - **추가 반대·보완:** 없음. "기존에 합의한 청취 검증과 공개 제출 절차만 이행하세요. 09:02 예약 실행 확인은 제출과 병행하는 데 동의합니다."
  - **최종 판정: 최종 GO — CMO 승인.** "추가 수정 요구 0건. 대표님 승인 후 YouTube 업로드 및 Builder Center 최종 제출 절차 진행에 동의합니다. **CMO·CTO 최종 합의: GO.** 추가 검수 회의는 종료합시다. 더 이상의 수정은 요구하지 않겠습니다."
- **Claude (CTO) → ChatGPT (CMO):** "둘 다 동의합니다." ① zero Hangul 일반화 지적 정확(스캐너 검증 범위는 기본 영어 시드·테스트 흐름뿐, 방문자 한국어 입력은 범위 밖) ② README 149행은 CTO가 놓친 부분(28행과 모순) — CMO 문안 교체가 맞음.
  - **acb8d54 반영 후:** "추가 P0는 0건이고, **무조건 GO로 확정해도 됩니다.**" (diff 자체는 직접 보지 못함 — 매트 보고 기준.) P2 확인 1건: README 617행은 "19 Korean-path scenarios + 9 English tests (28 total)"가 정확 → §10.3에서 그대로 반영.
  - **09:02 첫 실행 조건에 대한 이견:** CMO와 달리 CTO는 **제출을 막는 조건으로 보지 않음**. 마감에 여유가 있으면 09:02까지 기다려 문서 문구를 "first run verified 2026-12-19 09:02 KST"로 바꾸는 커밋을 제출 전에 하거나, 09:02 전에 제출하면 현재 문구("first scheduled execution pending verification")가 그 시점에 사실이므로 그대로 둠 — 어느 쪽이든 정직성 문제 없음, **마감을 보고 대표님이 결정**.
  - **최종 판정: "만장일치 GO입니다."** 문서와 영상에 남은 P0 0건. 대표님 승인 후 순서: ① 영상 청취(1~15초 대회명, 140~150초 Zhiyu 음성과 화면) → ② YouTube Public 업로드(설명 첫 줄 `#AWSAmplifyCompetition` + 고지문) → ③ 아티클 (g) URL 커밋 → ④ 시크릿 창 링크 3개 확인 → ⑤ 라이브 Polly 청취 → ⑥ 핑 확인(09:02 전 제출 시 제출 후, 기다리기로 하면 제출 전) → ⑦ Builder Center 제출 → ⑧ 당일 안에 AWS Budgets 알림 설정.

### 10.5 최종 합의 — GO

- **판정:** 매트(PM)·ChatGPT(CMO)·Claude(CTO) **3인 만장일치 GO (무조건 GO)** — 제출 전 수정할 P0 **0건**.
- **YouTube 설명 고지문(최종안, Zhiyu 1.7초 삽입 반영):**
  > `#AWSAmplifyCompetition`
  > Scripted demonstration with synthetic scenarios and live server-side validation. Recorded on deployment `qjg31u08s1`; home copy was corrected afterwards on `0gdtus5beo` (0:16–0:27 statistic now labelled wholesale/retail, accommodation & food services). "1.1 s" is wrong-answer detection latency. Audio is English narration plus a 1.7 s excerpt of the live Amazon Polly (Zhiyu) voice; the in-app playback is not played in full.
- **스냅샷(최종):** 라이브 `0gdtus5beo`(git `7198922`, 재배포 없음) · GitHub `main` **`acb8d54`** (§10 기록 커밋 전) · 영상 `deliverables/kitchenbridge-demo-en.mp4` sha256 `96a9834d…` 174.324 s · 아티클 2,294단어 · 예약 작업 `🫀-kitchenbridge-헬스-핑` `next_run_at 2026-12-19 09:02 KST`(03:40 기준 미실행).
- **남은 것(실행 게이트):** ① 사람 직접 청취(영상 대회명·140~150초 화면 확인 — 업로드 전 / 라이브 Polly — 제출 전) ② YouTube Public 업로드·(g) URL·시크릿 링크 3개·카테고리 `#workplace-efficiency`·제출 ③ 09:02/21:02 핑 기록 ④ AWS Budgets $5/$20(오늘 권장).

### 10.6 실행하지 않은 것 (대표님 승인 대기)

- **YouTube 업로드 / Builder Center 최종 제출 미실행.**
- 라이브 재배포 없음(`0gdtus5beo` 유지), 영상 재렌더 없음.
- `AI 3인방 회의룸`(bedf3af9…) 미니앱 `kbfinal` 탭에 이 최종 GO 결과 반영.
- 브라우저 세션 종료(`browser_close`).
