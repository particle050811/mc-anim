// 监守者招式：腿、手臂的方盒不进地（砸地那一下两拳正好贴地）、砸点就是给的 to、直拳打得到、音爆出手的胸口和 chestAt 一样、关键时刻和事件都在动作里、
// 开头结尾回到 READY（接动作不跳）、跳到空中时碰撞箱跟着抬。
import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { WARDEN_REST, wardenPartMatrices, wardenPointOn, type WardenPartName, type WardenPlacement } from './监守者骨架.ts';
import { moveBox, READY, type WardenMove } from './监守者动作.ts';
import { wardenLeap, wardenListen, wardenPunch, wardenRoar, wardenSniff, wardenSonicBoom, wardenStagger, wardenSweeps, wardenTurn } from './监守者招式.ts';

const g = -1;
const spot: V3 = [-140, 22.5, g];
const from = { p: spot, entityYaw: -90 };
const lowest = (m: WardenMove, t: number, parts: readonly WardenPartName[]) => {
  const mats = wardenPartMatrices(m.at(t) as WardenPlacement);
  let low = Infinity;
  for (const part of parts)
    for (const c of WARDEN_REST[part].cubes)
      for (let i = 0; i < 8; i++) low = Math.min(low, wardenPointOn(mats, part, [c.from[0] + (i & 1 ? c.size[0] : 0), c.from[1] + (i & 2 ? c.size[1] : 0), c.from[2] + (i & 4 ? c.size[2] : 0)])[2]);
  return low;
};
const leapSlam = wardenLeap({ from: { p: [-180, 22.5, g], entityYaw: 90 }, to: [-168, 22.5, g], startSec: 0.25 });
const punch = wardenPunch({ from, target: [-142.6, 22.5, g + 1.6], startSec: 0.25 });
const boom = wardenSonicBoom({ from, target: [-170, 22.5, g + 1.4], startSec: 0.25 });
// 开始时没对着目标（朝北）的音爆
const boomTurned = wardenSonicBoom({ from: { p: spot, entityYaw: 0 }, target: [-170, 22.5, g + 1.4], startSec: 0.25 });
const moves: readonly (readonly [string, WardenMove])[] = [
  ['跳扑砸地', leapSlam],
  ['跳开', wardenLeap({ from: { p: [-150, 22.5, g], entityYaw: 90 }, to: [-154, 22.5, g], startSec: 0.25, slam: false, face: 'keep', apex: 1.3 })],
  ['横扫两连', wardenSweeps({ from, target: [-146, 22.5, g], startSec: 0.25 })],
  ['直拳', punch],
  ['转身甩头', wardenTurn({ from, toYaw: 90, startSec: 0.25 })],
  ['吼', wardenRoar({ from, startSec: 0.25 })],
  ['嗅', wardenSniff({ from, startSec: 0.25 })],
  ['听', wardenListen({ from, source: [-141, 28, g], startSec: 0.25 })],
  ['中箭', wardenStagger({ from, kind: 'arrow', source: [-160, 22.5, g + 1.4], startSec: 0.25 })],
  ['被砍', wardenStagger({ from, kind: 'slash', push: [0, -1, 0], startSec: 0.25 })],
  ['被炸', wardenStagger({ from, kind: 'blast', source: [-142.5, 22.5, g], startSec: 0.25 })],
  ['音爆', boom],
  ['转过去音爆', boomTurned],
];

