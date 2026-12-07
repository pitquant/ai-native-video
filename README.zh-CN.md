# AI-Native Programmatic Video (`pitquant/ai-native-video`)

<p>
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

> **核心命题**：对知识类、技术类、数据类短视频而言，**零构建的 HTML / CSS / SVG / Canvas 就是下一代 PPT 和原生视频画布（Code-as-Video）**——与其把大模型关进二进制 NLE 时间线或赌视频生成模型不乱码，不如让 Agent 直接写确定性渲染函数 `window.render(t)`，由多进程 Chromium + CDP + FFmpeg 管道直接吐出广播级成片。

本仓库记录我们在探索 **AI 原生短视频生产栈** 过程中的全部架构判断、实测对照数据与当前可运行原型代码，公开出来用于横向架构评审（尤其是与全栈 Agent 剪辑桌面端 / Skill 化视频编辑器的能力差距对照）。

---

## 一、我们对 AI 原生视频的 6 条核心判断

### 1. HTML / CSS / Canvas 是知识与数据类视频的天然上位画布
- **痛点**：生成式视频模型（T2V/I2V）渲染中文精密文字、排行榜、数据图表必然失真或乱码；传统 Python Pillow 手算字宽与排版迭代极慢、难以做出高级动效；而 Remotion / Vite 预编译管线对单条 30–120 秒短视频而言冷启动和构建开销过重。
- **判断**：直接写**零构建单文件 HTML**（原生 CSS 排版 + SVG + Canvas 2D/3D 动画），只要求页面暴露一个纯函数 **`window.render(t)`**（或整数帧 `window.renderFrame(frame)`）。浏览器天然提供子像素抗锯齿、Flex/Grid 排版、滤镜、矢量图形与确定性渲染。
- **实测证据**：同模型、同数据源、同音轨 A/B 对照下，HTML/CSS + Canvas 相比 Python Pillow 视觉质感跨代胜出，且凭借**整数帧状态哈希去重**与**多浏览器进程隔离 CDP 管道**，1080p 30fps 成片渲染已压至 **20–45 秒**（达到 ~30–63 fps CPU 吞吐）。

### 2. 确定性虚拟时钟 + 多进程隔离 CDP 管道，把“引擎”压到 ~100 行代码
- 拒绝提前造大平台（不引入上千文件的复杂编排系统、数据库队列、章节指纹缓存框架）。
- 核心渲染壳控制在 **93–117 行 Node.js**：
  - **关键性能发现**：Playwright 默认在同一 Chromium 进程开多个 Page 时，截图会在同一个 GPU/合成进程里串行排队（实测仅 `9.7 fps`）。改为 **每 Worker 独立 Chromium 进程 + CDP `Page.captureScreenshot({ format: 'png', optimizeForSpeed: true })` + 有界乱序滑动窗口直接 `pipe` 进 FFmpeg `image2pipe`** 后，8 核 CPU 吞吐直接提升 **3.1× 至 `30.1 fps`**（`prototypes/03-dark-terminal-cdp/render.mjs`）。
  - **静帧秒级验片 + DOM 自动化断言**：配套 `--still <t>` 秒级单帧抽查，以及 `--proof` 自动在关键帧检查每个可见文本节点的 `Range.getBoundingClientRect()` 是否越出移动端安全区、是否列重叠、字幕是否逐字等于原稿、柱状图宽比是否严格匹配源数据（`prototypes/02-html-canvas-light/render.mjs`）。
  - **色彩保真**：显式标记 `bt709` 色彩空间，避免 Chromium sRGB 帧在移动端播放器里发灰偏色。

### 3. 声画驱动：单条整段母带 + 词级对齐 + 原文短语锚点（彻底供应商无关）
- **踩过的坑**：
  - 逐句切 TTS 再拼接 → 句间呼吸与语调断裂，听感割裂；
  - 加速配音（如 +45% 语速）+ NumPy 程序合成电子 BGM/音效 → **一眼 AI 营销号味**，直接毁掉专业内容信任感；
  - 直接拿 Whisper 识别文本上字幕 → 必然夹带同音错别字（如把 `yfinance` 听成 `Wi-Finance`、`复权口径` 听成 `付全口径`）。
