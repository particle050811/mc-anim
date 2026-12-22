// 基地总装：按 地形 → 神社 → 屋舍 → 机房 → 祭坛 → 树和地被 的先后搭，最后算楼梯栅栏的连接、核撞格。纯数据，Node 能直接跑。
import { altarCourt, bounds, cabin, hallBox, level, mill, stage, storehouse, toriiStairs } from './布局.ts';
import { Builder, resolveFormed, resolveShapes } from './搭建.ts';
import { buildTerrain, groundAt, streamHalfWidth } from './地形.ts';
import { plantForest, scatterGround } from './枫林.ts';
import { buildHall } from './机房.ts';
import { buildAltars } from './祭坛.ts';
import { buildHouses } from './屋舍.ts';
import { buildShrine } from './神社.ts';
import { Lines } from './线路.ts';

/** 种树要让开的地方：庭院、石坪、石阶、祭坛庭、小屋、水车坊、水面 */
const built = (x: number, z: number) =>
  (x >= -38 && x <= 39 && z >= -40 && z <= stage.z1 + 1) ||
  (x >= 38 && x <= storehouse.x1 + 6 && z >= storehouse.z0 - 6 && z <= storehouse.z1 + 6) ||
  (x >= -28 && x <= 32 && z >= 5 && z <= 30) ||
  (Math.abs(x - toriiStairs.x) <= 5 && z >= toriiStairs.topZ - 2 && z <= toriiStairs.bottomZ + 6) ||
  Math.hypot(x - altarCourt.x, z - altarCourt.z) <= altarCourt.r + 1 ||
  (x >= cabin.x0 - 6 && x <= cabin.x1 + 8 && z >= cabin.z0 - 4 && z <= cabin.z1 + 6) ||
  (x >= mill.x0 - 3 && x <= mill.x1 + 4 && z >= mill.z0 - 3 && z <= mill.z1 + 3) ||
  streamHalfWidth(x, z) > -1 ||
  groundAt(x, z) <= level.lake;

/** 网格和线路记录（接线检查要用线路上记的部件和接头） */
export type Base = { grid: Builder; lines: Lines };
export const buildBase = (): Base => {
  const b = new Builder(bounds.min, bounds.max), lines = new Lines(b);
  buildTerrain(b);
  buildHall(b, lines);
  buildShrine(b);
  buildAltars(b);
  buildHouses(b);
  plantForest(b, built);
  scatterGround(b, built);
  lines.resolve();
  resolveFormed(b);
  resolveShapes(b);
  return { grid: b, lines };
};

export { hallBox };
