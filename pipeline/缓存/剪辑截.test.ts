// 剪辑表按截缓存（剪辑截.ts）：键的每一项都进键、存不覆盖、取时改记源切片、gc 怎么留。小片用几个字节的假文件，不跑 ffmpeg（真压在 出片/剪成片.test.ts）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cutPieceFormat, cutPieceKey, planCutPieces, scanCutPieces, storeCutPiece, takeCutPiece, type CutPieceKeyInput, type CutPieceMeta } from './剪辑截.ts';
import { runReclaim, type ReclaimPlan } from './计划.ts';

const dayMs = 24 * 3600 * 1000;
const now = Date.parse('2026-12-06T12:00:00Z');
let root = '';
beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'anim-剪辑截-')));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const baseInput: CutPieceKeyInput = {
  encoder: 'ffmpeg version 9.0.2\nx264 - core 165 r3222 b35605a', sliceSha: 'a'.repeat(64), level: '视频', fps: 60, width: 3840, height: 2160,
  kind: 'segment', from: 222, to: 498, frameCount: 276, pictureFadeInFrames: 0, pictureFadeOutFrames: 21,
  args: ['-i', '<源切片>', '-vf', 'trim=start_frame=222:end_frame=498', '-c:v', 'libx264', '-crf', '18', '<小片>'],
};

describe('键', () => {
  it('同样的各项（换个对象、参数数组另拷一份）键一样，32 位十六进制', () => {
    const key = cutPieceKey(baseInput);
    expect(key).toMatch(/^[0-9a-f]{32}$/);
    expect(cutPieceKey(structuredClone(baseInput))).toBe(key);
  });

  it('改了任何一项键就变', () => {
    const changed: Partial<CutPieceKeyInput>[] = [
      { encoder: 'ffmpeg version 9.0.3\nx264 - core 165 r3222 b35605a' },
      { encoder: 'ffmpeg version 9.0.2\nx264 - core 165 r3223 0000000' },
      { sliceSha: 'b'.repeat(64) },
      { sliceSha: null },
      { level: '预览' },
      { fps: 30 },
      { width: 1920 },
      { height: 1080 },
      { kind: 'freeze' },
      { from: 223 },
      { to: 497 },
      { frameCount: 277 },
      { pictureFadeInFrames: 1 },
      { pictureFadeOutFrames: 20 },
      { args: baseInput.args.map((a) => (a === '18' ? '20' : a)) },
      { args: [...baseInput.args.slice(0, -1), '-threads', '1', '<小片>'] },
    ];
    const keys = new Set([cutPieceKey(baseInput), ...changed.map((c) => cutPieceKey({ ...baseInput, ...c }))]);
    expect(keys.size).toBe(changed.length + 1);
  });
});

const workDir = () => path.join(root, 'cache', '剪辑截', '作品甲');
const meta = (key: string, slice: string | null, encodeSec = 12.5): CutPieceMeta => ({ format: cutPieceFormat, key, work: '作品甲', segment: slice ? '6-甲' : null, slice, input: baseInput, encodeSec, createdAt: '2026-12-06T00:00:00Z' });
const writeFile = (rel: string, content: string, modifiedAt?: number) => {
  const f = path.join(root, ...rel.split('/'));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
  if (modifiedAt !== undefined) fs.utimesSync(f, new Date(modifiedAt), new Date(modifiedAt));
  return f;
};

describe('存、取', () => {
  it('存进去的能取出来（链接到 dest），修改时间推到取的时候，报当初压了几秒；没有的返回 null', () => {
    const key = cutPieceKey(baseInput);
    const piece = writeFile('工作/截001.mp4', '小片字节');
    expect(storeCutPiece(workDir(), key, piece, meta(key, 'cache/母版/作品甲/6-甲/aaaa.mp4'))).toBe(true);
    const dest = path.join(root, '工作2', '截001.mp4');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const hitAt = now + 5000;
    expect(takeCutPiece(workDir(), key, dest, 'cache/母版/作品甲/6-甲/aaaa.mp4', hitAt)).toEqual({ encodeSec: 12.5 });
    expect(fs.readFileSync(dest, 'utf8')).toBe('小片字节');
    expect(fs.statSync(path.join(workDir(), `${key}.mp4`)).mtimeMs).toBe(hitAt);
    expect(takeCutPiece(workDir(), 'f'.repeat(32), path.join(root, '工作2', '截002.mp4'), null, hitAt)).toBeNull();
  });

  it('同键已经有了就留已有的，不覆盖', () => {
    const key = cutPieceKey(baseInput);
    expect(storeCutPiece(workDir(), key, writeFile('工作/甲.mp4', '先存的'), meta(key, null, 1))).toBe(true);
    expect(storeCutPiece(workDir(), key, writeFile('工作/乙.mp4', '后压的'), meta(key, null, 2))).toBe(false);
    expect(fs.readFileSync(path.join(workDir(), `${key}.mp4`), 'utf8')).toBe('先存的');
    expect((JSON.parse(fs.readFileSync(path.join(workDir(), `${key}.json`), 'utf8')) as CutPieceMeta).encodeSec).toBe(1);
  });

  it('命中时源切片换了路径（认指纹克隆到新指纹名下）就改记这次的', () => {
    const key = cutPieceKey(baseInput);
    storeCutPiece(workDir(), key, writeFile('工作/截.mp4', 'x'), meta(key, 'cache/母版/作品甲/6-甲/旧.mp4'));
    takeCutPiece(workDir(), key, path.join(root, '工作', '截2.mp4'), 'cache/母版/作品甲/6-甲/新.mp4', now);
    expect((JSON.parse(fs.readFileSync(path.join(workDir(), `${key}.json`), 'utf8')) as CutPieceMeta).slice).toBe('cache/母版/作品甲/6-甲/新.mp4');
  });
});

