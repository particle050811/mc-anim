// 打击音效预设：排得进场时间线、确定性、强弱远近只往小里调、事件名跟着事件走；用到的音效都登记了（库里的 id 要到段里用了 anim check 才查，这里先查）。
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { defineSceneTimeline } from '../../engine/段/窗口段.ts';
import * as hits from './打击音效.ts';

const repoRoot = path.resolve(import.meta.dirname, '../..');
const presets: Record<string, (at: hits.HitAt, opts?: hits.HitOptions) => hits.HitSound[]> = {
  parryHit: hits.parryHit,
  bladeHit: hits.bladeHit,
  kickHit: hits.kickHit,
  shieldPunch: hits.shieldPunch,
  shieldShatter: hits.shieldShatter,
  wallSmash: hits.wallSmash,
  mortarBlast: hits.mortarBlast,
  mortarBlastMid: (at, o) => hits.mortarBlast(at, { ...o, distance: 'mid' }),
  mortarBlastFar: (at, o) => hits.mortarBlast(at, { ...o, distance: 'far' }),
  hammerSmash: hits.hammerSmash,
  sonicCharge: hits.sonicCharge,
  sonicBoom: hits.sonicBoom,
  sonicImpact: hits.sonicImpact,
  sonicImpactNoWall: (at, o) => hits.sonicImpact(at, { ...o, wall: false }),
  sonicAttack: hits.sonicAttack,
  jumpTakeoff: hits.jumpTakeoff,
  jumpLanding: hits.jumpLanding,
  swingWhoosh: hits.swingWhoosh,
  swingWhooshHeavy: (at, o) => hits.swingWhoosh(at, { ...o, heavy: true, pitch: 'high' }),
  dashWhoosh: hits.dashWhoosh,
};
const timelineOf = (sound: hits.HitSound[]) => defineSceneTimeline({ scene: '测试', events: { hit: { 在: { sec: 5 } } }, sound });

