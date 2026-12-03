// 受击位移：初速度按强度、相邻帧连续不跳、落地弹起滑停、撞得穿的墙穿过去（有 wallHit、wallExit）、撞不穿的贴墙滑下、受伤变红只红一小会、受击那一帧往后缩。
import { describe, expect, it } from 'vitest';
import type { V3 } from '../../engine/core/坐标.ts';
import { flinchAt, hurtTint, knockbackPath, scrapeMarksAt, slideFx, type KnockbackOptions } from './受击位移.ts';

const base: KnockbackOptions = { sec: 1, start: [0, 0, 1], dir: [1, 0, 0], strength: 1.5, ground: 0 };
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('受击位移', () => {
  it('挨打前不动；初速度按强度从 10 到 40 米/秒', () => {
    const p = knockbackPath(base);
    expect(p.at(0.9).pos).toEqual([0, 0, 1]);
    expect(p.at(0.9).phase).toBe('before');
    const v = (s: number) => p.events && knockbackPath({ ...base, strength: s }).events[0]!.speed;
    expect(v(0.3)).toBeCloseTo(10, 6);
    expect(v(3)).toBeCloseTo(40, 6);
    expect(v(1.5)).toBeGreaterThan(v(0.8));
  });
  it('相邻两帧连续：位置每帧挪的不超过当时速度 × 1/60 再多一点，角度不跳', () => {
    for (const strength of [0.5, 1.5, 3]) {
      const p = knockbackPath({ ...base, strength, walls: [{ point: [9, 0, 0], normal: [-1, 0, 0], thickness: 1 }] });
      for (let f = 60; f < 60 + 4 * 60; f++) {
        const a = p.at(f / 60);
        const b = p.at((f + 1) / 60);
        const step = dist(a.pos, b.pos);
        const vmax = Math.max(Math.hypot(...a.vel), Math.hypot(...b.vel));
        expect(step).toBeLessThan(vmax / 60 + 0.05);
        expect(Math.abs(b.angle - a.angle)).toBeLessThan(0.6);
      }
    }
  });
  it('落地弹起再滑停：事件按时间排，最后停住、躺平（角度 90° + k·180°）', () => {
    const p = knockbackPath({ ...base, strength: 2 });
    const kinds = p.events.map((e) => e.kind);
    expect(kinds[0]).toBe('launch');
    expect(kinds).toContain('land');
    expect(kinds).toContain('bounce');
    expect(kinds).toContain('slide');
    expect(kinds[kinds.length - 1]).toBe('rest');
    for (let i = 1; i < p.events.length; i++) expect(p.events[i]!.sec).toBeGreaterThanOrEqual(p.events[i - 1]!.sec - 1e-9);
    const end = p.at(p.endSec + 1);
    expect(end.phase).toBe('rest');
    expect(end.pos[2]).toBeCloseTo(0.3, 6);
    const lie = (end.angle - Math.PI / 2) / Math.PI;
    expect(Math.abs(lie - Math.round(lie))).toBeLessThan(1e-6);
    // 弹起来以后的最高点比起飞时低
    const bounce = p.events.find((e) => e.kind === 'bounce')!;
    expect(bounce.vel[2]).toBeLessThan(p.events[0]!.vel[2]);
  });
  it('撞得穿的墙：wallHit 带墙面接触点、法线、撞穿；穿过去在另一面出来，接着往前飞过墙', () => {
    const wall = { point: [6, 0, 0] as V3, normal: [-1, 0, 0] as V3, thickness: 1 };
    const p = knockbackPath({ ...base, strength: 2.5, walls: [wall] });
    const hit = p.events.find((e) => e.kind === 'wallHit')!;
    expect(hit.breaks).toBe(true);
    expect(hit.at[0]).toBeCloseTo(6, 6);
    expect(hit.normal).toEqual([-1, 0, 0]);
    expect(hit.speed).toBeGreaterThan(8);
    const exit = p.events.find((e) => e.kind === 'wallExit')!;
    expect(exit.sec).toBeGreaterThan(hit.sec);
    expect(exit.at[0]).toBeCloseTo(7, 6);
    expect(p.at(p.endSec + 1).pos[0]).toBeGreaterThan(7);
  });
  it('撞不穿（太慢或 breakable: false）：贴墙滑下到地上，不穿过墙面', () => {
    const wall = { point: [3, 0, 0] as V3, normal: [-1, 0, 0] as V3, breakable: false };
    const p = knockbackPath({ ...base, strength: 1.2, walls: [wall] });
    const hit = p.events.find((e) => e.kind === 'wallHit')!;
    expect(hit.breaks).toBe(false);
    expect(p.events.some((e) => e.kind === 'wallSlide')).toBe(true);
    for (let f = 0; f < 300; f++) expect(p.at(1 + f / 60).pos[0]).toBeLessThanOrEqual(3 - 0.35 + 1e-6);
    const end = p.at(p.endSec + 1);
    expect(end.pos[2]).toBeCloseTo(0.3, 6);
  });
  it('滑行的火星、尘、擦痕：火星沿滑行路线撒，擦痕从起点长到停下的地方', () => {
    const p = knockbackPath({ ...base, strength: 1.8, liftDeg: 4, maxBounces: 0 });
    const fx = slideFx(p, 3);
    expect(fx.sparks.length).toBe(1);
    expect(fx.sparks[0]!.count).toBeGreaterThan(20);
    expect(fx.dust.length).toBeGreaterThan(0);
    const slide = p.events.find((e) => e.kind === 'slide')!;
    expect(scrapeMarksAt(fx, slide.sec - 0.01)).toEqual([]);
    const mid = scrapeMarksAt(fx, (slide.sec + slide.endSec!) / 2)[0]!;
    const done = scrapeMarksAt(fx, slide.endSec! + 0.5)[0]!;
    expect(dist(mid.from, mid.to)).toBeLessThan(dist(done.from, done.to));
    expect(done.to[0]).toBeCloseTo(slide.to![0], 6);
  });
  it('受伤变红 0.18 秒；受击那一帧缩到底、0.3 秒后基本回来', () => {
    expect(hurtTint(2, 1.99)).toBe(false);
    expect(hurtTint(2, 2)).toBe(true);
    expect(hurtTint(2, 2.17)).toBe(true);
    expect(hurtTint(2, 2.19)).toBe(false);
    const f0 = flinchAt(2, 2, [1, 0, 0]);
    expect(f0.offset[0]).toBeCloseTo(0.12, 6);
    expect(f0.pitchDeg).toBeCloseTo(12, 6);
    expect(flinchAt(2, 2.3, [1, 0, 0]).pitchDeg).toBeLessThan(0.5);
    expect(flinchAt(2, 1.9, [1, 0, 0]).pitchDeg).toBe(0);
  });
});
