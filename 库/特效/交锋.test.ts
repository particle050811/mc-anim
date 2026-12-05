// 交锋：刀磕箭——沿刀刃那一溜从接触点扫向刀尖、箭弹走后连续地翻转飞；刀对爪——两边往相反方向推开、先快后慢；箭扎进去——箭杆抖、越抖越小；刀劈炮弹——切口亮线在、火星压在切面里。
import { describe, expect, it } from 'vitest';
import type { V3 } from '../../engine/core/坐标.ts';
import { clashPushAt, deflectedArrowAt, impaleArrowDir, planCleave, planClash, planImpale, planParry } from './交锋.ts';
import { sparkStatesAt } from './火星.ts';

const len = (v: V3) => Math.hypot(...v);

describe('交锋', () => {
  it('刀磕箭：箭弹走（来速的 0.35）、每帧挪得连续、箭头在转；刀刃那一溜的出生点在刀根到刀尖之间', () => {
    const p = planParry({ sec: 1, contact: [0, 0, 1.3], bladeRoot: [0.3, -0.2, 1.1], bladeTip: [-0.5, 0.4, 1.6], arrowVel: [80, 0, 0], ground: 0, seed: 2 });
    expect(len(p.arrow.vel)).toBeCloseTo(28, 6);
    expect(deflectedArrowAt(p.arrow, 0.99)).toBeNull();
    const a = deflectedArrowAt(p.arrow, 1.1)!;
    const b = deflectedArrowAt(p.arrow, 1.1 + 1 / 60)!;
    expect(len([b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]])).toBeLessThan(30 / 60 + 0.1);
    expect(a.dir).not.toEqual(b.dir);
    const edge = p.burst.sparks[p.burst.sparks.length - 1]!;
    expect(edge.to).toBeDefined();
    expect(p.burst.streaks.length).toBe(1);
  });
  it('刀对爪：A 往 +push、B 往 −push，推开先快后慢、推完停住', () => {
    const c = planClash({ sec: 1, contact: [0, 0, 1.4], push: [1, 0, 0], strength: 2, pushA: 0.8, pushB: 0.3 });
    expect(clashPushAt(c, 0.9, 'A')).toEqual([0, 0, 0]);
    const a1 = clashPushAt(c, 1.05, 'A')[0];
    const a2 = clashPushAt(c, 1.1, 'A')[0];
    expect(a1).toBeGreaterThan(0);
    expect(a2 - a1).toBeLessThan(a1);
    expect(clashPushAt(c, 2, 'A')[0]).toBeCloseTo(0.8, 9);
    expect(clashPushAt(c, 2, 'B')[0]).toBeCloseTo(-0.3, 9);
  });
  it('箭扎进去：箭杆来回抖，0.5 秒后基本不抖', () => {
    const p = planImpale({ sec: 1, at: [0, 0, 1.8], dir: [-1, 0, 0] });
    const off = (sec: number) => Math.acos(Math.min(1, -impaleArrowDir(p, sec)[0]));
    expect(off(0.9)).toBe(0);
    expect(Math.max(...[1.01, 1.02, 1.03, 1.04].map(off))).toBeGreaterThan(0.05);
    expect(off(1.6)).toBeLessThan(0.01);
  });
  it('刀劈炮弹：切口一道亮线、火星压在切面里（离切面最多偏 fanThickness）', () => {
    const p = planCleave({ sec: 1, at: [0, 0, 1.3], sweep: [0, 0, -1], cutNormal: [0, 1, 0], ground: 0 });
    expect(p.streaks.length).toBe(1);
    const fan = p.sparks[p.sparks.length - 1]!;
    for (const s of sparkStatesAt(fan, 1.03)) {
      if (!s) continue;
      const d: V3 = [s.p[0], s.p[1], s.p[2] - 1.3];
      if (len(d) < 0.05) continue;
      expect(Math.abs(d[1]) / len(d)).toBeLessThan(Math.sin(((fan.fanThickness ?? 8) * Math.PI) / 180) + 0.05);
    }
  });
});
