# 架构决策与工程演进账本（Architecture Decisions）

本文档记录我们在构建 AI-Native Programmatic Video 管线过程中的关键技术选型、对比实测与放弃路径，便于评审者理解**为什么做成现在这样，而不是另一种样子**。

---

## 一、路线对比：为什么不直接用现成大型框架？

在动手写原型之前，我们横纵向拆解了多条主流开源路线，并结合「个人/小团队高频生产 40–120 秒技术/金融类短视频」这一真实场景做了取舍：

| 候选路线 | 优势 | 在本场景下的核心摩擦 | 我们的取舍 |
|---|---|---|---|
| **Remotion (+ Skills)** | React 生态成熟、WYSIWYG Player 体验好、社区生态最大 | 需要 Node + Bundler 预编译流程，模板与项目结构重；单条视频小改一次也要走前端构建心智 | **吸收其核心思想（Declarative Web-as-Video）**，但在无头批产阶段去掉 React/Vite 打包层，直接写零构建单文件 HTML |
| **AutoNews 式全栈新闻视频平台** | 架构完整（虚拟时钟 `seekTo`、WAL SQLite、多 Worker 分桶、7 项硬质检、WAV RMS 谷底吸附字幕、`custom_html` iframe 沙箱） | 1200+ 文件、强绑定多信源新闻/看板娘心智、React 19 + Vite 编译重、缺少视觉 VLM 自检与词级精确锚点 | **只借鉴 3 个最值钱的机制**（确定性虚拟时钟、声画分工规范、音频先行），绝不 import 或二次魔改整仓 |
| **HyperFrames / Hypit (SVML)** | 纯 HTML/CSS/GSAP 或词级锚定声明式语法，设计理念高度契合 | 外部抽象层仍有学习与排障成本，难以自由控制 Canvas 3D / 自定义金融图表与移动端安全区断言 | **直接借鉴词级短语锚点思路**，自己用 114 行 Python（`align.py`）+ ~100 行 Node（`render.mjs`）落成完全透明可控的极简内核 |
| **Python Pillow + FFmpeg** | 零浏览器依赖、冷启动极快（30s 成片仅 11.25s） | 中文混排字宽计算痛苦、抗锯齿与阴影质感上限低、难以实现现代数据可视化与流畅缓动 | 仅作基线对照（`prototypes/01-pillow-baseline`），视觉实测后明确淘汰为非主力路线 |

---

## 二、渲染引擎的关键工程细节

### 1. 为什么从“单浏览器多 Tab”改成“多浏览器进程隔离 + CDP”？
在 `prototypes/03-dark-terminal-cdp/render.mjs` 实测中发现：
- Playwright 在同一个 Chromium 实例里开 8 个 `Page` 并发 `page.screenshot()` 时，Chromium 内部 GPU / Viz 合成进程会对截图请求串行排队，实测有效吞吐卡在 **`9.7 fps`**（40.7s 视频需 ~160s）。
- 改为 **8 个独立 Chromium 进程（每 Worker 独占一个 `browser`）** + 直接调用 CDP `Page.captureScreenshot({ format: 'png', optimizeForSpeed: true })`，并配合有界滑动窗口（`WINDOW = WORKERS * 4`）保序流式写入 FFmpeg `stdin`（`-f image2pipe -c:v png -i -`）：
  - 消除中间落盘的数千张临时 PNG I/O；
  - 吞吐从 **`9.7 fps` 跃升至 `30.1 fps`**（1221 帧仅 **45.0s** 完成渲染+编码）。

### 2. 整数帧状态哈希去重（静态/半静态段加速）
在 `prototypes/02-html-canvas-light/render.mjs` 中：
- `window.renderFrame(frame)` 不仅更新 DOM/Canvas，还会返回一个表示当前帧视觉状态的 `key` 字符串；
- 若连续帧 `key === previousKey`（例如停顿缓冲帧或局部静止段），渲染壳直接复用上一帧 `Buffer` 喂给 FFmpeg，跳过重复截图；
- 单进程下 1283 帧（42.8s）全片渲染 + H.264 编码仅耗时 **`20.39s`**（有效 ~63 fps）。

