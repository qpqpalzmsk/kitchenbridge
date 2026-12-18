# KitchenBridge 3인 회의 — 100% English Mode & Demo Film (2026-12-19)

- 참석: 매트(PM) · ChatGPT CMO(chatgpt.com/c/6b256488-4958-83ec-b272-4c21d6359f6c) · Claude CTO(claude.ai/chat/fbae87de-5df6-3adb-ba1a-1574f8821586)
- 방식: 2라운드 양방향 크로스체크(1라운드 설계 검토 → 서로의 P0를 교차 첨부해 2라운드 합의). 브리프: `docs/en-mode-meeting-brief.md`.
- 결과: **조건부 승인(APPROVE WITH FIXES)** — 아래 P0를 반영해 구현·재배포·영상 재제작.

## 1라운드 — Claude CTO (기술)

P0 (출시 전 필수):
1. 문장 분리기가 `5 p.m.`의 마침표에서 문장을 잘못 자름 → `a.m./p.m.` 보호 후 분리. 스마트 따옴표(`6 o’clock`, U+2019) 허용.
2. 분리 구동사 `take … out`, 대명사 `thaw it / portion it / put them`, 형용사 `fried`(shrimp fried rice)를 action으로 오인 금지, `wash your hands / Watch the flame`은 safety 우선(작업 카드 금지), `For lunch`로 시각 생성 금지, `a/an`을 수량 1로 해석 금지.
3. KO UI와 언어별 시드(B)의 모순 → 정적 콘텐츠는 `source`+`source_en` 상수로 UI 언어에 따라 전환, DB 상태는 단일 언어. `*_ko` 필드에 영어를 넣는 것은 호환 설계로 문서화, 행마다 `source_lang` 기록.
4. 공개 `POST /api/demo/reset` 보호(비밀 헤더·lang enum·rate limit) + 방문자 한국어 입력으로 EN이 재오염될 수 있음 → 리셋/스캔을 녹화·제출 직전에 수행.
5. 가드 데모: `6 o'clock`을 {6, 18}로 시간 정규화, `one→1`(a/an 제외) → 정상 초안이 BLOCKED 되지 않게.
6. EN 경로에서 Bedrock을 전혀 안 부르면 "Amazon Bedrock" 주장이 과장 → EN은 번역 다듬기에만 쓰거나(권장: 시간 되면) "Korean-source path"로 정직 표기. 엔진·폴백을 감사 로그에 기록.

P1: 결정적 번역기에 없는 영단어가 vi/zh에 그대로 남지 않도록 4문장 골든 테스트, 자유 입력 질문은 프리셋 범위 명시, 0 Hangul 스캐너 사각지대(input value·placeholder·aria-label·title·alt·SVG·document.title·meta/og·CSS content·상호작용 후 상태·모바일·locale ko-KR), 날짜 로케일 `en-US` 고정, 입력 길이 제한·ReDoS fuzz, 영상: 배포 SHA 확인 → reset(lang=en) → 스캔 → 녹화, recordVideo 무음(폴리 mp3를 클릭 시각에 믹싱·네트워크 200 증명), 깨끗한 컨텍스트·en-US, EN 입력은 fill, ffprobe 자동 검사, 키프레임 시점 DOM 스캔.

착수 순서 제안: 한국어 골든 스냅샷 → 영어 파서 4문장 골든 테스트 → 가드 정규화 → reset 보호·source_lang → UI 정리·확장 스캐너 → Bedrock 결정 → 배포·SHA → 녹화.

## 1라운드 — ChatGPT CMO (카피·스토리·심사)

P0: 포지셔닝을 'Korean instruction'에서 "Korean & English input"으로 확장. 추천 카피 — Hero "Clear instructions. Confirmed understanding." / Lead "Turn Korean or English kitchen instructions into multilingual tasks. Clarify ambiguity and verify understanding before work begins." / AWS chip "Live on AWS Amplify · Data API + Polly". 영상에서 최소 한 번 직접 입력/수정 장면. EN 파싱이 deterministic이면 Bedrock이 EN을 처리하는 것처럼 말하지 말 것. 가드 초안은 "Simulated incorrect draft"로 명시. 15초 클레임은 EN 배포본에서 재측정 후에만 유지.

