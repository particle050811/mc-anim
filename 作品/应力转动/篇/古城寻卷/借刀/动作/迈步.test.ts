import { describe, expect, it } from 'vitest';
import { pointAt } from '@库/角色/着地.ts';
import { placePose, poses } from './姿势库.ts';
import { bodyOf, footPath, placeFeet } from './迈步.ts';

// 踩着地的姿势按 ground 1 交给骨架算髋高，骨架不算腿的侧摆，脚往外张几度时差零点几毫米
const near = (a: readonly number[], b: readonly number[], tol = 2e-3) => a.every((v, i) => Math.abs(v - b[i]!) < tol);

describe('迈步', () => {
  it('placeFeet 摆出来的脚底就是给的那一点（着地.ts 的 pointAt 量），两脚都离地也对', () => {
    for (const [yaw, pitch, hipPx] of [[0, 0, 10.5], [36, -30, 8], [-62, -15, 10.2], [157, 8, 9.5], [83, 2, 7]] as const) {
      const body = { loc: [3, -2, 0.5], yaw, pitch, hipPx };
      const fwd = [-Math.sin((yaw * Math.PI) / 180), Math.cos((yaw * Math.PI) / 180)];
      const right = [Math.cos((yaw * Math.PI) / 180), Math.sin((yaw * Math.PI) / 180)];
      const soleR = [3 + 0.2 * fwd[0]! + 0.15 * right[0]!, -2 + 0.2 * fwd[1]! + 0.15 * right[1]!, 0.5];
      const soleL = [3 - 0.25 * fwd[0]! - 0.1 * right[0]!, -2 - 0.25 * fwd[1]! - 0.1 * right[1]!, 0.6];
      for (const lift of [0, 0.05]) {
        const [r, l] = [[soleR[0]!, soleR[1]!, soleR[2]! + lift], [soleL[0]!, soleL[1]!, soleL[2]! + lift]];
        const p = placeFeet(placePose(poses.tense, [0, 0, 0]), body, r, l);
        expect(p.ground).toBe(lift ? 0 : 1);
        expect(near(pointAt(p, 'footR'), r)).toBe(true);
        expect(near(pointAt(p, 'footL'), l)).toBe(true);
      }
    }
  });

  it('ground 1 的姿势照它自己的脚底重摆，腿和髋高不变', () => {
    const p = { ...placePose(poses.tense, [1, 2, -1], 40) };
    const q = placeFeet(p, bodyOf(p, -1), pointAt(p, 'footR'), pointAt(p, 'footL'));
    for (const k of ['legR', 'kneeR', 'legL', 'kneeL'] as const) expect(q[k]!).toBeCloseTo(p[k]!, 6);
    expect(near(pointAt(q, 'footR'), pointAt(p, 'footR'))).toBe(true);
  });

  it('footPath：撑地钉住，换脚先抬再挪、落下前已挪完；跟着身子挪时两头照样钉在落脚点，落进铲地滑那段一路跟着身子', () => {
    const plants = [{ t0: 0, t1: 1, at: [0, 0, 0] }, { t0: 2, t1: 3, at: [1, 0, 0] }];
    const path = footPath(plants, 0.2);
    expect(path(0.5)).toEqual([0, 0, 0]);
    expect(path(2.5)).toEqual([1, 0, 0]);
    expect(path(1.5)[2]).toBeCloseTo(0.2, 9);
    // 头一成只往上抬、末一成只往下放；贴着地（0.12 格以内）的那几帧几乎不平挪（体检算脚滑的是一帧挪 0.012 格以上）
    expect(path(1.09)[0]).toBe(0);
    expect(path(1.91)[0]).toBeCloseTo(1, 9);
    for (let t = 1; t <= 2; t += 0.01) if (path(t)[2]! < 0.12) expect(Math.min(path(t)[0]!, 1 - path(t)[0]!)).toBeLessThan(0.012);
    // 跟着身子：前半截比地上两点间的直线靠前（不落在身后），两头照样停在起脚、落脚点
    const carried = footPath(plants, 0.2, (t) => [t * 0.5, 0, 0]);
    expect(carried(1.05)[0]).toBe(0);
    expect(carried(1.3)[0]).toBeGreaterThan(path(1.3)[0]! + 0.05);
    expect(carried(1.95)[0]).toBeCloseTo(1, 9);
    expect(carried(2)[0]).toBe(1);
    const skid = footPath([plants[0]!, { ...plants[1]!, slide: (t: number) => [1 + (t - 2) * 0.4, 0, 0] }], 0.2, (t) => [t * 0.5, 0, 0]);
    expect(skid(1.95)[0]).toBeCloseTo(1 - 0.025, 9);
    expect(skid(2.5)[0]).toBeCloseTo(1.2, 9);
  });
});
