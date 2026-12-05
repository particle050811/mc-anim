// 护盾裂纹：护盾形状（7 块薄板）、模型空间和场景互换、裂纹都在护盾里面并且按时间往外爬、第二刀（或重拳）碎、碎片拼起来正好是原来的护盾、碎片按时间飞散淡掉。
import { describe, expect, it } from 'vitest';
import { insideShield, SHIELD_PLATES, shieldToLocal, shieldToWorld, type ShieldFrame } from './护盾术状态.ts';
import { planShieldDamage, shieldCrackGlows, shieldShardStates, shieldShatteredAt, type ShieldHit } from './护盾裂纹.ts';

const frame: ShieldFrame = { at: [10, 5, 1.4], dir: [1, 0, 0] };
const area = (pts: [number, number][]) => Math.abs(pts.reduce((s, p, i) => s + p[0] * pts[(i + 1) % pts.length]![1] - pts[(i + 1) % pts.length]![0] * p[1], 0)) / 2;
const shieldArea = SHIELD_PLATES.reduce((s, p) => s + (p.rect[2] - p.rect[0]) * (p.rect[3] - p.rect[1]), 0);

describe('护盾裂纹', () => {
  it('护盾形状：12 宽 14 高的阶梯八角；模型空间 ↔ 场景来回一样；朝东放时面在 x = 10 那个竖直面里', () => {
    expect(insideShield(0, 0)).toBe(true);
    expect(insideShield(0, 6.9)).toBe(true);
    expect(insideShield(5.5, 6.5)).toBe(false);
    expect(shieldArea).toBe(12 * 8 + 6 + 2 + 10 + 6 + 8 + 4);
    const w = shieldToWorld(frame, 3, -2, 0);
    expect(w[0]).toBeCloseTo(10, 9);
    const [x, y] = shieldToLocal(frame, w);
    expect(x).toBeCloseTo(3, 9);
    expect(y).toBeCloseTo(-2, 9);
    expect(shieldToWorld(frame, 0, 7, 0)[2]).toBeGreaterThan(frame.at[2]);
  });
  const hits: ShieldHit[] = [
    { sec: 1, at: shieldToWorld(frame, 1, 1), kind: 'blade', dir: [0, -1, 0], strength: 1.4 },
    { sec: 1.45, at: shieldToWorld(frame, -1, -2), kind: 'blade', dir: [0, 0.4, 1], strength: 1.8 },
  ];
  const plan = planShieldDamage(frame, hits, { seed: 7, ground: 0 });
  it('裂纹都在护盾里面；第一刀之前没有，之后按时间往外爬', () => {
    for (const c of plan.cracks) {
      expect(insideShield(...c.a)).toBe(true);
      expect(insideShield(...c.b)).toBe(true);
      expect(c.t1).toBeGreaterThanOrEqual(c.t0);
    }
    expect(shieldCrackGlows(plan, 0.99)).toEqual([]);
    const n = (sec: number) => shieldCrackGlows(plan, sec).length;
    expect(n(1.02)).toBeGreaterThan(0);
    expect(n(1.3)).toBeGreaterThan(n(1.02));
  });
  it('第二刀碎：碎了以后不画裂纹；碎片拼起来正好是原来的护盾（面积对得上）', () => {
    expect(plan.shatterSec).toBe(1.45);
    expect(shieldShatteredAt(plan, 1.44)).toBe(false);
    expect(shieldShatteredAt(plan, 1.45)).toBe(true);
    expect(shieldCrackGlows(plan, 1.5)).toEqual([]);
    const total = plan.shards.reduce((s, sh) => s + sh.pieces.reduce((t, p) => t + area(p.pts), 0), 0);
    expect(total).toBeCloseTo(shieldArea, 1);
    expect(plan.shards.length).toBeGreaterThan(15);
  });
  it('碎片：碎的那一刻在护盾上，之后往外飞、最后淡没', () => {
    const s0 = shieldShardStates(plan, 1.45);
    expect(s0.length).toBe(plan.shards.length);
    for (const s of s0) expect(Math.abs(s.center[0] - 10)).toBeLessThan(0.05);
    const s1 = shieldShardStates(plan, 1.75);
    const spread = (st: typeof s0) => st.reduce((m, s) => Math.max(m, Math.hypot(s.center[0] - 10, s.center[1] - 5)), 0);
    expect(spread(s1)).toBeGreaterThan(spread(s0));
    expect(shieldShardStates(plan, 1.45 + 2)).toEqual([]);
  });
  it('重拳（≥ 2.2）一下就碎；轻拳只裂', () => {
    const heavy = planShieldDamage(frame, [{ sec: 1, at: frame.at, kind: 'fist', dir: [-1, 0, 0], strength: 2.6 }]);
    expect(heavy.shatterSec).toBe(1);
    const light = planShieldDamage(frame, [{ sec: 1, at: frame.at, kind: 'fist', dir: [-1, 0, 0], strength: 1.2 }]);
    expect(light.shatterSec).toBeNull();
    expect(light.cracks.length).toBeGreaterThan(6);
  });
  it('只管一处的选项：不给照旧（碎那一下封顶重档、不反色不裂屏）；look.uncapped 照强度进终结档，shards.fine 切得更碎、拼起来还是原来的护盾', () => {
    const fist = { sec: 1, at: frame.at, kind: 'fist' as const, dir: [-1, 0, 0] as [number, number, number], strength: 2.8, shatter: true };
    const plain = planShieldDamage(frame, [fist], { seed: 3 });
    expect(plain.bursts[0]!.tier).toBe('heavy');
    expect(plain.bursts[0]!.invert).toBeUndefined();
    expect(plain.bursts[0]!.cracks).toBeUndefined();
    expect(plain.shardGlow).toBe(0);
    const fin = planShieldDamage(frame, [{ ...fist, look: { uncapped: true, invertFrames: ['invert', 'threshold'], cracks: false }, shards: { fine: 2.2, speed: 1.5, glow: 1 } }], { seed: 3 });
    expect(fin.bursts[0]!.tier).toBe('finisher');
    expect(fin.bursts[0]!.invert?.frames).toEqual(['invert', 'threshold']);
    expect(fin.bursts[0]!.cracks).toBeUndefined();
    expect(fin.shardGlow).toBe(1);
    expect(fin.shards.length).toBeGreaterThan(plain.shards.length * 3);
    // 切得碎时薄板边上不到 0.02 像素² 的碎渣扔掉，少一点点
    const total = fin.shards.reduce((s, sh) => s + sh.pieces.reduce((t, p) => t + area(p.pts), 0), 0);
    expect(Math.abs(total - shieldArea)).toBeLessThan(0.3);
  });
});
