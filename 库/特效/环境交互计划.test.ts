// 环境交互、烟尘、裂纹三个纯模块的约定：同种子同结果（任意一帧单独渲一样）、相邻两帧连续（不许每帧重新随机，共用任务书「确定性、连续」）。
import { describe, expect, it } from 'vitest';
import { footstepsFx, groundSmash, heavyLanding, wallImpact } from './环境交互计划.ts';
import { crackDecal } from './裂纹计划.ts';
import { dustColumn, fireBurst, puffAt, smokePlume, suctionDust, type Puff } from './烟尘计划.ts';

const sample = (): Puff[] => [
  ...fireBurst({ sec: 0.4, at: [0, 0, 0.4], radius: 2.5, floor: 0, seed: 3 }),
  ...smokePlume({ sec: 0.4, at: [0, 0, 0.4], radius: 2.2, floor: 0, seed: 3 }),
  ...dustColumn({ sec: 0.4, at: [0, 0, 0], height: 8, radius: 2, floor: 0, seed: 4 }),
  ...suctionDust({ sec0: 0, sec1: 1.6, to: [0, 0, 2], radius: 5, ground: 0, seed: 5 }),
  ...heavyLanding({ sec: 0.6, at: [3, 0, 0], strength: 1.6, seed: 7 }).puffs,
];

describe('烟尘', () => {
  it('同种子出同一批', () => {
    expect(sample()).toEqual(sample());
  });
  it('相邻两帧连续：位置、半径一帧只变一点，不透明度不比它自己定的淡出快（出生那几帧的淡入不算）', () => {
    for (const f of sample()) {
      // 淡出最快的一帧：alpha × 1.3 ÷（淡出那段的秒数 × 60）
      const maxFade = (1.6 * f.alpha) / (Math.max(0.05, f.fadeOut) * f.life * 60) + 0.02;
      for (let k = Math.ceil(f.fadeIn * 60) + 1; k < 120; k++) {
        const t = f.sec + k / 60;
        const a = puffAt(f, t), b = puffAt(f, t + 1 / 60);
        if (!a || !b) continue;
        const dp = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
        expect(dp).toBeLessThan(1.2);
        expect(Math.abs(b.r - a.r)).toBeLessThan(0.5);
        expect(Math.abs(b.alpha - a.alpha)).toBeLessThan(maxFade);
      }
    }
  });
});

describe('环境交互', () => {
  it('同参数出同一包，崩碎事件都在给的时刻上', () => {
    const make = () => [
      heavyLanding({ sec: 0.6, at: [0, 0, 0], strength: 1.6, seed: 7 }),
      footstepsFx({ steps: [0.1, 0.25, 0.4].map((sec, i) => ({ sec, at: [-3 * i, 0, 0] as [number, number, number], dir: [-1, 0, 0] as [number, number, number] })), strong: true, seed: 11 }),
      wallImpact({ sec: 0.5, at: [0, 0, 2], normal: [0, -1, 0], velocity: [0, 22, 0], exit: { depth: 1 }, seed: 13 }),
      wallImpact({ sec: 0.4, at: [0, 0, 2], normal: [0, 1, 0], velocity: [0, -14, 0], penetrate: false, crater: false, seed: 19 }),
      groundSmash({ sec: 0.5, at: [0, 0, 0], radius: 4.5, strength: 1.2, seed: 17 }),
    ];
    const a = make(), b = make();
    expect(a).toEqual(b);
    // 撞不穿、不砸坑：只有飞溅，不碎格
    expect(a[3]!.breaks.every((e) => e.kind === 'spray')).toBe(true);
    // 撞穿给了墙厚：出口那面也长裂纹
    expect(a[2]!.cracks.length).toBe(2);
  });
  it('裂纹从受力点往外长：越远的点越晚长到', () => {
    const c = crackDecal({ sec: 1, at: [0, 0, 0], normal: [0, 0, 1], radius: 3, seed: 2 });
    expect(c.strips.length).toBeGreaterThan(5);
    for (const s of c.strips) for (let i = 1; i < s.dists.length; i++) expect(s.dists[i]!).toBeGreaterThanOrEqual(s.dists[i - 1]!);
    expect(c.doneSec).toBeGreaterThan(c.sec);
  });
});
