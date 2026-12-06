"""把克隆口播的 Whisper 词级时间戳对齐到口播原文，生成 timeline.json。

字幕文字只来自 script 原文；Whisper 的识别文字只用来找时间（它有同音字误差）。
"""
import difflib
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).parent
PLAN = json.loads((ROOT / "plan.json").read_text())
SENTENCE = re.compile(r"[^。？！；]+[。？！；]?")
TOKEN = re.compile(r"[A-Za-z]+|\d+|[\u4e00-\u9fff]")
SCENE_LEAD = 0.35


def normalize(text):
    return [char.lower() for char in text if char.isalnum()]


def whisper_chars(words):
    """把每个 Whisper 词的时长平均分给它的每个字符。"""
    chars, times = [], []
    for word in words:
        letters = normalize(word["word"])
        step = (word["end"] - word["start"]) / max(len(letters), 1)
        for index, letter in enumerate(letters):
            chars.append(letter)
            times.append((word["start"] + index * step, word["start"] + (index + 1) * step))
    return chars, times


def script_char_times(script, words):
    """返回 script 每个字符位置的 (start, end)；标点和空格为 None。"""
    positions = [index for index, char in enumerate(script) if char.isalnum()]
    script_chars = [script[index].lower() for index in positions]
    heard_chars, heard_times = whisper_chars(words)
    matched = [None] * len(positions)
    matcher = difflib.SequenceMatcher(a=script_chars, b=heard_chars, autojunk=False)
    for tag, a_start, a_end, b_start, b_end in matcher.get_opcodes():
        if tag not in ("equal", "replace"):
            continue
        if a_end - a_start == b_end - b_start:
            matched[a_start:a_end] = heard_times[b_start:b_end]
            continue
        span_start, span_end = heard_times[b_start][0], heard_times[b_end - 1][1]
        step = (span_end - span_start) / (a_end - a_start)
        for offset in range(a_end - a_start):
            matched[a_start + offset] = (span_start + offset * step, span_start + (offset + 1) * step)
    fill_gaps(matched)
    times = [None] * len(script)
    for slot, index in enumerate(positions):
        times[index] = matched[slot]
    return times


def fill_gaps(matched):
    """Whisper 漏听的字，在前后已对上的字之间均匀插值。"""
    index = 0
    while index < len(matched):
        if matched[index] is not None:
            index += 1
            continue
        gap_end = index
        while matched[gap_end] is None:
            gap_end += 1
        left = matched[index - 1][1] if index else 0.0
        right = matched[gap_end][0]
        step = (right - left) / (gap_end - index)
        for offset in range(gap_end - index):
            matched[index + offset] = (left + offset * step, left + (offset + 1) * step)
        index = gap_end


def build_lines(script, times):
    lines = []
    for match in SENTENCE.finditer(script):
        text = match.group().strip()
        base = match.start() + match.group().index(text)
        tokens = []
        for token in TOKEN.finditer(text):
            first, last = times[base + token.start()], times[base + token.end() - 1]
            tokens.append({"start": round(first[0], 3), "end": round(last[1], 3), "char": token.start(), "charEnd": token.end()})
        lines.append({"text": text, "start": tokens[0]["start"], "end": tokens[-1]["end"], "words": tokens})
    return lines


def main():
    voice = json.loads(Path(PLAN["words"]).read_text())
    script = voice["script"]
    times = script_char_times(script, voice["words"])
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", PLAN["audio"]],
                           capture_output=True, text=True, check=True)
    duration = round(float(probe.stdout) + PLAN["tail"], 3)

    cursor, cues = 0, {}
    for phrase, name in PLAN["cues"]:
        cursor = script.index(phrase, cursor)
        cues[name] = round(times[cursor][0], 3)
    starts = [0.0]
    for scene in PLAN["scenes"][1:]:
        anchor = script.index(scene["from"])
        starts.append(round(times[anchor][0] - scene.get("lead", SCENE_LEAD), 3))
    scenes = [{"id": scene["id"], "start": start, "end": end}
              for scene, start, end in zip(PLAN["scenes"], starts, starts[1:] + [duration])]

    timeline = {"audio": PLAN["audio"], "duration": duration, "scenes": scenes, "cues": cues, "lines": build_lines(script, times)}
    (ROOT / "timeline.json").write_text(json.dumps(timeline, ensure_ascii=False, indent=1))
    print(json.dumps({"duration": duration, "scenes": scenes, "cues": cues}, ensure_ascii=False))


if __name__ == "__main__":
    main()
