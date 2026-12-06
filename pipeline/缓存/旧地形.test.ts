// cache gc 的「旧地形」一类：在临时目录里现造多个检出、地形版本表、发布锁与 terrain/<包>/<版本>/，不碰数据根。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { collectTerrainRefs, scanTerrainDir, planTerrainVersions, type TerrainCheckoutSource } from './旧地形.ts';
import { runReclaim, defaultDays, type ReclaimPlan } from './计划.ts';

const dayMs = 24 * 3600 * 1000;
const now = Date.parse('2026-11-30T00:00:00Z');
let root = '';

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'anim-旧地形-')));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const writeFile = (rel: string, content: string, modifiedAt = now) => {
  const f = path.join(root, ...rel.split('/'));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
  for (const x of [f, path.dirname(f)]) fs.utimesSync(x, new Date(modifiedAt), new Date(modifiedAt));
  return f;
};
const makeVersionDir = (pack: string, version: string, daysAgo: number, bytes = 64) => {
  const t = now - daysAgo * dayMs;
  writeFile(`terrain/${pack}/${version}/包.json`, 'x'.repeat(bytes), t);
  return path.join(root, 'terrain', pack, version);
};
const checkoutSource = (label: string, relRoot: string, works: string[] = []): TerrainCheckoutSource => ({
  label,
  checkoutRoot: path.join(root, ...relRoot.split('/')),
  workRoots: works.map((w) => [`${label} ${w}`, path.join(root, ...relRoot.split('/'), '作品', w)] as const),
});
const reasonTypes = (items: ReturnType<typeof planTerrainVersions>) => Object.fromEntries(items.map((x) => [x.name, x.reason.map((r) => r.type)]));

