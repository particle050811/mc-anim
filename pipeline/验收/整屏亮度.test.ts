// 整屏亮度：白闪黑闪怎么认、一秒几次怎么数（整屏一起闪才算，抖镜头、小块闪不算）、硬切怎么认；最后真解一条 ffmpeg 造的片子，核对扫描和旁存的小片。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { flashLines, flashSummary, overFlashLimit } from './闪光命令.ts';
import { findCuts, findFlashes, scanFilm, scanFrames, type LumaScan } from './整屏亮度.ts';
import { videoInfo } from '../渲/探测.ts';

const fps = 60;
const width = 160, height = 90;
/** 一帧：每个像素的灰度 0～255 */
const frame = (gray: (x: number, y: number) => number) => {
  const b = Buffer.alloc(width * height * 3);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i += 3) b.fill(gray(x, y), i, i + 3);
  return b;
};
const solid = (v: number) => frame(() => v);
const scan = (frames: Buffer[]) => scanFrames(frames, fps);
const repeat = <T>(n: number, fn: (i: number) => T) => Array.from({ length: n }, (_, i) => fn(i));

describe('白闪、黑闪', () => {
  const flashes = (mean: number[]) => findFlashes({ mean, fps });
  const hold = (v: number, n = 40) => repeat(n, () => v);

  it('上去又下来算白闪，下去又上来算黑闪，报最亮最暗那一帧和两边的亮度', () => {
    const mean = [...hold(0.3), 0.65, 0.9, 0.7, ...hold(0.4), 0.1, ...hold(0.5)];
    expect(flashes(mean)).toEqual([
      { frame: 41, kind: '白', level: 0.9, before: 0.3, after: 0.4, frames: 3 },
      { frame: 83, kind: '黑', level: 0.1, before: 0.4, after: 0.5, frames: 1 },
    ]);
  });

  it('换到更亮的镜头、慢慢亮起来又暗下去、起伏不到 0.2 的都不算；片头从黑里亮起来不算', () => {
    expect(flashes([...hold(0.2), ...hold(0.8)])).toEqual([]);
    expect(flashes([...repeat(60, (i) => i / 60), ...repeat(60, (i) => 1 - i / 60)])).toEqual([]);
    expect(flashes([...hold(0.4), 0.55, ...hold(0.4)])).toEqual([]);
    expect(flashes([0, 0, 0.2, 0.5, ...hold(0.6)])).toEqual([]);
  });

  it('连着几处各算各的', () => {
    expect(flashes([...hold(0.2), 0.9, ...hold(0.2, 8), 0.9, ...hold(0.2)])).toHaveLength(2);
  });
});

describe('一秒闪几次', () => {
  it('整屏黑白来回按次数数；慢的不过线', async () => {
    const strobe = (every: number) => scan(repeat(120, (i) => solid(Math.floor(i / every) % 2 ? 255 : 0)));
    const fast = await strobe(6);
    expect(fast.flashRate.perSec).toBe(5);
    expect(overFlashLimit(fast)).toBe(true);
    expect(flashSummary(fast)).toContain('超过 WCAG 2.3.1 的 3 次');
    const slow = await strobe(15);
    expect(slow.flashRate.perSec).toBe(2);
    expect(overFlashLimit(slow)).toBe(false);
  });

  it('只闪一小块的、亮的地方之间变的、细花纹来回扫的都不算', async () => {
    const rate = async (gray: (i: number) => (x: number, y: number) => number) => (await scan(repeat(120, (i) => frame(gray(i))))).flashRate.perSec;
    expect(await rate((i) => (x, y) => (x < 60 && y < 45 && Math.floor(i / 6) % 2 ? 255 : 0))).toBe(0);
    expect(await rate((i) => () => (Math.floor(i / 6) % 2 ? 255 : 240))).toBe(0);
    // 宽条纹一帧挪一点：一半块变亮、一半变暗，相抵
    expect(await rate((i) => (x) => (Math.floor((x + i * 4) / 20) % 2 ? 230 : 20))).toBe(0);
  });
});

describe('硬切', () => {
  it('突然换画面算，挨得太近的只留差最大的；一直在动的不算', () => {
    const cuts = (change: number[]) => findCuts({ change, fps });
    const quiet = (n: number) => repeat(n, () => 0.01);
    expect(cuts([0, ...quiet(30), 0.3, ...quiet(30), 0.2, ...quiet(5), 0.4, ...quiet(30)])).toEqual([31, 68]);
    expect(cuts([0, ...repeat(60, () => 0.2)])).toEqual([]);
    expect(cuts([0, ...quiet(20), 0.05, ...quiet(20)])).toEqual([]);
  });
});

describe('报告', () => {
  it('一句话报数，一处一行带段内帧', () => {
    const s: LumaScan = { fps, mean: [...repeat(40, () => 0.3), 0.9, ...repeat(40, () => 0.35)], change: [], flashRate: { perSec: 0, frame: 0 } };
    expect(flashSummary(s)).toBe('整屏白闪 1 处、黑闪 0 处，一秒里最密 0 次');
    expect(flashLines(s, (f) => ({ segKey: '1-甲', frame: f - 10 }))).toEqual([expect.stringMatching(/白闪 +0\.67 秒 {2}第 +40 帧 {2}亮度 0\.30 → 0\.90 → 0\.35，1 帧 {2}1-甲:30$/)]);
    expect(flashLines(s, () => null)[0]).toMatch(/1 帧$/);
  });
});

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
describe.skipIf(!hasFfmpeg)('扫一条真视频', () => {
  it('帧数、亮度、硬切、闪都对得上，同一遍存出小片', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-整屏亮度-'));
    try {
      const video = path.join(dir, '片.mp4'), proxy = path.join(dir, '小片.mp4');
      // 半秒深灰、3 帧白、半秒深灰，再切到半秒花纹
      const parts = [['color=0x303030', 30], ['color=white', 3], ['color=0x303030', 30], ['testsrc2', 30]] as const;
      const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...parts.flatMap(([src, n]) => ['-f', 'lavfi', '-i', `${src}${src === 'testsrc2' ? '=' : ':'}s=640x360:r=60:d=${n / 60}`]), '-filter_complex', 'concat=n=4:v=1:a=0,format=yuv420p', '-c:v', 'libx264', '-crf', '12', video]);
      expect(String(r.stderr)).toBe('');
      const s = await scanFilm(video, fps, { file: proxy, width: 240 });
      expect(s.mean).toHaveLength(93);
      expect(s.mean[5]!).toBeCloseTo(0x30 / 255, 1);
      expect(findFlashes(s).map((f) => [f.kind, f.frame >= 30 && f.frame < 33])).toEqual([['白', true]]);
      expect(findCuts(s)).toContain(63);
      expect(videoInfo(proxy)).toMatchObject({ frameCount: 93, width: 240 });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
