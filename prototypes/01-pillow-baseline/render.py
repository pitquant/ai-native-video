# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy"]
# ///
import argparse
import json
import math
import subprocess
import wave
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / '.render'
DATA = json.loads((ROOT.parents[1] / '16-free-market-data-api-top8/cards.json').read_text())
ITEMS = DATA['items']
COMBOS = DATA['slide2']['combos']
W, H, FPS, SR = 1080, 1440, 30, 48000
# 使用帧数表示镜头长度。120 BPM 下每拍恰好 15 帧。
SCENES = [('cover', 90), ('rank-1', 105), ('rank-3', 105), ('rank-5', 105),
          ('rank-7', 105), ('market-1', 120), ('market-3', 120), ('checks', 150)]
INK = '#18202b'
PAPER = '#f6f1e8'
ORANGE = '#ff884e'
MUTED = '#aab4be'
RED = '#ab411d'
MINT = '#a6e5cf'
POSITIONS = {
    'OpenBB': '全球股票、债券与宏观数据', 'ccxt': '100+ 加密交易所盘口与 K 线',
    'yfinance': '免 Key 取美股、ETF 与期权', 'AKShare': 'A 股、港美股、期货与宏观数据',
    'TuShare': '国内行情与历史财报', 'easyquotation': 'A 股实时盘口快照',
    'efinance': 'ETF、公募基金与可转债行情', 'Ashare': '5KB 双源日线与分钟线',
}
PAIR_DETAIL = ['历史日线搭配分钟线', '历史价格接入投研终端', '实时盘口搭配基金历史行情', '交易所行情搭配全球宏观数据']


@lru_cache(maxsize=None)
def font(family, size):
    files = {'zh': '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
             'heavy': '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
             'latin': '/usr/share/fonts/truetype/ubuntu/Ubuntu-B.ttf',
             'mono': '/usr/share/fonts/truetype/ubuntu/UbuntuMono-R.ttf'}
    return ImageFont.truetype(files[family], size, index=2 if family in ('zh', 'heavy') else 0)


def text(draw, x, y, words, size, color, family='zh', anchor='lt'):
    draw.text((x, y), words, font=font(family, size), fill=color, anchor=anchor,
              stroke_width=0)


def ledger(draw, left, right, dark=False):
    tone = MUTED if dark else '#52606a'
    text(draw, 76, 80, left, 33, tone, 'mono')
    text(draw, 1004, 80, right, 33, tone, 'mono', 'rt')
    draw.line((76, 142, 1004, 142), fill=tone, width=2)