P1: 15초 문구 "See a misunderstanding detected in under 15 seconds"(실측 근거 있을 때만). 영상 0–20초 훅 → 20–50 영어 입력·모호성 → 50–85 다국어·이해 검증 → 85–110 알레르기 충돌 → 110–140 Guard·Polly → 140–165 아키텍처·엔딩(≈2:45). 엔딩 "Translation is only the first step. Understanding is what matters. KitchenBridge." + 라이브 URL·GitHub. 과장 표현 회피표(Prevents kitchen accidents → Flags potential safety risks 등). 토글은 우측 상단 작은 EN|한국어 유지, EN만 강조·한국어 중립 회색, 국기 금지, 스크린샷에서 토글 숨기지 않음.

P2: 언어별 시드 B 채택(기본 시드 EN, KO 초기화는 한국어 원문, UI 토글만으로 데이터 삭제 금지, *_ko 호환 설계 문서화). 최종 메시지 "Don't just translate. Verify understanding."

## 2라운드 — 교차검증 합의

- ChatGPT: CTO 8개 모두 동의. 보완 — 정기 초기화보다 세션 분리 선호(체험 중 초기화는 신뢰도 하락), 6 o'clock→18:00은 사용자 확인 없이 확정 금지, Bedrock은 기능적 기여가 중요, 폴리 음성·클릭 시점 일치 및 합성 영상이 응답 속도를 왜곡하면 안 됨. 직접 입력 문장 추천: **"Slice two boxes of onions. Finish before 6 o’clock."** Bedrock은 EN 번역 다듬기 권장(불안정하면 한·영 경로 정직 표기).
- Claude: 동의·반대 없음. 보완 — 미등록 단어는 원문 유지+"untranslated term" 표시 필요, 아키텍처 표기 "Amazon Bedrock: Korean-source parsing & translation; English path deterministic" + `engine` 필드 노출, 15초는 콜드 스타트 라이브에서 "Parse 클릭→모호성 질문 표시" 5회 실측 최악값 <15초일 때만 유지, 영상 ≤175초, UI 토글 시 데이터 유지 E2E 단언. 직접 입력 장면: 프리셋 B에서 **"two boxes" → "4 kg"**로 고쳐 재파싱(box 모호성 사라짐, pot·6 o'clock 2건 유지, 4 kg 반영). Bedrock은 지금은 정직 표기(Honest), 다듬기는 P2.

## 합의 반영 결정 (매트 PM)

| 항목 | 결정 |
|---|---|
| EN 100% 영어화 | EN 기본 모드 4개 화면 Hangul 0자(토글의 `한국어` 요소 하나만 예외). KO UI에서는 한국어 라벨·한국어 시드 원문 유지 |
| 시드 | `POST /api/demo/reset {lang:"en"|"ko"}` — 기본 EN, KO는 한국어 원문 시드. UI 토글은 재시드하지 않음. `lang` enum 검증 + 800ms 스로틀, 최종 프로덕션 리셋=EN |
| 스키마 | `*_ko` 필드명 유지(영어 원문이면 영어 값), `tasks.source_lang` 컬럼에 ko/en 기록, `*_ko` 명칭은 호환 설계로 문서화 |
| 영어 파서 | 결정적 규칙 기반(모호성·알레르기·분해·안전). EN 소스는 Bedrock 파싱·번역 건너뜀(정직 표기: AWS 트레이스 `Structuring: deterministic rule parser`, `VI=deterministic · ZH=deterministic`) |
| 카피 | Hero/Lead는 기존 브랜드 라인 유지 + "Korean or English"로 확장. 칩: "Live on AWS Amplify · Data API + Polly". 아키텍처 노트에 Bedrock 경로·Polly 라이브 문구 명시. 15초 문구는 EN 실측 후 판단 |
| 가드 데모 | EN 원문 "Make one pot of kimchi stew. Finish before 6 o'clock." + "Simulated AI draft (untrusted)" — 11개 필드 중 6개 차단 |
| 직접 입력 장면 | 프리셋 B에서 "two boxes"→"4 kg"로 고쳐 재파싱(모호성 3→2, 4 kg 반영)을 골든 테스트·E2E·영상에 포함 |
| 영상 | 재제작 ≤175초(하드 <180), 1440×900 H.264+AAC, 라이브 EN 화면, 폴리 클릭 시각에 mp3 믹싱, 첫 20초 훅·엔딩 문구 반영 |
| 남은 한계 | 데모 상태는 전역 공유(심사위원 간 세션 분리 없음), 공개 reset은 데모 버튼용으로 유지(합성 데이터·rate limit). KO 자유 입력이 EN 화면에 섞일 가능성은 제출 직전 리셋·스캔으로 관리 |
