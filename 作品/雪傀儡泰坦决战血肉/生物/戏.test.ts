// 钉住几件用户会骂的事：动作连着走不急停、踩着的脚不滑、蹦跳落地正好在地上。
import { describe, expect, it } from 'vitest';
import { leap, perform, stride, waddle, type Leaps, type Steps } from './戏.ts';

const beats = Array.from({ length: 401 }, (_, i) => 1 + i * 0.01);

describe('perform', () => {
  const rest = { neck: 0, jaw: 0 };
  const cues = [[2, { neck: 40 }], [3, { neck: -20, jaw: 30 }]] as const;
  it('写的那一拍上到位，没写的量不动', () => {
    expect(Math.abs(perform(rest, cues, 2).neck - 40)).toBeLessThan(0.4);
    expect(perform(rest, cues, 3)).toEqual({ neck: expect.closeTo(-20, 0), jaw: expect.closeTo(30) });
    expect(perform(rest, cues, 1.8).jaw).toBe(0);
  });
  it('两个姿势之间一直在动，没有定住的一截', () => {
    const still = beats.filter((b) => b > 1.3 && b < 2.9 && Math.abs(perform(rest, cues, b + 0.02).neck - perform(rest, cues, b).neck) < 0.05);
    // 只有折返那一下会慢到接近零
    expect(still.length).toBeLessThan(8);
  });
  it('相邻百分之一拍之间不跳', () => {
    for (const b of beats) expect(Math.abs(perform(rest, cues, b + 0.01).neck - perform(rest, cues, b).neck)).toBeLessThan(2);
  });
});

describe('stride', () => {
  const steps: Steps = [[1.5, 0.3], [2, 0.6], [2.5, 0.9], [3, 1.2], [4, 1.8]];
  it('踩着地的脚一动不动', () => {
    for (const b of beats) for (const pair of [0, 1] as const) {
      const [now, next] = [stride(steps, b).feet[pair], stride(steps, b + 0.01).feet[pair]];
      if (now.lift === 0 && next.lift === 0) expect(next.at).toBeCloseTo(now.at, 9);
    }
  });
  it('两组脚不同时离地，走完全程', () => {
    for (const b of beats) expect(Math.min(...stride(steps, b).feet.map((f) => f.lift))).toBeLessThan(1e-9);
    expect(stride(steps, 5).ahead).toBeCloseTo(1.8);
  });
});

describe('leap', () => {
  const leaps: Leaps = [[1.4, 2, 0.8, 0.7], [3.2, 4, 0.5, 1]];
  it('起跳、落地时都在地上，落着的时候不往前滑', () => {
    for (const b of [1, 1.4, 2, 2.6, 3.2, 4, 4.5]) expect(leap(leaps, b).height).toBeCloseTo(0);
    expect(leap(leaps, 3.1).ahead).toBeCloseTo(leap(leaps, 2).ahead);
  });
});

describe('waddle', () => {
  it('踩着的底角不滑，一路往前（−y）', () => {
    const steps = [2, 3, 4], half = 0.34;
    const corner = (b: number, side: number) => {
      const { x, y, yaw } = waddle(steps, b, half);
      return [x + side * half * Math.cos((yaw * Math.PI) / 180), y + side * half * Math.sin((yaw * Math.PI) / 180)];
    };
    for (const [b, side] of [[1.6, 1], [1.8, 1], [2.6, -1], [2.9, -1]] as const) corner(b, side).forEach((v, i) => expect(corner(b + 0.05, side)[i]).toBeCloseTo(v, 6));
    expect(waddle(steps, 5, half).y).toBeLessThan(-0.7);
  });
});