def star_layer(seconds, side, count=32):
    # 以八折对称的等高线形成开源库封面的星章，每条线的相位随时间连续变化。
    scale = 2
    canvas = Image.new('RGBA', (side * scale, side * scale))
    draw = ImageDraw.Draw(canvas)
    center = side * scale / 2
    theta = np.linspace(0, math.tau, 241)
    for ring in range(count):
        q = ring / (count - 1)
        phase = .65 * q + .19 * seconds
        radius = (.33 + .61 * q) * (1 + .09 * np.cos(8 * (theta - phase)))
        radius *= center * .91
        xy = np.stack([center + radius * np.cos(theta), center + radius * np.sin(theta)], axis=1)
        tint = .5 + .5 * math.sin(q * 9 - seconds * .8)
        rgb = (255, int(120 + 108 * tint), int(73 + 115 * tint))
        draw.line([tuple(pt) for pt in xy.tolist()], fill=rgb, width=max(2, side//150)*scale, joint='curve')
    return canvas.resize((side, side), Image.Resampling.LANCZOS)


@lru_cache(maxsize=1)
def cover_base():
    img = Image.new('RGB', (W, H), INK)
    d = ImageDraw.Draw(img)
    ledger(d, 'GitHub  /  OPEN SOURCE', '2026.12.06', True)
    text(d, 70, 221, '免费开源', 139, PAPER, 'heavy')
    text(d, 65, 391, '量化行情源', 169, PAPER, 'heavy')
    text(d, 76, 829, '原帖标注', 38, MUTED)
    text(d, 70, 919, '19.9', 133, ORANGE, 'latin')
    text(d, 76, 1060, '万颗星', 59, ORANGE, 'heavy')
    d.line((76, 1181, 432, 1181), fill='#626972', width=2)
    text(d, 76, 1210, f'逐项合计 {sum(v["stars"] for v in ITEMS):,} ★', 34, PAPER)
    return img


def cover(frame):
    img = cover_base().copy()
    star = star_layer(frame/FPS, 575)
    img.paste(star, (449, 646), star)
    d = ImageDraw.Draw(img)
    text(d, 736, 936, '8', 150, PAPER, 'latin', 'mm')
    text(d, 736, 1242, '个开源库', 38, MUTED, 'zh', 'mt')
    return img


def ease(frame, length):
    t = min(1, max(0, frame / length))
    return 1 - (1 - t) ** 3


@lru_cache(maxsize=4)
def rank_base(first):
    img = Image.new('RGB', (W, H), PAPER)
    d = ImageDraw.Draw(img)
    ledger(d, 'GitHub  /  STARS', '2026.12.06')
    text(d, 72, 224, '开源行情榜', 103, INK, 'heavy')
    text(d, 76, 375, '按 GitHub 星数排序', 43, '#53606b')
    for idx, item in enumerate(ITEMS):
        height = round(133 * item['stars'] / ITEMS[0]['stars'])
        x = 724 + idx*35
        d.rectangle((x, 405-height, x+22, 405), fill=RED if first <= idx < first+2 else '#c7c5be')
    for slot, item in enumerate(ITEMS[first:first+2]):
        y = 495 + slot * 395
        d.line((76, y, 1004, y), fill='#bdbbb5', width=2)
        text(d, 76, y+55, f'{first+slot+1:02}', 66, RED, 'mono')
        text(d, 185, y+47, item['name'], 85, INK, 'latin')
        text(d, 187, y+166, POSITIONS[item['name']], 48, INK)
        d.rectangle((187, y+292, 710, y+301), fill='#d8d6cd')
        text(d, 1004, y+274, f'{item["stars"]:,} ★', 42, RED, 'heavy', 'rt')
    return img


def ranking(frame, first):
    img = rank_base(first).copy()
    d = ImageDraw.Draw(img)
    for slot, item in enumerate(ITEMS[first:first+2]):
        y = 787 + slot*395
        local = frame - slot*45
        length = max(1, round(523 * item['stars'] / ITEMS[0]['stars'] * ease(local, 15)))
        d.rectangle((187, y, 187+length, y+9), fill=RED)
        if 0 <= local < 52:
            weight = min(ease(local, 6), ease(52-local, 6))
            radius = round(14*weight)
            d.ellipse((103-radius,y-radius,103+radius,y+radius), fill=RED)
    return img


@lru_cache(maxsize=2)
def pair_base(first):
    img = Image.new('RGB', (W, H), INK)
    d = ImageDraw.Draw(img)
    ledger(d, 'PYTHON  /  PAIRS', f'{first+1:02}–{first+2:02} / 04', True)
    text(d, 72, 225, '按场景选搭配', 105, PAPER, 'heavy')
    for slot, combo in enumerate(COMBOS[first:first+2]):
        y = 458 + slot * 399
        d.line((76,y,1004,y), fill='#53606b', width=2)
        text(d, 76, y+48, combo['scene'], 57, MINT, 'heavy')
        a, b = combo['stack'].split(' + ')
        end_a = 75 + font('latin', 62).getlength(a)
        text(d, 75, y+153, a, 62, PAPER, 'latin')
        text(d, end_a+20, y+145, '+', 68, ORANGE, 'mono')
        text(d, end_a+81, y+153, b, 62, PAPER, 'latin')
        text(d, 76, y+256, PAIR_DETAIL[first+slot], 42, MUTED)
    return img


def pair(frame, first):
    img = pair_base(first).copy()
    d = ImageDraw.Draw(img)
    for slot in (0, 1):
        y = 531 + slot * 399
        start, end = 816, 993
        progress = ease(frame-slot*60, 22)
        d.line((start,y,end,y), fill='#43545a', width=4)
        d.line((start,y,start+(end-start)*progress,y), fill=MINT, width=4)
        for x in (start, end):
            d.ellipse((x-9,y-9,x+9,y+9), fill=MINT if x == start or progress == 1 else INK, outline=MINT, width=3)
    return img


@lru_cache(maxsize=1)
def check_base():
    img = Image.new('RGB', (W, H), '#f8cfaa')
    d = ImageDraw.Draw(img)
    ledger(d, 'BACKTEST  /  DATA', '02 CHECKS')
    text(d, 72, 211, '多年回测前', 110, INK, 'heavy')
    text(d, 76, 362, '先核对两件事', 70, RED, 'heavy')
    for i, (title, detail) in enumerate([('补齐退市股', '把后来退市的股票也算进去。'), ('统一复权方式', '整段历史价格使用同一种复权方式。')]):
        y = 540 + i*294
        d.line((76,y,1004,y), fill='#ae8f73', width=2)
        text(d, 76, y+50, f'0{i+1}', 58, RED, 'mono')
        text(d, 184, y+45, title, 76, INK, 'heavy')
        text(d, 186, y+155, detail, 44, INK)
    return img


def checks(frame):
    img = check_base().copy()
    d = ImageDraw.Draw(img)
    offset = round(33*(1-ease(frame-24, 12)))
    if frame >= 24:
        d.rounded_rectangle((76,1151+offset,1004,1280+offset), radius=12, fill=INK)
        text(d, 540, 1216+offset, '漏掉任何一项，回测结果都可能虚高。', 43, PAPER, 'heavy', 'mm')
    return img


def scene_frame(name, frame):
    if name == 'cover':
        return cover(frame)
    if name.startswith('rank-'):
        return ranking(frame, int(name[5:])-1)
    if name.startswith('market-'):
        return pair(frame, int(name[7:])-1)
    return checks(frame)


def encode(index):
    name, length = SCENES[index]
    cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}',
           '-r', str(FPS), '-i', '-', '-an', '-c:v', 'libx264', '-threads', '3', '-crf', '17',
           '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_trc', 'bt709',
           '-color_primaries', 'bt709', '-vf', 'scale=out_color_matrix=bt709', str(CACHE / (name+'.mp4'))]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        head = None
        if index > 0:
            prev, prev_len = SCENES[index-1]
            head = scene_frame(prev, prev_len-1)
        for frame in range(length):
            img = scene_frame(name, frame)
            if head is not None and frame < 9:
                # 前一镜向左推开，新镜从右侧显露。书页边线和音轨切点共用第一帧。
                edge = round(W*(1-ease(frame+1,9)))
                if edge:
                    img.paste(head.crop((W-edge,0,W,H)), (0,0))
                    ImageDraw.Draw(img).rectangle((edge-5,0,edge,H), fill=ORANGE)
            encoder.stdin.write(img.tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError(f'FFmpeg failed on {name}')


def score():
    duration = sum(length for _, length in SCENES) / FPS
    audio = np.zeros((round(duration*SR), 2))
    rng = np.random.default_rng(803)
    def add(start, signal, pan=0):
        pos = round(start*SR)
        samples = signal[:max(0, len(audio)-pos)]
        audio[pos:pos+len(samples)] += samples[:,None] * np.array([1-pan,1+pan])[None,:]
    def notes(start, pitches, length, level, decay, pan=0, bell=False):
        t = np.arange(round(length*SR))/SR
        envelope = np.minimum(t/.012,1)*np.exp(-decay*t)*np.minimum((length-t)/.07,1)
        for pitch in pitches:
            phase = math.tau * 440 * 2**((pitch-69)/12) * t
            tone = np.sin(phase + (.7*np.exp(-5*t) if bell else .14)*np.sin(phase*2))
            add(start, level*envelope*tone, pan)
    chords = [(38,[53,57,60,64]), (43,[53,58,62,65]), (34,[50,53,57,60]), (33,[52,55,59,62])]
    for beat in range(round(duration*2)):
        start = beat/2
        root, pitches = chords[(beat//8)%4]
        t = np.arange(round(.28*SR))/SR
        if beat < 53 or beat % 2 == 0:
            add(start, .46*np.sin(math.tau*(48*t+1.6*(1-np.exp(-32*t))))*np.exp(-15*t)*np.minimum(t/.003,1))
        if beat%2:
            t = np.arange(round(.13*SR))/SR
            noise = rng.normal(size=len(t))
            add(start, .105*(noise-np.roll(noise,1))*np.exp(-37*t)*np.minimum(t/.004,1), .1)
        for off in (.25, .375) if beat%4==3 else (.25,):
            t = np.arange(round(.062*SR))/SR
            noise = rng.normal(size=len(t))
            add(start+off, .047*(noise-np.roll(noise,1))*np.exp(-64*t), -.19)
        if beat%2 == 0:
            notes(start+.03,[root],.8,.28,3)
        if beat%4 == 0:
            notes(start+.025,pitches,1.9,.057,.95,-.14)
        if beat%4 in (0,1,3):
            tone = pitches[(beat//2+beat%4)%4]+12
            notes(start+.25,[tone],.6,.13,6,.28,True)
            notes(start+.625,[tone],.35,.032,8,-.36,True)
    end = 0
    for _, frames in SCENES[:-1]:
        end += frames/FPS
        t = np.arange(round(.15*SR))/SR
        noise = rng.normal(size=len(t))
        add(end-.15, .08*np.sin(np.pi*t/.15)**2*(noise-np.roll(noise,1)), -.12)
        notes(end, [83,90], .37, .069, 8, .22, True)
    audio[-SR:] *= np.linspace(1,0,SR)[:,None]
    audio = .86*np.tanh(1.75*audio)
    with wave.open(str(CACHE/'score.wav'), 'wb') as wav:
        wav.setparams((2,2,SR,0,'NONE',''))
        wav.writeframes((audio*32767).astype('<i2').tobytes())


def assemble():
    index_file = CACHE/'scenes.txt'
    index_file.write_text(''.join(f"file '{name}.mp4'\n" for name,_ in SCENES))
    subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',str(index_file),
                    '-i',str(CACHE/'score.wav'),'-c:v','copy','-c:a','aac','-b:a','192k',
                    '-movflags','+faststart',str(ROOT/'final.mp4')],check=True)


def contact():
    sheet = Image.new('RGB', (3*292,3*415), '#252c35')
    d = ImageDraw.Draw(sheet)
    for i, stamp in enumerate([0,5.5,9,12.5,16,20,24,25.6,29]):
        raw = subprocess.check_output(['ffmpeg','-v','error','-ss',str(stamp),'-i',str(ROOT/'final.mp4'),
                                      '-frames:v','1','-vf','scale=279:372','-f','rawvideo','-pix_fmt','rgb24','-'])
        x, y = i%3*292+6, i//3*415+5
        sheet.paste(Image.frombytes('RGB',(279,372),raw), (x,y))
        text(d,x,y+378,f'{stamp:04.1f} s',21,'#e7ded1','mono')
    sheet.save(ROOT/'keyframes.png')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--scene', choices=[name for name,_ in SCENES])
    parser.add_argument('--preview', action='store_true')
    args = parser.parse_args()
    CACHE.mkdir(exist_ok=True)
    if args.preview:
        sheet = Image.new('RGB',(4*270,2*360))
        for i,(name,_) in enumerate(SCENES):
            sheet.paste(scene_frame(name,45).resize((270,360),Image.Resampling.LANCZOS), (i%4*270,i//4*360))
        sheet.save(CACHE/'preview.png')
    else:
        for i,(name,_) in enumerate(SCENES):
            if args.scene is None or name == args.scene or (i and SCENES[i-1][0] == args.scene):
                encode(i)
        score()
        assemble()
        contact()