- **现行定型架构**：
  1. **声音先行、1.0x 原速、零廉价电子 BGM**：整段口播一次合成完整单条母带（或只裁剪 >0.32s 的过长死静音，绝不拉快语速）；商用音色优先使用本人声纹 + 合规官方底色的 `timbre_weights` 混调（规避未经授权的声音权侵权风险）。
  2. **双源对齐（`prototypes/03-dark-terminal-cdp/align.py`）**：用本地 `faster-whisper` 拿到词级时间轴，再用 `difflib.SequenceMatcher` 将识别序列回映射到**口播原文**——**时间来自 Whisper，字幕 100% 来自原文**，漏字自动前后插值。
  3. **零手填时间轴**：编排脚本（`plan.json`）只声明“读到哪几个关键词时触发哪个镜头/高亮”，对齐器自动反算出所有 `scenes` 和 `cues` 的毫秒级起止点；改一句口播或换一家 TTS，画面与字幕自动重对，无需手改一行秒数。

### 4. 双模合体：纯代码动效 + 真实录屏底片透明叠加
- 纯数据/榜单/原理拆解 → 纯 HTML/Canvas 渲染（`omitBackground: false`）。
- 实操教程/系统演示/真实工具评测 → 保留真实录屏底片 `rec.mp4`，HTML 渲染层开启 `omitBackground: true` 输出透明 PNG 管道，由 FFmpeg `overlay` 直接叠在真实录屏之上，只负责聚光灯框选、指标浮层、动态字幕与因果标注。
- **音画不等长同步公式**：
  $$T_{\text{seg}} = \max\!\left(T_{\text{audio}},\; \frac{t_{\text{end}} - t_{\text{start}}}{v_{\text{speed}}}\right)$$
  话比画面长 → 录屏末帧定格（`tpad=stop_mode=clone`）；画面比话长 → 自然句间停顿处补静音（`apad`）。

### 5. 文案决定上限：拒绝“电报体报菜名”，按真实起承转合驱动画面
- 早期 30–40 秒原型为了把 8 个项目硬塞进去，被迫把口播压成破碎词组（“XX 是多资产底座、YY 统领全球加密”），听感极其生硬。
- 最新一轮（`samples/script-v4-cues.json`，103s / 52 句 / 13 场景）全面转向完整口语叙事：**起（痛点破题）→ 承（按真实市场场景串联选型，聚光灯跨行精准点亮）→ 转（深红警示态 + Canvas 双曲线动态拆解「幸存者偏差假曲线 vs 真实曲线」）→ 合（4 大场景组合速查表 + 轻提问）**。

### 6. 规则极简分层：前期不设奇怪硬门槛，保留创作自由
- 只守 **3 条客观底线**：
  1. **唯一事实源**：所有汇总数、比例尺必须由源 `cards.json` 现算（早期审计直接抓出手工文案写 `19.9万★`、实际精确加总为 `200,059★` 的误差，以及分页柱状图偷换刻度失真问题）；
  2. **不造假**：不伪造实盘收益，不拿 HTML 假装真实终端录屏；
  3. **移动端安全区**：避开竖屏 App 右侧互动按钮区（≥110px）与底部文案区（≥280px）。
- 其余风格/节奏/镜头数均作为参考而非硬门禁；唯一防 PPT 自测法：**把每次画面变化截成静帧翻一遍，如果与看视频没差别，就回去重改。**

---

## 二、原型演进与实测对比账本

| 阶段 / 目录 | 技术栈 | 分辨率 / 帧率 / 时长 | CPU 渲染耗时 | 关键突破与暴露问题 |
|---|---|---|---|---|
| [`prototypes/01-pillow-baseline`](prototypes/01-pillow-baseline) | Python Pillow + NumPy 合成乐 + FFmpeg | `1080×1440` · 30fps · 30.0s | 全量 `11.25s`<br>局部重渲 `3.17s` | 最快基线，但 Pillow 手算字宽吃力、排版与动效天花板低，连续静态底色偏平 |
| [`prototypes/02-html-canvas-light`](prototypes/02-html-canvas-light) | 零构建 HTML/CSS + Canvas 3D + CDP 单页帧去重 + `--proof` 断言 | `1080×1440` · 30fps · 42.8s | 全量 `20.39s`<br>（1283 帧，~63fps） | 视觉跨代跃升；引入 `renderFrame` 帧缓存、`--proof` 自动查越界/重叠/比例尺、统一 `0–80k` 刻度、BT.709 色彩修正 |
| [`prototypes/03-dark-terminal-cdp`](prototypes/03-dark-terminal-cdp) | 暗黑金融终端 HTML + 8 进程隔离 CDP `image2pipe` + `difflib` 锚点对齐 | `1080×1920` · 30fps · 40.7s | 全量 `45.0s`<br>（1221 帧，~30.1fps） | 解决单浏览器 GPU 排队瓶颈（9.7→30.1fps）；实现零手填时间轴 `plan.json → align.py → timeline.json`；8 库同屏聚光灯 |
| [`prototypes/04-dark-terminal-v4`](prototypes/04-dark-terminal-v4) | 深色终端风 + 起承转合完整口播 + 收费票据开场 + 动态双曲线对比 | `1080×1920` · 30fps · 103.8s | 全量 `32.53s`<br>（3114 帧，~95.7fps） | 完整叙事版定型：收费账单视觉冲击 + 按市场跨行聚光灯 + 深红警示态幸存者偏差双曲线动画 + 4 组市场速查表 |

