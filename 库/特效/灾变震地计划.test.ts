// 灾变震地的计划和逐帧取样：守确定性、各圈起跳刻、方块粒子个数、圆环寿命、真挪的坑和落块守恒。
import { describe, expect, it } from 'vitest';
import type { V3 } from '../../engine/core/坐标.ts';
import type { DebrisData, DebrisFace } from './方块碎块面.ts';
import { cracksAt, eventsDoneAt, gameQuake, holeFaces, hopBlocksAt, moverPose, planQuake, quakeHideBlocks, quakeParticlesAt, ringAt, solidCellsOf, type QuakeBoost } from './灾变震地计划.ts';

const dirt: DebrisFace = [0, 0, 0.5, 0.5, 120, 90, 60];
// 一块 31×31 的平地：两层整格，顶面 z = 0。照导出的网格只记露在外面的面：上层只有顶面，下层只有底面（底下是空的）
const flat = (): DebrisData => ({
  atlas: [],
  cells: Array.from({ length: 31 * 31 * 2 }, (_, i) => {
    const layer = i % 2;
    const ix = Math.floor(i / 2) % 31;
    const iy = Math.floor(i / 2 / 31);
    return { box: 0, p: [ix - 15 + 0.5, iy - 15 + 0.5, -0.5 - layer], faces: { [layer ? '-z' : '+z']: dirt } };
  }),
});
const center: V3 = [0.5, 0.5, 0];
const realMove: QuakeBoost = { ...gameQuake, rings: [3, 4, 5], density: 0.8, outward: 0.15, takeoff: 2, realMove: true, crackCount: 4 };

