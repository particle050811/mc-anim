// 古城4x 打斗区的方块碰撞（场景坐标，Z 朝上）：动作区方块格（地点/古城4x/动作区方块.ts，片场存档导的，和网格同一份）去掉 6-3-6 砸地挖走的坑（../边城砸地/震地.tsx 的 slamHideBlocks）。
// 给编排、核对的帮手：solidAt、blockAt、groundTopAt、segmentClear、routeContacts；逐帧变的（碎了的格、放下的羊毛）由调用方经 cityShapes 的 removed、placed 加（借刀/碰撞体检.ts）。
// 方块格只管游戏 x −1110～−690、y −58～−25、z 170～270，范围外当空气（cityCovered 判）；砸地落在坑外的散块没算进来。
// 方块格是 asset:，段.ts、场时间线、戏/*.ts 这些纯模块的闭包里不能有它（pipeline 在 Node 里直接执行它们）：编排时在测试或核对段里算好数再写进戏，写完用 anim verify collide 查。
import type { V3 } from '@engine/core/坐标.ts';
import { columnGround, escapeAlong, overlappingCells, solidAtPoint, sphereSweep, type Cell, type CellShapes } from '@engine/core/体素碰撞.ts';
import type { BlockGrid } from '@engine/voxel/方块格.ts';
import { sceneCellToGame, sceneGridShapes, type GridShapeOptions } from '@engine/voxel/方块形状.ts';
import { ORIGIN, toGame4 } from '../../../地点/古城4x/古城4x坐标.ts';
import type { BlockPos } from '../../../地点/古城4x/布局/换算.ts';
import { actionAreaBlocks } from '../../../地点/古城4x/动作区方块.ts';
import { slamHideBlocks } from '../边城砸地/震地.tsx';

let city: { grid: BlockGrid; slam: Set<number>; shapes: CellShapes } | null = null;
// 头一次用到时才解方块格、认砸地的坑（坑的藏格盒是场景坐标、格心 ± 0.45）
const cityWorld = () =>
  (city ??= (() => {
    const grid = actionAreaBlocks();
    const slam = new Set<number>();
    for (const b of slamHideBlocks) {
      const [x, y, z] = toGame4([(b[0]! + b[3]!) / 2, (b[1]! + b[4]!) / 2, (b[2]! + b[5]!) / 2]).map(Math.floor) as [number, number, number];
      const index = grid.indexOf(x, y, z);
      if (index >= 0) slam.add(index);
    }
    return { grid, slam, shapes: sceneGridShapes(grid, ORIGIN, { removed: (i) => slam.has(i) }) };
  })());

/** 古城的方块（场景坐标查）：砸地的坑已经挖掉；removed、placed 再去掉、加上这一刻的（碎格、羊毛）；sight 给挡视线的（栅栏这些看得穿的当空） */
export const cityShapes = (o: GridShapeOptions = {}): CellShapes => {
  const { grid, slam, shapes } = cityWorld();
  if (!o.removed && !o.placed && !o.sight) return shapes;
  const removed = o.removed;
  return sceneGridShapes(grid, ORIGIN, { removed: removed ? (i) => slam.has(i) || removed(i) : (i) => slam.has(i), ...(o.placed ? { placed: o.placed } : {}), ...(o.sight ? { sight: true } : {}) });
};
/** 古城的方块格（游戏坐标，没挖坑的原样） */
export const cityGrid = () => cityWorld().grid;
/** 场景格 → 游戏格 */
export const cityCellToGame = (c: readonly number[]): BlockPos => sceneCellToGame(c[0]!, c[1]!, c[2]!, ORIGIN);
const gameToSceneCell = ([x, y, z]: readonly number[]): Cell => [x! - ORIGIN[0], ORIGIN[2] - 1 - z!, y! - ORIGIN[1]];
/** 这一点（场景坐标）在不在方块格范围里：范围外的方块一律当空气，查了也不算数 */
export const cityCovered = (p: readonly number[]) => {
  const [x, y, z] = toGame4([p[0]!, p[1]!, p[2]!]);
  return cityWorld().grid.indexOf(Math.floor(x), Math.floor(y), Math.floor(z)) >= 0;
};

