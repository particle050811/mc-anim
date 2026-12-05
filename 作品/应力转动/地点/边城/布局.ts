// 边城布局：照原文第 3、4、6 章一格一格搭，并在第五轮机械动力重做中为 B1（城墙/门楼/角塔）、B2（地标/运河/滑索）、B3（全城工坊街区）提供零冲突总装入口。
// 这些尺寸和坐标别的镜头在用，不能改：
//   城墙中线 480×400 米（x = ±240、y = ±200），墙厚 6、高 28（墙顶走道站人面 z = 28.5），塔楼 14 米见方；
//   北墙墙垛在外沿那排（y 202～203），x 每 4 格两格墙垛两格缺口（缺口中心 x 24、28…），6-城墙瞭望 卫兵站在 x 24～56 的缺口里，且 x 16～64 墙外严禁任何凸出；
//   城门在 x ±12，两侧门楼到 x ±20；城里地面（石半砖）顶面 z = 0.5；
//   竖井口在 (-0.5, 100.5)，位于南北大街（x ±12）和 y 97～103 横街的路口，坑和裂纹在井心 10 格以内，路口四角限高 15 米。
// 坐标：原点在城中心地面，Z 朝上，北 = +Y，东 = +X，1 格 = 1 米，格 (x, y, z) 占 [x, x+1]×[y, y+1]×[z, z+1]。
import { VoxelGrid } from './体素.ts';
import { HouseGrid } from './蓝图.ts';
import { W2, D2, buildBounds, mainStreetX, mainStreetY, streetsX, streetsY, plazaHalf, mulberry } from './布局/共用.ts';
import { buildWalls, buildTower, buildGate, buildMechWalls, USE_MECH_WALLS, HIDE_LEGACY_FALL_POOL } from './布局/城墙.ts';
import { buildMechLandmarks, USE_MECH_PLAZA } from './布局/地标动力.ts';
import {
  dwellings,
  workshops,
  publicBuildings,
  defenses,
  crossingBlockMaxHeight,
  cityBlock,
  buildPark,
  buildPlaza,
  streetProps,
  buildMechDistricts,
  USE_MECH_DISTRICTS,
} from './布局/街区.ts';
import { mergeMechParts, type MechCuboid, type MechScenePart } from './机械动力/类型.ts';

export { BORDER_TOWN, innerBounds, TOWN_ELEVATIONS, TOWN_REDLINES, TOWN_ZONE_CONTRACT } from './布局/共用.ts';
export { HIDE_LEGACY_FALL_POOL };

// ---------- 整座城 ----------
const freeIntervals = (lo: number, hi: number, cuts: [number, number][]) => {
  const sorted = [...cuts].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let cursor = lo;
  for (const [c0, c1] of sorted) {
    if (c0 > cursor) out.push([cursor, Math.min(c0, hi)]);
    cursor = Math.max(cursor, c1);
  }
  if (cursor < hi) out.push([cursor, hi]);
  return out.filter(([start, end]) => end - start >= 6);
};

/** 既有体素与蓝图城构建器：随 B1/B2/B3 开关逐路平滑退役，保证过渡期零穿模、旧段零破坏 */
export const buildTown = () => {
  const grid = new VoxelGrid(-W2 - 12, W2 + 12, -D2 - 12, D2 + 12, 64);
  const houseGrid = new HouseGrid(-W2, W2, -D2, D2, 40);
  const rand = mulberry(20261005);

  if (!USE_MECH_DISTRICTS) {
    const xs = freeIntervals(-buildBounds.x, buildBounds.x, [...streetsX, mainStreetX]);
    const ys = freeIntervals(-buildBounds.y, buildBounds.y, [...streetsY, mainStreetY]);
    const blocks: [number, number, number, number][] = [];
    for (const [x0, x1] of xs) {
      for (const [y0, y1] of ys) {
        if (!(x0 >= -plazaHalf && x1 <= plazaHalf && y0 >= -plazaHalf && y1 <= plazaHalf)) blocks.push([x0, y0, x1, y1]);
      }
    }
    const park = new Set([`${-146},${-136}`, `${148},${46}`]);
    for (const [x0, y0, x1, y1] of blocks) {
      const key = `${x0},${y0}`;
      const isOuter = x0 === -buildBounds.x || x1 === buildBounds.x || y0 === -buildBounds.y || y1 === buildBounds.y;
      const isCentral = Math.max(Math.abs(x0), Math.abs(x1)) <= 100 && Math.max(Math.abs(y0), Math.abs(y1)) <= 100;
      const isCrossing = Math.min(Math.abs(x0), Math.abs(x1)) <= 12 && (y0 === 103 || y1 === 97);
      const maxHeight = isCrossing ? crossingBlockMaxHeight : undefined;
      if (park.has(key)) buildPark(grid, x0, y0, x1, y1, rand);
      else if (isOuter) cityBlock(grid, houseGrid, x0, y0, x1, y1, rand, { main: defenses, secondary: [...dwellings, ...workshops], mainRatio: 0.45, maxHeight });
      else if (isCentral) cityBlock(grid, houseGrid, x0, y0, x1, y1, rand, { main: publicBuildings, secondary: [...dwellings, ...workshops], mainRatio: 0.6, maxHeight });
      else cityBlock(grid, houseGrid, x0, y0, x1, y1, rand, { main: dwellings, secondary: workshops, mainRatio: 0.7, maxHeight });
    }
    streetProps(grid, houseGrid);
  }

  if (!USE_MECH_PLAZA) buildPlaza(grid, rand);

  if (!USE_MECH_WALLS) {
    buildWalls(grid);
    for (const [x, y] of [[-W2, -D2], [W2, -D2], [-W2, D2], [W2, D2]]) buildTower(grid, x, y, true);
    for (const [x, y] of [[-W2 / 3, -D2], [W2 / 3, -D2], [-W2 / 3, D2], [W2 / 3, D2], [-W2, 0], [W2, 0]]) buildTower(grid, x, y, false);
    buildGate(grid);
  }

  return { v: grid, g: houseGrid };
};

