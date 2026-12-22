"""片尾的尾声：原曲第 25 小节第 1 拍一收就没声了，听着像被掐断（用户 2026-12-22）。
拿原曲自己第 13 小节起的间奏接在后面，低通一路往下压、混响一路变多、音量一路淡掉，像音乐也埋进了雪里。

用法：python 远去尾声.py <原曲.wav> <输出.wav>    要 numpy、scipy、soundfile
第 0 个采样对准第 25 小节第 1 拍。间奏比片尾早 12 小节，波形互相关量出来还要再早 3.4 毫秒。
"""
import sys

import numpy as np
import soundfile as sf
from scipy.interpolate import PchipInterpolator
from scipy.signal import fftconvolve

BAR = 240 / 92.436
START = 0.264 + 12 * BAR - 0.00345
LONG = 4.2
# 秒 → 音量（dB）、低通截止（Hz）、混响占几成
GAIN = ([0, 0.7, 1.4, 2.2, 3, 3.7, LONG], [0, -1, -3, -7.5, -14, -25, -50])
CUTOFF = ([0, 0.7, 1.4, 2.2, 3.1, LONG], [9000, 3600, 1900, 1000, 600, 380])
WET = ([0, 1.4, 3.1, LONG], [0.08, 0.3, 0.6, 0.7])


def sweep_lowpass(x, rate):
    """截止频率随时间走的低通：短时傅里叶逐帧乘一条 18 dB/倍频程的曲线再叠回去"""
    size, hop = 4096, 1024
    window = np.sqrt(np.hanning(size + 1)[:-1])
    padded = np.concatenate([np.zeros(size), x, np.zeros(size * 2)])
    out, weight = np.zeros_like(padded), np.zeros_like(padded)
    freq = np.fft.rfftfreq(size, 1 / rate)
    cutoff = PchipInterpolator(CUTOFF[0], np.log(CUTOFF[1]))
    for i in range(0, len(padded) - size, hop):
        at = np.clip((i + size / 2 - size) / rate, 0, LONG)
        shape = 1 / np.sqrt(1 + (freq / np.exp(cutoff(at))) ** 6)
        out[i : i + size] += np.fft.irfft(np.fft.rfft(padded[i : i + size] * window) * shape, size) * window
        weight[i : i + size] += window**2
    return (out / np.maximum(weight, 1e-6))[size : size + len(x)]


def hall(rate, seed):
    """混响：三秒衰减 60 dB 的噪声，高频先没"""
    t = np.arange(int(rate * 3)) / rate
    noise = np.random.default_rng(seed).standard_normal(len(t)) * 10 ** (-3 * t / 3) * np.clip((t - 0.02) / 0.03, 0, 1)
    spectrum = np.fft.rfft(noise)
    noise = np.fft.irfft(spectrum / np.sqrt(1 + (np.fft.rfftfreq(len(noise), 1 / rate) / 2500) ** 2), len(noise))
    return noise / np.sqrt((noise**2).sum())


def main(source, target):
    song, rate = sf.read(source, always_2d=True)
    first = int(round(START * rate))
    piece = song[first : first + int(LONG * rate)]
    t = np.arange(len(piece)) / rate
    wet = PchipInterpolator(*WET)(t)
    gain = 10 ** (PchipInterpolator(*GAIN)(t) / 20) * np.clip(t / 0.004, 0, 1) * np.clip((LONG - t) / 0.3, 0, 1)
    out = np.empty_like(piece)
    for side in range(piece.shape[1]):
        dry = sweep_lowpass(piece[:, side], rate)
        far = fftconvolve(dry, hall(rate, side + 1))[: len(dry)]
        out[:, side] = (dry * (1 - wet) + far * wet) * gain
    sf.write(target, out, rate, subtype="PCM_24")


if __name__ == "__main__":
    main(*sys.argv[1:3])
