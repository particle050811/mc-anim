// 方格碰撞（纯模块）：一格格的形状（格内 0～1 的盒子）和点、方盒、射线、扫过的球求交，给编排、核对查穿模、机位、找地面（engine/anim/碰撞体检.ts、古城碰撞.ts 用）。
// 坐标是任意一套「格界落在整数上」的直角坐标：格 (i, j, k) 占 [i, i+1) × [j, j+1) × [k, k+1)，盒子按半开区间算（正好贴着面不算进去）。古城用场景坐标（Z 朝上）。
// 找地面（columnGround、footGround）认 Z 朝上。方块状态 → 盒子在 engine/voxel/方块形状.ts。射线过格照 Amanatides & Woo（1987）逐格走，格里再和各盒子做板块求交。
import type { V3 } from './坐标.ts';

/** 格里的一个盒子 [x0, y0, z0, x1, y1, z1]，格内坐标 0～1 */
export type CellBox = readonly [number, number, number, number, number, number];
/** 查一格的形状：空气（或范围外）返回 null 或空数组 */
export type CellShapes = (i: number, j: number, k: number) => readonly CellBox[] | null;
export type Cell = [number, number, number];
/** 整格实心 */
export const FULL_CELL: readonly CellBox[] = [[0, 0, 0, 1, 1, 1]];
/** 一个方盒（可以斜着、可以被拉歪成平行六面体）：origin 是一个角，三条棱 edges 从它出发 */
export type SolidBox = { origin: V3; edges: readonly [V3, V3, V3] };

const insideBox = (b: CellBox, x: number, y: number, z: number) => x >= b[0] && x < b[3] && y >= b[1] && y < b[4] && z >= b[2] && z < b[5];

/** 点落在哪一格的哪个盒子里；不在实心里返回 null */
export const solidAtPoint = (shapes: CellShapes, p: readonly number[]): { cell: Cell; box: CellBox } | null => {
  const i = Math.floor(p[0]!), j = Math.floor(p[1]!), k = Math.floor(p[2]!);
  const boxes = shapes(i, j, k);
  if (!boxes) return null;
  const x = p[0]! - i, y = p[1]! - j, z = p[2]! - k;
  for (const b of boxes) if (insideBox(b, x, y, z)) return { cell: [i, j, k], box: b };
  return null;
};

/** 实心里的点沿第 axis 根轴（sign 正负）走出实心要走多远（挨着的盒子、格接着走，最多 cap）；本来就不在实心里是 0 */
export const escapeAlong = (shapes: CellShapes, p: readonly number[], axis: 0 | 1 | 2, sign: 1 | -1, cap = 4): number => {
  const q = [p[0]!, p[1]!, p[2]!];
  let x = p[axis]!;
  for (let first = true; ; first = false) {
    // 到了上一个盒子的面，往外挪一点点再查，落进挨着的盒子就接着走
    q[axis] = first ? x : x + sign * 1e-7;
    const hit = solidAtPoint(shapes, q);
    if (!hit) return Math.abs(x - p[axis]!);
    x = hit.cell[axis] + (sign > 0 ? hit.box[axis + 3]! : hit.box[axis]!);
    if (Math.abs(x - p[axis]!) >= cap) return cap;
  }
};

/** 点陷在实心里多深：沿 ±x、±y、±z 六个方向走出实心的最短距离（最多 cap）；不在实心里是 0 */
export const pointDepth = (shapes: CellShapes, p: readonly number[], cap = 4): number => {
  if (!solidAtPoint(shapes, p)) return 0;
  let best = cap;
  for (const axis of [0, 1, 2] as const) for (const sign of [1, -1] as const) best = Math.min(best, escapeAlong(shapes, p, axis, sign, best));
  return best;
};

