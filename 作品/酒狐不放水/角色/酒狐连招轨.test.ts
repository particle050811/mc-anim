// 连招轨：打中那一刻分毫不差、最快的时候就在打中前后；过关键姿态速度不断；两招之间不停死；刀的方向一路是单位长、不会一帧翻过去。
import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { deg } from '@engine/core/数学.ts';
import { vDot, vLen, vSub } from '@库/特效/向量.ts';
import { comboKeys, comboTrack, flowPath, flowTrack, type FlowBlow } from './酒狐连招轨.ts';
import { foxPoses, mixPose, type FoxPose } from './酒狐姿势.ts';

const frame = 1 / 60, P = foxPoses, blows: FlowBlow[] = [{ hit: 1, wind: P.sweepWind, strike: P.guard, end: P.sweepEnd }, { hit: 1.4, wind: P.riseWind, strike: P.guard, end: P.riseEnd }];
const track = comboTrack(blows, { t: 0.6, pose: P.guard }, { t: 1.9, pose: P.guard }), dir = (p: FoxPose): V3 => [p.aimR[0], p.aimR[1], p.aimR[2]];
const every = (from: number, to: number, step = frame / 4) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

describe('连招轨', () => {
  it('打中那一刻手臂和刀正好是写的那个姿势', () => {
    for (const b of blows) { const p = track(b.hit); p.armR.forEach((v, i) => expect(v).toBeCloseTo(b.strike.armR[i]!, 6)); expect(vLen(vSub(dir(p), dir({ ...p, aimR: P.guard.aimR })))).toBeLessThan(0.02); }
  });
  it('手臂的速度一路连着，过关键姿态不断', () => {
    const at = (t: number) => track(t).armR[2], speed = (t: number) => (at(t + 1e-5) - at(t - 1e-5)) / 2e-5;
    for (const k of comboKeys(blows, { t: 0.6, pose: P.guard }, { t: 1.9, pose: P.guard })) expect(Math.abs(speed(k.t + 1e-4) - speed(k.t - 1e-4))).toBeLessThan(12);
  });
  it('下盘先到，手臂后到', () => {
    const even = comboTrack([{ hit: 1, wind: P.sweepWind, strike: mixPose(P.sweepWind, P.sweepEnd, 0.5), end: P.sweepEnd }], { t: 0.6, pose: P.sweepWind }, { t: 1.5, pose: P.sweepEnd });
    const half = (of: (p: FoxPose) => number) => { const a = of(P.sweepWind), z = of(P.sweepEnd); return every(0.9, 1.2, frame / 20).find((t) => (of(even(t)) - a) / (z - a) > 0.5)!; };
    expect((half((p) => p.armR[2]) - half((p) => p.legR[0])) / frame).toBeCloseTo(2, 0);
  });
  it('刀一路是单位长，一帧转不过 60 度', () => {
    for (const t of every(0.6, 1.9, frame)) { const a = dir(track(t)), z = dir(track(t + frame)); expect(vLen(a)).toBeCloseTo(1, 6); expect(deg(Math.acos(Math.min(1, vDot(a, z))))).toBeLessThan(60); }
  });
  it('两头之外定住，时刻写反就报错', () => {
    expect(track(0).twist).toBeCloseTo(P.guard.twist, 6);
    expect(track(3).twist).toBeCloseTo(P.guard.twist, 6);
    expect(() => flowTrack([{ t: 1, pose: P.guard }, { t: 0, pose: P.iai }])).toThrow();
  });
  it('走位：瞬步直接过去，接缝的速度照给的来', () => {
    const at = flowPath([{ t: 0, p: [0, 0, 0], speed: [6, 0, 0] }, { t: 1, p: [4, 0, 0] }, { t: 2, p: [20, 0, 0], cut: true }, { t: 3, p: [22, 1, 0] }]);
    expect((at(1e-4)[0] - at(0)[0]) / 1e-4).toBeCloseTo(6, 1);
    expect(at(1.99)[0]).toBeCloseTo(4, 6);
    expect(at(2)[0]).toBeCloseTo(20, 6);
  });
});
