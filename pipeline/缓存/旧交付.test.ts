// cache gc 的「旧交付」一类：在临时目录里现造 交付/<作品>/<目录>/ 与 发布/<作品>/，验证全部保留规则且绝不碰 发布/。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defaultDeliveryKeep, scanDeliveriesDir, planDeliveries } from './旧交付.ts';
import { runReclaim, defaultDays, type ReclaimPlan } from './计划.ts';

const dayMs = 24 * 3600 * 1000;
const now = Date.parse('2026-11-30T00:00:00Z');
let root = '';

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'anim-旧交付-')));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const writeFile = (rel: string, content: string, modifiedAt = now) => {
  const f = path.join(root, ...rel.split('/'));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
  for (const x of [f, path.dirname(f)]) fs.utimesSync(x, new Date(modifiedAt), new Date(modifiedAt));
  return f;
};
const makeDelivery = (
  work: string,
  folder: string,
  daysAgo: number,
  opts: { selfContained?: boolean; manifest?: string | null; videoBytes?: number } = {},
) => {
  const t = now - daysAgo * dayMs;
  const rel = `交付/${work}/${folder}`;
  if (opts.manifest !== null) writeFile(`${rel}/manifest.json`, opts.manifest ?? JSON.stringify({ version: 3, work, segment: [] }), t);
  if (opts.selfContained !== false) writeFile(`${rel}/全片-未拉响度.flac`, 'flac', t);
  writeFile(`${rel}/成片.mp4`, 'x'.repeat(opts.videoBytes ?? 100), t);
  return path.join(root, ...rel.split('/'));
};
const reasonTypes = (items: ReturnType<typeof planDeliveries>) => Object.fromEntries(items.map((x) => [x.name, x.reason.map((r) => r.type)]));

describe('旧交付', () => {
  it('保留每部作品最新 N 份、含定稿、未自足、近期、异常与未知作品，仅回收多余的旧自足过程交付', () => {
    expect(defaultDeliveryKeep).toBe(2);
    makeDelivery('应力转动', '1101-0000-旧试看', 20);
    makeDelivery('应力转动', '1105-0000-全片-定稿', 18);
    makeDelivery('应力转动', '1108-0000-未自足旧夹', 16, { selfContained: false });
    makeDelivery('应力转动', '1110-0000-坏清单', 15, { manifest: '{坏JSON' });
    makeDelivery('应力转动', '1112-0000-缺清单', 14, { manifest: null });
    makeDelivery('应力转动', '1120-0000-次新', 10);
    makeDelivery('应力转动', '1125-0000-最新', 5);
    makeDelivery('应力转动', '1129-1200-刚出', 1); // 近 2 天，但按最新 2 份算它和 1125 占名额，1120 变成旧的
    makeDelivery('未知作品', '1101-0000-旧夹', 20);
    writeFile('交付/.DS_Store', 'x', now - 20 * dayMs);
    writeFile('交付/应力转动/.DS_Store', 'x', now - 20 * dayMs);
    writeFile('交付/老一级交付/manifest.json', '{}', now - 20 * dayMs);

    const scan = scanDeliveriesDir(path.join(root, '交付'));
    expect(scan.unknownEntries.map((x) => x.name)).toEqual(['老一级交付']);

    const planned = planDeliveries(scan.deliveries, new Set(['应力转动']), { now, recentDays: 2, deliveryKeep: 2 });
    expect(reasonTypes(planned)).toEqual({
      '应力转动/1101-0000-旧试看': [],
      '应力转动/1105-0000-全片-定稿': ['交付'],
      '应力转动/1108-0000-未自足旧夹': ['交付'],
      '应力转动/1110-0000-坏清单': ['算不出'],
      '应力转动/1112-0000-缺清单': ['算不出'],
      '应力转动/1120-0000-次新': [],
      '应力转动/1125-0000-最新': ['最近一份'],
      '应力转动/1129-1200-刚出': ['最近一份', '近期'],
      '未知作品/1101-0000-旧夹': ['算不出', '最近一份'],
    });

    // --delivery-keep 3 时，1120-0000-次新 也留着；异常目录不挤占名额
    const keep3 = planDeliveries(scan.deliveries, new Set(['应力转动']), { now, recentDays: 2, deliveryKeep: 3 });
    expect(keep3.filter((x) => !x.reason.length).map((x) => x.name)).toEqual(['应力转动/1101-0000-旧试看']);
  });

  it('--work 只扫描指定作品；执行删除只删旧交付目录，跳过刚改过的，绝不碰 发布/', async () => {
    const oldA = makeDelivery('甲', '1101-0000-旧A', 20, { videoBytes: 200 });
    const modifiedA = makeDelivery('甲', '1102-0000-将更新A', 18, { videoBytes: 150 });
    const latestA1 = makeDelivery('甲', '1120-0000-新A1', 10);
    const latestA2 = makeDelivery('甲', '1125-0000-新A2', 5);
    const oldB = makeDelivery('乙', '1101-0000-旧B', 20);
    const pubFile = writeFile('发布/甲/1101-0000-正式发布/成片.mp4', 'release', now - 30 * dayMs);

    const scanOnlyA = scanDeliveriesDir(path.join(root, '交付'), ['甲']);
    expect(scanOnlyA.deliveries.every((x) => x.work === '甲')).toBe(true);
    const planned = planDeliveries(scanOnlyA.deliveries, new Set(['甲', '乙']), { now, recentDays: 2, deliveryKeep: 2 });
    expect(planned.filter((x) => !x.reason.length).map((x) => x.folder).sort()).toEqual(['1101-0000-旧A', '1102-0000-将更新A']);

    // 删前二次检查：modifiedA 刚被改过，应跳过
    writeFile('交付/甲/1102-0000-将更新A/补充.txt', 'new', now);
    const plan: ReclaimPlan = {
      media: [], legacyMedia: [], tempFiles: [], staging: [], 打包: [], drafts: [], runRecords: [], columnSegs: [], frameCheckImages: [], cutPieces: [], webpack: [], release: [], oldTerrain: [], deliveries: planned, reportOnly: [], unknownGroups: [], dedupePlan: null, warnings: [],
    };
    const r = await runReclaim(plan, { recentDays: 2, webpackDays: 3, columnSegDays: defaultDays.columnSeg, frameCheckDays: 7, cutPieceDays: 7 }, now);
    expect(r.deletedCount).toBe(1);
    expect(r.skipped).toHaveLength(1);
    expect(r.failed).toEqual([]);
    expect(fs.existsSync(oldA)).toBe(false);
    expect(fs.existsSync(modifiedA)).toBe(true);
    expect(fs.existsSync(latestA1)).toBe(true);
    expect(fs.existsSync(latestA2)).toBe(true);
    expect(fs.existsSync(oldB)).toBe(true);
    expect(fs.existsSync(pubFile)).toBe(true);
  });
});