/** 两个角给的轴对齐方盒 */
export const aabbBox = (lo: readonly number[], hi: readonly number[]): SolidBox => ({
  origin: [lo[0]!, lo[1]!, lo[2]!],
  edges: [[hi[0]! - lo[0]!, 0, 0], [0, hi[1]! - lo[1]!, 0], [0, 0, hi[2]! - lo[2]!]],
});
/** 方盒里的点：u、v、w 是沿三条棱的比例 0～1 */
export const boxPoint = (b: SolidBox, u: number, v: number, w: number): V3 => {
  const [e0, e1, e2] = b.edges;
  return [b.origin[0] + e0[0] * u + e1[0] * v + e2[0] * w, b.origin[1] + e0[1] * u + e1[1] * v + e2[1] * w, b.origin[2] + e0[2] * u + e1[2] * v + e2[2] * w];
};
export const boxCorners = (b: SolidBox): V3[] => [0, 1, 2, 3, 4, 5, 6, 7].map((n) => boxPoint(b, n & 1, (n >> 1) & 1, (n >> 2) & 1));
export const boxCenter = (b: SolidBox): V3 => boxPoint(b, 0.5, 0.5, 0.5);
/** 方盒的轴对齐包围盒 */
export const boxBounds = (b: SolidBox): { lo: V3; hi: V3 } => {
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const c of boxCorners(b))
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a]!, c[a]!);
      hi[a] = Math.max(hi[a]!, c[a]!);
    }
  return { lo, hi };
};

/** 轴对齐盒 [lo, hi] 和哪些格的盒子真有重叠（重叠的厚度三个方向都超过 eps；贴着面不算） */
export const overlappingCells = (shapes: CellShapes, lo: readonly number[], hi: readonly number[], eps = 1e-6): Cell[] => {
  const out: Cell[] = [];
  for (let k = Math.floor(lo[2]!); k <= Math.floor(hi[2]!); k++)
    for (let j = Math.floor(lo[1]!); j <= Math.floor(hi[1]!); j++)
      for (let i = Math.floor(lo[0]!); i <= Math.floor(hi[0]!); i++) {
        const boxes = shapes(i, j, k);
        if (!boxes) continue;
        const base = [i, j, k];
        if (boxes.some((b) => [0, 1, 2].every((a) => Math.min(hi[a]!, base[a]! + b[a + 3]!) - Math.max(lo[a]!, base[a]! + b[a]!) > eps))) out.push([i, j, k]);
      }
  return out;
};

/** 包围盒碰到的格里有没有带形状的 */
const anyShapeIn = (shapes: CellShapes, lo: readonly number[], hi: readonly number[]) => {
  for (let k = Math.floor(lo[2]!); k <= Math.floor(hi[2]!); k++)
    for (let j = Math.floor(lo[1]!); j <= Math.floor(hi[1]!); j++)
      for (let i = Math.floor(lo[0]!); i <= Math.floor(hi[0]!); i++) if (shapes(i, j, k)?.length) return true;
  return false;
};

export type BoxDepth = { depth: number; at: V3 | null; cells: Cell[] };
/**
 * 方盒陷进实心多深：盒里每隔不超过 step 撒一个点（含角、棱、面），取最深那一点的深度（pointDepth）；
 * cells 是陷得超过 minDepth 的点所在的格（去重，最多 maxCells 个，最深的那格在最前）。包围盒里一格形状都没有的直接返回 0
 */
