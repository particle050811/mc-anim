// 酒狐的表情和飘动的硬要求：单独算哪一帧都一样；动起来连续、不一帧甩过去；瞬移不甩飞；有风就往下风头飘；眨眼不打断绷着的表情。
import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { demos } from '../核对/酒狐动作/示范.ts';
import { faceTrack, foxFaces } from './酒狐表情.ts';
import { foxFlow, type FoxMoment } from './酒狐飘动.ts';
import { foxPoses } from './酒狐姿势.ts';

const spread = (a: ReturnType<typeof foxFlow>, b: ReturnType<typeof foxFlow>, bones = Object.keys(a)) => Math.max(...bones.flatMap((n) => a[n]!.rot!.map((v, i) => Math.abs((((v - b[n]!.rot![i]! + 540) % 360) + 360) % 360 - 180))));
const hairAndTail = ['LongHair', 'LongHair2', 'Tail', 'Tail2', 'Tail3', 'Bangs'];
const standing = (loc: V3 = [0, 0, 0], yaw = 0): FoxMoment => ({ loc, yaw, pose: foxPoses.guard });

describe('酒狐飘动', () => {
  it('单独算哪一帧都一样，数都是有限的', () => {
    for (const d of demos) {
      const t = d.from + 0.4, once = foxFlow(d.at, t);
      foxFlow(d.at, t + 0.3);
      expect(foxFlow(d.at, t)).toEqual(once);
      for (const b of Object.values(once)) for (const v of b.rot!) expect(Number.isFinite(v)).toBe(true);
    }
  });
  it('跑、停、挨打都连得上：长发、尾巴一帧转不过 45 度', () => {
    for (const d of demos.filter((x) => !x.name.includes('瞬移'))) {
      let before = foxFlow(d.at, d.from);
      for (let i = 1; i <= d.every * d.cells; i++) {
        const now = foxFlow(d.at, d.from + i / 60);
        expect(spread(before, now, hairAndTail), `${d.name} 第 ${i} 帧`).toBeLessThan(45);
        before = now;
      }
    }
  });
  it('瞬移、换场人和头发一起过去，和没挪过一样', () => {
    const still = foxFlow(() => standing(), 2), jumped = foxFlow((t) => (t < 1.95 ? standing() : standing([14, 5, 0])), 2);
    expect(spread(still, jumped)).toBeLessThan(1);
  });
  it('迎面的风把长发往后吹', () => {
    // 面朝北（+Y），风从北往南
    const back = (wind: V3) => foxFlow(() => standing(), 2, () => wind).LongHair!.rot![0]!;
    expect(Math.abs(back([0, -20, 0]) - back([0, 0, 0]))).toBeGreaterThan(25);
  });
});

describe('酒狐表情', () => {
  const faceAt = faceTrack([{ t: 0, face: 'calm' }, { t: 20, face: 'fierce' }, { t: 40, face: 'calm' }]);
  const lids = (from: number, to: number) => Array.from({ length: Math.round((to - from) * 60) }, (_, i) => faceAt(from + i / 60).lidR);
  it('平时自己眨眼，间隔不齐', () => {
    const shut = lids(0.5, 19).flatMap((v, i, all) => (v > 0.99 && !(all[i - 1]! > 0.99) ? [i / 60] : []));
    expect(shut.length).toBeGreaterThan(5);
    const gaps = shut.slice(1).map((t, i) => t - shut[i]!);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(0.5);
  });
  it('瞪着的时候不眨', () => expect(new Set(lids(20.5, 39)).size).toBe(1));
  it('换表情照给的时刻换到位', () => expect(faceAt(20.13).frown).toBeCloseTo(foxFaces.fierce.frown, 5));
});
