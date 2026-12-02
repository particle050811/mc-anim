// 监守者音爆的过程：出手默认在蓄力后 1.7 秒（原版第 34 刻）、打中 = 出手 + 距离 / 速度；蓄力之前什么都不画；线上的环按波前到的先后出现；打中那一帧就有闪光。
import { describe, expect, it } from 'vitest';
import { sonicBoomFx, sonicBoomGlows, sonicBoomSprites } from './监守者音爆过程计划.ts';

const plan = sonicBoomFx({ origin: [0, 0, 2], target: [-30, 0, 2], chargeStartSec: 0.1 });

describe('监守者音爆过程', () => {
  it('时间：出手 1.8 秒、30 格外 0.25 秒后打中；出手不在蓄力之后就报错', () => {
    expect(plan.fireSec).toBeCloseTo(1.8, 12);
    expect(plan.hitSec).toBeCloseTo(2.05, 12);
    expect(() => sonicBoomFx({ origin: [0, 0, 0], target: [1, 0, 0], chargeStartSec: 1, fireSec: 1 })).toThrow();
  });
  it('蓄力之前什么都不画', () => {
    expect(sonicBoomGlows(plan, 0.09)).toEqual([]);
    expect(sonicBoomSprites(plan, 0.09)).toEqual([]);
  });
  it('出手后 0.1 秒：波前跑了 12 格，线上只有 12 格以内的环', () => {
    const rings = sonicBoomSprites(plan, plan.fireSec + 0.1).filter((s) => s.facing === 'beam');
    expect(rings.length).toBeGreaterThan(0);
    for (const r of rings) expect(-r.p[0]).toBeLessThanOrEqual(12 + 1e-6);
  });
  it('打中那一帧（帧时刻带浮点误差）就有打到点的闪光', () => {
    const glows = sonicBoomGlows(plan, plan.hitSec - 1e-9);
    expect(glows.some((g) => g.a === plan.target)).toBe(true);
  });
});
