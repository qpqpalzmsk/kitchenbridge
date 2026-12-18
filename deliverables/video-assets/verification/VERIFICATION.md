# KitchenBridge — English demo video verification

- **File:** `deliverables/kitchenbridge-demo-en.mp4`
- **ffprobe:** format duration **158.52 s (2:38.5)**, 14.7 MB, H.264 video 1440×900 @ 25 fps + AAC audio 48 kHz stereo.
- **Narration:** 16 English segments, voice `Charon` (media-generation `speech`), total 133.4 s; chapter banners 01–06 via ffmpeg `drawtext`.
- **Source:** live https://kitchenbridge.amplify.app recorded with Playwright (1440×900) — `video-assets/clips/*.webm` (raw), `video-assets/timeline.json` (event timestamps), `video-assets/narration/` (16 mp3 + durations.json), build script `scratch/build_video.py`.
- **Edits:** silent static waits trimmed (reset/send waits, page loads), end-card tail clipped (`video-assets/schedule.json`).

## Key frames (extracted from the final mp4)

| Frame | Time | What it shows |
|---|---|---|
| `keyframe-01-home-hero.png` | 2.5 s | Home hero “Translation delivers. KitchenBridge verifies understanding.” + chapter banner 01 |
| `keyframe-02-vi-readback-wrong.png` | 77 s | Vietnamese read-back wrong answer → “Chưa đúng — giải thích lại” re-explanation + “Step 3 · Wrong answer caught” + retry button |
| `keyframe-03-zh-polly.png` | 133.5 s | Chinese worker screen (`/worker?lang=zh`) with “Playing Amazon Polly (cmn-CN)” notice after clicking 听指令 (中文) |

## Sequence coverage (final timeline, seconds)

| Chapter | From–to | Scene |
|---|---|---|
| 01 The handoff gap | 1.6–16 / 17.7–28.4 | Home hero (problem statement) → Scenario A Galbi · B onions · C shrimp-allergy conflict cards |
| 02 The 15-second aha demo | 29.3–38.5 / 39.7–51.2 / 52.4–57.9 / 58.9–64.9 | /demo Korean instruction → 3 ambiguity questions, send blocked → answers saved + safety ack → Vietnamese checklist |
| 03 Read-back | 65.7–78.5 / 80.6–86.0 | Wrong answer caught → simpler re-explanation → retry passes → “Understanding confirmed ✅” |
| 04 Worker question → chef answer | 87.2–93.6 / 94.7–100.9 | Worker question (vi) → Korean translation → chef's answer → worker panel shows translated answer |
| 05 Guard · QR · Polly | 104.2–115.8 / 116.8–119.2 / 122.4–128.4 / 129.1–135.5 | AI hallucination guard BLOCKED (6 of 11 fields) vs PASSED → /manager QR code → /worker?lang=zh Amazon Polly voice |
| 06 Under the hood · closing | 136.9–149.0 / 150.1–157.1 | Architecture (AWS Amplify Gen 3) → end card |

Audio onset analysis of the final mux confirms each narration segment starts at its scheduled anchor (±0.1 s).
