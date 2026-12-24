// 裂缝的硬要求：撑开、合上照定好的几帧走；划不开的那道绝不张口；洞面的轴互相垂直；花瓣从正面进洞、不从地底下来、不跳。
import { describe, expect, it } from 'vitest';
import { vCross, vDot, vLen, vSub } from '@库/特效/向量.ts';
import { riftAxes, riftFlakes, riftLights, riftPace, riftShape, riftStars, type Rift } from './裂缝项.ts';

const f = 1 / 60;
const hand: Rift = { at: [0.6, 0, 1.3], normal: [-0.9, -0.3, -0.2], up: [-0.2, 0, 1], tall: 0.425, line: 1, open: 1.05, close: 2, ground: 0, seed: 3 };
const lying: Rift = { at: [0, 0, 0.03], normal: [0, 0, 1], up: [1, 0.3, 0], tall: 1.15, wide: 0.78, line: 1, open: 1.1, close: 2, drawn: 0.08, ground: 0, seed: 7 };
const times = (from: number, to: number) => Array.from({ length: Math.round((to - from) / f) + 1 }, (_, i) => from + i * f);

describe('开合', () => {
  it('先是一道线，再撑开：4 帧到六成，12 帧冲过头，18 帧回来', () => {
    expect(riftShape(hand, 0.99)).toMatchObject({ wide: 0, line: { light: 0 } });
    const thin = riftShape(hand, 1.045);
    expect(thin.wide).toBe(0);
    expect(thin.line.light).toBeGreaterThan(0.9);
    const grown = (frames: number) => riftShape(hand, 1.05 + frames * f).wide / hand.tall;
    expect(grown(4)).toBeCloseTo(0.59, 1);
    expect(grown(12)).toBeCloseTo(1.06, 2);
    expect(grown(18)).toBeCloseTo(1, 2);
  });
  it('5 帧一路收窄并成一道亮线，再 4 帧灭', () => {
    const wide = times(2, 2 + riftPace.shut - f).map((t) => riftShape(hand, t).wide);
    wide.slice(1).forEach((w, i) => expect(w).toBeLessThan(wide[i]!));
    const slit = riftShape(hand, 2 + riftPace.shut + f / 2);
    expect(slit.wide).toBe(0);
    expect(slit.line.light).toBeGreaterThan(0.9);
    expect(riftShape(hand, 2 + riftPace.shut + riftPace.die + 1e-6).line.light).toBe(0);
  });
  it('没给 open 的划不开：亮一下就灭，不张口、不吸东西', () => {
    const stuck: Rift = { ...lying, open: undefined, close: undefined }, seen = times(0.9, 2).map((t) => riftShape(stuck, t));
    expect(Math.max(...seen.map((s) => s.wide))).toBe(0);
    expect(Math.max(...seen.map((s) => s.line.light))).toBeGreaterThan(1);
    expect(seen.at(-1)!.line.light).toBe(0);
    for (const t of times(0.9, 2)) expect(riftFlakes(stuck, t).length + riftStars(stuck, t).length).toBe(0);
  });
  it('没给 close 的一直开着', () => expect(riftShape({ ...hand, close: undefined }, 60).wide).toBeGreaterThan(hand.tall));
});

describe('洞面', () => {
  it('三根轴互相垂直，从正面看 x 在右手', () => {
    for (const r of [hand, lying]) {
      const { x, y, n } = riftAxes(r);
      for (const v of [x, y, n]) expect(vLen(v)).toBeCloseTo(1, 9);
      expect(vLen(vSub(vCross(x, y), n))).toBeLessThan(1e-9);
      expect(vDot(y, r.up)).toBeGreaterThan(0);
    }
  });
  it('灯在洞面正面，没开的时候不亮', () => {
    expect(riftLights(hand, 0.9)).toEqual([]);
    const [lamp] = riftLights(hand, 1.5);
    expect(vDot(vSub(lamp!.at, hand.at), riftAxes(hand).n)).toBeGreaterThan(0.2);
  });
});

describe('花瓣和灰', () => {
  it('从正面进洞，不钻到地底下；哪一帧单独算都一样', () => {
    for (const r of [hand, lying]) {
      const { n } = riftAxes(r);
      for (const t of times(1, 1.95)) for (const { at, size } of riftFlakes(r, t)) {
        expect(at.every(Number.isFinite) && Number.isFinite(size)).toBe(true);
        expect(at[2]).toBeGreaterThan(0);
        if (at[2] > 0.031) expect(vDot(vSub(at, r.at), n)).toBeGreaterThan(-1e-6);
      }
      expect(riftFlakes(r, 1.6)).toEqual(riftFlakes(r, 1.6));
    }
  });
  it('合上以后往正面喷得多', () => {
    const { n } = riftAxes(hand), out = riftFlakes(hand, 2.35), ahead = out.filter((p) => vDot(vSub(p.at, hand.at), n) > 0);
    expect(out.length).toBeGreaterThan(60);
    expect(ahead.length / out.length).toBeGreaterThan(0.7);
  });
  it('不跳：看得见的每一片，两毫秒以后还在旁边', () => {
    for (const t of times(1.1, 2.6)) {
      const later = riftFlakes(hand, t + 0.002);
      for (const p of riftFlakes(hand, t)) if (p.size > 0.006) expect(Math.min(...later.filter((q) => q.frame === p.frame).map((q) => vLen(vSub(q.at, p.at)))), `第 ${t.toFixed(3)} 秒`).toBeLessThan(0.15);
    }
  });
});
