// 验证省掉磁盘中转后仍保留 24 位 PCM 量化。用非整秒、左右声道不同的输入，连同 AAC 首尾裁样一起比较。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { config } from '../环境/配置.ts';
import { runCapture } from '../环境/子进程.ts';
import { compressShareAudio, normalizeFilmSound, shareAudioKbps } from './成片.ts';

const ffmpeg = config('ffmpeg');
const available = spawnSync(ffmpeg, ['-version']).status === 0;

it.skipIf(!available)('正片和分享版不写中间 WAV，成品与两步转码逐字节相同', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-成片声音-'));
  try {
    const source = path.join(dir, '输入.flac');
    runCapture([ffmpeg, '-v', 'error', '-f', 'lavfi', '-i', 'aevalsrc=0.26*sin(997*2*PI*t)|0.17*sin(523*2*PI*t):s=48000:d=1.517', '-c:a', 'flac', source]);
    const main = normalizeFilmSound(source, dir);
    const share = compressShareAudio(main.encodeAudio, main.margin, dir);
    expect(fs.readdirSync(dir).filter((f) => f.endsWith('.wav'))).toEqual([]);
    const wav = path.join(dir, '旧路.wav');
    const out = path.join(dir, '旧路.m4a');
    for (const [file, kbps, limitDb] of [
      [main.finishedAudioPath, 192, -1 - main.margin],
      [share.sound, shareAudioKbps, share.limitDbfs],
    ] as const) {
      const limit = (10 ** (limitDb / 20)).toFixed(4);
      runCapture([ffmpeg, '-v', 'error', '-y', '-i', source, '-vn', '-af', `volume=${main.gain.toFixed(2)}dB,alimiter=limit=${limit}:attack=1:release=50:level=disabled:asc=0`, '-ar', '48000', '-c:a', 'pcm_s24le', wav]);
      runCapture([ffmpeg, '-v', 'error', '-y', '-i', wav, '-c:a', 'aac', '-b:a', `${kbps}k`, out]);
      expect(fs.readFileSync(file).equals(fs.readFileSync(out))).toBe(true);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
