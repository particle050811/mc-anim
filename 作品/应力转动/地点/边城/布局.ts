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
import { mergeMechParts, type MechScenePart } from './机械动力/类型.ts';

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

/** 第五轮机械动力全城三层总装（零冲突汇合 B1 城墙 + B2 地标动力 + B3 工坊街区） */
export const buildMechTown = (): MechScenePart =>
  mergeMechParts([buildMechWalls(), buildMechLandmarks(), buildMechDistricts()]);
