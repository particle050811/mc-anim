"""配音候选的复核：每项量一种东西，可插拔，按名字取（同 后端/ 的做法）。anim voice gen 出完候选跑默认的本机项，anim voice review 单独跑。

本机、免费（默认跑）：
  起伏  音高（Praat 自相关基频）和响度（50 ms 帧 RMS）起伏有多大：棒读的句子跨度小
  音色  Resemblyzer 说话人向量和角色参考音频的余弦相似度
外部、付费（只留接口和 dry-run，用户 11-23 定不启用；anim 那边要 --allow-paid）：
  听写  Qwen3-ASR + Gemini 听写，去标点比字，带声调拼音一样也算对（比字的规则是本机的纯函数，见 比字）
  语气  几个候选放一起让 Gemini 按台词的「语气」打分，正反两个顺序取平均

出处：旧项目 7d077904 参考模型库/工具/配音/语气.py（pitch_loudness_stats、speaker_similarity、rank_candidates）、听写.py（normalize、pinyin_tones），数值照搬。
依赖在 pyproject.toml 的 voice-review 组（torch），anim 用 uv run --group voice-review 跑；只用 比字 的不用装。
"""
from __future__ import annotations

import os
import re
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import ClassVar

# 旧项目 生成台词.py 的 MIN_TIMBRE_SIMILARITY：FireRed 用原参考克隆的在 0.85～0.94，低于它的候选不要。只记提示不挡：
# 一两秒的短句普遍偏低（7-黄叛-受死 用户认可的现成品也只有 0.836），要和报告里的现成品比着看
TIMBRE_MIN = 0.85


@dataclass
class ReviewRequest:
    """一个要复核的 wav。参考音频是这个角色的音色参考（音色项用）"""

    wav: str
    id: str = ''
    spoken: str = ''
    language: str = '中文'
    tone: str = ''
    参考音频: str = ''


class ReviewItem:
    名: ClassVar[str] = ''
    说明: ClassVar[str] = ''
    cloud: ClassVar[bool] = False
    paid: ClassVar[bool] = False

    def missing_items(self) -> list[str]:
        """跑不了的原因（包、密钥），空表示能跑；不联网、不加载模型"""
        return []

    def describe(self, requests: list[ReviewRequest]) -> dict:
        """dry-run：要做的事（外部项写要发出去的东西，不含音频字节）"""
        return {'项': self.名, '请求': [asdict(q) for q in requests]}

    def review(self, requests: list[ReviewRequest]) -> list[dict]:
        """和 请求们 一一对应的结果"""
        raise NotImplementedError


def _has_packages(*names: str) -> list[str]:
    import importlib.util

    missing = [n for n in names if importlib.util.find_spec(n) is None]
    return [f'没装 {"、".join(missing)}（uv run --group voice-review）'] if missing else []


class Fluctuation(ReviewItem):
    名 = '起伏'
    说明 = '音高跨度、标准差（半音）和响度跨度（dB）：棒读的跨度小'

    def missing_items(self) -> list[str]:
        return _has_packages('numpy', 'librosa', 'parselmouth')

    def review(self, requests: list[ReviewRequest]) -> list[dict]:
        return [measure_pitch_loudness(q.wav) for q in requests]


class Timbre(ReviewItem):
    名 = '音色'
    说明 = f'Resemblyzer 和角色参考音频的相似度（低于 {TIMBRE_MIN} 记提示）'

    def missing_items(self) -> list[str]:
        return _has_packages('numpy', 'resemblyzer')

    def review(self, requests: list[ReviewRequest]) -> list[dict]:
        import warnings

        with warnings.catch_warnings():  # resemblyzer 依赖的 webrtcvad 一 import pkg_resources 就报弃用
            warnings.simplefilter('ignore', UserWarning)
            from resemblyzer import VoiceEncoder, preprocess_wav  # pyright: ignore[reportMissingImports]

        enc = VoiceEncoder(device='cpu', verbose=False)
        reference_vectors: dict[str, object] = {}
        out = []
        for q in requests:
            if not q.参考音频:
                out.append({'说明': '没给参考音频'})
                continue
            if q.参考音频 not in reference_vectors:
                reference_vectors[q.参考音频] = enc.embed_utterance(preprocess_wav(q.参考音频))
            s = _cosine(reference_vectors[q.参考音频], enc.embed_utterance(preprocess_wav(q.wav)))
            out.append({'相似度': s, **({'提示': f'低于旧项目挑候选的下限 {TIMBRE_MIN}'} if s < TIMBRE_MIN else {})})
        return out


class ExternalReviewItem(ReviewItem):
    """付费的外部复核：只有 dry-run。用户 11-23 定不启用（付费、把候选音频发出去）；以后要启用再照旧项目的 听写.py、语气.py 接上"""

    cloud = True
    paid = True
    key_files: ClassVar[tuple[str, ...]] = ()

    def missing_items(self) -> list[str]:
        missing = [f'没有密钥 {p}' for p in self.key_files if not Path(os.path.expanduser(p)).is_file()]
        return missing + ['还没接（付费，用户 11-23 定不启用）']

    def review(self, requests: list[ReviewRequest]) -> list[dict]:
        raise SystemExit(f'{self.名} 还没接：付费复核用户 11-23 定不启用（anim voice review --items {self.名} --dry-run 能看要发什么）')