describe('回收', () => {
  const k = (c: string) => c.repeat(32);
  /** 一个小片：几天前最后用的，源切片在不在 */
  const makePiece = (key: string, daysAgo: number, slice: string | null, work = '作品甲') => {
    writeFile(`cache/剪辑截/${work}/${key}.json`, JSON.stringify(meta(key, slice)), now - 10 * dayMs);
    return writeFile(`cache/剪辑截/${work}/${key}.mp4`, '小片', now - daysAgo * dayMs);
  };
  const plan = (works: string[] = []) => planCutPieces(scanCutPieces(path.join(root, 'cache', '剪辑截'), root, works).entries, { now, days: 7 });
  const deleted = (works: string[] = []) => plan(works).filter((e) => !e.reason.length).map((e) => path.relative(path.join(root, 'cache', '剪辑截'), e.path)).sort();

  it('7 天内用过、源切片还在的留；超过 7 天的删；源切片没了的不等天数就删；黑场只看天数', () => {
    writeFile('cache/母版/作品甲/6-甲/aaaa.mp4', '切片');
    makePiece(k('1'), 1, 'cache/母版/作品甲/6-甲/aaaa.mp4');
    makePiece(k('2'), 8, 'cache/母版/作品甲/6-甲/aaaa.mp4');
    makePiece(k('3'), 1, 'cache/母版/作品甲/6-甲/没了.mp4');
    makePiece(k('4'), 3, null);
    makePiece(k('5'), 9, null);
    expect(deleted()).toEqual([`作品甲/${k('2')}.mp4`, `作品甲/${k('3')}.mp4`, `作品甲/${k('5')}.mp4`]);
    expect(plan().find((e) => e.path.includes(k('3')))!.sliceGone).toBe(true);
  });

  it('没有 mp4 的 .json、写到一半的临时文件 1 天后删；不认识的只报告；--work 只看那几部', () => {
    writeFile(`cache/剪辑截/作品甲/${k('6')}.json`, '{}', now - 2 * dayMs);
    writeFile(`cache/剪辑截/作品甲/${k('7')}.json`, '{}', now - 3600 * 1000);
    writeFile(`cache/剪辑截/作品甲/${k('8')}.写入中-123.mp4`, '半截', now - 2 * dayMs);
    writeFile('cache/剪辑截/作品甲/说明.txt', '人放的');
    makePiece(k('9'), 30, null, '作品乙');
    expect(deleted()).toEqual([`作品乙/${k('9')}.mp4`, `作品甲/${k('6')}.json`, `作品甲/${k('8')}.写入中-123.mp4`]);
    expect(deleted(['作品甲'])).toEqual([`作品甲/${k('6')}.json`, `作品甲/${k('8')}.写入中-123.mp4`]);
    expect(scanCutPieces(path.join(root, 'cache', '剪辑截'), root).unknownFiles.map((f) => f.name)).toEqual(['作品甲/说明.txt']);
  });

  it('执行：mp4 和旁边的 .json 一起删；计划算完以后又被命中过（修改时间新了）的跳过', async () => {
    const old = makePiece(k('a'), 8, null);
    const rehit = makePiece(k('b'), 8, null);
    const cutPieces = plan();
    expect(cutPieces.filter((e) => !e.reason.length)).toHaveLength(2);
    fs.utimesSync(rehit, new Date(now), new Date(now));
    const reclaimPlan = { media: [], legacyMedia: [], tempFiles: [], staging: [], 打包: [], drafts: [], runRecords: [], columnSegs: [], frameCheckImages: [], cutPieces, webpack: [], release: [], oldTerrain: [], deliveries: [], reportOnly: [], unknownGroups: [], dedupePlan: null, warnings: [] } as ReclaimPlan;
    const r = await runReclaim(reclaimPlan, { recentDays: 2, webpackDays: 3, columnSegDays: 14, frameCheckDays: 7, cutPieceDays: 7 }, now);
    expect(r.deletedCount).toBe(1);
    expect(fs.existsSync(old)).toBe(false);
    expect(fs.existsSync(old.replace(/\.mp4$/, '.json'))).toBe(false);
    expect(fs.existsSync(rehit)).toBe(true);
    expect(fs.existsSync(rehit.replace(/\.mp4$/, '.json'))).toBe(true);
  });
});
