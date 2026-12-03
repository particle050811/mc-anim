// 打中计划：强度分档、档越重火星越多、灯越亮、冲击环越大；命中那一帧（带浮点误差）就有闪光、第一帧灯最亮；反色帧只有终结档、按 60 帧排；同一组参数算两遍一样。
import { describe, expect, it } from 'vitest';
import { hitBurstGlows, hitBurstLights, invertFrameAt, planHitBurst, tierOf, withExtras, type HitBurstOptions } from './打中计划.ts';

const base: HitBurstOptions = { kind: 'blade', at: [0, 0, 1.2], sec: 2, strength: 1, dir: [-1, 0, 0], ground: 0, seed: 3 };

describe('打中计划', () => {
  it('分档：< 0.8 轻、< 1.5 中、< 2.5 重、其余终结', () => {
    expect([0.3, 0.79, 0.8, 1.49, 1.5, 2.49, 2.5, 3].map(tierOf)).toEqual(['light', 'light', 'medium', 'medium', 'heavy', 'heavy', 'finisher', 'finisher']);
  });
  it('档越重：火星越多、灯越亮照得越远、冲击环越大、停顿越长', () => {
    const plans = [0.5, 1.2, 2, 3].map((strength) => planHitBurst({ ...base, strength }));
    const sparks = plans.map((p) => p.sparks.reduce((n, e) => n + e.count, 0));
    for (let i = 1; i < plans.length; i++) {
      expect(sparks[i]).toBeGreaterThan(sparks[i - 1]!);
      expect(plans[i]!.light.peak).toBeGreaterThan(plans[i - 1]!.light.peak);
      expect(plans[i]!.light.distance).toBeGreaterThan(plans[i - 1]!.light.distance);
      expect(plans[i]!.shocks[0]!.radius).toBeGreaterThan(plans[i - 1]!.shocks[0]!.radius);
      expect(plans[i]!.hitStopSec).toBeGreaterThan(plans[i - 1]!.hitStopSec);
    }
    expect(sparks[3]).toBeGreaterThan(600);
  });
  it('命中那一帧（3 − 1 这种带误差的也算）就有白热闪光，之前没有；第一帧灯最亮、之后褪', () => {
    const p = planHitBurst(base);
    expect(hitBurstGlows(p, 1.99)).toEqual([]);
    const g = hitBurstGlows(p, 3 - 1);
    expect(g.some((x) => x.hot === 1 && x.alpha > 1)).toBe(true);
    const l0 = hitBurstLights(p, 2)[0]!.intensity;
    expect(hitBurstLights(p, 2 + 1 / 120)[0]!.intensity).toBeCloseTo(l0, 9);
    expect(hitBurstLights(p, 2.2)[0]!.intensity).toBeLessThan(l0 * 0.3);
    expect(hitBurstGlows(p, p.end)).toEqual([]);
  });
  it('反色帧只有终结档（或点名要），从命中后一帧起 +1、+2 反色，+3 门槛，+4 恢复', () => {
    expect(planHitBurst({ ...base, strength: 2 }).invert).toBeUndefined();
    expect(planHitBurst({ ...base, strength: 2, invert: true }).invert).toBeDefined();
    const p = planHitBurst({ ...base, strength: 3 });
    const at = (f: number) => invertFrameAt([p], 2 + f / 60)?.mode ?? null;
    expect([0, 1, 2, 3, 4].map(at)).toEqual([null, 'invert', 'invert', 'threshold', null]);
    expect(p.cracks).toBeDefined();
  });
  it('同一组参数算两遍一样；加几股火星、亮线以后画得更久', () => {
    expect(hitBurstGlows(planHitBurst(base), 2.1)).toEqual(hitBurstGlows(planHitBurst({ ...base }), 2.1));
    const p = planHitBurst(base);
    const q = withExtras(p, [{ ...p.sparks[0]!, life: [2, 3], seed: 9 }], [{ from: [0, 0, 1], to: [0, 1, 1], sec: 2, durationSec: 0.1, w: 0.02 }]);
    expect(q.end).toBeGreaterThan(p.end);
    expect(hitBurstGlows(q, 2).length).toBeGreaterThan(hitBurstGlows(p, 2).length);
  });
});