describe('旧地形', () => {
  it('收集主检出与所有 worktree 的地形版本表（完整、裁级、policies、覆盖层）及发布锁引用，并保护近期目录', () => {
    writeFile('主检出/assets/地形版本.json', JSON.stringify({
      pack: {
        '主世界-116': {
          version: 'aaaaaaaaaaaa',
          trimmed: { version: 'bbbbbbbbbbbb', from: 'aaaaaaaaaaaa' },
          policies: {
            copy: { version: 'cccccccccccc', trimmed: { version: 'dddddddddddd', from: 'cccccccccccc' } },
          },
        },
        '暮色-覆盖层': {
          version: 'eeeeeeeeeeee',
          policies: { '2': { version: 'ffffffffffff' } },
        },
      },
    }));
    writeFile('主检出/作品/甲/发布锁.json', JSON.stringify({
      repo: 'a/b',
      label: 'assets-v1',
      attachments: [
        { name: 'terrain-111111111111.tar', sha256: '0', size: 1, terrain: { pack: '主世界-116', version: '111111111111' } },
        { name: 'terrain-222222222222.tar', sha256: '0', size: 1, terrain: { pack: '主世界-116', version: '222222222222', backup: true } },
        { name: 'terrain-333333333333.tar', sha256: '0', size: 1 },
      ],
    }));
    writeFile('wt/assets/地形版本.json', JSON.stringify({
      pack: { '主世界-116': { version: '444444444444' } },
    }));

    for (const v of ['aaaaaaaaaaaa', 'bbbbbbbbbbbb', 'cccccccccccc', 'dddddddddddd', '111111111111', '222222222222', '333333333333', '444444444444', '999999999999']) {
      makeVersionDir('主世界-116', v, 10);
    }
    makeVersionDir('主世界-116', '888888888888', 1); // 近 2 天新建
    makeVersionDir('暮色-覆盖层', 'eeeeeeeeeeee', 10);
    makeVersionDir('暮色-覆盖层', 'ffffffffffff', 10);
    makeVersionDir('暮色-覆盖层', '777777777777', 10);

    const refs = collectTerrainRefs([checkoutSource('主检出', '主检出', ['甲', '无锁作品']), checkoutSource('wt', 'wt')]);
    expect(refs.unreadable).toEqual([]);
    const planned = planTerrainVersions(scanTerrainDir(path.join(root, 'terrain')), refs, { now, days: 2 });
    expect(reasonTypes(planned)).toEqual({
      '主世界-116/111111111111': ['在用'],
      '主世界-116/222222222222': ['在用'],
      '主世界-116/333333333333': ['在用'],
      '主世界-116/444444444444': ['在用'],
      '主世界-116/888888888888': ['近期'],
      '主世界-116/999999999999': [],
      '主世界-116/aaaaaaaaaaaa': ['在用', '在用'],
      '主世界-116/bbbbbbbbbbbb': ['在用'],
      '主世界-116/cccccccccccc': ['在用', '在用'],
      '主世界-116/dddddddddddd': ['在用'],
      '暮色-覆盖层/777777777777': [],
      '暮色-覆盖层/eeeeeeeeeeee': ['在用'],
      '暮色-覆盖层/ffffffffffff': ['在用'],
    });
  });

  it('任一检出的地形版本表、发布锁或 worktree 读不出时，整类保守留下', () => {
    writeFile('主检出/assets/地形版本.json', JSON.stringify({ pack: { '主世界': { version: 'aaaaaaaaaaaa' } } }));
    makeVersionDir('主世界', '999999999999', 10);
    const scan = scanTerrainDir(path.join(root, 'terrain'));

    // 场景 1：某个 worktree 缺 地形版本.json
    const rMissing = collectTerrainRefs([checkoutSource('主检出', '主检出'), checkoutSource('坏wt', '不存在的wt')]);
    expect(rMissing.unreadable).toHaveLength(1);
    expect(reasonTypes(planTerrainVersions(scan, rMissing, { now, days: 2 }))).toEqual({ '主世界/999999999999': ['算不出'] });

    // 场景 2：某个作品的发布锁 JSON 损坏
    writeFile('主检出/作品/甲/发布锁.json', '{坏JSON');
    const rBadLock = collectTerrainRefs([checkoutSource('主检出', '主检出', ['甲'])]);
    expect(rBadLock.unreadable).toHaveLength(1);
    expect(reasonTypes(planTerrainVersions(scan, rBadLock, { now, days: 2 }))).toEqual({ '主世界/999999999999': ['算不出'] });

    // 场景 3：上游检出发现失败（extraUnreadable）
    const rExtra = collectTerrainRefs([checkoutSource('主检出', '主检出')], ['git worktree list 失败']);
    expect(reasonTypes(planTerrainVersions(scan, rExtra, { now, days: 2 }))).toEqual({ '主世界/999999999999': ['算不出'] });
  });

  it('非 12 位 hex 目录、散文件与符号链接只报告不删；执行删除时跳过刚改过的目录', async () => {
    const oldDir = makeVersionDir('主世界', '1234567890ab', 10, 100);
    const modifiedDir = makeVersionDir('主世界', 'abcdef012345', 10, 80);
    const keptDir = makeVersionDir('主世界', 'aaaaaaaaaaaa', 10, 50);
    writeFile('terrain/主世界/手工备份/a.txt', 'keep', now - 10 * dayMs);
    writeFile('terrain/说明.txt', 'note', now - 10 * dayMs);
    writeFile('terrain/.DS_Store', 'x', now - 10 * dayMs);
    fs.symlinkSync(keptDir, path.join(root, 'terrain', '主世界', 'fedcba987654'), 'dir');

    writeFile('主检出/assets/地形版本.json', JSON.stringify({ pack: { '主世界': { version: 'aaaaaaaaaaaa' } } }));
    const scan = scanTerrainDir(path.join(root, 'terrain'));
    expect(scan.unknownEntries.map((x) => x.name).sort()).toEqual(['主世界/fedcba987654', '主世界/手工备份', '说明.txt']);

    const refs = collectTerrainRefs([checkoutSource('主检出', '主检出')]);
    const oldTerrain = planTerrainVersions(scan, refs, { now, days: 2 });
    // 算完计划后 modifiedDir 被更新，删前二次检查应跳过
    writeFile('terrain/主世界/abcdef012345/新文件.bin', 'new', now);
    const plan: ReclaimPlan = {
      media: [], legacyMedia: [], tempFiles: [], staging: [], 打包: [], drafts: [], runRecords: [], columnSegs: [], frameCheckImages: [], cutPieces: [], webpack: [], release: [], oldTerrain, deliveries: [], reportOnly: [], unknownGroups: [], dedupePlan: null, warnings: [],
    };
    const r = await runReclaim(plan, { recentDays: 2, webpackDays: 3, columnSegDays: defaultDays.columnSeg, frameCheckDays: 7, cutPieceDays: 7 }, now);
    expect(r).toMatchObject({ deletedCount: 1, deletedSize: 100, failed: [] });
    expect(r.skipped).toHaveLength(1);
    expect(fs.existsSync(oldDir)).toBe(false);
    expect(fs.existsSync(modifiedDir)).toBe(true);
    expect(fs.existsSync(keptDir)).toBe(true);
    expect(fs.existsSync(path.join(root, 'terrain', '主世界', '手工备份'))).toBe(true);
  });
});
