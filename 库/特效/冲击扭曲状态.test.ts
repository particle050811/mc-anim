// 冲击扭曲的透镜：命中那一帧就有（帧时刻相减带浮点误差也算）、画完以后没有；球扩成环接得上；任何时刻画面不翻折；管子跟着波前跑、跑过 decaySec 恢复。
import { describe, expect, it } from 'vitest';
import type { V3 } from '../../engine/core/坐标.ts';
import { shockEndSec, shockLensAt, shockPresets, tubeLensAt, type Shock, type ShockTube } from './冲击扭曲状态.ts';

const origin: V3 = [0, 0, 0];
const heavy: Shock = { ...shockPresets.heavy, at: origin, sec: 0.4 };

describe('冲击扭曲', () => {
  it('命中之前没有、命中那一帧有（0.4 秒写成 1.4 − 1 也算）、shockEndSec 起没有', () => {
    expect(shockLensAt(heavy, 0.39)).toBeNull();
    expect(shockLensAt(heavy, 1.4 - 1)).not.toBeNull();
    expect(shockLensAt(heavy, shockEndSec(heavy) - 1e-4)).not.toBeNull();
    expect(shockLensAt(heavy, shockEndSec(heavy))).toBeNull();
  });
  it('折射球停完、扩成环的那一刻前后剖面和幅度接得上', () => {
    const t = heavy.sec + 2 / 60;
    const a = shockLensAt(heavy, t - 1e-7)!;
    const b = shockLensAt(heavy, t + 1e-7)!;
    for (const key of ['m', 'h', 'amp'] as const) expect(Math.abs(a[key] - b[key])).toBeLessThan(1e-3);
  });
  it('三档默认、往里收的环任何时刻都不翻折：中间放大 1 / (1 − 4·amp/h) 不到 2 倍', () => {
    const shocks: Shock[] = [...Object.values(shockPresets).map((p) => ({ ...p, at: origin, sec: 0 })), { at: origin, sec: 0, radius: 3.2, strength: 1.2, implode: true }];
    for (const s of shocks) {
      for (let f = 0; f < 40; f++) {
        const lens = shockLensAt(s, f / 60);
        if (lens) expect((4 * lens.amp) / lens.h).toBeLessThan(0.5);
      }
    }
  });
  it('管子：波前按 speed 跑，跑过 decaySec 的那一截恢复，跑到头以后整根褪掉', () => {
    const tube: ShockTube = { from: [0, 0, 0], to: [36, 0, 0], startSec: 1, speed: 120 };
    expect(tubeLensAt(tube, 0.99)).toBeNull();
    const early = tubeLensAt(tube, 1.1)!;
    expect(early.from[0]).toBe(0);
    expect(early.to[0]).toBeCloseTo(12, 9);
    const late = tubeLensAt(tube, 1.4)!;
    expect(late.from[0]).toBeCloseTo(6, 6);
    expect(late.to[0]).toBe(36);
    expect(late.ampFrom).toBeCloseTo(0, 6);
    expect(late.ampTo).toBeGreaterThan(0);
    expect(tubeLensAt(tube, 1.66)).toBeNull();
  });
});