export const boxDepth = (shapes: CellShapes, box: SolidBox, o: { step?: number; minDepth?: number; cap?: number; maxCells?: number } = {}): BoxDepth => {
  const step = o.step ?? 0.2, minDepth = o.minDepth ?? 0, cap = o.cap ?? 4, maxCells = o.maxCells ?? 8;
  const { lo, hi } = boxBounds(box);
  if (!anyShapeIn(shapes, lo, hi)) return { depth: 0, at: null, cells: [] };
  const n = box.edges.map((e) => Math.max(2, Math.ceil(Math.hypot(e[0], e[1], e[2]) / step) + 1));
  let depth = 0;
  let at: V3 | null = null;
  const cells = new Map<string, { cell: Cell; d: number }>();
  for (let a = 0; a < n[0]!; a++)
    for (let b = 0; b < n[1]!; b++)
      for (let c = 0; c < n[2]!; c++) {
        const p = boxPoint(box, a / (n[0]! - 1), b / (n[1]! - 1), c / (n[2]! - 1));
        const d = pointDepth(shapes, p, cap);
        if (d <= 0) continue;
        if (d > depth) {
          depth = d;
          at = p;
        }
        if (d > minDepth) {
          const cell: Cell = [Math.floor(p[0]), Math.floor(p[1]), Math.floor(p[2])];
          const key = cell.join(',');
          const old = cells.get(key);
          if (!old || d > old.d) cells.set(key, { cell, d });
        }
      }
  return { depth, at, cells: [...cells.values()].sort((x, y) => y.d - x.d).slice(0, maxCells).map((x) => x.cell) };
};

// 射线和格里一个盒子求交（板块法）：进的参数、从哪根轴的面进去的（−1 = 起点在盒子里或几根轴都平行），碰不到返回 null
const rayBox = (o: readonly number[], d: readonly number[], lo: readonly number[], hi: readonly number[]): [number, number] | null => {
  let tn = -Infinity, tf = Infinity, axis = -1;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]!) < 1e-12) {
      if (o[a]! < lo[a]! || o[a]! >= hi[a]!) return null;
      continue;
    }
    const t1 = (lo[a]! - o[a]!) / d[a]!, t2 = (hi[a]! - o[a]!) / d[a]!;
    if (Math.min(t1, t2) > tn) {
      tn = Math.min(t1, t2);
      axis = a;
    }
    tf = Math.min(tf, Math.max(t1, t2));
  }
  return tn <= tf && tf >= 0 ? [tn, tn > 0 ? axis : -1] : null;
};

/** 碰到的距离、格、碰到的那一面朝哪（起点就在实心里是 null） */
export type RayHit = { dist: number; cell: Cell; normal: V3 | null };
/** 射线 from 沿 dir（不必归一，距离按长度算）在 maxDist 以内头一次碰到实心：距离、格、面；起点就在实心里是 0 */
export const raycast = (shapes: CellShapes, from: readonly number[], dir: readonly number[], maxDist: number): RayHit | null => {
  const len = Math.hypot(dir[0]!, dir[1]!, dir[2]!);
  if (len < 1e-12) {
    const hit = solidAtPoint(shapes, from);
    return hit ? { dist: 0, cell: hit.cell, normal: null } : null;
  }
  const d = [dir[0]! / len, dir[1]! / len, dir[2]! / len];
  const cell: Cell = [Math.floor(from[0]!), Math.floor(from[1]!), Math.floor(from[2]!)];
  const step = d.map((c) => (c > 0 ? 1 : c < 0 ? -1 : 0));
  const tDelta = d.map((c) => (c !== 0 ? 1 / Math.abs(c) : Infinity));
  const tMax = d.map((c, a) => (c > 0 ? (cell[a]! + 1 - from[a]!) / c : c < 0 ? (cell[a]! - from[a]!) / c : Infinity));
  // 一格一格往前走：格里的盒子都在这一格里，先碰到的格就是最近的（同一格里几个盒子取最近）
  for (let guard = 0; guard < 1_000_000; guard++) {
    const boxes = shapes(cell[0], cell[1], cell[2]);
    if (boxes?.length) {
      let best = Infinity, axis = -1;
      for (const b of boxes) {
        const hit = rayBox(from, d, [cell[0] + b[0], cell[1] + b[1], cell[2] + b[2]], [cell[0] + b[3], cell[1] + b[4], cell[2] + b[5]]);
        if (hit && Math.max(hit[0], 0) < best) [best, axis] = [Math.max(hit[0], 0), hit[1]];
      }
      if (best <= maxDist) {
        const normal: V3 | null = axis < 0 ? null : [0, 0, 0];
        if (normal) normal[axis] = d[axis]! > 0 ? -1 : 1;
        return { dist: best, cell: [...cell], normal };
      }
    }
    if (Math.min(tMax[0]!, tMax[1]!, tMax[2]!) > maxDist) return null;
    const a = tMax[0]! < tMax[1]! ? (tMax[0]! < tMax[2]! ? 0 : 2) : tMax[1]! < tMax[2]! ? 1 : 2;
    tMax[a] = tMax[a]! + tDelta[a]!;
    cell[a] += step[a]!;
  }
  return null;
};