### 关键帧预览

| 01 · Pillow 基线 | 02 · 白底 HTML+Canvas | 03 · 暗黑金融终端 CDP |
| :---: | :---: | :---: |
| ![Pillow Keyframes](previews/01-pillow-keyframes.jpg) | ![HTML Light Keyframes](previews/02-html-light-keyframes.jpg) | ![Dark Terminal Keyframes](previews/03-dark-terminal-keyframes.jpg) |

#### 04 · 深色起承转合 V4（最新成品 · 103.8s / 32.53s 出片）

![Dark V4 Keyframes](previews/04-dark-v4-keyframes.jpg)

---

## 三、目录结构

```text
.
├── README.md                              # 核心判断、实测对照与评审议题
├── docs/
│   └── architecture-decisions.md          # 详细工程取舍记录（与 AutoNews/Remotion/HyperFrames 对比、声音与录屏机制）
├── samples/
│   ├── cards.json                         # 结构化事实源样本（GitHub 8 大免费行情源，精确加总 200,059★）
│   └── script-v4-cues.json                # V4 起承转合 52 句 / 13 场景精确时间轴与零错字字幕清单
├── prototypes/
│   ├── 01-pillow-baseline/                # V1: Python Pillow + FFmpeg 基线
│   ├── 02-html-canvas-light/              # V2/V3: 白底 HTML/Canvas + 帧去重 + --proof DOM 自动化断言
│   └── 03-dark-terminal-cdp/              # V2: 暗黑终端风 + 8 进程 CDP 管道 + difflib 短语锚点对齐
└── previews/                              # 轻量关键帧拼图（供无渲染环境评审直观查看）
```

---

## 四、给架构评审的开放问题（主动摊牌已知差距）

本仓库目前定位是**极简、无头（Headless）、面向开发/投研内容创作者的 AI-Native Code-as-Video 流水线**。如果我们拿它去和**全栈 Agent 视频剪辑桌面端**（例如具备 Local-First 桌面 NLE + Canvas/Timeline 双视图 + Remotion WYSIWYG + 多模态生图/生视频 + 风格 Skill 体系的产品，如 X-CUT / CatCut 等）做严肃差距评审，我们主动把已知的能力边界和待判断问题列在下面，欢迎直接拍砖：

1. **人机协同与“最后 5% 精修”断层**：
   - 我们目前是纯代码 + CLI（`--still` 抽帧 + 让 Agent 改 HTML/CSS 重跑），没有任何可视化 NLE 拖拽时间线、画布节点管理，也没有“用户手调后 Agent 重跑的 Conflict Diff-Merge”。在单人/小团队高频日更场景下，纯代码精修的上限在哪里？什么时候必须引入 GUI？
2. **多模态生成与素材理解完全缺位**：
   - 我们目前只吃结构化 JSON + 代码可视化（以及规划中的本地录屏叠加），尚未接入原始实拍视频的自动拆镜/语义检索（Video Wiki）、T2I/I2I/T2V/I2V 生成、首尾帧/角色一致性锁图，也没有云端长异步任务幂等找回机制。
3. **风格与工作流复用机制过于原始**：
   - 我们目前的原则是“先复制 3 次再抽共用函数”，还没有形成类似 `.md` / `.zip` 可沉淀、可分发、可组合的 `Style Skill` / 垂类工作流规范（如爆款拆解复刻 Skill）。
4. **音轨编排仍是单轨极简模型**：
   - 目前为了杜绝廉价 AI 味，故意采用单条纯净人声、零 BGM、零转场 SFX。如果未来要上情绪更饱满的 BGM 自动闪避（Ducking）、微克制环境音效与精准卡点，音频子系统应该怎么演进才不重新滑向“营销号味”？
5. **非代码型创作者的门槛**：
   - Code-as-Video 的假设是“Agent 替人写 HTML/Canvas，人通过看关键帧/成片给反馈”。这套闭环在脱离资深工程师兜底、交给普通运营或通用 Agent 执行时，失控率与审美下限该如何兜住？

> 详细工程决策与底层实现细节见 [`docs/architecture-decisions.md`](docs/architecture-decisions.md)。
> 能力演进路线图与「反提前封装」原则见 [`docs/roadmap.md`](docs/roadmap.md)。