/** 这一格（游戏坐标）有没有挡人的东西（整格或半砖、楼梯、墙这些；花草、脉络不算） */
export const solidAt = (cell: BlockPos, shapes: CellShapes = cityWorld().shapes) => !!shapes(...gameToSceneCell(cell))?.length;
/** 这一格（游戏坐标）的方块状态；空气、砸地挖走的、范围外是 null */
export const blockAt = (cell: BlockPos): string | null => {
  const { grid, slam } = cityWorld();
  const index = grid.indexOf(cell[0], cell[1], cell[2]);
  return index < 0 || slam.has(index) ? null : grid.stateAt(cell[0], cell[1], cell[2]);
};
/**
 * 场景 (x, y) 这一列从 nearZ + up（默认 0.5）往下第一个能站的面（场景 z）；那一点本来就在方块里（猜低了，脚陷在地里）就往上找到这摞方块的顶；
 * 往下 maxDrop（默认 32）格、往上 8 格都没有返回 null。halfWidth > 0：脚下方形（中心、四角、四边中点九列）里取最高的（原版碰撞箱有一角搭着就站得住，玩家 0.3、监守者 0.45）
 */
export const groundTopAt = (x: number, y: number, nearZ: number, o: { up?: number; maxDrop?: number; halfWidth?: number; shapes?: CellShapes } = {}): number | null => {
  const shapes = o.shapes ?? cityWorld().shapes;
  const from = nearZ + (o.up ?? 0.5), drop = o.maxDrop ?? 32;
  const column = (cx: number, cy: number) => {
    if (!solidAtPoint(shapes, [cx, cy, from])) return columnGround(shapes, cx, cy, from, drop);
    const rise = escapeAlong(shapes, [cx, cy, from], 2, 1, 8);
    return rise < 8 ? from + rise : null;
  };
  const w = Math.max(0, (o.halfWidth ?? 0) - 1e-6);
  let best: number | null = null;
  for (const [dx, dy] of w ? [[0, 0], [-w, -w], [-w, 0], [-w, w], [0, -w], [0, w], [w, -w], [w, 0], [w, w]] : [[0, 0]]) {
    const top = column(x + dx!, y + dy!);
    if (top !== null && (best === null || top > best)) best = top;
  }
  return best;
};
/** 半径 radius 的球从 from 扫到 to（场景坐标）一路碰没碰到方块；碰到了给头一处（沿线比例 u、球心、游戏格） */
export const segmentClear = (from: V3, to: V3, radius: number, shapes: CellShapes = cityWorld().shapes): { clear: true } | { clear: false; u: number; at: V3; cell: BlockPos } => {
  const r = sphereSweep(shapes, from, to, radius);
  return r.clear ? r : { clear: false, u: r.u, at: r.at, cell: cityCellToGame(r.cell) };
};

/** 一条身子走的路线：脚底从 from 匀速走到 to（场景坐标，t0 → t1 秒），身子是宽 2·radius、高 height 的方盒 */
export type BodyRoute = { from: V3; to: V3; t0: number; t1: number; radius: number; height: number };
/**
 * 路线上身子先后撞上哪些方块：按 1/60 秒走（脚底往上抬 0.05，贴着地面走不算撞），每一格记头一次碰到的时刻；
 * 前后不到 0.1 秒碰上的并成一面墙（t 头一次碰上、at 各格格心的平均、cells 游戏格）。给强者冲撞补打中、碎墙的时刻（借刀/动作/开路.ts 的 chargeBreaks）
 */
export const routeContacts = (route: BodyRoute, shapes: CellShapes = cityWorld().shapes): { t: number; at: V3; cells: BlockPos[] }[] => {
  const n = Math.max(1, Math.ceil((route.t1 - route.t0) * 60));
  const first = new Map<string, { t: number; cell: Cell }>();
  for (let s = 0; s <= n; s++) {
    const u = s / n;
    const p = route.from.map((v, a) => v + (route.to[a]! - v) * u);
    const lo = [p[0]! - route.radius, p[1]! - route.radius, p[2]! + 0.05], hi = [p[0]! + route.radius, p[1]! + route.radius, p[2]! + route.height];
    for (const c of overlappingCells(shapes, lo, hi)) {
      const key = c.join(',');
      if (!first.has(key)) first.set(key, { t: route.t0 + (route.t1 - route.t0) * u, cell: c });
    }
  }
  const hits = [...first.values()].sort((a, b) => a.t - b.t);
  const walls: { t: number; at: V3; cells: BlockPos[] }[] = [];
  let cur: { t: number; last: number; cells: Cell[] } | null = null;
  const flush = () => {
    if (!cur) return;
    const c = cur.cells;
    walls.push({ t: cur.t, at: [0, 1, 2].map((a) => c.reduce((sum, x) => sum + x[a]! + 0.5, 0) / c.length) as V3, cells: c.map(cityCellToGame) });
  };
  for (const h of hits) {
    if (cur && h.t - cur.last <= 0.1) {
      cur.cells.push(h.cell);
      cur.last = h.t;
    } else {
      flush();
      cur = { t: h.t, last: h.t, cells: [h.cell] };
    }
  }
  flush();
  return walls;
};