describe('打击音效预设', () => {
  it.each(Object.keys(presets))('%s：排得进场时间线（名不重），层数不少于 2，各层起在打中前 2 秒（音爆蓄力）到后 3 秒，峰值都在 0 dBFS 以下', (key) => {
    const sound = presets[key]!(5);
    expect(sound.length).toBeGreaterThanOrEqual(2);
    const timeline = timelineOf(sound);
    expect(timeline.sound!.map((x) => x.startSec).every((x) => x >= 3 && x < 8)).toBe(true);
    expect(sound.every((x) => x.peakDb! < 0)).toBe(true);
  });

  it('用到的音效都登记了（资产锁里有）', () => {
    const ids = new Set(Object.values(presets).flatMap((f) => [0.5, 5, 12.345, 60].flatMap((at) => f(at).map((x) => x.asset))));
    const lockDir = path.join(repoRoot, 'assets/资产锁');
    const lockedIds = new Set<string>();
    for (const name of fs.readdirSync(lockDir)) {
      if (!name.endsWith('.jsonl')) continue;
      for (const line of fs.readFileSync(path.join(lockDir, name), 'utf8').split(/\r?\n/)) {
        if (line.trim()) lockedIds.add((JSON.parse(line) as { id: string }).id);
      }
    }
    const unregistered = [...ids].filter((id) => !lockedIds.has(id));
    expect(unregistered).toEqual([]);
  });

  it('同输入同输出；换时刻、换种子换变体', () => {
    expect(hits.wallSmash(3.2)).toEqual(hits.wallSmash(3.2));
    const variantsAt = (at: number, seed?: number) => hits.wallSmash(at, seed === undefined ? {} : { seed }).map((x) => x.asset).join();
    const atDifferent = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((at) => variantsAt(at)));
    expect(atDifferent.size).toBeGreaterThan(4);
    expect(variantsAt(1, 42)).toBe(variantsAt(9, 42));
  });

  it('强度、远近只把层调小，不换变体；远处不出瞬态和碎石', () => {
    const full = hits.wallSmash(5);
    const light = hits.wallSmash(5, { strength: 0.3 });
    const far = hits.wallSmash(5, { distance: 'far' });
    const byName = new Map(full.map((x) => [x.name, x]));
    for (const x of [...light, ...far]) {
      const y = byName.get(x.name)!;
      expect(x.asset).toBe(y.asset);
      expect(x.peakDb!).toBeLessThanOrEqual(y.peakDb!);
    }
    expect(far.some((x) => /碎石|石裂3|人撞上/.test(x.name!))).toBe(false);
    expect(far.length).toBeLessThan(full.length);
  });

  it('写事件名的各层接在事件后面，和写秒的排出来一样', () => {
    const byEvent = defineSceneTimeline({ scene: '测试', events: { hit: { 在: { sec: 5 } } }, sound: hits.parryHit('hit', { seed: 7 }) });
    const bySec = timelineOf(hits.parryHit(5, { seed: 7, prefix: '挡箭@hit' }));
    expect(byEvent.sound!.map((x) => [x.name, x.asset, +x.startSec.toFixed(6)])).toEqual(bySec.sound!.map((x) => [x.name, x.asset, +x.startSec.toFixed(6)]));
  });

  it('写事件再往后几秒的，和写秒的排出来一样', () => {
    const byEvent = defineSceneTimeline({ scene: '测试', events: { hit: { 在: { sec: 5 } } }, sound: hits.wallSmash({ after: 'hit', addSec: 0.5 }, { seed: 3 }) });
    expect(byEvent.sound![0]!.name.startsWith('撞墙@hit+0.5-')).toBe(true);
    const bySec = timelineOf(hits.wallSmash(5.5, { seed: 3, prefix: '撞墙@hit+0.5' }));
    expect(byEvent.sound!.map((x) => [x.name, x.asset, +x.startSec.toFixed(6)])).toEqual(bySec.sound!.map((x) => [x.name, x.asset, +x.startSec.toFixed(6)]));
  });

  it('音爆一整套：三件按出手排开、各自压了几 dB，和单独调三件一样', () => {
    const all = hits.sonicAttack(10, { seed: 1, hitDelaySec: 0.3 });
    const parts = [
      hits.sonicCharge(10 - hits.sonicChargeSec, { seed: 1, prefix: '音爆10-蓄力', gainDb: -2 }),
      hits.sonicBoom(10, { seed: 1, prefix: '音爆10-出手', gainDb: -4 }),
      hits.sonicImpact(10.3, { seed: 1, prefix: '音爆10-打到', gainDb: -4 }),
    ].flat();
    expect(all).toEqual(parts);
    const byEvent = defineSceneTimeline({ scene: '测试', events: { boom: { 在: { sec: 10 } } }, sound: hits.sonicAttack('boom', { seed: 1, hitDelaySec: 0.3, prefix: '音爆10' }) });
    expect(byEvent.sound!.map((x) => [x.name, +x.startSec.toFixed(6)])).toEqual(timelineOf(all).sound!.map((x) => [x.name, +x.startSec.toFixed(6)]));
  });

  it('打中太靠前：提前起的层从 0 秒起、跳过文件开头那截', () => {
    const early = hits.swingWhoosh(0.02, { seed: 3 });
    const late = hits.swingWhoosh(5, { seed: 3 });
    for (const [i, x] of early.entries()) {
      const startLate = (late[i]!.在 as { sec: number }).sec - 5 + 0.02;
      if (startLate >= 0) continue;
      expect((x.在 as { sec: number }).sec).toBe(0);
      expect(x.入点秒).toBeCloseTo(-startLate * (x.速率 ?? 1), 4);
    }
  });

  it('音爆蓄力：降八度那层的最响处落在出手前一点，出手那一刻淡完', () => {
    const [orig, low] = hits.sonicCharge(10, { seed: 1 });
    expect(orig!.在).toEqual({ sec: 10 });
    expect(low!.在).toEqual({ sec: 10 });
    expect(low!.速率).toBe(0.5);
    // 入点秒 + 放到最响处的秒 × 速率 = 文件最响处（秒，四个变体在 1.36～1.55）
    const peakSec = low!.入点秒! + (hits.sonicChargeSec - hits.sonicChargeLeadSec) * 0.5;
    expect(peakSec).toBeGreaterThan(1.3);
    expect(peakSec).toBeLessThan(1.6);
    expect(low!.end).toEqual({ 长秒: hits.sonicChargeSec });
    expect(low!.fadeOutSec).toBe(hits.sonicChargeLeadSec);
  });
});
