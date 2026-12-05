// 方块崩碎计划：守确定性和缓存、三种形状碎的范围和时刻、藏格盒子（同一组同一个数组、按方块藏的判法）、洞壁补面的时间窗、碎块落地不穿地、封顶。
// 用一块合成的方块格（石头地面 + 一堵深板岩砖墙 + 地毯），不引作品里的数据。
import { describe, expect, it } from 'vitest';
import type { V3 } from '../../engine/core/坐标.ts';
import { decodeBlockGrid, type BlockGridData } from '../../engine/voxel/方块格.ts';
import { breakParticlesAt, cellBrokenAt, debrisPoseAt, hideBoxesAt, mountainSphereBreak, mountainWallBreach, planBreaks, type BreakEvent, type BreakPlan, type BreakWorld } from './方块崩碎计划.ts';

// 游戏坐标 x 0～23、y 0～11、z 0～23：y 0～3 石头地面，y 4 上铺一片地毯（x 2～6、z 2～6）、一排下半砖（x 14～18、z 4），z 12 一堵墙（x 4～19、y 4～8）
const W = 24, H = 12, L = 24;
const slab = 'minecraft:deepslate_tile_slab[type=bottom,waterlogged=false]';
const stateOf = (x: number, y: number, z: number) => {
  if (y <= 3) return 'minecraft:stone';
  if (y === 4 && x >= 2 && x <= 6 && z >= 2 && z <= 6) return 'minecraft:gray_carpet';
  if (y === 4 && z === 4 && x >= 14 && x <= 18) return slab;
  if (z === 12 && x >= 4 && x <= 19 && y <= 8) return 'minecraft:deepslate_bricks';
  return 'minecraft:air';
};
const encode = (): BlockGridData => {
  const palette = ['minecraft:air'];
  const bytes: number[] = [];
  const put = (v: number) => {
    do {
      const b = v & 0x7f;
      v = Math.floor(v / 128);
      bytes.push(v ? b | 0x80 : b);
    } while (v);
  };
  let run = -1, count = 0;
  for (let y = 0; y < H; y++)
    for (let z = 0; z < L; z++)
      for (let x = 0; x < W; x++) {
        const s = stateOf(x, y, z);
        let p = palette.indexOf(s);
        if (p < 0) p = palette.push(s) - 1;
        if (p === run) count++;
        else {
          if (count) (put(run), put(count));
          run = p;
          count = 1;
        }
      }
  put(run);
  put(count);
  return { format: '方块格/1', min: [0, 0, 0], size: [W, H, L], order: 'yzx', palette, runs: btoa(String.fromCharCode(...bytes)) };
};
// 场景原点（游戏坐标）：场景 = (x, 24 − z, y)
const origin = [0, 0, 24] as const;
const sc = (gx: number, gy: number, gz: number): V3 => [gx - origin[0], origin[2] - gz, gy - origin[1]];
const makeWorld = (): BreakWorld => ({ grid: decodeBlockGrid(encode()), origin });
const makeEvents = (): BreakEvent[] => [
  // 冲撞：人形胶囊 1.0 秒穿过墙（x 10.5、身体中心 y 5.5），往北（游戏 z 变小）
  { kind: 'capsule', path: [{ sec: 0.8, p: sc(10.5, 5.5, 16.5) }, { sec: 1.2, p: sc(10.5, 5.5, 8.5) }], width: 1.6, height: 2.6, seed: 5 },
  // 炸地：落在地毯边上
  { kind: 'sphere', sec: 2, center: sc(6.5, 4, 4.5), radius: 2.5, seed: 7 },
  // 隧道：贴着地面往东（轴离地面顶 1 格），起点半径 1、终点 2.5
  { kind: 'cone', sec: 3, from: sc(4, 5, 18.5), to: sc(20, 5, 18.5), r0: 1, r1: 2.5, seed: 9 },
  // 只碎那排半砖当中一块（x 16），不抖
  { kind: 'sphere', sec: 4, center: sc(16.5, 4.25, 4.5), radius: 0.6, jitter: 0, seed: 13 },
];
const cellsOf = (plan: BreakPlan, e: number) => plan.perEvent[e]!.cells.map((ci) => plan.cells[ci]!);

