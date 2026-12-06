// 虚拟时钟渲染壳：stage.html 暴露纯函数 render(t)，这里多页并行 seek + 截图，按帧序直接管道喂给 FFmpeg。
// 用法：
//   python3 align.py && node render.mjs   全片 -> final.mp4 + keyframes.png
//   node render.mjs --still 0,4.5         只出指定时刻的静帧到 stills/，改完一处秒级验片
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import { execFileSync, spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const CHROME = process.env.CHROME_PATH || undefined;
const CARDS = process.env.CARDS_JSON || path.resolve(ROOT, '../../samples/cards.json');
const FPS = 30;
const WORKERS = 8;
// 快的页面最多领先写入进度这么多帧，避免乱序帧堆在内存里
const WINDOW = WORKERS * 4;

const cards = JSON.parse(fs.readFileSync(CARDS, 'utf8'));
const timeline = JSON.parse(fs.readFileSync(path.join(ROOT, 'timeline.json'), 'utf8'));

async function openStage() {
  // 每页独占一个浏览器进程：共用一个浏览器时截图会在同一个 GPU 进程里排队
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto(`file://${ROOT}/stage.html`);
  await page.evaluate(([cardData, timelineData]) => window.init(cardData, timelineData), [cards, timeline]);
  const cdp = await page.context().newCDPSession(page);
  return { browser, page, cdp };
}

async function shoot(stage, time) {
  await stage.page.evaluate((value) => window.render(value), time);
  const { data } = await stage.cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
  return Buffer.from(data, 'base64');
}

function keyframeTimes() {
  const { cues, duration } = timeline;
  return [
    ['封面首帧', 0],
    ['20万星', cues.total + 0.6],
    ['排行4', cues.item3 + 0.6],
    ['排行8', cues.item7 + 0.9],
    ['够用', cues.enough + 0.6],
    ['核对复权', cues.check1 + 0.5],
    ['假曲线', cues.fake + 0.4],
    ['发问', cues.ask + 0.9],
    ['末帧', duration - 1 / FPS],
  ];
}

function contactSheet(video) {
  const sheetDir = path.join(ROOT, 'stills', 'sheet');
  fs.rmSync(sheetDir, { recursive: true, force: true });
  fs.mkdirSync(sheetDir, { recursive: true });
  keyframeTimes().forEach(([label, time], index) => {
    const caption = `${label} ${time.toFixed(2)}s`;
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', time.toFixed(3), '-i', video, '-frames:v', '1',
      '-vf', `scale=360:640,drawtext=fontfile=/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc:text='${caption}':x=10:y=h-th-16:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=6`,
      path.join(sheetDir, `${index}.png`)]);
  });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(sheetDir, '%d.png'),
    '-vf', 'tile=3x3:padding=8:margin=8:color=0x222222', '-frames:v', '1', path.join(ROOT, 'keyframes.png')]);
}

async function renderStills(times) {
  const stage = await openStage();
  fs.mkdirSync(path.join(ROOT, 'stills'), { recursive: true });
  for (const time of times) fs.writeFileSync(path.join(ROOT, 'stills', `t${time.toFixed(2)}.png`), await shoot(stage, time));
  await stage.browser.close();
}

async function renderFull() {
  const total = Math.round(timeline.duration * FPS);
  const video = path.join(ROOT, 'final.mp4');
  const encoder = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-i', timeline.audio,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', String(FPS),
    '-af', 'apad', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-t', String(timeline.duration),
    '-movflags', '+faststart', video], { stdio: ['pipe', 'inherit', 'inherit'] });
  const encoded = once(encoder, 'close');
  const pending = new Map();
  let next = 0;
  const flush = async () => {
    while (pending.has(next)) {
      const buffer = pending.get(next);
      pending.delete(next);
      next += 1;
      if (!encoder.stdin.write(buffer)) await once(encoder.stdin, 'drain');
    }
  };
  const started = Date.now();
  await Promise.all(Array.from({ length: WORKERS }, async (_, worker) => {
    const stage = await openStage();
    for (let frame = worker; frame < total; frame += WORKERS) {
      while (frame - next > WINDOW) await new Promise((resolve) => setTimeout(resolve, 5));
      pending.set(frame, await shoot(stage, frame / FPS));
      await flush();
    }
    await stage.browser.close();
  }));
  encoder.stdin.end();
  const [code] = await encoded;
  if (code !== 0) throw new Error(`ffmpeg 退出码 ${code}`);
  console.log(`${total} 帧渲染+编码 ${((Date.now() - started) / 1000).toFixed(1)}s`);
  contactSheet(video);
}

const stillIndex = process.argv.indexOf('--still');
if (stillIndex > 0) {
  const arg = process.argv[stillIndex + 1];
  const times = arg === 'keys' ? keyframeTimes().map(([, time]) => time) : arg.split(',').map(Number);
  await renderStills(times);
} else {
  await renderFull();
}