/** 起点在实心里时沿射线走出这一片实心（挨着的盒子、格连着走）要走多远；不在实心里是 0，走 maxDist 还没出来返回 maxDist */
export const exitAlong = (shapes: CellShapes, from: readonly number[], dir: readonly number[], maxDist: number): number => {
  const len = Math.hypot(dir[0]!, dir[1]!, dir[2]!);
  if (len < 1e-12) return 0;
  const d = [dir[0]! / len, dir[1]! / len, dir[2]! / len];
  let t = 0;
  for (let guard = 0; guard < 100_000 && t < maxDist; guard++) {
    const p = [from[0]! + d[0]! * t, from[1]! + d[1]! * t, from[2]! + d[2]! * t];
    const hit = solidAtPoint(shapes, p);
    if (!hit) return t;
    // 走到这个盒子沿射线的出口，再往前挪一点点
    let out = Infinity;
    for (let a = 0; a < 3; a++) if (Math.abs(d[a]!) > 1e-12) out = Math.min(out, (hit.cell[a]! + (d[a]! > 0 ? hit.box[a + 3]! : hit.box[a]!) - p[a]!) / d[a]!);
    t += Math.max(out, 0) + 1e-7;
  }
  return Math.min(t, maxDist);
};
/**
 * 镜头看出去的射线：起点（镜头）在实心里时先走出这片实心再找——方块的面只朝外画，从里面看，这一片实心都是透的（镜头入墙那几帧看到的是墙外的东西，不是墙）。
 * 距离从起点算；走出来以前就到了 maxDist 返回 null
 */
export const sightHit = (shapes: CellShapes, from: readonly number[], dir: readonly number[], maxDist: number): RayHit | null => {
  const skip = exitAlong(shapes, from, dir, maxDist);
  if (skip <= 0) return raycast(shapes, from, dir, maxDist);
  if (skip >= maxDist) return null;
  const len = Math.hypot(dir[0]!, dir[1]!, dir[2]!);
  const start = [from[0]! + (dir[0]! / len) * skip, from[1]! + (dir[1]! / len) * skip, from[2]! + (dir[2]! / len) * skip];
  const r = raycast(shapes, start, dir, maxDist - skip);
  return r && { ...r, dist: r.dist + skip };
};

/** 两点之间的线段头一次被实心挡住的地方；endPad：终点前这么长不算（终点贴着的面不算挡）；sight：起点在实心里先走出来再找（同 sightHit） */
export const segmentHit = (shapes: CellShapes, a: readonly number[], b: readonly number[], endPad = 0, sight = false): RayHit | null => {
  const dir = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
  const len = Math.hypot(dir[0]!, dir[1]!, dir[2]!);
  return len - endPad <= 0 ? null : (sight ? sightHit : raycast)(shapes, a, dir, len - endPad);
};

// 点到轴对齐盒的距离（在里面是 0）
const pointBoxDist = (p: readonly number[], lo: readonly number[], hi: readonly number[]) => {
  let s = 0;
  for (let a = 0; a < 3; a++) {
    const d = Math.max(lo[a]! - p[a]!, 0, p[a]! - hi[a]!);
    s += d * d;
  }
  return Math.sqrt(s);
};