### 3. 代码级视觉验收（`--proof` + `--still`）
传统的 AI 视频生成最大痛点是“不看成品不知道排版炸了”。我们在渲染壳里内置了两道轻量验证：
- **`--still 0,4.5,20.1`**：秒级导出指定时刻静帧，供人眼或 VLM 直接验收；
- **`--proof`**（`prototypes/02-html-canvas-light/render.mjs:50-78`）：遍历所有关键帧、字幕切入帧、排行高亮起音帧，直接在浏览器 DOM 内执行：
  1. `Range.getBoundingClientRect()` 检查每个可见文本是否侵入移动端安全区边界；
  2. 检查左列名称与右列数据条是否存在像素重叠；
  3. 断言屏幕上显示的字幕与口播原稿当前句逐字一致；
  4. 断言排行榜柱状图宽度比例严格等于 `item.stars / 80000`（误差 `< 0.0001`），彻底杜绝“为了好看偷偷改比例尺”的数据失真。

---

## 三、声音与时间轴架构演进

### 1. 淘汰清单（实测证伪）
- **淘汰免费系统 TTS + 加速（如 Edge-TTS +45%）**：听感机械、节奏压迫，观众 2 秒判定为 AI 营销号。
- **淘汰 NumPy 程序合成电子 BGM / 提示音**：低成本合成器音色与严肃投研/工程主题严重冲突。
- **淘汰无 GPU 机器本地跑大型开源克隆模型**：实测在 10 核 CPU / 47GiB RAM 机器上跑本地 `IndexTTS-2.5`（MNN fp16），生成 37.5 秒音频耗时 **7 分 54 秒（RTF 12.24×，峰值内存 22.9GB）**，且放大了呼吸杂音并出现多处英文专有名词误读，完全不适合无 GPU 生产环境。

### 2. 现行定型管线（Vendor-Agnostic）
```text
完整口播原稿 (script)
   │
   ▼  云端高质量 TTS / 合规声纹混调（1.0x 原速，单次整段输出）
voice-raw.wav
   │
   ▼  FFmpeg 响度归一 (-16 LUFS, 48kHz) + 仅裁剪 >0.32s 死静音（绝不加速）
voice-48k.wav
   │
   ▼  本地 faster-whisper (small, int8, word_timestamps=True)
voice.words.json
   │
   ▼  align.py (difflib.SequenceMatcher 将 Whisper 时间戳映射回 script 原文)
timeline.json (精确 scenes / cues / 零错字逐词字幕)
```

### 3. 商用声音合规边界
- 严禁未经授权克隆第三方创作者或公众人物声音（《民法典》声音权保护风险）；
- 严禁将仅限学术非商许可的开源语音数据集直接用于商业号声纹底料；
- 采用 **本人真实授权声纹 + 云端官方商用音色 `timbre_weights` 混合**（例如 50% 本人 + 50% 官方沉稳声线），既保留个人真实语感与松弛呼吸，又获得接近播客主理人的清晰度与权威感，且版权链路清晰。

---

## 四、双模合体：真实录屏 + 零构建 HTML 透明叠加

面向代码演示、开源工具实测、终端运行这类强信任内容，我们定型的统一架构为：
- **纯代码模式**：`stage.html` 完整绘制背景、图表、动效与字幕；
- **录屏叠加模式（`--base rec.mp4`）**：
  1. `stage.html` 背景设为透明，Chromium 截图传 `omitBackground: true` 输出带 Alpha 通道的 PNG 管道；
  2. FFmpeg 同步读取本地真实录屏底片（按脚本分段裁剪/调速）与透明 HTML 管道，经 `overlay` 滤镜合成为最终成片；
  3. 当口播与录屏段落时长不一致时，严格执行：
     - 话更长：录屏段末帧定格（`tpad=stop_mode=clone`），绝不硬切黑屏或乱加速；
     - 录屏更长：在口播自然停顿处补静音（`apad`），让观众看清操作细节。

---

## 五、故意砍掉的过度设计（Anti-Overengineering）

在 30–120 秒单条短视频阶段，我们明确**不做**以下重机制，等真正遇到瓶颈再引入：
- 不做章节 SHA-1 增量渲染缓存（整条 40 秒视频全量重渲只需 20–45 秒，缓存失效带来的隐性 bug 成本高于重渲成本）；
- 不做 `-c:v copy` 分段视频硬拼接（容易踩 GOP 关键帧对齐、音画漂移、时间戳跳变坑）；
- 不做 7 项以上重型媒体质检管线（保留 `ffprobe` 时长/响度/像素格式核对 + `--proof` DOM 断言 + 关键帧拼图目视抽检）；
- 不提前把渲染脚本封装成通用 CLI 框架（遵守 Rule of Three：真实产出 3 条不同题材视频后，再提炼稳定公共库）。
