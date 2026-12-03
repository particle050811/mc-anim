// 火星：同一秒算两遍一样（不靠上一帧）、相邻帧连续（每颗每帧挪的不超过初速度 / 60）、落地不钻地、沿刀刃一溜的按时间扫过去、持续喷的跟着滑行走、到 sparkEndSec 全灭。
import { describe, expect, it } from 'vitest';
import { sparkEndSec, sparkGlows, sparkStatesAt, type SparkEmitter } from './火星.ts';

const burst: SparkEmitter = { sec: 1, at: [0, 0, 1], count: 300, dir: [1, 0, 0.3], spread: 50, speed: [6, 30], ground: 0, life: [0.2, 0.7], ember: [0.3, 0.8], seed: 7 };

describe('火星', () => {
  it('同一秒算两遍一样；发射前没有、发射那一帧（带浮点误差）就有', () => {
    expect(sparkGlows(burst, 1.2)).toEqual(sparkGlows({ ...burst }, 1.2));
    expect(sparkGlows(burst, 0.99)).toEqual([]);
    expect(sparkGlows(burst, 2 - 1).length).toBe(300);
  });
  it('相邻帧连续：每颗每帧挪的不超过最快初速度 / 60；落地以后不钻进地里', () => {
    for (let f = 60; f < 60 + 90; f++) {
      const a = sparkStatesAt(burst, f / 60);
      const b = sparkStatesAt(burst, (f + 1) / 60);
      a.forEach((s, i) => {
        const t = b[i];
        if (!s || !t) return;
        expect(Math.hypot(t.p[0] - s.p[0], t.p[1] - s.p[1], t.p[2] - s.p[2])).toBeLessThan(30 / 60 + 1e-6);
        expect(t.p[2]).toBeGreaterThanOrEqual(0);
      });
    }
  });
  it('有的落地变余烬、躺着；到 sparkEndSec 全灭', () => {
    const states = sparkStatesAt(burst, 1.9).filter((s) => s !== null);
    expect(states.some((s) => s!.landAge !== null && Math.abs(s!.p[2] - 0.01) < 1e-6)).toBe(true);
    expect(sparkGlows(burst, sparkEndSec(burst))).toEqual([]);
  });
  it('沿刀刃一溜：sweepSec 里出生点从 at 扫到 to', () => {
    const edge: SparkEmitter = { sec: 0, at: [0, 0, 1], to: [1, 0, 1], sweepSec: 0.05, count: 200, dir: [0, 0, 1], spread: 30, speed: [3, 8], life: [0.3, 0.4], seed: 3 };
    const early = sparkStatesAt(edge, 0.01).filter((s) => s !== null);
    const late = sparkStatesAt(edge, 0.06).filter((s) => s !== null);
    expect(early.length).toBeLessThan(late.length);
    expect(Math.max(...early.map((s) => s!.p[0]))).toBeLessThan(0.5);
  });
  it('持续喷（滑行铲火星）：任何时刻都有刚出生的，出生点跟着往前走', () => {
    const slide: SparkEmitter = { sec: 0, at: [0, 0, 0.02], to: [4, 0, 0.02], emitSec: 0.5, emitPath: 'decel', count: 100, dir: [-1, 0, 1], spread: 30, speed: [2, 6], ground: 0, life: [0.15, 0.3], seed: 5 };
    const born = (sec: number) => sparkStatesAt(slide, sec).filter((s) => s !== null && s.age < 0.02);
    expect(born(0.1).length).toBeGreaterThan(0);
    expect(born(0.4).length).toBeGreaterThan(0);
    const x = (sec: number) => Math.max(...born(sec).map((s) => s!.p[0]));
    expect(x(0.4)).toBeGreaterThan(x(0.1));
  });
});
