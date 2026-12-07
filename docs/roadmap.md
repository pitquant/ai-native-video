# Capability Roadmap

> **Core design principle: do not abstract prematurely.**
>
> Building a generic "AI video framework" after shipping a single listicle video produces fake abstractions. True AI-native video primitives should emerge organically only after shipping **5–8 genuinely different video archetypes** and extracting only the mechanics that repeat across productions.

---

## 1. The Rule of Three (Anti-Over-Engineering Gate)

| Observation | Action |
|---|---|
| A visual mechanic, script, or helper is used **once** | Keep it inline inside that video's folder. Do not extract. |
| Used a **second time** in a different video | Copy and adapt freely; note what felt awkward. |
| Repeated a **third time** with identical mechanical friction | Extract a thin, zero-dependency CLI primitive (`≤150 LOC`). |
| A finished video hits strong aesthetic & pacing quality | Distill its pacing, palette, typography, and pitfalls post-hoc into a lightweight `recipe.md` — never freeze it into a rigid template engine. |

---

## 2. AI-Operable Video Primitives (To Grow On Demand)

Instead of mimicking GUI non-linear editors (drag-and-drop timelines, node canvases, conflict diff-merge dialogs), a headless code-as-video engine only needs a small set of **AI-operable atomic primitives**:

| # | Primitive | What it solves | Status / Trigger |
|---|---|---|---|
| **1** | **Single-Source Facts + `--proof` Audit** | Compute all aggregates/totals from raw `facts.json` (never hand-copy numbers into prose) and verify visual/audio integrity before shipping. | **Baseline shipped (`04-dark-narrative`)**; expand assertions per archetype. |
| **2** | **Fast Partial Clip Preview (`--clip start-end`)** | Render a 5-second audio-synced MP4 snippet in ~2s instead of re-rendering the full video or guessing motion feel from static stills. | **Next up (Phase 1)**. |
| **3** | **Post-Hoc Style Recipes (`recipes/*.md`)** | After finishing a strong video, distill its rhythm, color grammar, typography hierarchy, and anti-patterns into a Markdown recipe for future runs. | **Ongoing** — 1 recipe per proven archetype. |
| **4** | **Deterministic Code Simulation & Data-Driven Charts** | Canvas/SVG scenes driven purely by `window.renderFrame(f)`: dynamic-viewport equity curves, seeded Monte Carlo particle sims (`mulberry32`), and voice-cue-triggered parameter transitions. | **Phase 1–2 core moat**. |
| **5** | **Alpha Overlay on Real Footage (`--base rec.mp4`)** | Render transparent HTML overlays (`omitBackground: true`) piped directly into FFmpeg `overlay`, with automatic duration reconciliation (`tpad=stop_mode=clone` when voice is longer; `apad` at natural pauses when clip is longer). | **Phase 3** (triggered by first screen-anatomy video). |
| **6** | **Automated Real-Evidence Capture** | Scripted capture (Playwright / terminal recorder) of real source code, filings, or live CLI runs, exporting bounding-box coordinates for automated virtual camera zoom & highlighter sweeps. | **Phase 3** (paired with #5). |
| **7** | **Restrained Physical Micro-SFX** | Replace synthetic electronic BGM with 1–3 subtle, cue-locked real micro-sounds (mechanical toggle click, paper turn, low impact) mixed via FFmpeg `adelay + amix` while keeping natural voice dominant. | **Phase 1–2 experiment**. |
| **8** | **Reference Rhythm Deconstruction (Deferred)** | Extract structural pacing (`rhythm.json`: hook timing, cut cadence, reversal slope) from reference videos via scene detection + transcription + VLM — strictly for studying pacing, never copying visuals. | **Deferred** until after 3+ high-signal archetypes ship. |
| **9** | **Multi-Clip Semantic Indexing (Deferred)** | Pre-index large raw footage folders into searchable JSON transcripts/descriptions (`index_clips.py`) so an agent can assemble rough cuts like SQL queries. | **Deferred** (only needed for multi-clip live-action/interview editing). |

### Explicit Non-Goals
- **No desktop GUI / drag-and-drop timeline / node-graph diff-merge** — Git + `facts.json` + deterministic `renderFrame(f)` already gives exact reproducibility and instant rollback.
- **No generative video (T2V) for text, numbers, charts, or UI** — code rendering is pixel-exact, hallucination-free, and orders of magnitude faster.
- **No premature distributed render clusters or orchestration servers** — a single local machine renders 100s of 1080×1920 video in ~32s via parallel CDP workers.

---

## 3. Archetype-Driven Evolution Roadmap

Each phase deliberately builds a **completely different high-signal video archetype** so every new primitive is battle-tested against real creative needs:

### Phase 0 — Headless Baseline (Done)
- Verified deterministic `window.renderFrame(f)` + parallel Chromium CDP capture (~95 fps) + natural 1.0x voiceover + word-level alignment (`faster-whisper`) + single-source verification.
- Honest assessment: solid engineering chassis, but the inaugural topic (an 8-library overview) is still a listicle format.

### Phase 1 — Real-Data Verification & Editorial Broadsheet Briefings
- **Archetype**: Turn original, reproducible Python experiments (e.g., point-in-time backtest audits where removing look-ahead bias, survivorship bias, impossible fills, and zero-cost assumptions collapses viral strategies) into high-density dynamic visual stories.
- **Two visual grammars to explore**:
  1. **Interactive Audit Dashboard**: live toggles that strip away biases one by one while the real equity curve collapses and the offending source line is highlighted inline.
  2. **Editorial Print / Broadsheet Data Briefing (*The Economist* / *WSJ* Graphic Detail inspired)**: warm newsprint ground (`#F6F1E7`), crimson masthead rule (`#E3120B`), crisp serif headline + sharp standfirst, ultra-restrained 1px-grid data charts, and virtual camera push-in from the front page — breaking completely free of the saturated "dark neon cyber-slide" aesthetic.
- **Primitives forged**: `--clip` fast snippet preview, dynamic-viewport data charts, restrained micro-SFX, and first post-hoc `recipe.md`.

### Phase 2 — Deterministic Mechanism Simulators
- **Archetype**: Real-time mathematical/financial/AI mechanism playgrounds (e.g., 1,000 traders running Kelly vs. over-leveraged paths simultaneously; 10,000 random strategies screened for top-1% in-sample illusion that crashes out-of-sample; prompt-cache hit/miss visualization).
- **Primitives forged**: seeded deterministic particle/statistical simulation (`mulberry32`), voice-timestamp-triggered parameter jumps, and dual-use interactive web widgets from the exact same HTML source.

### Phase 3 — Real-Evidence Screen Anatomy (AI-Native Screen Studio)
- **Archetype**: Deep-dive teardowns of a single real open-source repo's core 30 lines of code, an original financial filing PDF, or an unedited live terminal workflow.
- **Primitives forged**: `--base rec.mp4` alpha-channel HTML overlay, Playwright/terminal capture with focus coordinates, CSS `matrix(...)` virtual camera zooms, and `tpad/apad` duration sync.

### Phase 4 — Natural Thin CLI Extraction & Headless Batch Pipeline
- **Gate**: Only after completing Phases 1–3 across 5–8 distinct productions.
- **Consolidation**: Extract only the 3–4 thin primitives proven across all archetypes (`align`, `render`, `proof`, and `recipes/*.md`), then connect reliable high-signal recurring data feeds (earnings nights, macro releases, benchmark audits, daily open-source teardowns) to unlock headless batch velocity without sacrificing editorial rigor.

---

> 中文概要：本路线图坚持**「绝不提前封装」**的演进原则——先按 **真实数据实测打假与《经济学人》纸媒头版风简报（Phase 1）→ 确定性动态机制模拟器（Phase 2）→ 真证据录屏透明叠加解剖（Phase 3）** 的顺序裸打 5–8 条完全不同形态的高信息密度视频；只有连续三次撞上的机械痛点（如 `--clip` 局片段快渲、`--base rec.mp4` 透明叠加、`--proof` 事实核验与事后 `recipe.md` 沉淀）才收口为极薄 CLI 原语，最终再接入定时批产闭环。