describe('监守者招式', () => {
  for (const [name, m] of moves) {
    it(`${name}：腿的方盒不进地（1/120 秒一查、关键时刻前后也查，容差 3 毫米）；关键时刻、事件都在动作里`, () => {
      let worst = Infinity;
      // 1/120 秒一格之外，关键时刻、事件那一刻（起跳、落地这种换分支的瞬间）前后也查
      const extra = [...m.keys.map((k) => k.sec), ...m.events.map((e) => e.sec)].flatMap((t) => [t - 1e-4, t, t + 1e-4]).filter((t) => t >= m.t0 && t <= m.t1);
      for (let t = m.t0; t <= m.t1; t += 1 / 120) worst = Math.min(worst, lowest(m, t, ['right_leg', 'left_leg']) - g);
      for (const t of extra) worst = Math.min(worst, lowest(m, t, ['right_leg', 'left_leg']) - g);
      expect(worst).toBeGreaterThan(-0.003);
      for (const k of m.keys) expect(k.sec).toBeGreaterThanOrEqual(m.t0 - 1e-9), expect(k.sec).toBeLessThanOrEqual(m.t1 + 1e-9);
      for (const e of m.events) expect(e.sec).toBeGreaterThanOrEqual(m.t0 - 1e-9), expect(e.sec).toBeLessThanOrEqual(m.t1 + 1e-9);
    });
  }
  it('手臂不进地（砸地前后 0.2 秒按在地上，容差 2.5 厘米，别处 2 厘米）；砸地那一刻两拳最低一角正好贴地（±2 厘米），砸点 = to', () => {
    for (const [name, m] of moves) {
      const slam = m.events.find((e) => e.kind === 'slam');
      for (let t = m.t0; t <= m.t1; t += 1 / 120) {
        const tol = slam && Math.abs(t - slam.sec) < 0.2 ? -0.025 : -0.02;
        expect(lowest(m, t, ['right_arm', 'left_arm']) - g, `${name} ${t.toFixed(3)} 秒`).toBeGreaterThan(tol);
      }
    }
    const m = leapSlam;
    const slam = m.events.find((e) => e.kind === 'slam')!;
    expect(lowest(m, slam.sec, ['right_arm', 'left_arm']) - g).toBeCloseTo(0, 1);
    expect(Math.abs(lowest(m, slam.sec, ['right_arm', 'left_arm']) - g)).toBeLessThan(0.02);
    const mats = wardenPartMatrices(m.at(slam.sec) as WardenPlacement);
    const r = wardenPointOn(mats, 'right_arm', [0, 28, 0]);
    const l = wardenPointOn(mats, 'left_arm', [0, 28, 0]);
    expect(Math.hypot((r[0] + l[0]) / 2 - -168, (r[1] + l[1]) / 2 - 22.5)).toBeLessThan(0.2);
  });
  it('跳扑：最高点时碰撞箱离地 2 格以上，落地以后回到地上', () => {
    const m = leapSlam;
    const apex = m.keys.find((k) => k.name === '最高点')!.sec;
    expect(moveBox(m.at(apex)).base[2] - g).toBeGreaterThan(2);
    expect(moveBox(m.at(m.t1)).base[2] - g).toBeLessThan(0.05);
    expect(moveBox(m.at(m.t1)).height).toBeGreaterThan(2.6);
  });
  it('直拳：目标在够得着的地方时拳面打到目标（±0.35 格）', () => {
    const m = punch;
    const hit = m.events.find((e) => e.kind === 'strike')!;
    expect(hit.kind).toBe('strike');
    if (hit.kind !== 'strike') return;
    expect(Math.hypot(hit.p[0] - -142.6, hit.p[1] - 22.5, hit.p[2] - (g + 1.6))).toBeLessThan(0.35);
  });
  it('音爆：默认 1.7 秒出手；sonicFire 的胸口 = chestAt(出手)；蓄力时胸口往后、出手往前', () => {
    const m = boom;
    expect(m.fireSec).toBeCloseTo(0.25 + 1.7, 9);
    const fire = m.events.find((e) => e.kind === 'sonicFire')!;
    expect(fire.sec).toBeCloseTo(m.fireSec, 9);
    if (fire.kind !== 'sonicFire') return;
    const c = m.chestAt(m.fireSec);
    for (let i = 0; i < 3; i++) expect(fire.origin[i]).toBeCloseTo(c[i]!, 9);
    // 面朝 −X：蓄满时胸口比出手时靠后（x 大）
    const charged = m.chestAt(m.keys.find((k) => k.name === '蓄满')!.sec);
    expect(charged[0] - c[0]).toBeGreaterThan(0.5);
    // 开始时没对着目标：先转过去，往前冲那一步也冲向目标
    const turned = boomTurned;
    expect(turned.end.entityYaw).toBeCloseTo(-90, 6);
    expect(spot[0] - turned.end.p[0]).toBeGreaterThan(0.6);
    expect(Math.abs(turned.end.p[1] - spot[1])).toBeLessThan(0.01);
  });
  it('开头、结尾回到 READY（身子、手臂差 < 1°）', () => {
    for (const [name, m] of moves) {
      if (name === '吼' || name === '嗅') continue; // 这两个是原版动作，姿势层只叠触须、肋骨
      for (const t of [m.t0, m.t1]) {
        const layer = m.at(t).props.layer!;
        for (const part of ['body', 'right_arm', 'left_arm'] as const)
          for (let i = 0; i < 3; i++) expect(Math.abs((layer[part]?.rot?.[i] ?? 0) - (READY[part]?.rot?.[i] ?? 0)), `${name} ${part} ${t}`).toBeLessThan(1);
      }
    }
  });
});
