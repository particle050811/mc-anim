import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { withAudioMetadata, parseEbur128, parseEbur128Blocks, measureEbur128 } from './音频量.ts';

// ffmpeg 7 的 ebur128 汇总（entity.warden.roar.1.ogg）
const ebuSummary = `[Parsed_ebur128_0 @ 0x1] t: 3.299979   TARGET:-23 LUFS    M: -71.0 S: -16.6     I: -15.5 LUFS       LRA:  20.0 LU  SPK:  -0.3 dBFS
[Parsed_ebur128_0 @ 0x1] Summary:

  Integrated loudness:
    I:         -15.5 LUFS
    Threshold: -26.5 LUFS

  Loudness range:
    LRA:        20.0 LU
    Threshold: -36.6 LUFS
    LRA low:   -36.6 LUFS
    LRA high:  -16.6 LUFS

  Sample peak:
    Peak:       -0.3 dBFS
size=N/A time=00:00:03.31 bitrate=N/A speed= 377x`;

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;

describe('音频元数据', () => {
  it('解析 ebur128 汇总：积分响度、采样峰值取 Summary 里的，时长取 ffprobe 的', () => {
    expect(parseEbur128(ebuSummary, '3.312646\n')).toEqual({ duration: 3.312646, peakDb: -0.3, loudness: -15.5 });
    expect(parseEbur128(ebuSummary)).toEqual({ peakDb: -0.3, loudness: -15.5 });
  });

  it('静音：峰值 -inf 不写，响度照写', () => {
    const sampleOutput = 'Summary:\n  Integrated loudness:\n    I:         -70.0 LUFS\n  Sample peak:\n    Peak:        -inf dBFS\n';
    expect(parseEbur128(sampleOutput, 'N/A')).toEqual({ loudness: -70 });
  });

  it('不是音频的条目原样返回；量不出只警告、不抛', () => {
    const lockEntry = { sha256: 'a'.repeat(64), size: 1, lib: 'store' as const, suffix: '.png' };
    expect(withAudioMetadata(lockEntry, '/没有/图.png')).toBe(lockEntry);
    const d = fs.mkdtempSync(path.join(os.tmpdir(), '音频量-'));
    const badPath = path.join(d, '坏.ogg');
    fs.writeFileSync(badPath, '不是 ogg');
    expect(withAudioMetadata({ ...lockEntry, suffix: '.ogg' }, badPath)).toEqual({ ...lockEntry, suffix: '.ogg' });
  });

  // lavfi 的 sine 默认振幅 1/8（-18 dBFS），再乘 0.5 是 -24.08 dBFS；用 flac 不用 wav：Homebrew ffmpeg 9.0.2 把 wav 误探成 mpegts
  it.skipIf(!hasFfmpeg)('真量一段 1 秒正弦：时长 1 秒，峰值约 -24 dBFS', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), '音频量-'));
    const f = path.join(d, '正弦.flac');
    spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=1000:duration=1:sample_rate=48000', '-af', 'volume=0.5', f]);
    const r = withAudioMetadata({ sha256: 'b'.repeat(64), size: 1, lib: 'store', suffix: '.flac' }, f);
    expect(r.duration).toBeCloseTo(1, 2);
    expect(r.peakDb).toBeCloseTo(-24.08, 0);
    expect(r.loudness).toBeLessThan(r.peakDb!);
  });

  it('逐块行：t、瞬时、短时、各声道里最大的帧峰值；窗没满的 -120.7 照给；累计的 SPK、TPK 不当帧峰值', () => {
    const log = `[Parsed_ebur128_1 @ 0x9] t: 0.0999792  TARGET:-23 LUFS    M:-120.7 S:-120.7     I: -70.0 LUFS       LRA:   0.0 LU  FTPK:  -5.6  -5.4 dBFS  TPK:  -5.6  -5.4 dBFS
[Parsed_ebur128_1 @ 0x9] t: 0.399979   TARGET:-23 LUFS    M: -14.2 S:-120.7     I: -14.2 LUFS       LRA:   0.0 LU  FTPK:  -6.8  -inf dBFS  TPK:  -5.6  -5.4 dBFS
${ebuSummary}`;
    expect(parseEbur128Blocks(log)).toEqual([
      { t: 0.0999792, momentary: -120.7, shortTerm: -120.7, framePeak: -5.4 },
      { t: 0.399979, momentary: -14.2, shortTerm: -120.7, framePeak: -6.8 },
      { t: 3.299979, momentary: -71, shortTerm: -16.6 },
    ]);
  });

  // 前 1 秒静音、后 1 秒正弦：截后一截量和单独一段正弦量的一样（atrim 按样本截）；整条的积分响度被静段边上的块拉低；逐块 20 块
  it.skipIf(!hasFfmpeg)('range 按样本截一截量，blocks 给逐 100 毫秒块', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), '音频量-'));
    const [f, sine] = [path.join(d, '半静.flac'), path.join(d, '正弦.flac')];
    spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=1000:duration=1:sample_rate=48000', '-af', 'adelay=1000:all=1,volume=0.5', f]);
    spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=1000:duration=1:sample_rate=48000', '-af', 'volume=0.5', sine]);
    const whole = measureEbur128(f, { peak: 'true', blocks: true });
    const tail = measureEbur128(f, { peak: 'true', range: { startSec: 1, endSec: 2 } });
    const head = measureEbur128(f, { range: { startSec: 0, endSec: 1 } });
    expect(tail.lufs).toBe(measureEbur128(sine, { peak: 'true' }).lufs);
    expect(whole.lufs).toBeLessThan(tail.lufs!);
    expect(head.peak).toBe(-Infinity);
    expect(whole.blocks).toHaveLength(20);
    expect(whole.blocks![5]!.momentary).toBeLessThan(-100);
    expect(whole.blocks![19]!.momentary).toBeCloseTo(tail.lufs!, 0);
    expect(tail.blocks).toBeUndefined();
  });
});
