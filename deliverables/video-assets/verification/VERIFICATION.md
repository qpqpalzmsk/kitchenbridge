# KitchenBridge — English demo video verification (v3 · 100% English EN mode · 2026-12-19)

- **File:** `deliverables/kitchenbridge-demo-en.mp4`
- **ffprobe:** duration **174.32 s (2:54.3)**, 11.92 MB, H.264 video 1440×900 @ 25 fps `yuv420p` + AAC audio 48 kHz stereo, `+faststart` (`moov` @ 36 bytes < `mdat` @ 133,917).
- **Narration:** 17 English segments, voice `Charon` (media-generation `speech`), total 147.9 s — 7 regenerated or added for the English mode (c1c typed edit, c2a English instruction, c2d, c4a, c5a simulated draft wording, c6a honest Bedrock wording, c6b closing line). Chapter banners 01–07 via ffmpeg `drawtext`.
- **Source:** live https://kitchenbridge.amplify.app **production deployment `qjg31u08s1`** (git `0ebcde4`), recorded with Playwright in a clean context (locale `en-US`, timezone `Asia/Seoul`, deviceScaleFactor 1, 1440×900) — `video-assets/clips/*.webm` (raw), `video-assets/timeline.json` (event timestamps, v4), `video-assets/narration/` (17 mp3 + `durations.json`), record script `scratch/record_demo_v4.py`, build script `scratch/build_video_v3.py`.
- **Edits:** 13 data-driven silent-wait cuts (page loads, typed-parse wait, demo reset wait, send wait, silent clarify hold, scroll pauses) computed from timeline events; narration schedule verified overlap-free (`video-assets/schedule.json`).
- **Before recording:** `POST /api/demo/reset {lang:"en"}` → 8 live DOM Hangul scans → 0 leaks (`live-hangul-scan.json`); 5 live parse timings `POST /api/ai/parse` EN Scenario B → 3 ambiguity questions: 702 ms (cold), 209 / 209 / 198 / 201 ms (`max 0.70 s`).
- **During recording:** 13 DOM Hangul scans at key states → **0 leaks** (`live-record-scan.json`); only Hangul allowed is the `한국어` toggle label (exact match). Live demo timer text read on screen: **`⏱ Wrong answer caught 1.1s`**. Live Polly notice text: **`Playing Amazon Polly (cmn-CN)`**.
- **After recording:** production DB reset `POST /api/demo/reset {lang:"en"}` → 4 EN tasks (`galbi-thaw` needs_clarification · `onion-kimchi` needs_clarification · `allergy-conflict` blocked · `completed-sample` completed), 0 Hangul strings in `GET /api/state`.

## Key frames (extracted from the final mp4)

| Frame | Time | What it shows |
|---|---|---|
| `keyframe-01-home-hero.png` | 2.9 s | Home hero “Translation delivers. KitchenBridge verifies understanding.” + live AWS chip + chapter banner 01 |
| `keyframe-02-vi-readback-wrong.png` | 76.6 s | Vietnamese read-back wrong answer → “Chưa đúng — giải thích lại” re-explanation with English gloss + “Step 3 · Wrong answer caught — … (caught in 1.1s)” + retry button |
| `keyframe-03-zh-polly.png` | 142.2 s | Chinese worker screen (`/worker?lang=zh`) with English glosses beside every step (no Hangul) + “听指令 (中文)” after Polly |
| `keyframe-04-typed-edit-4kg.png` | 46.6 s | `/manager` after the typed edit `two boxes → 4 kg`: “Clarification questions (2 pending / 2 total)” — the box question is gone, pot + 6 o'clock remain |
| `keyframe-05-guard-blocked.png` | 124.7 s | Guard on the English source: “BLOCKED — content not in the source (fail-closed)”, “Ingredient not in the source ‘pork’”, 6 of 11 blocked |

Contact sheets: `grid.png` (16 frames across the whole film), `boundary_grid.png` (8 cut boundaries × before/after), `polly_grid.png` (6 frames around the Polly click).

## Sequence coverage (final timeline, seconds)

| Chapter | From–to | Scene |
|---|---|---|
| 01 The handoff gap (Korean or English in) | 1.3–15.4 / 16.3–27.1 | Home hero (EN) → Scenario A Galbi · B onions · C shrimp-allergy conflict cards (English sources) |
| 02 The ambiguity gate + typed edit | 29.4–41.0 / 42.1–50.8 | `/manager` Scenario B: 3 English questions (box · pot · 6 o'clock) + blocked banner → typed edit `two boxes → 4 kg`, re-parse → box question disappears |
| 03 A wrong answer caught in 1 second | 52.1–62.1 / 66.0–73.2 | `/demo` idle headline “A wrong answer is caught in 15 seconds” → Start → clarify shown → Save → Vietnamese checklist with English gloss → wrong answer → **caught in 1.1 s** |
| 04 Read-back wrong → re-explain → pass | 73.4–86.1 / 88.2–93.6 | Simpler re-explanation → retry passes → “Understanding confirmed ✅” |
| 05 Stored unit answers · worker Q&A | 94.4–99.9 / 100.4–107.8 / 108.9–115.1 | Head-chef panel shows stored answers (1 box = 10 kg · 1 pot = 30 servings · 18:00) → worker question arrives in English → chef answers → translated answer on worker screen |
| 06 Guard · QR · Chinese Polly | 117.4–127.3 / 129.9–132.3 / 133.8–139.8 / 140.7–147.1 | Simulated AI draft BLOCKED (6 of 11) → source-compliant draft PASSED → `/manager` QR → `/worker?lang=zh` Amazon Polly (`Playing Amazon Polly (cmn-CN)`) |
| 07 Under the hood · closing | 149.1–161.8 / 162.9–173.8 | Architecture (AWS Amplify Gen 3) → end card “Translation is only the first step. Understanding is what matters.” + live URL + GitHub |

Previous version (v2, 2026-12-18, 158.5 s, 100% Korean-source demo) is preserved in this repository’s git history.