class Dictation(ExternalReviewItem):
    名 = '听写'
    说明 = 'Qwen3-ASR（百炼 qwen3-asr-flash）听写，对不上再让 Gemini 听，去标点比字（同音也算对）'
    key_files = ('~/.config/dashscope/api_key', '~/.config/grsai/api_key')

    def describe(self, requests: list[ReviewRequest]) -> dict:
        return {'项': self.名, '发': [{'qwen3-asr-flash': f'<{q.wav}>', '然后 gemini-3.8-flash（对不上时）': f'<{q.wav}>', '比字': q.spoken} for q in requests]}


class Tone(ExternalReviewItem):
    名 = '语气'
    说明 = '同一句的几个候选一起交给 Gemini，按台词的「语气」打 1～10 分，正反两个顺序各听一轮取平均'
    key_files = ('~/.config/grsai/api_key',)

    def describe(self, requests: list[ReviewRequest]) -> dict:
        by_sentence: dict[str, list[ReviewRequest]] = {}
        for q in requests:
            by_sentence.setdefault(q.id, []).append(q)
        return {'项': self.名, '发': [{'gemini-3.8-flash': [f'<{q.wav}>' for q in qs], '台词': qs[0].spoken, '语气': qs[0].tone, '轮': 2} for qs in by_sentence.values()]}


def review_table() -> dict[str, type[ReviewItem]]:
    return {c.名: c for c in (Fluctuation, Timbre, Dictation, Tone)}


DEFAULT_ITEMS = ('起伏', '音色')


def get_item(item_name: str) -> ReviewItem:
    review_map = review_table()
    if item_name not in review_map:
        raise SystemExit(f'没有复核项「{item_name}」，有：{"、".join(review_map)}')
    return review_map[item_name]()


# ---------- 量法（照旧项目 语气.py） ----------


def _cosine(a, b) -> float:
    import numpy as np  # pyright: ignore[reportMissingImports]

    return round(float(np.dot(a, b) / np.linalg.norm(a) / np.linalg.norm(b)), 3)


def measure_pitch_loudness(wav: str) -> dict:
    """音高（Praat 自相关基频，有声帧，半音）p5–p95 跨度、标准差；响度（50 ms 帧 RMS，最响往下 40 dB 内）p10–p90 跨度。有声帧不到 5 个返回 {}"""
    import librosa  # pyright: ignore[reportMissingImports]
    import numpy as np  # pyright: ignore[reportMissingImports]
    import parselmouth  # pyright: ignore[reportMissingImports]

    y, sr = librosa.load(wav, sr=16000)
    f = parselmouth.Sound(y, sr).to_pitch_ac(time_step=0.01, pitch_floor=60, pitch_ceiling=700).selected_array['frequency']
    f = f[f > 0]
    if len(f) < 5:
        return {}
    st = 12 * np.log2(f / np.median(f))
    rms = librosa.feature.rms(y=y, frame_length=800, hop_length=400)[0]
    db = 20 * np.log10(rms + 1e-9)
    db = db[db > db.max() - 40]
    return {'基频中位Hz': round(float(np.median(f)), 1), '音高跨度st': round(float(np.percentile(st, 95) - np.percentile(st, 5)), 1),
            '音高标准差st': round(float(st.std()), 2), '响度跨度dB': round(float(np.percentile(db, 90) - np.percentile(db, 10)), 1)}


# ---------- 比字（听写接上后用；纯函数） ----------

# 去掉标点、空白、语气记号（↗↘）、大小写；外来词按同一个写法；儿化的「儿」听写常不写；叹词「诶」两个 ASR 都写成「哎」；「哒」念 da
VARIANT_SPELLINGS = [('sama', '萨玛'), ('萨马', '萨玛'), ('撒玛', '萨玛'), ('哪儿', '哪'), ('哎', '诶'), ('欸', '诶'), ('唉', '诶'), ('哒', 'da')]


def canonicalize(s: str) -> str:
    s = s.lower()
    # 日文：平假名换成片假名，促音「ッ」、长音「ー」听写时常漏，比字时去掉
    s = ''.join(chr(ord(c) + 0x60) if 'ぁ' <= c <= 'ゖ' else c for c in s).replace('ッ', '').replace('ー', '')
    s = re.sub(r'[\s，。！？、…—,.!?~～↗↘「」“”"\'：:；;（）()·•]', '', s)
    for variant, canonical in VARIANT_SPELLINGS:
        s = s.replace(variant, canonical)
    return s


def pinyin_with_tone(s: str) -> str:
    from pypinyin import Style, lazy_pinyin  # pyright: ignore[reportMissingImports]

    return ' '.join(lazy_pinyin(canonicalize(s), style=Style.TONE3, neutral_tone_with_five=True))


def compare_chars(text: str, transcripts: list[str]) -> dict:
    """任一份听写去标点后一字不差算过；字不同但带声调拼音一样（录音分不出同音字）也算过，记 同音"""
    if any(canonicalize(t) == canonicalize(text) for t in transcripts):
        return {'过': True}
    if pinyin_with_tone(text) in {pinyin_with_tone(t) for t in transcripts}:
        return {'过': True, '同音': True}
    return {'过': False}


def run_review(item_names: list[str], requests: list[ReviewRequest], describe_only: bool = False) -> dict:
    """{项名: 结果们}；只描述 时 {项名: {缺, 描述}}。缺东西的项不跑，结果里写 缺"""
    out: dict = {}
    for item_name in item_names:
        item = get_item(item_name)
        missing = item.missing_items()
        if describe_only:
            out[item_name] = {'缺': missing, '描述': item.describe(requests)}
        elif missing:
            out[item_name] = {'缺': missing}
        else:
            out[item_name] = {'result': item.review(requests)}
    return out