describe('方块崩碎计划', () => {
  const world = makeWorld();
  const events = makeEvents();
  const plan = planBreaks(world, events);

  it('同一个 world、events 取缓存；换一份一样的输入重算，结果逐项相同', () => {
    expect(planBreaks(world, events)).toBe(plan);
    const again = planBreaks(makeWorld(), makeEvents());
    expect(again).not.toBe(plan);
    expect(again.cells).toEqual(plan.cells);
    expect(again.debris).toEqual(plan.debris);
    expect(again.particles).toEqual(plan.particles);
    expect(again.faces).toEqual(plan.faces);
    expect(again.hideGroups).toEqual(plan.hideGroups);
    expect(again.perEvent).toEqual(plan.perEvent);
  });

  it('冲撞：只碎墙上身体扫过的那几格，碎的时刻 = 身体中心到那一格的时刻', () => {
    const cells = cellsOf(plan, 0);
    expect(cells.length).toBeGreaterThanOrEqual(3);
    for (const c of cells) {
      expect(c.state).toBe('minecraft:deepslate_bricks');
      expect(c.game[2]).toBe(12);
      expect(Math.abs(c.game[0] + 0.5 - 10.5)).toBeLessThanOrEqual(1.5);
      expect(c.sec).toBeCloseTo(1.0, 5); // 墙格心 z 12.5：从 16.5 到 8.5 的一半
    }
    expect(cellBrokenAt(plan, [10, 5, 12], 0.99)).toBe(false);
    expect(cellBrokenAt(plan, [10, 5, 12], 1.0)).toBe(true);
    expect(cellBrokenAt(plan, [16, 5, 12], 5)).toBe(false);
  });

  it('炸地：坑在半径（加抖动）以内、不碰方块格最外一层，地毯也碎', () => {
    const cells = cellsOf(plan, 1);
    expect(cells.length).toBeGreaterThan(20);
    const c0 = sc(6.5, 4, 4.5);
    for (const c of cells) {
      const d = Math.hypot(c.center[0] - c0[0], c.center[1] - c0[1], c.center[2] - c0[2]);
      expect(d).toBeLessThan(2.5 + 0.6 + 1.01); // 半径 + 抖动 + 连带的一格
      expect(c.game.every((v, k) => v > 0 && v < [W, H, L][k]! - 1)).toBe(true);
      expect(c.sec).toBeGreaterThanOrEqual(2);
      expect(c.sec).toBeLessThan(2.1);
    }
    expect(cells.some((c) => c.state === 'minecraft:gray_carpet')).toBe(true);
    expect(cellBrokenAt(plan, [6, 3, 4], 2.05)).toBe(true); // 炸点正下那格石头
  });

  it('隧道：越往前越宽（啃进地面越深），波头往前推', () => {
    const cells = cellsOf(plan, 2);
    expect(cells.every((c) => c.state === 'minecraft:stone')).toBe(true);
    const radial = (c: (typeof cells)[number]) => Math.hypot(c.center[2] - 5, c.center[1] - (24 - 18.5));
    const near = cells.filter((c) => c.game[0] <= 8), far = cells.filter((c) => c.game[0] >= 16);
    expect(far.length).toBeGreaterThan(0);
    expect(Math.max(0, ...near.map(radial))).toBeLessThan(1.5 + 0.4 + 1e-6);
    expect(Math.max(...far.map(radial))).toBeGreaterThan(1.6);
    const byX = [...cells].sort((a, b) => a.game[0] - b.game[0] || a.sec - b.sec);
    for (let i = 1; i < byX.length; i++) if (byX[i]!.game[0] > byX[i - 1]!.game[0] + 1) expect(byX[i]!.sec).toBeGreaterThan(byX[i - 1]!.sec);
    expect(byX[0]!.sec).toBeGreaterThanOrEqual(3);
  });

  it('藏格盒子：事件开始前是同一个空数组；同一组里各帧拿同一个数组；盒子里含碎格每个面的里点、不含邻格的', () => {
    expect(hideBoxesAt(plan, 0)).toEqual([]);
    expect(hideBoxesAt(plan, 0)).toBe(hideBoxesAt(plan, 0.5));
    const a = hideBoxesAt(plan, 1.05), b = hideBoxesAt(plan, 1.9);
    expect(a).toBe(b);
    expect(hideBoxesAt(plan, 2.5)).not.toBe(a);
    const boxes = hideBoxesAt(plan, 10);
    const inside = (p: V3) => boxes.some((bx) => p[0] > bx[0]! && p[0] < bx[3]! && p[1] > bx[1]! && p[1] < bx[4]! && p[2] > bx[2]! && p[2] < bx[5]!);
    for (const c of plan.cells) {
      // 方块网格按方块藏看「面心沿法向往里退 0.01」：六个面的里点都要在盒子里
      for (const [k, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) {
        const p: V3 = [...c.center];
        p[k] += s * 0.49;
        expect(inside(p)).toBe(true);
        const q: V3 = [...c.center];
        q[k] += s * 0.51; // 邻格朝这边那面的里点
        const [gx, gy, gz] = [Math.floor(q[0] + origin[0]), Math.floor(q[2] + origin[1]), Math.floor(origin[2] - q[1])];
        if (!plan.cells.some((o) => o.game[0] === gx && o.game[1] === gy && o.game[2] === gz)) expect(inside(q)).toBe(false);
      }
    }
  });

  it('洞壁：碎格旁还在的实心格，朝碎格那面从碎的那一刻起一直画；还没碎到的格照原样画到它碎', () => {
    const f = plan.faces;
    expect(f.faceCount).toBeGreaterThan(0);
    const wins: [number, number][] = [];
    for (let i = 0; i < f.faceCount; i++) wins.push([f.win[i * 8]!, f.win[i * 8 + 1]!]);
    // 冲撞：墙上碎格的东西两边如果没碎，各补一面朝洞的墙（法线 ±x），从 1.0 秒起
    const wallBroken = cellsOf(plan, 0);
    const xs = wallBroken.map((c) => c.game[0]);
    const westNeighbor = Math.min(...xs) - 1;
    let found = false;
    for (let i = 0; i < f.faceCount; i++) {
      const nx = f.nor[i * 12]!, px = f.pos[i * 12]!;
      if (nx === 1 && Math.abs(px - (westNeighbor + 1 - origin[0])) < 1e-6 && Math.abs(wins[i]![0] - 1.0) < 1e-6 && wins[i]![1] > 1e8) found = true;
    }
    expect(found).toBe(true);
    // 每面的窗都不空，四个角的窗一样
    for (let i = 0; i < f.faceCount; i++) {
      expect(wins[i]![1]).toBeGreaterThan(wins[i]![0]);
      for (let c = 1; c < 4; c++) expect([f.win[i * 8 + c * 2], f.win[i * 8 + c * 2 + 1]]).toEqual(wins[i]);
    }
  });

  it('半砖挨半砖：碎了当中一块，两边那块朝它的半格侧面（游戏剔掉了）补上，看不穿', () => {
    const cells = cellsOf(plan, 3);
    expect(cells.map((c) => c.game)).toEqual([[16, 4, 4]]);
    const f = plan.faces;
    const sideToward = (nx: number, px: number) => {
      for (let i = 0; i < f.faceCount; i++) {
        if (f.nor[i * 12] !== nx || Math.abs(f.pos[i * 12]! - px) > 1e-6) continue;
        const zs = [0, 1, 2, 3].map((c) => f.pos[i * 12 + c * 3 + 2]!);
        if (Math.max(...zs) <= 4.5 + 1e-6 && Math.min(...zs) >= 4 - 1e-6 && Math.abs(f.win[i * 8]! - cells[0]!.sec) < 1e-6) return true;
      }
      return false;
    };
    expect(sideToward(-1, 17)).toBe(true); // x 17 那块的西面
    expect(sideToward(1, 16)).toBe(true); // x 15 那块的东面
  });

  it('碎块：碎之前、缩没以后不画；停住时不陷进还实心的格；粒子在寿命内出现、过后没了', () => {
    expect(plan.debris.length).toBeGreaterThan(0);
    const solid = (s: V3, t: number) => {
      const gx = Math.floor(s[0] + origin[0]), gy = Math.floor(s[2] + origin[1]), gz = Math.floor(origin[2] - s[1]);
      return world.grid.solidAt(gx, gy, gz) && !cellBrokenAt(plan, [gx, gy, gz], t);
    };
    for (const d of plan.debris) {
      expect(debrisPoseAt(d, d.startSec - 0.01)).toBeNull();
      expect(debrisPoseAt(d, d.goneSec + 0.01)).toBeNull();
      expect(debrisPoseAt(d, d.startSec)).not.toBeNull();
      if (Number.isFinite(d.restSec)) {
        const pose = debrisPoseAt(d, d.restSec + 0.01)!;
        expect(solid(pose.p, d.restSec)).toBe(false);
        expect(solid([pose.p[0], pose.p[1], pose.p[2] - 0.6 * Math.max(...d.size)], d.restSec)).toBe(true); // 底下垫着实心
      }
    }
    expect(breakParticlesAt(plan, 0.5)).toHaveLength(0);
    expect(breakParticlesAt(plan, 1.05).length).toBeGreaterThan(0);
    expect(breakParticlesAt(plan, 60)).toHaveLength(0);
  });

  it('封顶：整块碎块不超过 maxDebris，破坏粒子不超过 maxParticles', () => {
    const capped = planBreaks(world, [{ kind: 'sphere', sec: 0, center: sc(12, 3.5, 6), radius: 3, maxDebris: 5, maxParticles: 300, seed: 3 }]);
    expect(capped.perEvent[0]!.cells.length).toBeGreaterThan(30);
    expect(capped.perEvent[0]!.debris.length).toBe(5);
    expect(capped.particles.length).toBeLessThanOrEqual(300);
    expect(capped.particles.length).toBeGreaterThan(0);
  });

  it('硬保护区与底板下限：protected 格永不碎也不被连带碎，minGameY 以下不碎', () => {
    const guarded = new Set(['6,3,4', '6,4,4', '5,3,4']);
    const pWorld: BreakWorld = {
      ...makeWorld(),
      protected: (gx, gy, gz) => guarded.has(`${gx},${gy},${gz}`),
      minGameY: 2,
    };
    const res = planBreaks(pWorld, [mountainSphereBreak({ sec: 1, center: sc(6.5, 3.5, 4.5), radius: 4.5, seed: 41 })]);
    expect(res.cells.length).toBeGreaterThan(30);
    for (const c of res.cells) {
      expect(guarded.has(`${c.game[0]},${c.game[1]},${c.game[2]}`)).toBe(false);
      expect(c.game[1]).toBeGreaterThanOrEqual(2);
    }
    for (const tc of res.tiltedCells ?? []) {
      expect(guarded.has(`${tc.game[0]},${tc.game[1]},${tc.game[2]}`)).toBe(false);
      expect(tc.game[1]).toBeGreaterThanOrEqual(2);
    }
    expect(cellBrokenAt(res, [6, 3, 4], 10)).toBe(false);
    expect(cellBrokenAt(res, [6, 4, 4], 10)).toBe(false);
  });

  it('mountain 档（爆墙级）预设：整块、半块大碎块不过一格，大碎块亮线、坑沿永久倾斜方块与洞壁补面', () => {
    const w = makeWorld();
    const res = planBreaks(w, [
      mountainSphereBreak({ sec: 1, center: sc(10.5, 3.8, 6.5), radius: 3.5, maxDebris: 180, chips: 1500, seed: 88 }),
      mountainWallBreach({ path: [{ sec: 2, p: sc(10.5, 6.0, 16.5) }, { sec: 2.3, p: sc(10.5, 6.0, 8.5) }], width: 5.5, height: 4.5, chips: 1300, seed: 99 }),
    ]);
    // 显式传的 chips > capsule 默认 maxChips(1000) 时不被截断
    expect(res.perEvent[1]!.chips.length).toBeGreaterThanOrEqual(1200);
    // 爆墙级：飞的大碎块有整块、不过一格（坑沿压斜的是原样一格，不算）
    const tiltedPieces = new Set((res.tiltedCells ?? []).map((tc) => tc.debris));
    const maxDim = Math.max(...res.debris.filter((_, i) => !tiltedPieces.has(i)).map((d) => Math.max(d.size[0], d.size[1], d.size[2])));
    expect(maxDim).toBeGreaterThan(0.85);
    expect(maxDim).toBeLessThanOrEqual(1.0);
    // includeDebris：存在大碎块被挂上金色亮线
    const bigSet = new Set(res.perEvent[0]!.debris);
    expect(res.trails.some((tr) => bigSet.has(tr.piece))).toBe(true);
    // 坑沿受压倾斜方块：在事件发生后永久存在（跨段留痕，sec=100 仍可取到 pose），且不在 breakSecOf 里
    const tilted = res.tiltedCells ?? [];
    expect(tilted.length).toBeGreaterThan(0);
    expect(res.stats.tilted).toBe(tilted.length);
    for (const tc of tilted) {
      expect(cellBrokenAt(res, tc.game, 100)).toBe(false);
      const poseLate = debrisPoseAt(res.debris[tc.debris]!, 100);
      expect(poseLate).not.toBeNull();
      expect(poseLate!.scale).toBeCloseTo(1, 5);
    }
  });
});