// 从 a 里挖掉和 b 相交的那块：剩下的最多 6 块（先切 x 两头，再切 y 两头，最后 z 两头）
const subtractBox = (a: MechCuboid, b: MechCuboid): MechCuboid[] => {
  const [ax, ay, az, aw, ad, ah, m] = a;
  const ax1 = ax + aw, ay1 = ay + ad, az1 = az + ah;
  const bx1 = b[0] + b[3], by1 = b[1] + b[4], bz1 = b[2] + b[5];
  const ix0 = Math.max(ax, b[0]), ix1 = Math.min(ax1, bx1);
  const iy0 = Math.max(ay, b[1]), iy1 = Math.min(ay1, by1);
  const iz0 = Math.max(az, b[2]), iz1 = Math.min(az1, bz1);
  const eps = 1e-6;
  if (ix1 - ix0 <= eps || iy1 - iy0 <= eps || iz1 - iz0 <= eps) return [a];
  const out: MechCuboid[] = [];
  const push = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    if (x1 - x0 > eps && y1 - y0 > eps && z1 - z0 > eps) out.push([x0, y0, z0, x1 - x0, y1 - y0, z1 - z0, m]);
  };
  push(ax, ay, az, ix0, ay1, az1);
  push(ix1, ay, az, ax1, ay1, az1);
  push(ix0, ay, az, ix1, iy0, az1);
  push(ix0, iy1, az, ix1, ay1, az1);
  push(ix0, iy0, az, ix1, iy1, iz0);
  push(ix0, iy0, iz1, ix1, iy1, az1);
  return out;
};

/**
 * 体积相交的长方体从小的那块里挖掉相交部分。几层（城墙段和塔基、街区楼的地坪和楼身）各画各的，叠在一起的地方侧面共面、抢深度，
 * 远处一排砖一帧一帧换贴图（7-回城报告 段内 29～67、442/443，用户 12-05 报「画面左上角有闪烁」）。并集不变，只去掉看不见的重叠。
 */
const carveOverlaps = (cuboids: readonly MechCuboid[]): MechCuboid[] => {
  const vol = (c: MechCuboid) => c[3] * c[4] * c[5];
  const sorted = [...cuboids].sort((p, q) => vol(q) - vol(p));
  const CELL = 8;
  const placed: MechCuboid[] = [];
  const hash = new Map<string, number[]>();
  const keys = (c: MechCuboid): string[] => {
    const out: string[] = [];
    for (let gx = Math.floor(c[0] / CELL); gx <= Math.floor((c[0] + c[3] - 1e-6) / CELL); gx++)
      for (let gy = Math.floor(c[1] / CELL); gy <= Math.floor((c[1] + c[4] - 1e-6) / CELL); gy++)
        for (let gz = Math.floor(c[2] / CELL); gz <= Math.floor((c[2] + c[5] - 1e-6) / CELL); gz++) out.push(`${gx},${gy},${gz}`);
    return out;
  };
  for (const c of sorted) {
    const near = new Set<number>();
    for (const k of keys(c)) for (const i of hash.get(k) ?? []) near.add(i);
    let pieces: MechCuboid[] = [c];
    for (const i of near) {
      pieces = pieces.flatMap((p) => subtractBox(p, placed[i]!));
      if (pieces.length === 0) break;
    }
    for (const p of pieces) {
      const idx = placed.push(p) - 1;
      for (const k of keys(p)) {
        let list = hash.get(k);
        if (!list) hash.set(k, (list = []));
        list.push(idx);
      }
    }
  }
  return placed;
};

/** 第五轮机械动力全城三层总装（汇合 B1 城墙 + B2 地标动力 + B3 工坊街区；叠在一起的长方体挖掉重叠，见 carveOverlaps） */
export const buildMechTown = (): MechScenePart => {
  const merged = mergeMechParts([buildMechWalls(), buildMechLandmarks(), buildMechDistricts()]);
  return { ...merged, cuboids: carveOverlaps(merged.cuboids) };
};
