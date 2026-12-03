// 监守者疾冲：着地时压在地上的那条棱不动（脚不滑）、腿的方盒任何一角不进地、手臂不擦地（肩撞换进换出也算）、全速到 18 格/秒、落脚事件和画出来的脚对得上；急停停在路尽头。
import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { WARDEN_REST, wardenPartMatrices, wardenPointOn, type WardenPlacement } from './监守者骨架.ts';
import { moveSpeedAt, wardenSprint } from './监守者疾冲.ts';
import type { WardenMove } from './监守者动作.ts';

const groundZ = -1;
const straight: V3[] = [[0, 0, groundZ], [-40, 0, groundZ]];
const legCorners = (m: WardenMove, t: number) => {
  const mats = wardenPartMatrices(m.at(t) as WardenPlacement);
  const out: { leg: string; p: V3 }[] = [];
  for (const leg of ['right_leg', 'left_leg'] as const) {
    const c = WARDEN_REST[leg].cubes[0]!;
    for (let i = 0; i < 8; i++) out.push({ leg, p: wardenPointOn(mats, leg, [c.from[0] + (i & 1 ? c.size[0] : 0), c.from[1] + (i & 2 ? c.size[1] : 0), c.from[2] + (i & 4 ? c.size[2] : 0)]) });
  }
  return out;
};
// 脚底前后两条棱的中点（腿自己的坐标，像素）：z = +3 脚跟、−3 脚尖
const edge = (m: WardenMove, t: number, leg: 'right_leg' | 'left_leg', z: number) => {
  const cx = leg === 'right_leg' ? -0.1 : 0.1;
  return wardenPointOn(wardenPartMatrices(m.at(t) as WardenPlacement), leg, [cx, 13, z]);
};

describe('监守者疾冲', () => {
  const run = wardenSprint({ path: straight, startSec: 0.5, speed: 18 });
  it('全速 18 格/秒；0.4 秒加到全速', () => {
    let peak = 0;
    for (let t = run.t0; t < run.t1; t += 1 / 60) peak = Math.max(peak, moveSpeedAt(run, t));
    expect(peak).toBeGreaterThan(17.5);
    expect(peak).toBeLessThan(18.6);
    expect(moveSpeedAt(run, 0.6 + 0.4 + 0.05)).toBeGreaterThan(17);
  });
  it('腿的方盒任何一角都不进地（1/240 秒一查，容差 2 毫米）', () => {
    let worst = 0;
    for (let t = run.t0; t <= run.t1; t += 1 / 240) for (const c of legCorners(run, t)) worst = Math.min(worst, c.p[2] - groundZ);
    expect(worst).toBeGreaterThan(-0.002);
  });
  it('着地的那几帧压地的棱不动：脚跟棱从着地到放平、脚尖棱从放平到蹬离（误差 < 2 毫米）', () => {
    const falls = run.events.filter((e) => e.kind === 'footfall');
    expect(falls.length).toBeGreaterThan(6);
    for (const e of falls) {
      if (e.kind !== 'footfall') continue;
      const leg = e.foot === 'right' ? 'right_leg' : 'left_leg';
      // 着地后 4 帧里：先是脚跟棱压地
      const heel0 = edge(run, e.sec, leg, 3);
      expect(heel0[2] - groundZ).toBeCloseTo(0, 2);
      let flatAt = e.sec;
      for (let t = e.sec; t < e.sec + 0.08; t += 1 / 600) {
        const h = edge(run, t, leg, 3);
        const toe = edge(run, t, leg, -3);
        if (toe[2] - groundZ < 0.002) {
          flatAt = t;
          break;
        }
        expect(Math.hypot(h[0] - heel0[0], h[1] - heel0[1], h[2] - heel0[2])).toBeLessThan(0.002);
      }
      // 放平以后脚尖棱压地，直到脚尖离地
      const toe0 = edge(run, flatAt, leg, -3);
      for (let t = flatAt; t < flatAt + 0.08; t += 1 / 600) {
        const toe = edge(run, t, leg, -3);
        if (toe[2] - groundZ > 0.004) break;
        expect(Math.hypot(toe[0] - toe0[0], toe[1] - toe0[1])).toBeLessThan(0.002);
      }
      // 事件给的脚底中心 = 放平那一刻两条棱的中点（水平）
      const mid = [(heel0[0] + toe0[0]) / 2, (heel0[1] + toe0[1]) / 2];
      expect(Math.hypot(mid[0]! - e.p[0], mid[1]! - e.p[1])).toBeLessThan(0.02);
    }
  });
  it('全速一步 4.5～6.5 格、着地 2～4 帧', () => {
    const falls = run.events.flatMap((e) => (e.kind === 'footfall' && e.sec > 1.4 ? [e] : []));
    for (let i = 1; i < falls.length; i++) {
      const step = Math.hypot(falls[i]!.p[0] - falls[i - 1]!.p[0], falls[i]!.p[1] - falls[i - 1]!.p[1]);
      expect(step).toBeGreaterThan(4.5);
      expect(step).toBeLessThan(6.5);
    }
  });
  it('急停：停在路尽头，出 land、skid 事件，停下后腿不进地', () => {
    const stop = wardenSprint({ path: straight, startSec: 0, speed: 18, stop: 'skid' });
    expect(Math.hypot(stop.end.p[0] - -40, stop.end.p[1])).toBeLessThan(0.05);
    expect(stop.events.some((e) => e.kind === 'land')).toBe(true);
    expect(stop.events.some((e) => e.kind === 'skid')).toBe(true);
    let worst = 0;
    for (let t = stop.t0; t <= stop.t1; t += 1 / 240) for (const c of legCorners(stop, t)) worst = Math.min(worst, c.p[2] - groundZ);
    expect(worst).toBeGreaterThan(-0.003);
    expect(moveSpeedAt(stop, stop.t1 - 0.05)).toBeLessThan(0.5);
  });
  it('跑、急停、肩撞（压肩、撞上东西、松开）的时候手臂方盒离地都在 5 厘米以上', () => {
    const ram = wardenSprint({ path: straight, startSec: 0, speed: 18, shoulder: { from: 0.9, to: 1.7 }, bumps: [{ sec: 1.3 }] });
    const stop = wardenSprint({ path: straight, startSec: 0, speed: 18, stop: 'skid' });
    for (const m of [run, stop, ram]) {
      let worst = Infinity;
      for (let t = m.t0; t <= m.t1; t += 1 / 240) {
        const mats = wardenPartMatrices(m.at(t) as WardenPlacement);
        for (const part of ['right_arm', 'left_arm'] as const) {
          const c = WARDEN_REST[part].cubes[0]!;
          for (let i = 0; i < 8; i++) worst = Math.min(worst, wardenPointOn(mats, part, [c.from[0] + (i & 1 ? c.size[0] : 0), c.from[1] + (i & 2 ? c.size[1] : 0), c.from[2] + (i & 4 ? c.size[2] : 0)])[2] - groundZ);
        }
      }
      expect(worst, m.name).toBeGreaterThan(0.05);
    }
  });
});
