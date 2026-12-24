import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { planArmor, type ArmorSource } from './护甲项.ts';
import type { Pillar } from './柱群项.ts';

const at: V3 = [0, 0, 0];
const pillar = (riseAt: number, breakAt?: number): Pillar => ({ at, riseAt, breakAt, seed: 1 });
/** 第一轮三根（1 秒起，3、4、5 秒碎），她 6～8 秒去藏柱子，第二轮三根（9 秒起，11、12、13 秒碎），20 秒世界斩、20.5 秒被吞掉 */
const source: ArmorSource = {
  pillars: [pillar(1, 3), pillar(1.2, 4), pillar(1.4, 5), pillar(9, 11), pillar(9.1, 12), pillar(9.2, 13)],
  gone: [[6, 7], [7, 8], [20.5, 30]],
  blows: [{ t: 2, who: 'her', kind: 'clash', strength: 1 }, { t: 5.8, who: 'her', kind: 'hurt', strength: 2 }, { t: 15, who: 'her', kind: 'smoke', strength: 1, at: [1, 0, 1] }, { t: 15, who: 'fox', kind: 'hurt', strength: 1 }],
  shotStarts: [0, 10, 13.2, 18], her: () => at, contactAt: () => [0, 0, 1.15], boots: () => 0, hush: () => 0, refill: 17, clock: (t) => t, steadyAt: 16, slash: { sec: 20, at, normal: [0, 1, 0] },
};
const armorAt = planArmor(source), gainAt = (t: number) => armorAt(t)?.gain ?? 0;

describe('护甲几时亮', () => {
  it('第一轮：柱子没连上时没有，碎一根暗一档，全碎半秒内灭掉', () => {
    expect(armorAt(1.1)).toBeNull();
    expect(gainAt(2.9)).toBeCloseTo(0.7);
    expect(gainAt(3.9)).toBeCloseTo(0.48, 2);
    expect(gainAt(4.9)).toBeCloseTo(0.26, 2);
    expect(gainAt(5.05)).toBeGreaterThan(gainAt(4.9));
    expect(armorAt(5.25)!.front).toBeLessThan(0.6);
    expect(armorAt(5.5)).toBeNull();
  });
  it('第二轮：藏好柱子回来就暗暗亮着，地上碎一根照样暗一档', () => {
    expect(armorAt(7.5)).toBeNull();
    expect(gainAt(8.5)).toBeCloseTo(0.25);
    expect(gainAt(10.9)).toBeCloseTo(0.7, 2);
    expect(gainAt(11.9)).toBeCloseTo(0.48, 2);
    expect(gainAt(12.9)).toBeCloseTo(0.26, 2);
    expect(gainAt(11.02)).toBeGreaterThan(0.6);
  });
  it('地上最后一根碎了，等镜头切过来才往下退，退到靴子就停，不灭', () => {
    expect(armorAt(13.3)!.front).toBeCloseTo(1.1);
    expect(armorAt(13.6)!.front).toBeLessThan(0.9);
    for (const t of [13.9, 14.9]) { expect(armorAt(t)!.front).toBeCloseTo(0.13); expect(gainAt(t)).toBeCloseTo(0.55, 1); }
  });
  it('退下去以后挨一下没伤的：从靴子窜满全身，停一停再退；全场定住时跟着停；她借力时爬满，不再退', () => {
    expect(armorAt(15.2)!.front).toBeCloseTo(1.1);
    expect(gainAt(15.3)).toBeCloseTo(1);
    expect(armorAt(15.95)!.front).toBeCloseTo(0.13);
    const held = planArmor({ ...source, clock: (t) => (t < 15.2 ? t : t < 16 ? 15.2 : t) });
    expect(held(15.95)!.front).toBeCloseTo(1.1);
    for (const t of [17.5, 19]) { expect(armorAt(t)!.front).toBeCloseTo(1.1); expect(gainAt(t)).toBeCloseTo(0.7); }
  });
  it('打中：落点爆亮，数据里没写落点就按两个人站的地方估；真砍中的那一下不亮', () => {
    expect(armorAt(2.05)!.hits).toMatchObject([{ at: [0, 0, 1.15] }]);
    expect(armorAt(15.05)!.hits).toMatchObject([{ at: [1, 0, 1] }]);
    expect(armorAt(5.85)).toBeNull();
  });
  it('脸上有戏的时候整身收一半', () => {
    expect(planArmor({ ...source, hush: (t) => (t > 18 ? 0.5 : 0) })(19)!.gain).toBeCloseTo(0.35);
  });
  it('白线穿过去就断开、剥落，她被吞掉之前剥完', () => {
    expect(armorAt(19.9)!.cut).toBeUndefined();
    expect(armorAt(20.09)!.cut!.peel).toBeCloseTo(0.2);
    expect(armorAt(20.46)).toBeNull();
    expect(planArmor({ ...source, gone: [[6, 8], [20.3, 30]] })(20.15)!.cut!.peel).toBeCloseTo(0.5);
  });
  it('线穿过以后切了近景：先只断开，剥落等到那一镜', () => {
    const close = planArmor({ ...source, shotStarts: [0, 20.2], gone: [[6, 8], [20.6, 30]] });
    expect(close(20.19)!.cut).toMatchObject({ peel: 0 });
    expect(close(20.4)!.cut!.peel).toBeCloseTo(0.5);
    expect(close(20.4)!.cut!.age).toBeCloseTo(0.2);
  });
  it('编排挪了，护甲跟着挪', () => {
    const later = planArmor({ ...source, pillars: source.pillars.map((p) => ({ ...p, riseAt: p.riseAt + 0.5, breakAt: p.breakAt! + 0.5 })) });
    for (const t of [1.5, 2.7, 3.45, 3.9, 5.2]) expect(later(t + 0.5)?.gain).toBeCloseTo(armorAt(t)?.gain ?? NaN);
  });
});
