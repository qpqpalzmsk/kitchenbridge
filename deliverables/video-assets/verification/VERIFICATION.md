# KitchenBridge — English demo video verification (v3 · 100% English EN mode · 2026-12-19)

- **File:** `deliverables/kitchenbridge-demo-en.mp4`
- **ffprobe:** duration **174.32 s (2:54.3)**, 11.92 MB, H.264 video 1440×900 @ 25 fps `yuv420p` + AAC audio 48 kHz stereo, `+faststart` (`moov` @ 36 bytes < `mdat` @ 133,917).
- **Narration:** 17 English segments, voice `Charon` (media-generation `speech`), total 147.9 s — 7 regenerated or added for the English mode (c1c typed edit, c2a English instruction, c2d, c4a, c5a simulated draft wording, c6a honest Bedrock wording, c6b closing line). Chapter banners 01–07 via ffmpeg `drawtext`.
- **Source:** live https://kitchenbridge.amplify.app **production deployment `qjg31u08s1`** (git `0ebcde4`), recorded with Playwright in a clean context (locale `en-US`, timezone `Asia/Seoul`, deviceScaleFactor 1, 1440×900) — `video-assets/clips/*.webm` (raw), `video-assets/timeline.json` (event timestamps, v4), `video-assets/narration/` (17 mp3 + `durations.json`), record script `scratch/record_demo_v4.py`, build script `scratch/build_video_v3.py`.
- **Copy-fix note (2026-12-19):** after the recording, the home/demo copy was corrected (18.4% statistic scope, softened absolute claims, no unimplemented voice-input claim, "15-second aha demo — a wrong answer caught in about a second" headline) and redeployed as **`PENDING_DEPLOY_ID`** (git `PENDING_COMMIT`). The video was **not re-recorded**: it shows the `qjg31u08s1` copy (e.g. the old 18.4% label in the 16–27 s home cards and the old /demo headline at 52–62 s).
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
| `keyframe-05-guard-blocked.png` | **129.0 s** | Guard on the English source: “BLOCKED — content not in the source (fail-closed)”, “Ingredient not in the source ‘pork’”, 6 of 11 blocked (re-extracted 2026-12-19 from the actual BLOCKED frame; the earlier 124.7 s grab showed the “Not checked yet…” state) |

Contact sheets: `grid.png` (16 frames across the whole film), `boundary_grid.png` (8 cut boundaries × before/after), `polly_grid.png` (6 frames around the Polly click).

## Sequence coverage (final timeline, seconds)

| Chapter | From–to | Scene |
|---|---|---|
| 01 The handoff gap (Korean or English in) | 1.3–15.4 / 16.3–27.1 | Home hero (EN) → Scenario A Galbi · B onions · C shrimp-allergy conflict cards (English sources) |
| 02 The ambiguity gate + typed edit | 29.4–41.0 / 42.1–50.8 | `/manager` Scenario B: 3 English questions (box · pot · 6 o'clock) + blocked banner → typed edit `two boxes → 4 kg`, re-parse → box question disappears |
| 03 A wrong answer caught in 1 second | 52.1–62.1 / 66.0–73.2 | `/demo` idle headline “A wrong answer is caught in 15 seconds” → Start → clarify shown → Save → Vietnamese checklist with English gloss → wrong answer → **caught in 1.1 s** |
| 04 Read-back wrong → re-explain → pass | 73.4–86.1 / 88.2–93.6 | Simpler re-explanation → retry passes → “Understanding confirmed ✅” |
| 05 Stored unit answers · worker Q&A | 94.4–99.9 / 100.4–107.8 / 108.9–115.1 | Head-chef panel shows stored answers (1 box = 10 kg · 1 pot = 30 servings · 18:00) → worker question arrives in English → chef answers → translated answer on worker screen |
| 06 Guard · QR · Chinese Polly | 117.4–127.3 / 129.9–132.3 / 133.8–139.8 / 140.7–147.1 | Simulated AI draft BLOCKED (6 of 11; the BLOCKED panel is on screen ~128.5–130.0 s) → source-compliant draft PASSED → `/manager` QR → `/worker?lang=zh` Amazon Polly (`Playing Amazon Polly (cmn-CN)`) |
| 07 Under the hood · closing | 149.1–161.8 / 162.9–173.8 | Architecture (AWS Amplify Gen 3) → end card “Translation is only the first step. Understanding is what matters.” + live URL + GitHub |

Previous version (v2, 2026-12-18, 158.5 s, 100% Korean-source demo) is preserved in this repository’s git history.

## Audio verification (2026-12-19)

Track: AAC 48 kHz stereo, 174.32 s. Decoded and checked with ffmpeg + numpy against the 17 narration mp3s:

| Window | What plays | Measured | Match to narration source |
|---|---|---|---|
| 1.3–15.4 s — **contest name spoken** (c1a) | “…This is KitchenBridge, my entry for the AWS Amplify Your Ideas Competition, in workplace efficiency.” | RMS −20.5 dBFS · peak −4.7 dBFS · no gap | FFT cross-correlation with `narration/c1a.mp3` = **1.000** at 1.26 s (14.18 s) |
| 140.7–147.1 s — **Polly segment** (c5d) | “For Chinese, Amazon Polly reads the instruction aloud — the Zhiyu voice, live on this app.” | RMS −22.6 dBFS · peak −5.1 dBFS · per-second RMS −21.7…−24.5 dBFS | FFT cross-correlation with `narration/c5d.mp3` = **1.000** at 140.72 s (6.41 s) |
| 147.3–149.0 s (between c5d and c6a) | silence | −240 dBFS | — |

- Both windows are **audible, unclipped and aligned exactly with the schedule** (`schedule.json`); the contest name is
  spoken in c1a, whose script line contains “the AWS Amplify Your Ideas Competition”. No speech-to-text engine is
  installed here, so the words were verified via the script → TTS mp3 → waveform match, not by re-transcription.
- **Note on the Polly window:** the audio track is the English narration only (Playwright screen recordings carry no
  page audio, and the build mixes the 17 narration mp3s). The Zhiyu voice itself is therefore **not** mixed into the
  film — the Polly scene shows the live UI (`Playing Amazon Polly (cmn-CN)`) while the narrator describes it.
- `schedule.json` `checks.faststart` corrected to `true` (atom order `ftyp(0) → moov(32) → free(133905) → mdat(133913)`).
