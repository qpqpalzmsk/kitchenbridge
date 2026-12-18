# KitchenBridge — English demo video verification (v3 · 100% English EN mode · 2026-12-19 · audio: v3 + Zhiyu insert)

- **File:** `deliverables/kitchenbridge-demo-en.mp4` (sha256 `96a9834d224d706abc1af2c783bfb49a82040c01ca7a33ee97dc3e9f4c45d594`)
- **ffprobe:** duration **174.32 s (2:54.3)**, 11.96 MB (11,964,745 bytes), H.264 video 1440×900 @ 25 fps `yuv420p` + AAC audio 48 kHz stereo, `+faststart` — atom order `ftyp(0) → moov(32) → free(133,905) → mdat(133,913)` (`moov` @ 32 < `mdat` @ 133,913).
- **Narration:** 17 English segments, voice `Charon` (media-generation `speech`), total 147.9 s — 7 regenerated or added for the English mode (c1c typed edit, c2a English instruction, c2d, c4a, c5a simulated draft wording, c6a honest Bedrock wording, c6b closing line). Chapter banners 01–07 via ffmpeg `drawtext`.
- **Zhiyu insert (2026-12-19 03:32 KST):** the first **1.70 s** of a real **Amazon Polly (cmn-CN, neural, voice `Zhiyu`)** mp3 — retrieved from the live `POST https://kitchenbridge.amplify.app/api/speech/polly` (200 · `voice:"Zhiyu"` · 99,692 bytes · 16.608 s) with the same Chinese checklist that the `/demo` onion-kimchi worker screen sends — is mixed into the previously silent **147.30–149.00 s** gap between narration c5d and c6a (fade in 0.04 s, fade out 0.12 s, gain 0 dB). Source and request are kept in `video-assets/narration/polly-zhiyu-live.mp3` + `polly-zhiyu-live.request.json`; the mix is `scratch/mix_zhiyu_v4.py`. Video stream was **not re-encoded** (`-c:v copy`, H.264 stream packet MD5 `c4b705c03ea1ddd0e1139d25d680b050`, 4,358 frames — identical to the v3 file); only the AAC audio was re-muxed (192k, 48 kHz stereo, `+faststart`), duration unchanged at 174.324 s.
- **Source:** live https://kitchenbridge.amplify.app **production deployment `qjg31u08s1`** (git `0ebcde4`), recorded with Playwright in a clean context (locale `en-US`, timezone `Asia/Seoul`, deviceScaleFactor 1, 1440×900) — `video-assets/clips/*.webm` (raw), `video-assets/timeline.json` (event timestamps, v4), `video-assets/narration/` (17 mp3 + `durations.json` + `polly-zhiyu-live.mp3` + `polly-zhiyu-live.request.json`), record script `scratch/record_demo_v4.py`, build script `scratch/build_video_v3.py`, Zhiyu mix/remux script `scratch/mix_zhiyu_v4.py`.
- **Copy-fix note (2026-12-19):** after the recording, the home/demo copy was corrected (18.4% statistic scope, softened absolute claims, no unimplemented voice-input claim, "15-second aha demo — a wrong answer caught in about a second" headline) and redeployed as **`0gdtus5beo`** (git `7198922`). The video was **not re-recorded**: it shows the `qjg31u08s1` copy (e.g. the old 18.4% label in the 16–27 s home cards and the old /demo headline at 52–62 s).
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
| 06 Guard · QR · Chinese Polly | 117.4–127.3 / 129.9–132.3 / 133.8–139.8 / 140.7–147.1 / **147.3–149.0** | Simulated AI draft BLOCKED (6 of 11; the BLOCKED panel is on screen ~128.5–130.0 s) → source-compliant draft PASSED → `/manager` QR → `/worker?lang=zh` Amazon Polly (`Playing Amazon Polly (cmn-CN)`) → **Zhiyu voice excerpt (1.70 s, live Polly mp3)** in the gap before chapter 07 |
| 07 Under the hood · closing | 149.1–161.8 / 162.9–173.8 | Architecture (AWS Amplify Gen 3) → end card “Translation is only the first step. Understanding is what matters.” + live URL + GitHub |

Previous version (v2, 2026-12-18, 158.5 s, 100% Korean-source demo) is preserved in this repository’s git history.

## Audio verification (2026-12-19)

Track: AAC 48 kHz stereo, 174.32 s. Decoded and checked with ffmpeg + numpy against the 17 narration mp3s:

| Window | What plays | Measured | Match to narration source |
|---|---|---|---|
| 1.3–15.4 s — **contest name spoken** (c1a) | “…This is KitchenBridge, my entry for the AWS Amplify Your Ideas Competition, in workplace efficiency.” | RMS −20.5 dBFS · peak −4.7 dBFS · no gap | FFT cross-correlation with `narration/c1a.mp3` = **0.9999** at 1.257 s (14.18 s) |
| 140.7–147.1 s — **Polly narration** (c5d) | “For Chinese, Amazon Polly reads the instruction aloud — the Zhiyu voice, live on this app.” | RMS −22.6 dBFS · peak −5.1 dBFS · per-second RMS −21.7…−24.5 dBFS | FFT cross-correlation with `narration/c5d.mp3` = **0.9994** at 140.717 s (6.41 s) |
| **147.30–149.00 s — Zhiyu voice (NEW)** | First 1.70 s of the live `POST /api/speech/polly` mp3 (`Zhiyu`, cmn-CN neural): “过敏：花生 — …” opening of the Chinese checklist, fade in 0.04 s / fade out 0.12 s | RMS **−22.8 dBFS** · peak **−8.7 dBFS** · per-0.1 s RMS −17.6…−66.9 dBFS (leading 0.09 s silence is the mp3's own) | FFT cross-correlation with `narration/polly-zhiyu-live.mp3` (first 1.70 s) = **1.000** at 147.30 s — fade-free interior 147.34–148.88 s; full window 0.983 (includes the fades) |
| 149.1–161.8 s (c6a) | “Under the hood: AWS Amplify Gen Three …” | RMS −22.8 dBFS · peak −5.8 dBFS | FFT cross-correlation with `narration/c6a.mp3` = **0.9998** at 149.131 s (12.64 s) |

- All windows are **audible, unclipped and aligned exactly with the schedule** (`schedule.json`); the contest name is
  spoken in c1a, whose script line contains “the AWS Amplify Your Ideas Competition”. No speech-to-text engine is
  installed here, so the words were verified via the script → TTS mp3 → waveform match, not by re-transcription —
  **a human still has to listen** to confirm what is heard.
- **Note on the Polly windows:** the 17 narration segments are the English soundtrack. Playwright screen recordings
  carry no page audio, so the Zhiyu voice in the film is **not** the recording of the page's own playback: it is the
  first 1.70 s of a separate live call to the same `POST /api/speech/polly` with the same Chinese checklist text
  (retrieved 2026-12-19 03:32 KST from deployment `0gdtus5beo` and mixed into the 147.30–149.00 s gap). The in-app
  playback (16.608 s) is not played in full. Outside 147.25–149.05 s the new track differs from the v3 track only by
  AAC re-encode residue (residual −60 dB RMS vs −22 dB signal); the video stream is bit-identical.
- `schedule.json` `checks.faststart` = `true` — atom order `ftyp(0) → moov(32) → free(133,905) → mdat(133,913)` (`moov` @ 32 < `mdat` @ 133,913); `schedule.json.polly_insert` records the Zhiyu mix (source, 147.30–149.00 s, fades, gain).