/** 点到 reach 以内最近的实心有多远、是哪一格（在实心里是 0；reach 以内没有返回 Infinity） */
export const nearestSolid = (shapes: CellShapes, p: readonly number[], reach: number): { dist: number; cell: Cell | null } => {
  let dist = Infinity;
  let cell: Cell | null = null;
  for (let k = Math.floor(p[2]! - reach); k <= Math.floor(p[2]! + reach); k++)
    for (let j = Math.floor(p[1]! - reach); j <= Math.floor(p[1]! + reach); j++)
      for (let i = Math.floor(p[0]! - reach); i <= Math.floor(p[0]! + reach); i++) {
        const boxes = shapes(i, j, k);
        if (!boxes) continue;
        for (const b of boxes) {
          const d = pointBoxDist(p, [i + b[0], j + b[1], k + b[2]], [i + b[3], j + b[4], k + b[5]]);
          if (d < dist) {
            dist = d;
            cell = [i, j, k];
          }
        }
      }
  return dist <= reach ? { dist, cell } : { dist: Infinity, cell: null };
};

export type SweepResult = { clear: true } | { clear: false; u: number; at: V3; cell: Cell };
/** 半径 radius 的球从 a 扫到 b，一路碰没碰到实心：每隔不超过 radius/2（最多 0.25 格）取一个球心查；碰到了给头一处（沿线比例 u、球心、碰到的格） */
export const sphereSweep = (shapes: CellShapes, a: readonly number[], b: readonly number[], radius: number): SweepResult => {
  const len = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!);
  const step = Math.max(1e-3, Math.min(0.25, radius / 2));
  const n = Math.max(1, Math.ceil(len / step));
  for (let s = 0; s <= n; s++) {
    const u = s / n;
    const c: V3 = [a[0]! + (b[0]! - a[0]!) * u, a[1]! + (b[1]! - a[1]!) * u, a[2]! + (b[2]! - a[2]!) * u];
    const hit = nearestSolid(shapes, c, radius);
    if (hit.cell && hit.dist < radius) return { clear: false, u, at: c, cell: hit.cell };
  }
  return { clear: true };
};

/**
 * 点 (x, y) 这一列从 fromZ 往下第一个能站的面：碰到的盒子顶面（不高过 fromZ），而且紧挨着顶面上面不在实心里（被压着的不算，接着往下找）；
 * 往下 maxDrop 格还没有返回 null。Z 朝上
 */
export const columnGround = (shapes: CellShapes, x: number, y: number, fromZ: number, maxDrop = 32): number | null => {
  const i = Math.floor(x), j = Math.floor(y);
  const lx = x - i, ly = y - j;
  for (let k = Math.floor(fromZ); k >= Math.floor(fromZ - maxDrop); k--) {
    const boxes = shapes(i, j, k);
    if (!boxes?.length) continue;
    const tops = boxes
      .filter((b) => lx >= b[0] && lx < b[3] && ly >= b[1] && ly < b[4])
      .map((b) => k + b[5])
      .filter((top) => top <= fromZ + 1e-9)
      .sort((p, q) => q - p);
    for (const top of tops) if (!solidAtPoint(shapes, [x, y, top + 1e-6])) return top;
  }
  return null;
};

/** 脚下方形（半宽 halfWidth）里能站的面取最高的（原版碰撞箱有一角搭在方块上就站得住）：方形中心、四角、四边中点九列各找 columnGround */
export const footGround = (shapes: CellShapes, x: number, y: number, fromZ: number, halfWidth: number, maxDrop = 32): number | null => {
  const w = Math.max(0, halfWidth - 1e-6);
  let best: number | null = null;
  for (const dx of [0, -w, w])
    for (const dy of [0, -w, w]) {
      const top = columnGround(shapes, x + dx, y + dy, fromZ, maxDrop);
      if (top !== null && (best === null || top > best)) best = top;
    }
  return best;
};
