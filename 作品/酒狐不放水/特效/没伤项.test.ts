// 没伤的刀：烟顺着刀的去向走、不钻地；连着砍时不越积越厚；没有金色；任意一刻单独算都一样。
import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { vDot, vNorm, vSub } from '@库/特效/向量.ts';
import { billowsOf, glintsOf, smokeSec, unhurtImpacts, type Unhurt } from './没伤项.ts';

const at: V3 = [0, 0, 8.2], ground = 7;
const one = (dir: V3, power = 1): Unhurt[] => [{ sec: 1, at, dir, power, seed: 3 }];
/** 一刻里的烟有多厚：每团的面积乘上没蚀掉的、看得见的那几成 */
const thickness = (hits: readonly Unhurt[], sec: number) => billowsOf(hits, sec, ground).reduce((sum, b) => sum + b.r * b.r * (1 - b.erode) * b.alpha, 0);

describe('烟', () => {
  it('没砍、散完了都没有', () => {
    expect(billowsOf(one([1, 0, 0]), 0.99, ground)).toHaveLength(0);
    expect(billowsOf(one([1, 0, 0]), 1 + smokeSec, ground)).toHaveLength(0);
    expect(billowsOf(one([1, 0, 0]), 1.0001, ground).length).toBeGreaterThan(5);
  });
  it('整团都在刀去的那一边，越走越远', () => {
    for (const dir of [[1, 0, 0], [-1, 2, 0.5], [0, 0, 1]] as V3[]) {
      const d = vNorm(dir), far = [0.03, 0.08, 0.2].map((age) => { const all = billowsOf(one(dir), 1 + age, ground).map((b) => vDot(vSub(b.p, at), d)); expect(Math.min(...all)).toBeGreaterThan(-0.1); return all.reduce((s, v) => s + v, 0) / all.length; });
      expect(far[1]).toBeGreaterThan(far[0]!);
      expect(far[2]).toBeGreaterThan(far[1]!);
    }
  });
  it('越重喷得越远、越大', () => {
    const size = (power: number) => Math.max(...billowsOf(one([1, 0, 0], power), 1.2, ground).map((b) => b.p[0] + b.r));
    expect(size(2)).toBeGreaterThan(1.3 * size(1));
    expect(size(0.5)).toBeLessThan(0.8 * size(1));
  });
  it('往下砍的烟贴着地散，不钻下去', () => { for (const b of billowsOf(one([0.2, 0, -1], 2), 1.25, ground)) expect(b.p[2]).toBeGreaterThan(ground + 0.5 * b.r); });
  it('连着砍十四刀，最厚的时候也不到一刀的两倍半；不催的话早就叠成一堵墙', () => {
    const flurry: Unhurt[] = Array.from({ length: 14 }, (_, i) => ({ sec: 1 + 0.107 * i, at, dir: [Math.cos(i * 2.1), Math.sin(i * 2.1), 0.2], power: 1, seed: i + 1 }));
    const times = Array.from({ length: 150 }, (_, i) => 1 + i / 60), single = Math.max(...times.map((t) => thickness(flurry.slice(0, 1), t)));
    expect(Math.max(...times.map((t) => thickness(flurry, t)))).toBeLessThan(2.5 * single);
    expect(Math.max(...times.map((t) => flurry.reduce((sum, hit) => sum + thickness([hit], t), 0)))).toBeGreaterThan(3.5 * single);
  });
  it('隔得远的两刀各散各的', () => {
    const [near] = one([1, 0, 0]), apart: Unhurt = { ...near!, at: [9, 0, 8.2], sec: 1.1, seed: 8 };
    expect(billowsOf([near!, apart], 1.3, ground).slice(0, billowsOf([near!], 1.3, ground).length)).toEqual(billowsOf([near!], 1.3, ground));
  });
});

it('短芒只亮几帧，火星灰白，哪一样都不带金', () => {
  const now = glintsOf(one([1, 0, 0]), 1.01), later = glintsOf(one([1, 0, 0]), 1.12);
  expect(now.filter((g) => g.w > 0.018 && !g.round && g.heat === 1)).toHaveLength(3);
  expect(later.every((g) => !g.round && g.heat < 1)).toBe(true);
  // 金色是红多蓝少；这里蓝不少于红
  for (const g of [...now, ...later]) expect(g.color[2]).toBeGreaterThanOrEqual(g.color[0]);
});
it('震得比真打中轻', () => { for (const x of unhurtImpacts(one([1, 0, 0], 2))) expect(x.strength).toBeLessThan(0.009); });
