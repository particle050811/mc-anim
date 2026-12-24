// 抽刀那一段：刀真的是从洞里穿出来的，刀尖卡在拍上脱出，手里头上的东西按时换，刀不贴到镜头上，裙底不露，换成快的时刻表也成立。
import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { deg } from '@engine/core/数学.ts';
import { vDot, vMad, vNorm, vSub } from '@库/特效/向量.ts';
import { foxBladeAt } from '../../../角色/酒狐.tsx';
import { withInertia } from '../../../角色/酒狐惯性.ts';
import { foxFlow, skirtKey } from '../../../角色/酒狐飘动.ts';
import { foxBones, foxStance } from '../../../角色/酒狐骨骼.ts';
import { foxTrack } from '../../../角色/酒狐姿势.ts';
import { exposure } from '../../../角色/酒狐裙底.ts';
import { b, onGround } from './交接.ts';
import { draw, relay } from './抽刀.ts';
import { drawBlade, slowBeats, type DrawBeats } from './双刀-抽刀.ts';
import { rocks } from './六柱-特效.ts';
import { twisterSpot } from './六柱-走位.ts';

const at = onGround([5.6, -121, 0]), frame = 1 / 60;
/** 撑开到冲出去只有两拍半的快版 */
const quickBeats: DrawBeats = { start: 0, settle: 0.3, touch: 0.32, chill: 0.36, raise: 0.5, rip: 0.54, open: 0.66, fling: 0.7, enter: 0.95, grip: 1.02, pull: 1.15, rush: 1.5, out: 2, shut: 2.12, spread: 2.4, sink: 2.7, dash: 2.85 };
const staged = (beats: DrawBeats) => {
  const scene = drawBlade({ at, heading: -96, beats }), { act, when } = scene, { fox } = act, stateAt = withInertia(fox.at, fox.yaw!, foxTrack(fox.poses), { amount: fox.inertia });
  const blade = (t: number) => { const s = stateAt(t); return foxBladeAt(s.loc, s.yaw, s.pose, 'L'); };
  const n = vNorm(scene.rift.normal), above = (p: V3) => vDot(vSub(p, scene.rift.at), n);
  const between = (from: number, to: number) => Array.from({ length: Math.floor((to - from) / frame) + 1 }, (_, i) => from + i * frame);
  return { ...scene, stateAt, blade, above, between, when, eyeAt: (t: number) => act.shots.at(-1)!.cam(t) };
};

describe.each([['慢版', slowBeats], ['快版', quickBeats]] as const)('抽刀 %s', (_, beats) => {
  const s = staged(beats), { act, when } = s, { fox } = act;

  it('刀尖正好在 out 那一刻过洞面，之前还在那边，之后出来了', () => {
    expect(when.out).toBeCloseTo(b(9, beats.out), 6);
    expect(Math.abs(s.above(s.blade(when.out).tip))).toBeLessThan(0.02);
    expect(s.above(s.blade(when.out - 3 * frame).tip)).toBeLessThan(-0.05);
    expect(s.above(s.blade(when.out + 3 * frame).tip)).toBeGreaterThan(0.03);
  });

  it('往外抽的时候，刀一直从洞的正中附近穿过来', () => {
    for (const t of s.between(when.pull + frame, when.out - frame)) {
      const { root, tip } = s.blade(t), [d0, d1] = [s.above(root), s.above(tip)];
      if (d0 <= 0) continue;
      const crossing = vMad(root, vSub(tip, root), d0 / (d0 - d1));
      expect(Math.hypot(...vSub(crossing, s.rift.at)), `第 ${((t - when.start) / frame).toFixed(0)} 帧`).toBeLessThan(0.14);
    }
  });

  it('面具扯下来就不在头上了；握住才有左手刀，出洞以前切着', () => {
    const gear = (t: number) => fox.gear(t);
    expect([gear(when.rip - frame).mask, gear(when.rip).mask]).toEqual([true, false]);
    expect([gear(when.grip - frame).hold, gear(when.grip).hold]).toEqual(['R', 'both']);
    expect([gear(when.grip - frame).cutL, gear(when.grip).cutL, gear(when.out - frame).cutL, gear(when.out).cutL].map(Boolean)).toEqual([false, true, true, false]);
  });

  it('刀不贴到镜头上，镜头不低到看见裙底', () => {
    for (const t of s.between(when.start, when.dash)) {
      const { pos } = s.eyeAt(t);
      expect(pos[2] - at[2]).toBeGreaterThan(0.8);
      if (t < when.grip) continue;
      const { root, tip } = s.blade(t);
      for (let k = 0; k <= 8; k++) expect(Math.hypot(...vSub(vMad(root, vSub(tip, root), k / 8), pos as V3)), `第 ${((t - when.start) / frame).toFixed(0)} 帧`).toBeGreaterThan(0.45);
    }
  });

  it('裙底看不见：镜头那边一点都不露，四周平着看、仰着看最多闪过二十分之一', () => {
    const around = [0, -10].flatMap((up) => Array.from({ length: 12 }, (_, i) => [i * 30, up] as const));
    for (const t of s.between(when.start, when.dash).filter((_, i) => i % 3 === 0)) {
      const m = s.stateAt(t), flow = foxFlow(s.stateAt, t, act.wind), d = vSub(s.eyeAt(t).pos as V3, [m.loc[0], m.loc[1], m.loc[2] + 0.8]);
      const [seen, ...others] = exposure(foxStance(m.loc, m.yaw, m.pose), { ...foxBones(m.pose), ...flow }, flow[skirtKey]!.pos!, [[deg(Math.atan2(d[1], d[0])), deg(Math.atan2(d[2], Math.hypot(d[0], d[1])))], ...around]);
      expect(seen, `第 ${((t - when.start) / frame).toFixed(0)} 帧`).toEqual({ under: 0, root: 0 });
      expect(Math.max(...others.map((x) => x.under)), `第 ${((t - when.start) / frame).toFixed(0)} 帧`).toBeLessThanOrEqual(0.05);
    }
  });

  it('关键姿势按时间排好，走位连得上，不跳', () => {
    const times = fox.poses.map((k) => k.t);
    expect(times).toEqual([...times].sort((x, y) => x - y));
    for (const t of s.between(when.start, when.dash)) expect(Math.hypot(...vSub(fox.at(t + frame), fox.at(t)))).toBeLessThan(0.35);
  });
});

describe('抽刀交给六柱的', () => {
  it('三颗陨石：六柱那颗出场的那一刻，正好接在这边飞到的地方，一样大', () => {
    relay.forEach(({ land, to, size, seed }, i) => {
      const next = rocks[i]!, from = onGround(to), start = next.at(next.from);
      expect([next.size, next.seed]).toEqual([size, seed]);
      expect(Math.abs(next.from - land)).toBeLessThan(0.002);
      expect(Math.hypot(...vSub(start, from))).toBeLessThan(0.05);
    });
  });

  it('按地埋龙卷的印子就在六柱起龙卷的地方', () => {
    expect(draw.marks!.some((m) => m.kind === 'scorch' && Math.hypot(...vSub(m.at, onGround(twisterSpot))) < 0.01)).toBe(true);
  });
});
