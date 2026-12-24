// 逐镜连拍：切口怎么并、镜头怎么分；整条走一遍（ffmpeg 造的三镜小片、假浏览器），核对页数、每条取哪几帧、镜头表。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GridSpec } from '../渲/拼图.ts';

const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-逐镜测试-'));
process.env.ANIM_DATA = dataRoot;
/** 交给拼图的每一页；gray 是每条第一格、最后一格的平均灰度（小图拼完就删，要当场量） */
const sheets = vi.hoisted(() => [] as { spec: unknown; gray: number[][] }[]);
vi.mock('../闸/闸.ts', async (actual) => ({ ...(await actual<object>()), passShortGate: (fn: () => unknown) => fn() }));
vi.mock('../渲/拼图.ts', async (actual) => ({
  ...(await actual<object>()),
  writeGrids: async (list: { spec: GridSpec; out: string }[]) => {
    const grayOf = (file: string) => spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'scale=1:1:flags=area', '-f', 'rawvideo', '-pix_fmt', 'gray', '-']).stdout[0]!;
    for (const { spec } of list) sheets.push({ spec, gray: spec.tiles.map((t) => ('strip' in t ? [t.strip[0]!, t.strip.at(-1)!].map(grayOf) : [])) });
    return list.map(() => [1, 1]);
  },
}));
const { mergeBoundaries, reviewShots, shotsBetween } = await import('./逐镜.ts');

afterAll(() => fs.rmSync(dataRoot, { recursive: true, force: true }));
beforeEach(() => {
  sheets.length = 0;
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('切口和镜头', () => {
  it('五帧以内并成一处，用最实的依据的帧；片头、片尾外的不要', () => {
    expect(mergeBoundaries([{ frame: 100, basis: '事件', name: 'hit' }, { frame: 102, basis: '硬切' }, { frame: 0, basis: '段', name: '1-甲' }, { frame: 99, basis: '段', name: '2-乙' }, { frame: 106, basis: '事件', name: 'later' }, { frame: 300, basis: '硬切' }], 300)).toEqual([
      { frame: 102, from: '段 2-乙、事件 hit、硬切' },
      { frame: 106, from: '事件 later' },
    ]);
  });

  it('镜头首尾相接、铺满全片', () => {
    expect(shotsBetween([{ frame: 30, from: '硬切' }, { frame: 70, from: '段 乙' }], 90)).toEqual([
      { start: 0, end: 29, from: '片头' },
      { start: 30, end: 69, from: '硬切' },
      { start: 70, end: 89, from: '段 乙' },
    ]);
    expect(shotsBetween([], 10)).toEqual([{ start: 0, end: 9, from: '片头' }]);
  });
});

describe.skipIf(spawnSync('ffmpeg', ['-version']).status !== 0)('整条走一遍', () => {
  const video = path.join(dataRoot, '片.mp4');
  beforeAll(() => {
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=60:d=0.5', '-f', 'lavfi', '-i', 'color=0x204060:s=320x180:r=60:d=1', '-f', 'lavfi', '-i', 'mandelbrot=s=320x180:r=60', '-filter_complex', '[2]trim=duration=0.5[c];[0][1][c]concat=n=3:v=1:a=0,format=yuv420p', '-c:v', 'libx264', '-crf', '12', video]);
    expect(String(r.stderr)).toBe('');
  });

  it('按硬切分三镜；有时间轴的加 --events 多出事件那一刀，没有的报清楚', async () => {
    const files = await reviewShots(video, '工作-逐镜', { events: false });
    expect(files.map((f) => path.basename(f))).toEqual(['00-镜头表.tsv', '01-逐镜-1.jpg', '02-切口-1.jpg']);
    const rows = fs.readFileSync(files[0]!, 'utf8').trim().split('\n').map((l) => l.split('\t'));
    expect(rows.slice(1).map((r) => [r[1], r[2], r[7]])).toEqual([['0', '29', '片头'], ['30', '89', '硬切'], ['90', '119', '硬切']]);
    const [shots, cuts] = sheets.map((s) => s.spec as GridSpec);
    expect([shots!.cols, shots!.tiles.length, cuts!.cols, cuts!.tiles.length]).toEqual([1, 3, 2, 4]);
    expect(shots!.tiles.map((t) => 'strip' in t && t.strip.length)).toEqual([8, 8, 8]);
    expect(cuts!.tiles.map((t) => 'strip' in t && t.strip.length)).toEqual([4, 4, 4, 4]);
    // 第二镜是纯色：头尾两格、第一刀切后都是这个颜色，切前一格还是花纹
    const flat = sheets[0]!.gray[1]![0]!;
    for (const gray of [sheets[0]!.gray[1]![1]!, ...sheets[1]!.gray[1]!]) expect(Math.abs(gray - flat)).toBeLessThan(3);
    expect(Math.abs(sheets[1]!.gray[0]![1]! - flat)).toBeGreaterThan(20);

    await expect(reviewShots(video, '工作-逐镜', { events: true })).rejects.toThrow(/没有带场时间线事件的时间轴文件/);
    fs.writeFileSync(path.join(dataRoot, '片.时间轴.json'), JSON.stringify({ shots: [], markers: [{ name: 'hit', sec: 1, segment: '甲' }] }));
    const [table] = await reviewShots(video, '工作-逐镜', { events: true });
    expect(fs.readFileSync(table!, 'utf8')).toContain('事件 hit');
  });
});
