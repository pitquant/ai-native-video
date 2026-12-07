<div align="center">

# AI-Native Programmatic Video (`Code-as-Video`)

**Zero-build HTML/CSS/Canvas + multi-process Chromium CDP `image2pipe` + Whisper-to-script phrase anchoring — rendering broadcast-grade 1080p30 motion graphics at 30–95 fps on CPU.**

<p>
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
</p>

[![License: MIT](https://img.shields.io/badge/license-MIT-0F172A.svg)](LICENSE)
![Renderer](https://img.shields.io/badge/renderer-Multi--Process%20Chromium%20CDP-0284C7.svg)
![Throughput](https://img.shields.io/badge/throughput-30--95%20fps%20CPU-10B981.svg)
![Alignment](https://img.shields.io/badge/alignment-Whisper%20%E2%86%92%20Script%20Anchors-EA580C.svg)

</div>

> **Core Thesis**: For technical explainers, financial rankings, and data-driven short-form video, **zero-build single-file HTML / CSS / SVG / Canvas is the natural native canvas for AI Agents**. Instead of forcing LLMs to manipulate opaque binary NLE timelines or praying generative video models don't hallucinate garbled typography, let the Agent write a pure deterministic render function `window.render(t)` and pipe frames straight into FFmpeg via isolated Chromium CDP workers.

This repository documents our full architectural theses, empirical CPU throughput benchmarks, and 4 runnable headless prototypes evolved through side-by-side A/B iterations.

---

## 1. Six Architectural Theses

### 1. Zero-Build HTML / CSS / Canvas Beats Both Generative Video and Heavy Bundlers
- **The gap**: T2V/I2V models garble dense typography, tables, and quantitative charts; Python Pillow manual text measurement hits a hard aesthetic ceiling; React/Vite/Remotion toolchains add build-step friction for rapid single-shot Agent iteration on 30–120 s videos.
- **Our approach**: A single self-contained HTML file exposing **`window.render(t)`** (or integer-frame `window.renderFrame(frame)`). The browser gives sub-pixel antialiasing, Flexbox/Grid, filters, vector SVG, and Canvas 2D/3D for free.
- **Empirical result**: Under identical scripts, data, and voiceovers, HTML/Canvas delivers a generational visual leap over Pillow while rendering 1080p 30fps masters in **20–45 seconds on CPU** (`~30–95 fps` effective throughput with integer-frame state deduplication and multi-process CDP).

### 2. Deterministic Virtual Clock + Multi-Process CDP Keeps the Engine Under ~100 Lines
- No premature platform bloat — the core headless renderer is **93–117 lines of Node.js**:
  - **Key bottleneck discovered**: Opening multiple Playwright `Page` tabs inside one Chromium process serializes screenshots inside Chromium's single GPU/Viz compositor (`9.7 fps`). Switching to **one isolated Chromium process per worker + direct CDP `Page.captureScreenshot({ format: 'png', optimizeForSpeed: true })` + bounded reorder sliding window piped to FFmpeg `image2pipe`** tripled 8-core CPU throughput to **`30.1 fps`** (`prototypes/03-dark-terminal-cdp/render.mjs`).
  - **Sub-second visual inspection & DOM layout proofs**: `--still <t>` exports exact frames on demand; `--proof` asserts via `Range.getBoundingClientRect()` that no text crosses mobile safe-area margins, no columns overlap, subtitles match the source script verbatim, and bar-chart widths strictly match raw JSON ratios (`prototypes/02-html-canvas-light/render.mjs`).
  - **Color fidelity**: Explicit `bt709` color tagging prevents washed-out sRGB-to-Rec.709 shifts on mobile players.

### 3. Audio-First Pipeline: Single Master Take + Word-Level Anchor Alignment (Vendor-Agnostic)
- **What failed in testing**:
  - Stitching sentence-by-sentence TTS clips → broken prosody and unnatural breathing;
  - Sped-up narration (`+45%`) + synthetic NumPy chimes/BGM → instant low-trust "AI content farm" feel;
  - Burning raw Whisper transcripts directly into captions → guaranteed homophone and technical-term typos (`yfinance` → `Wi-Finance`).
- **Production architecture**:
  1. **Single full-take narration at 1.0× speed**: Synthesize the entire script in one pass, normalize loudness to `-16 LUFS`, and trim only dead silence `> 0.32s`.
  2. **Dual-source alignment (`prototypes/03-dark-terminal-cdp/align.py`)**: Extract word-level timestamps with local `faster-whisper`, then align back to the canonical script via `difflib.SequenceMatcher` — **timestamps from Whisper, caption text 100% from the ground-truth script**.
  3. **Zero hand-coded timestamps**: `plan.json` declares semantic phrase anchors (*"switch to scene X when phrase Y is spoken"*). Rewriting a sentence or swapping TTS providers automatically recalculates every millisecond cue.

### 4. Dual-Mode Compositing: Pure Code Graphics + Transparent Overlay on Real Screen Recordings
- Pure data/rankings/concepts → opaque HTML/Canvas (`omitBackground: false`).
- Code walkthroughs / live CLI demos → real screen recording `rec.mp4` underneath, transparent HTML/Canvas layer (`omitBackground: true`) piped into FFmpeg `overlay` for spotlights, callouts, and synced captions.
- **Length reconciliation rule**:
  $$T_{\text{seg}} = \max\!\left(T_{\text{audio}},\; \frac{t_{\text{end}} - t_{\text{start}}}{v_{\text{speed}}}\right)$$
  Narration longer → freeze last recording frame (`tpad=stop_mode=clone`); recording longer → pad natural silence between clauses (`apad`).

### 5. Script Structure Drives Motion (No Staccato Bullet-Reading)
- Early 30–40 s prototypes compressed 8 items into choppy telegraphic fragments.
- The latest prototype (`samples/script-v4-cues.json`, 103.8 s / 52 cues / 13 scenes) follows full conversational narrative pacing: **Hook (cost pain point) → Market-grouped spotlight traversal → Twist (red-alert dual-curve animation contrasting survivorship-biased vs. strict PIT equity curves) → Cheat-sheet recap**.

### 6. Minimal Objective Guardrails
Only 3 hard invariants are enforced programmatically:
1. **Single Source of Truth**: All totals and bar scales are computed directly from `cards.json` (catching manual rounding errors and misleading axis resets automatically).
2. **Zero Fabrication**: No fake live trading P&L; no fake HTML mockups masquerading as real terminal recordings.
3. **Mobile Safe Areas**: Keep active content clear of vertical-player right action rails (`≥ 110px`) and bottom caption overlays (`≥ 280px`).

---

## 2. Prototype Evolution & Benchmark Ledger

| Prototype | Stack | Resolution / FPS / Duration | CPU Render Time | Key Breakthroughs & Findings |
|---|---|---|---|---|
| [`prototypes/01-pillow-baseline`](prototypes/01-pillow-baseline) | Python Pillow + NumPy audio + FFmpeg | `1080×1440` · 30fps · 30.0s | Full `11.25s`<br>Partial `3.17s` | Fastest raw baseline, but manual CJK/Latin text measurement and flat styling hit an early visual ceiling |
| [`prototypes/02-html-canvas-light`](prototypes/02-html-canvas-light) | Zero-build HTML/CSS + Canvas 3D + frame state dedup + `--proof` | `1080×1440` · 30fps · 42.8s | Full `20.39s`<br>(1283 frames, ~63 fps) | Generational visual jump; `renderFrame` hash caching, automated DOM `--proof` checks, unified `0–80k` scale, BT.709 color fix |
| [`prototypes/03-dark-terminal-cdp`](prototypes/03-dark-terminal-cdp) | Dark terminal HTML + 8-process isolated CDP `image2pipe` + `difflib` anchor alignment | `1080×1920` · 30fps · 40.7s | Full `45.0s`<br>(1221 frames, ~30.1 fps) | Eliminated Chromium single-GPU screenshot serialization (9.7 → 30.1 fps); zero-hand-timed `plan.json → align.py → timeline.json` |
| [`prototypes/04-dark-terminal-v4`](prototypes/04-dark-terminal-v4) | Dark terminal V4 + full narrative arc + invoice hook + dual-curve warning animation | `1080×1920` · 30fps · 103.8s | Full `32.53s`<br>(3114 frames, ~95.7 fps) | Complete narrative pacing: receipt/cost hook, cross-row spotlighting, red-alert survivorship-bias dual-curve animation, 4-stack recap |

### Keyframe Previews

| 01 · Pillow Baseline | 02 · Light HTML + Canvas | 03 · Dark Terminal CDP |
| :---: | :---: | :---: |
| ![Pillow Keyframes](previews/01-pillow-keyframes.jpg) | ![HTML Light Keyframes](previews/02-html-light-keyframes.jpg) | ![Dark Terminal Keyframes](previews/03-dark-terminal-keyframes.jpg) |

#### 04 · Dark Terminal Narrative V4 (`103.8s` rendered in `32.53s` CPU)

![Dark V4 Keyframes](previews/04-dark-v4-keyframes.jpg)

---

## 3. Repository Layout

```text
.
├── README.md                              # English overview, theses & benchmarks
├── README.zh-CN.md                        # Chinese overview
├── docs/
│   └── architecture-decisions.md          # Engineering trade-offs vs. Remotion / AutoNews / HyperFrames
├── samples/
│   ├── cards.json                         # Structured ground-truth dataset (8 open-source market data libraries)
│   └── script-v4-cues.json                # V4 52-cue / 13-scene aligned timeline & verbatim captions
├── prototypes/
│   ├── 01-pillow-baseline/                # V1: Python Pillow + FFmpeg baseline
│   ├── 02-html-canvas-light/              # V2/V3: Light HTML/Canvas + state dedup + --proof DOM assertions
│   ├── 03-dark-terminal-cdp/              # V3: Dark terminal + 8-process CDP pipe + difflib phrase alignment
│   └── 04-dark-terminal-v4/               # V4: Full 103.8s narrative renderer (32.53s CPU)
└── previews/                              # Lightweight keyframe contact sheets
```

---

## 4. Open Architectural Questions (Known Boundaries)

This repo deliberately stays **headless, minimal, and code-first**. Compared with full-stack desktop Agent NLEs (WYSIWYG timeline/canvas, multimodal T2V/I2V generation, packaged style skills), five open design questions remain:

1. **The "last 5% polish" gap**: How far can pure code + `--still` frame inspection go before a lightweight timeline GUI with conflict-free diff-merge becomes necessary?
2. **Multimodal footage & asset understanding**: Currently scoped to structured JSON + programmatic graphics + local screen recordings — no raw footage shot segmentation, semantic clip retrieval, or generative T2I/I2V consistency locks yet.
3. **Composable style packaging**: Currently follows Rule-of-Three copy-before-abstract rather than distributable `.md`/`.zip` Style Skills.
4. **Multi-track audio design**: Currently single-track voice-only to stay clean — how to introduce subtle BGM ducking and micro-SFX without sliding back into cheap template sound?
5. **Non-engineer usability**: How to bound layout regressions and aesthetic floors when non-coding operators run the Agent loop without an engineer inspecting code?

> Deep-dive architectural trade-offs and implementation notes: [`docs/architecture-decisions.md`](docs/architecture-decisions.md).
> Capability roadmap & anti-premature-abstraction principles: [`docs/roadmap.md`](docs/roadmap.md).