describe('灾变震地计划', () => {
  it('同数据同参数取缓存；换一份一样的数据重算，结果逐项相同', () => {
    const data = flat();
    const plan = planQuake(data, center, 8631, gameQuake);
    expect(planQuake(data, center, 8631, gameQuake)).toBe(plan);
    expect(planQuake(flat(), center, 8631, gameQuake)).toEqual(plan);
  });
  it('游戏原样：第 k 圈在第 2 + 2k 刻蹦，蹦之前不画；方块粒子 80～91 个', () => {
    const plan = planQuake(flat(), center, 8631, gameQuake);
    expect(plan.displaced).toBeNull();
    expect(new Set(plan.hops.map((h) => h.startTick))).toEqual(new Set([2, 4, 6, 8, 10, 12, 14, 16]));
    expect(hopBlocksAt(plan, 1.99)).toHaveLength(0);
    expect(hopBlocksAt(plan, 2.5).length).toBe(plan.hops.filter((h) => h.startTick === 2).length);
    expect(plan.particles.length).toBeGreaterThanOrEqual(80);
    expect(plan.particles.length).toBeLessThan(92);
    expect(quakeParticlesAt(plan, 0)).toHaveLength(plan.particles.length);
    expect(quakeParticlesAt(plan, 60)).toHaveLength(0); // 寿命最多 40 刻
  });
  it('蹦块：底面不低于地面，落地 10 刻后消失', () => {
    const plan = planQuake(flat(), center, 8631, gameQuake);
    for (let t = 0; t < 80; t += 0.5) for (const hop of hopBlocksAt(plan, t)) expect(hop.base[2]).toBeGreaterThanOrEqual(0);
    expect(hopBlocksAt(plan, 100)).toHaveLength(0);
  });
  it('圆环：刻 0 大小 0、越来越大越来越淡，第 13 刻起没了；贴图帧不越界', () => {
    expect(ringAt(0, 1, 6)!.half).toBe(0);
    const a = ringAt(3.5, 1, 6)!;
    const b = ringAt(8.5, 1, 6)!;
    expect(b.half).toBeGreaterThan(a.half);
    expect(b.opacity).toBeLessThan(a.opacity);
    expect(ringAt(12.99, 1, 6)!.frame).toBeLessThanOrEqual(5);
    expect(ringAt(13, 1, 6)).toBeNull();
    expect(ringAt(3.5, 2, 6)!.half).toBeCloseTo(a.half * 2, 12);
  });
  it('真挪：落块数 = 蹦起数，藏块表一块一格；事件数随时间不减；蹦走的格子不再盖裂纹', () => {
    const data = flat();
    const plan = planQuake(data, center, 8631, realMove);
    const movers = plan.displaced!.movers;
    expect(movers.length).toBeGreaterThan(0);
    expect(plan.hops).toHaveLength(0);
    expect(quakeHideBlocks(data, center, realMove)).toHaveLength(movers.length);
    const moved = movers.filter((m) => !m.stay);
    expect(moved.every((m) => m.to !== null)).toBe(true);
    const d = plan.displaced!;
    let last = 0;
    for (let t = 0; t <= 300; t += 5) {
      const n = eventsDoneAt(d, t);
      expect(n).toBeGreaterThanOrEqual(last);
      last = n;
    }
    expect(last).toBe(moved.length * 2);
    const crackCells = (t: number) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].reduce((n, stage) => n + cracksAt(d, t, stage).length, 0);
    expect(crackCells(300)).toBeLessThan(crackCells(0));
  });
  it('真挪：蹦之前在原位不转，落地以后在落点格心、转完整数个 90°；坑在蹦以后才有面', () => {
    const data = flat();
    const d = planQuake(data, center, 8631, realMove).displaced!;
    const m = d.movers.find((x) => !x.stay)!;
    expect(moverPose(m, m.start - 1)).toEqual({ base: [m.col[0] + 0.5, m.col[1] + 0.5, m.top - 1], angle: 0 });
    const landed = moverPose(m, m.land + 5);
    expect(landed.base[0]).toBeCloseTo(m.to![0], 9);
    expect(landed.base[1]).toBeCloseTo(m.to![1], 9);
    expect(landed.angle).toBeCloseTo((m.turns * Math.PI) / 2, 12);
    const first = Math.min(...d.movers.filter((x) => !x.stay).map((x) => x.start));
    expect(holeFaces(d, data, first - 1).idx).toHaveLength(0);
    expect(holeFaces(d, data, first).idx.length).toBeGreaterThan(0);
  });
  it('藏块盒子：这格贴格边的面往里退 0.01 的点在盒里，邻格的面往外 0.01 在盒外（方块网格面.ts 的 innerPoint）', () => {
    const data = flat();
    const [box] = quakeHideBlocks(data, center, realMove);
    const p = planQuake(data, center, 8631, realMove).displaced!.movers[0]!.cell.p;
    for (let a = 0; a < 3; a++) {
      expect(box![a]).toBeLessThan(p[a]! - 0.49);
      expect(box![a + 3]).toBeGreaterThan(p[a]! + 0.49);
      expect(box![a]).toBeGreaterThan(p[a]! - 0.51);
      expect(box![a + 3]).toBeLessThan(p[a]! + 0.51);
    }
  });
  it('不算整格：半张贴图的面（楼梯、半砖、感测体）、和邻格互相都有朝对方的面（贴在地上的幽匿脉）；这几列不蹦也不落', () => {
    const tile = (u: number, v: number, h = 1): DebrisFace => [u, v, u + 0.0625, v + 0.0625 * h, 200, 200, 200];
    const data = flat();
    data.atlas = [256, 256];
    for (const c of data.cells) c.faces = Object.fromEntries(Object.keys(c.faces).map((k) => [k, tile(0, 0)]));
    // 地面上一格：楼梯（侧面半张贴图）、幽匿脉（只有朝下那面，底下那格地面的顶面还在）、真整格（只露顶面）
    const at = (x: number, y: number) => data.cells.find((c) => c.p[0] === x && c.p[1] === y && c.p[2] === -0.5)!;
    const stairs = { box: 0, p: [3.5, 0.5, 0.5], faces: { '+z': tile(0, 0), '+x': tile(0, 0, 0.5) } };
    const vein = { box: 0, p: [0.5, 3.5, 0.5], faces: { '-z': tile(0.0625, 0) } };
    const block = { box: 0, p: [-3.5, 0.5, 0.5], faces: { '+z': tile(0, 0) } };
    data.cells.push(stairs, vein, block);
    const solid = solidCellsOf(data);
    expect(solid.has(stairs)).toBe(false);
    expect(solid.has(vein)).toBe(false);
    expect(solid.has(at(0.5, 3.5))).toBe(false); // 幽匿脉底下那格：两格互相都有朝对方的面，都不算
    expect(solid.has(block)).toBe(true);
    expect(solid.has(at(5.5, 5.5))).toBe(true);
    const d = planQuake(data, center, 8631, realMove).displaced!;
    const cols = (m: { col: number[] }) => m.col.join(',');
    expect(d.movers.map(cols)).not.toContain('3,0');
    expect(d.movers.map(cols)).not.toContain('0,3');
    expect(d.movers.filter((m) => m.to).map((m) => `${Math.floor(m.to![0])},${Math.floor(m.to![1])}`)).not.toContain('3,0');
  });
  it('坑面：数据里那格已经有的面（蹦走的方块没挡住、网格照画）不补', () => {
    const data = flat();
    const d = planQuake(data, center, 8631, realMove).displaced!;
    const m = d.movers.find((x) => !x.stay)!;
    const before = holeFaces(d, data, m.start).idx.length;
    // 坑底那格的顶面记成露着：坑底不补这一张
    const under = data.cells.find((c) => c.p[0] === m.cell.p[0] && c.p[1] === m.cell.p[1] && c.p[2] === m.cell.p[2] - 1)!;
    under.faces = { ...under.faces, '+z': dirt };
    expect(holeFaces(d, data, m.start).idx.length).toBe(before - 6);
  });
  it('坑壁：邻格这一层是组件画的方块（还没蹦、不蹦、落进来的），方块自己有这一面，坑壁不补；每个蹦起、落地的刻都查', () => {
    const data = flat();
    const d = planQuake(data, center, 8631, realMove).displaced!;
    // 这份平地数据里确实有落块落进坑、贴着别的坑的（不然这条测不到落进来的那种）
    expect(d.movers.some((m) => m.to && m.to[2] < m.top - 0.5)).toBe(true);
    const aligned = (v: number, frac: number) => Math.abs((((v - frac) % 1) + 1) % 1) < 1e-9 || Math.abs((((v - frac) % 1) + 1) % 1 - 1) < 1e-9;
    for (const T of [...new Set([...d.events, 1e5])]) {
      const wall = holeFaces(d, data, T);
      const centers = (k: number) => [0, 1, 2].map((a) => [0, 1, 2, 3].reduce((s, v) => s + wall.pos[(k * 4 + v) * 3 + a]!, 0) / 4);
      // 这一刻摆正在格子里的方块（飞着的不比）
      const blockFaces = new Set(
        d.movers.flatMap((m) => {
          const { base, angle } = moverPose(m, T);
          if (!aligned(angle / (Math.PI / 2), 0) || !aligned(base[0]!, 0.5) || !aligned(base[1]!, 0.5) || !aligned(base[2]!, 0)) return [];
          return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]].map((n) => `${[base[0]! + n[0]! * 0.5, base[1]! + n[1]! * 0.5, base[2]! + 0.5].join(',')}|${n.join(',')}`);
        }),
      );
      const dup = Array.from({ length: wall.pos.length / 12 }, (_, k) => `${centers(k).join(',')}|${wall.nor.slice(k * 12, k * 12 + 3).join(',')}`).filter((f) => blockFaces.has(f));
      expect({ T, dup }).toEqual({ T, dup: [] });
    }
  });
});
