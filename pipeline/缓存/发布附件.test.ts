// cache gc 的「发布」一类：在临时目录里现造几部作品的发布锁和 cache/发布/，不碰数据根。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { collectReleaseRefs, scanReleaseDir, planReleaseFiles } from './发布附件.ts';
import { runReclaim, type ReclaimPlan } from './计划.ts';

const dayMs = 24 * 3600 * 1000;
const now = Date.parse('2026-11-23T00:00:00Z');
let root = '';

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'anim-发布附件-')));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const writeFile = (rel: string, content: string, modifiedAt: number) => {
  const f = path.join(root, ...rel.split('/'));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
  fs.utimesSync(f, new Date(modifiedAt), new Date(modifiedAt));
  return f;
};
const writeLock = (workRel: string, names: string[]) =>
  writeFile(`${workRel}/发布锁.json`, JSON.stringify({ repo: 'a/b', label: 'assets-v1', attachments: names.map((name) => ({ name, sha256: '0', size: 1 })) }), now);
const work = (rel: string) => path.join(root, ...rel.split('/'));
const reasonTypes = (plan: ReturnType<typeof planReleaseFiles>) => Object.fromEntries(plan.map((f) => [path.basename(f.path), f.reason.map((x) => x.type)]));

describe('发布附件', () => {
  it('各检出各作品的锁都不引用、又不是近期打的才删；工作区里没提交的锁也算', () => {
    writeLock('主检出/作品/甲', ['bytes-aaa.tar', 'terrain-111.tar']);
    writeLock('主检出/作品/乙', ['bytes-bbb.tar', 'terrain-111.tar']);
    writeLock('wt/作品/甲', ['bytes-ccc.tar']);
    for (const n of ['bytes-aaa', 'bytes-bbb', 'bytes-ccc', 'terrain-111', 'bytes-old', 'terrain-old']) writeFile(`cache/发布/${n}.tar`, 'x', now - 10 * dayMs);
    writeFile('cache/发布/bytes-new.tar', 'x', now - 3600_000);
    const refs = collectReleaseRefs([['主检出 甲', work('主检出/作品/甲')], ['主检出 乙', work('主检出/作品/乙')], ['wt 甲', work('wt/作品/甲')], ['wt 丙', work('wt/作品/丙')]]);
    const plan = planReleaseFiles(scanReleaseDir(work('cache/发布')), refs, { now, days: 2 });
    expect(reasonTypes(plan)).toEqual({
      'bytes-aaa.tar': ['在用'], 'bytes-bbb.tar': ['在用'], 'bytes-ccc.tar': ['在用'], 'terrain-111.tar': ['在用', '在用'],
      'bytes-new.tar': ['近期'], 'bytes-old.tar': [], 'terrain-old.tar': [],
    });
  });

  it('同一个作品根只读一次；有一份锁读不出就全留', () => {
    writeLock('主检出/作品/甲', ['bytes-aaa.tar']);
    writeFile('主检出/作品/乙/发布锁.json', '{坏', now);
    writeFile('cache/发布/bytes-old.tar', 'x', now - 10 * dayMs);
    const once = collectReleaseRefs([['甲', work('主检出/作品/甲')], ['甲又一次', work('主检出/作品/甲')]]);
    expect(once.byName.get('bytes-aaa.tar')).toEqual(['甲']);
    const refs = collectReleaseRefs([['甲', work('主检出/作品/甲')], ['乙', work('主检出/作品/乙')]]);
    expect(refs.unreadable).toHaveLength(1);
    expect(reasonTypes(planReleaseFiles(scanReleaseDir(work('cache/发布')), refs, { now, days: 2 }))).toEqual({ 'bytes-old.tar': ['算不出'] });
  });

  it('打包残留 1 天内留；不是 tar 的只报告；照计划删时跳过刚改过的', async () => {
    writeFile('cache/发布/bytes-x.tar.写入中-123', 'x', now - 3600_000);
    writeFile('cache/发布/bytes-y.tar.列表', 'x', now - 2 * dayMs);
    writeFile('cache/发布/说明.txt', 'x', now - 2 * dayMs);
    const old = writeFile('cache/发布/bytes-old.tar', 'x', now - 10 * dayMs);
    const scan = scanReleaseDir(work('cache/发布'));
    expect(scan.unknownFiles.map((e) => e.name)).toEqual(['说明.txt']);
    const plan = planReleaseFiles(scan, { byName: new Map(), unreadable: [] }, { now, days: 2 });
    expect(reasonTypes(plan)).toEqual({ 'bytes-old.tar': [], 'bytes-x.tar.写入中-123': ['近期'], 'bytes-y.tar.列表': [] });
    // 算完计划以后又被 pack 重打了一份：删前再看修改时间，跳过
    fs.utimesSync(old, new Date(now), new Date(now));
    const reclaimPlan = { media: [], legacyMedia: [], tempFiles: [], staging: [], 打包: [], drafts: [], runRecords: [], columnSegs: [], frameCheckImages: [], cutPieces: [], webpack: [], release: plan, oldTerrain: [], deliveries: [], reportOnly: [], unknownGroups: [], dedupePlan: null, warnings: [] } as ReclaimPlan;
    const r = await runReclaim(reclaimPlan, { recentDays: 2, webpackDays: 3, columnSegDays: 14, frameCheckDays: 7, cutPieceDays: 7 }, now);
    expect(r.deletedCount).toBe(1);
    expect(fs.existsSync(old)).toBe(true);
    expect(fs.existsSync(work('cache/发布/bytes-y.tar.列表'))).toBe(false);
    expect(fs.existsSync(work('cache/发布/bytes-x.tar.写入中-123'))).toBe(true);
  });
});
