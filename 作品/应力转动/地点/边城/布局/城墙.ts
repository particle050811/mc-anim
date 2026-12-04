// 边城的城墙、塔楼、城门：
// - 旧版石砖城墙（buildWalls / buildTower / buildGate）保留给 布局.ts 引用；
// - 第五轮 B1 工班机械动力重做（USE_MECH_WALLS = true、HIDE_LEGACY_FALL_POOL = true）：
//   四面 28m 铁血重工机械城墙（Palette A + 内侧环城栈道与旋转传动干线）、北门双塔机械闸门楼（真翻牌屏 + 绳索滑轮绞盘 + 外露齿轮飞轮）、
//   六座 36m 墙中机械功能塔（哨戒炮塔 / 悬臂吊车塔交替）与四座 63m 四阶氧化铜巨型风车角塔；
//   严守北墙东段 x ∈ [16, 64] 外侧 y ≤ 203 零凸出与每 4 格两垛两缺红线（保 6-城墙瞭望 / 6-二人登场），同时避让 B2 运河与 B6 指挥室地块。
import type { Shape } from '../方块.ts';
import { VoxelGrid } from '../体素.ts';
import { BORDER_TOWN, W2, D2, T2, wallHeight, innerBounds, blockOf, fallPool, type Facing } from './共用.ts';
import { MechBuilder } from '../机械动力/体素.ts';
import {
  PALETTE_FORTRESS,
  addGearPair,
  addShaftRun,
  pickCopperStage,
} from '../机械动力/色板与原语.ts';
import {
  mergeMechParts,
  type Cardinal,
  type MechBlockName,
  type MechScenePart,
  type MechShape,
} from '../机械动力/类型.ts';
import { clamp01, mod } from '@engine/core/数学.ts';

// ---------- 城墙与塔楼通用垛口规则 ----------
// 墙垛：外沿那一排，按世界坐标每 4 格两格墙垛（坐标除以 4 余 1、2 的格子），两层高 + 半砖压顶（顶面 30.5），兼容 6-城墙瞭望 9 名卫兵站位
const isMerlon = (c: number) => mod(c, 4) === 1 || mod(c, 4) === 2;
// 塔楼顶上一圈的墙垛：两头的角上两格，中间一格墙垛一格缺口，左右对称
const isTowerMerlon = (edgeIdx: number, edgeLen: number) => {
  const k = Math.min(edgeIdx, edgeLen - 1 - edgeIdx);
  return k < 2 || k % 2 === 1;
};
// 北墙东段相机禁凸红线（6-城墙瞭望 镜头贴墙外 y = 207.8 横飞，x ∈ [16, 64] 严禁任何 y > 203 外凸构件）
const inGuardSection = (x: number) => x >= 16 && x < 64;

// ---------- 旧版石砖城墙（USE_MECH_WALLS = true 后停用，保留导出以免改动 布局.ts） ----------

export const buildWalls = (grid: VoxelGrid) => {
  const wall = blockOf('石砖');
  const base = blockOf('圆石');
  const walk = blockOf('石砖', '下半');
  const cap = blockOf('石砖', '下半');
  const band = blockOf('磨制安山岩');
  const outerX = W2 + T2; // 243
  const outerY = D2 + T2; // 203
  const seg = (x0: number, y0: number, x1: number, y1: number) => {
    grid.fill(x0, y0, 0, x1, y1, wallHeight, wall);
    grid.fill(x0, y0, 0, x1, y1, 2, base);
    grid.fill(x0, y0, 14, x1, y1, 15, band);
    grid.fill(x0, y0, 26, x1, y1, 27, band);
    grid.fill(x0, y0, wallHeight, x1, y1, wallHeight + 1, walk);
  };
  seg(-outerX, -outerY, outerX, -outerY + 6);
  seg(-outerX, outerY - 6, outerX, outerY);
  seg(-outerX, -outerY, -outerX + 6, outerY);
  seg(outerX - 6, -outerY, outerX, outerY);
  for (let x = -outerX - 1; x <= outerX; x++) {
    if (Math.abs(x + 0.5) > 12) {
      grid.fill(x, outerY, 0, x + 1, outerY + 1, 2, base);
      grid.set(x, outerY, 2, blockOf('石砖', '梯南'));
    }
    grid.fill(x, -outerY - 1, 0, x + 1, -outerY, 2, base);
    grid.set(x, -outerY - 1, 2, blockOf('石砖', '梯北'));
  }
  for (let y = -outerY; y < outerY; y++) {
    grid.fill(outerX, y, 0, outerX + 1, y + 1, 2, base);
    grid.set(outerX, y, 2, blockOf('石砖', '梯西'));
    grid.fill(-outerX - 1, y, 0, -outerX, y + 1, 2, base);
    grid.set(-outerX - 1, y, 2, blockOf('石砖', '梯东'));
  }
  for (let x = -outerX; x < outerX; x++) {
    if (!isMerlon(x)) continue;
    for (const y of [-outerY, outerY - 1]) {
      grid.fill(x, y, wallHeight, x + 1, y + 1, wallHeight + 2, wall);
      grid.set(x, y, wallHeight + 2, cap);
    }
  }
  for (let y = -outerY; y < outerY; y++) {
    if (!isMerlon(y)) continue;
    for (const x of [-outerX, outerX - 1]) {
      grid.fill(x, y, wallHeight, x + 1, y + 1, wallHeight + 2, wall);
      grid.set(x, y, wallHeight + 2, cap);
    }
  }
  for (let x = -outerX; x < outerX; x++) {
    grid.set(x, outerY, wallHeight - 1, blockOf('石砖', '倒梯南'));
    grid.set(x, -outerY - 1, wallHeight - 1, blockOf('石砖', '倒梯北'));
  }
  for (let y = -outerY; y < outerY; y++) {
    grid.set(outerX, y, wallHeight - 1, blockOf('石砖', '倒梯西'));
    grid.set(-outerX - 1, y, wallHeight - 1, blockOf('石砖', '倒梯东'));
  }
  const towerPositions = [-240, -80, 0, 80, 240];
  const near = (c: number, list: number[], r: number) => list.some((t) => Math.abs(c - t) < r);
  for (let pos = -236; pos <= 236; pos += 8) {
    if (near(pos, towerPositions, 10)) continue;
    for (const z of [18, 19]) {
      if (Math.abs(pos) > 24) grid.set(pos, outerY - 1, z, blockOf('暗'));
      grid.set(pos, -outerY, z, blockOf('暗'));
    }
  }
  for (let pos = -196; pos <= 196; pos += 8) {
    if (near(pos, towerPositions, 10)) continue;
    for (const z of [18, 19]) {
      grid.set(outerX - 1, pos, z, blockOf('暗'));
      grid.set(-outerX, pos, z, blockOf('暗'));
    }
  }
  const stoneStairs = (cells: (k: number) => [number, number][], dir: Facing) => {
    for (let k = 0; k < wallHeight; k++)
      for (const [x, y] of cells(k)) {
        grid.fill(x, y, 0, x + 1, y + 1, k, wall);
        grid.set(x, y, k, blockOf('石砖', `梯${dir}` as Shape));
      }
  };
  const IN = innerBounds;
  stoneStairs((k) => [[-140 + k, IN.y - 2], [-140 + k, IN.y - 1]], '东');
  stoneStairs((k) => [[140 - k, -IN.y], [140 - k, -IN.y + 1]], '西');
  stoneStairs((k) => [[-IN.x, -60 + k], [-IN.x + 1, -60 + k]], '北');
  stoneStairs((k) => [[IN.x - 2, 60 - k], [IN.x - 1, 60 - k]], '南');
  {
    const { x0, x1, y0, waterTop } = fallPool;
    grid.fill(x0 - 1, y0 - 1, 0, x1 + 1, y0, waterTop, wall);
    grid.fill(x0 - 1, y0, 0, x0, IN.y, waterTop, wall);
    grid.fill(x1, y0, 0, x1 + 1, IN.y, waterTop, wall);
  }
  const smallButtress = (x: number, y: number, dx: number, dy: number, top: number, capShape: Shape) => {
    for (let k = 0; k < 2; k++) {
      const px = x + dx * k;
      const py = y + dy * k;
      grid.fill(px, py, 0, px + 1, py + 1, top, wall);
      grid.fill(px, py, 0, px + 1, py + 1, 2, base);
      grid.set(px, py, top, blockOf('石砖', capShape));
    }
  };
  for (let pos = -230; pos <= 230; pos += 20) {
    if (!near(pos, towerPositions, 9) && Math.abs(pos) > 24 && !(pos >= -142 && pos <= -110) && !(pos >= fallPool.x0 - 2 && pos <= fallPool.x1)) smallButtress(pos, IN.y - 1, 1, 0, 24, '梯北');
    if (!near(pos, towerPositions, 9) && !(pos >= 110 && pos <= 142)) smallButtress(pos, -IN.y, 1, 0, 24, '梯南');
  }
  for (let pos = -190; pos <= 190; pos += 20) {
    if (!near(pos, towerPositions, 9) && !(pos >= -62 && pos <= -30)) smallButtress(-IN.x, pos, 0, 1, 24, '梯西');
    if (!near(pos, towerPositions, 9) && !(pos >= 30 && pos <= 62)) smallButtress(IN.x - 1, pos, 0, 1, 24, '梯东');
  }
  const bigButtress = (x: number, y: number, ox: number, oy: number, ax: number, ay: number) => {
    const face = ox > 0 ? '西' : ox < 0 ? '东' : oy > 0 ? '南' : '北';
    for (let k = 0; k < 3; k++)
      for (let outStep = 0; outStep < 2; outStep++) {
        const px = x + ax * k + ox * outStep;
        const py = y + ay * k + oy * outStep;
        const top = outStep === 0 ? 22 : 12;
        grid.fill(px, py, 0, px + 1, py + 1, top, wall);
        grid.fill(px, py, 0, px + 1, py + 1, 3, base);
        grid.set(px, py, top, blockOf('石砖', `梯${face}` as Shape));
      }
  };
  for (const pos of [-200, -160, -120, -40, 40, 120, 160, 200]) {
    if (!inGuardSection(pos) && !inGuardSection(pos + 2)) bigButtress(pos - 1, outerY, 0, 1, 1, 0);
    bigButtress(pos - 1, -outerY - 1, 0, -1, 1, 0);
  }
  for (const pos of [-160, -120, -80, -40, 40, 80, 120, 160]) {
    bigButtress(-outerX - 1, pos - 1, -1, 0, 0, 1);
    bigButtress(outerX, pos - 1, 1, 0, 0, 1);
  }
};

const spireRoof = (grid: VoxelGrid, cx: number, cy: number, halfSize: number, z0: number) => {
  const roof = '深板岩瓦';
  let z = z0;
  for (let k = 0; halfSize - k >= 1; k++, z += 2) {
    const minX = cx - halfSize + k;
    const maxX = cx + halfSize - k - 1;
    const minY = cy - halfSize + k;
    const maxY = cy + halfSize - k - 1;
    grid.fill(minX, minY, z, maxX + 1, maxY + 1, z + 1, blockOf(roof));
    if (maxX - minX >= 2) grid.fill(minX + 1, minY + 1, z, maxX, maxY, z + 1, blockOf('深色橡木木板'));
    for (let x = minX; x <= maxX; x++) {
      grid.set(x, minY, z + 1, blockOf(roof, '梯北'));
      grid.set(x, maxY, z + 1, blockOf(roof, '梯南'));
    }
    for (let y = minY + 1; y < maxY; y++) {
      grid.set(minX, y, z + 1, blockOf(roof, '梯东'));
      grid.set(maxX, y, z + 1, blockOf(roof, '梯西'));
    }
    if (maxX - minX >= 2) grid.fill(minX + 1, minY + 1, z + 1, maxX, maxY, z + 2, blockOf('深色橡木木板'));
  }
  grid.fill(cx - 1, cy - 1, z, cx, cy, z + 5, blockOf('深色橡木原木'));
};

export const buildTower = (grid: VoxelGrid, cx: number, cy: number, hasSpire: boolean) => {
  const top = BORDER_TOWN.tower;
  const wall = blockOf('石砖');
  grid.fill(cx - 7, cy - 7, 0, cx + 7, cy + 7, top, wall);
  grid.fill(cx - 8, cy - 8, 0, cx + 8, cy + 8, 3, blockOf('圆石'));
  for (let edge = -8; edge < 8; edge++) {
    grid.set(cx + edge, cy - 8, 3, blockOf('石砖', '梯北'));
    grid.set(cx + edge, cy + 7, 3, blockOf('石砖', '梯南'));
    grid.set(cx - 8, cy + edge, 3, blockOf('石砖', '梯东'));
    grid.set(cx + 7, cy + edge, 3, blockOf('石砖', '梯西'));
  }
  for (const z of [14, 26]) grid.fill(cx - 7, cy - 7, z, cx + 7, cy + 7, z + 1, blockOf('磨制安山岩'));
  for (let edge = -7; edge < 7; edge++) {
    grid.set(cx + edge, cy - 8, top - 1, blockOf('石砖', '倒梯北'));
    grid.set(cx + edge, cy + 7, top - 1, blockOf('石砖', '倒梯南'));
    grid.set(cx - 8, cy + edge, top - 1, blockOf('石砖', '倒梯东'));
    grid.set(cx + 7, cy + edge, top - 1, blockOf('石砖', '倒梯西'));
  }
  for (const [x, y] of [[cx - 8, cy - 8], [cx + 7, cy - 8], [cx - 8, cy + 7], [cx + 7, cy + 7]]) grid.set(x, y, top - 1, blockOf('石砖', '上半'));
  grid.fill(cx - 8, cy - 8, top, cx + 8, cy + 8, top + 1, wall);
  for (let edge = 0; edge < 16; edge++) {
    if (!isTowerMerlon(edge, 16)) continue;
    for (const [x, y] of [[cx - 8 + edge, cy - 8], [cx - 8 + edge, cy + 7], [cx - 8, cy - 8 + edge], [cx + 7, cy - 8 + edge]]) {
      grid.fill(x, y, top + 1, x + 1, y + 1, top + 3, wall);
      grid.set(x, y, top + 3, blockOf('石砖', '下半'));
    }
  }
  for (const z of [9, 18, 29])
    for (let dz = 0; dz < 2; dz++) {
      grid.set(cx, cy - 7, z + dz, blockOf('暗'));
      grid.set(cx - 1, cy + 6, z + dz, blockOf('暗'));
      grid.set(cx - 7, cy - 1, z + dz, blockOf('暗'));
      grid.set(cx + 6, cy, z + dz, blockOf('暗'));
    }
  if (hasSpire) {
    const z0 = top + 1;
    grid.fill(cx - 6, cy - 6, z0, cx + 6, cy + 6, z0 + 7, wall);
    grid.fill(cx - 6, cy - 6, z0 + 6, cx + 6, cy + 6, z0 + 7, blockOf('磨制安山岩'));
    for (const z of [z0 + 2, z0 + 3])
      for (const offset of [-3, 2]) {
        grid.set(cx + offset, cy - 6, z, blockOf('窗'));
        grid.set(cx + offset, cy + 5, z, blockOf('窗'));
        grid.set(cx - 6, cy + offset, z, blockOf('窗'));
        grid.set(cx + 5, cy + offset, z, blockOf('窗'));
      }
    spireRoof(grid, cx, cy, 7, z0 + 7);
  }
};

export const buildGate = (grid: VoxelGrid) => {
  const wall = blockOf('石砖');
  const Yo = D2 + T2;
  for (const [x0, x1] of [[-20, -12], [12, 20]]) {
    grid.fill(x0, 195, 0, x1, 205, 30, wall);
    grid.fill(x0, 195, 0, x1, 205, 2, blockOf('圆石'));
    grid.fill(x0, 195, 14, x1, 205, 15, blockOf('磨制安山岩'));
    grid.fill(x0, 195, 26, x1, 205, 27, blockOf('磨制安山岩'));
    for (let x = x0 - 1; x <= x1; x++) {
      grid.fill(x, 205, 0, x + 1, 206, 2, blockOf('圆石'));
      grid.set(x, 205, 2, blockOf('石砖', '梯南'));
    }
    const ring: [number, number, number, number][] = [];
    for (let edge = 0; edge < 8; edge++) ring.push([x0 + edge, 195, edge, 8], [x0 + edge, 204, edge, 8]);
    for (let edge = 0; edge < 10; edge++) ring.push([x0, 195 + edge, edge, 10], [x1 - 1, 195 + edge, edge, 10]);
    for (const [x, y, edge, edgeLen] of ring) {
      if (!isTowerMerlon(edge, edgeLen)) continue;
      grid.fill(x, y, 30, x + 1, y + 1, 32, wall);
      grid.set(x, y, 32, blockOf('石砖', '下半'));
    }
    const cx = x0 < 0 ? -17 : 16;
    for (const z of [10, 20]) for (let dz = 0; dz < 2; dz++) grid.set(cx, 204, z + dz, blockOf('暗'));
    const bx = x0 < 0 ? -15 : 13;
    for (let z = 15; z <= 25; z++)
      for (let k = 0; k < 2; k++) {
        if (z === 15 && k === 0) continue;
        grid.set(bx + k, 205, z, blockOf(z === 25 || z === 16 ? '黄色羊毛' : '蓝色羊毛'));
      }
  }
  grid.fill(-12, Yo - 8, 0, 12, Yo, 20, 0);
  for (const [z, stepCount] of [[19, 6], [18, 4], [17, 3], [16, 2], [15, 1]])
    for (let k = 0; k < stepCount; k++) {
      grid.fill(-12 + k, Yo - 8, z, -11 + k, Yo, z + 1, wall);
      grid.fill(11 - k, Yo - 8, z, 12 - k, Yo, z + 1, wall);
    }
  for (let x = -12; x < 12; x++) grid.set(x, Yo - 1, 20, blockOf('錾制石砖'));
  for (let x = -11; x < 11; x++)
    for (let z = 14; z < 20; z++) if (!grid.get(x, Yo - 2, z) && !(z === 14 && mod(x, 2))) grid.set(x, Yo - 2, z, blockOf('铁闸'));
  grid.fill(-21, Yo, 30, 21, Yo + 1, 44, blockOf('磨制黑石'));
  grid.fill(-20, Yo, 31, 20, Yo + 1, 43, blockOf('黑色混凝土'));
};

// ---------- B1 工班：机械动力城墙、北门机械闸门楼、墙中功能塔与 63m 氧化铜风车角塔 ----------

/** B1 完工开关：启用机械动力城防体系，关闭旧版石砖城墙 */
export const USE_MECH_WALLS = true;
/** B1 + B5 方案 A 开关：废除旧版贴墙浴缸水池（<PoolWater />），为东运河与高空跑酷让路 */
export const HIDE_LEGACY_FALL_POOL = true;

const OUTER_X = W2 + T2; // 243
const OUTER_Y = D2 + T2; // 203
const INNER_X = innerBounds.x; // 237
const INNER_Y = innerBounds.y; // 197
const TOWER_H = BORDER_TOWN.tower; // 36

const stairFacingOut = (side: Cardinal): MechShape =>
  side === 'north' ? 'stairSouth' : side === 'south' ? 'stairNorth' : side === 'east' ? 'stairWest' : 'stairEast';

const invStairFacingOut = (side: Cardinal): MechShape =>
  side === 'north' ? 'invStairSouth' : side === 'south' ? 'invStairNorth' : side === 'east' ? 'invStairWest' : 'invStairEast';

const oppositeSide = (side: Cardinal): Cardinal =>
  side === 'north' ? 'south' : side === 'south' ? 'north' : side === 'east' ? 'west' : 'east';

// 单段机械城墙（沿 X 或 Y 方向，精确避开塔楼与门楼，零 Z-fighting）
type WallRunOpts = {
  side: Cardinal;
  lo: number;
  hi: number;
  /** 登城石阶沿墙方向占用的区间（避开栈道与内扶壁），不传则无石阶 */
  stairRange?: readonly [number, number];
  /** 登城石阶走向：+1 表示沿坐标递增上楼，-1 表示递减上楼 */
  stairDir?: 1 | -1;
  /** 禁挑栈道区（北墙东段 x ∈ [20, 72] 留出 6-二人登场 墙脚净空与 B2 运河接口，改内嵌机械壁） */
  recessedInnerMechOnly?: boolean;
};

const buildMechWallRun = (opts: WallRunOpts): MechScenePart => {
  const { side, lo, hi, stairRange, stairDir, recessedInnerMechOnly = false } = opts;
  const alongX = side === 'north' || side === 'south';
  const outSign = side === 'north' || side === 'east' ? 1 : -1;
  const wallOuter = alongX ? (side === 'north' ? OUTER_Y : -OUTER_Y) : side === 'east' ? OUTER_X : -OUTER_X;
  const wallInner = alongX ? (side === 'north' ? INNER_Y : -INNER_Y) : side === 'east' ? INNER_X : -INNER_X;
  // 网格横向留出外凸大扶壁 (+3) 与内侧栈道/石阶 (-3) 的余量
  const crossMin = Math.min(wallOuter, wallInner) - 3;
  const crossMax = Math.max(wallOuter, wallInner) + 3;
  const b = new MechBuilder(
    alongX ? [lo, hi, crossMin, crossMax, 0, 32] : [crossMin, crossMax, lo, hi, 0, 32],
  );

  // 坐标映射辅助：along = 沿墙坐标，dOut = 相对外墙面格的偏移（0 = 外沿格，-5 = 内沿格，+1/+2 = 墙外凸出，-6/-7 = 城内凸出）
  const outerCell = outSign > 0 ? wallOuter - 1 : wallOuter;
  const toXY = (along: number, dOut: number): [number, number] =>
    alongX ? [along, outerCell + outSign * dOut] : [outerCell + outSign * dOut, along];

  const fillBand = (a0: number, a1: number, dOut0: number, dOut1: number, z0: number, z1: number, block: MechBlockName, shape: MechShape = 'full') => {
    const cA = outerCell + outSign * dOut0;
    const cB = outerCell + outSign * (dOut1 - 1);
    const c0 = Math.min(cA, cB);
    const c1 = Math.max(cA, cB) + 1;
    if (alongX) b.fill(a0, c0, z0, a1, c1, z1, block, shape);
    else b.fill(c0, a0, z0, c1, a1, z1, block, shape);
  };

  const setCell = (along: number, dOut: number, z: number, block: MechBlockName, shape: MechShape = 'full') => {
    const [x, y] = toXY(along, dOut);
    b.set(x, y, z, block, shape);
  };

  const clearBand = (a0: number, a1: number, dOut0: number, dOut1: number, z0: number, z1: number) => {
    const cA = outerCell + outSign * dOut0;
    const cB = outerCell + outSign * (dOut1 - 1);
    const c0 = Math.min(cA, cB);
    const c1 = Math.max(cA, cB) + 1;
    if (alongX) b.clearBox(a0, c0, z0, a1, c1, z1);
    else b.clearBox(c0, a0, z0, c1, a1, z1);
  };

  const noProtrudeAt = (along: number) => side === 'north' && inGuardSection(along);
  const inStair = (along: number) => stairRange !== undefined && along >= stairRange[0] - 2 && along < stairRange[1] + 2;

  // 1. 城墙主体（6 格厚，三段式重工分层：深板岩勒脚 → 切制安山岩砖主体 + 三道工业铁/安山机壳腰线 → 深板岩挑檐）
  fillBand(lo, hi, -5, 1, 0, wallHeight, PALETTE_FORTRESS.wall);
  fillBand(lo, hi, -5, 1, 0, 4, PALETTE_FORTRESS.plinth);
  fillBand(lo, hi, -5, 1, 3, 4, '工业铁块');
  fillBand(lo, hi, -5, 1, 11, 12, '工业铁块');
  fillBand(lo, hi, -5, 1, 19, 20, PALETTE_FORTRESS.trim);
  fillBand(lo, hi, -5, 1, 25, 26, '工业铁块');
  fillBand(lo, hi, -5, 1, 26, 28, PALETTE_FORTRESS.framePillar);

  // 2. 城顶走道（严格 z = 28.5 站人面！兼容 6-城墙瞭望 巡逻卫兵与 6-二人登场 角色脚底）
  fillBand(lo, hi, -5, 1, wallHeight, wallHeight + 1, '切制安山岩砖', 'slabBottom');
  // 内外沿深板岩镶边与中轴城防工业铁运输带（全部齐平 slabBottom z = 28.5）
  fillBand(lo, hi, -5, -4, wallHeight, wallHeight + 1, '深板岩瓦', 'slabBottom');
  fillBand(lo, hi, 0, 1, wallHeight, wallHeight + 1, '切制深板岩砖', 'slabBottom');
  fillBand(lo, hi, -3, -2, wallHeight, wallHeight + 1, '工业铁块', 'slabBottom');

  // 3. 外沿三段式阶梯城垛（每 4 格两垛两缺，氧化铜瓦半砖压顶 z = 30.5；缺口格 z >= 29 保持完全空净）
  const outStair = stairFacingOut(side);
  const outInvStair = invStairFacingOut(side);
  for (let a = lo; a < hi; a++) {
    if (isMerlon(a)) {
      setCell(a, 0, wallHeight, '切制安山岩砖');
      setCell(a, 0, wallHeight + 1, '切制深板岩砖');
      const [mx, my] = toXY(a, 0);
      setCell(a, 0, wallHeight + 2, pickCopperStage(0.72, mx, my, wallHeight + 2, 701, 'shingles'), 'slabBottom');
      // 非北墙禁凸区：每 16 格在垛口顶加一盏暖光立灯笼增强夜/远景层次
      if (!noProtrudeAt(a) && mod(a, 16) === 1) {
        b.model('立灯笼', mx, my, wallHeight + 3);
      }
    }
    // 外沿挑檐倒梯托座与墙脚收分勒脚（北墙禁凸红线段 x ∈ [16, 64] 严格跳过 y = 203！）
    if (!noProtrudeAt(a)) {
      setCell(a, 1, 0, PALETTE_FORTRESS.framePillar);
      setCell(a, 1, 1, PALETTE_FORTRESS.plinth);
      setCell(a, 1, 2, '切制深板岩砖', outStair);
      const bracketBlock: MechBlockName = mod(a, 2) === 0 ? '切制深板岩砖' : '工业铁块';
      setCell(a, 1, wallHeight - 1, bracketBlock, outInvStair);
    }
  }

  // 4. 外立面 3 格景深退台：周期性拱券盲窗 + 工业铁窗 + 外挂大扶壁 + 铜质蒸汽排气管
  const archLeftStair: MechShape = alongX ? 'invStairWest' : 'invStairSouth';
  const archRightStair: MechShape = alongX ? 'invStairEast' : 'invStairNorth';
  for (let a = lo + 4; a <= hi - 8; a += 12) {
    // 拱券凹龛宽 5 格 [a, a + 5)，外墙皮内凹 1 格（dOut = 0 挖空，深板岩底壁位于 dOut = -1）
    clearBand(a, a + 5, 0, 1, 6, 23);
    fillBand(a, a + 5, -1, 0, 6, 23, '切制深板岩砖');
    // 拱顶倒梯收口（z = 21..22）与底窗台（z = 6）
    setCell(a, 0, 22, '切制深板岩砖');
    setCell(a + 4, 0, 22, '切制深板岩砖');
    setCell(a + 1, 0, 22, '切制深板岩砖', archLeftStair);
    setCell(a + 3, 0, 22, '切制深板岩砖', archRightStair);
    setCell(a, 0, 21, '切制深板岩砖', archLeftStair);
    setCell(a + 4, 0, 21, '切制深板岩砖', archRightStair);
    fillBand(a, a + 5, 0, 1, 5, 6, '工业铁块');
    // 槽内居中开无缝工业铁窗（3 格宽 × 5 格高，z = 14..19）+ 下方竖向金属桁架钢骨
    const [wx, wy] = toXY(a + 1, 0);
    b.window({ x: wx, y: wy, z: 14, facing: side, width: 3, height: 5, style: 'industrial' });
    for (let z = 7; z < 14; z++) {
      const [px, py] = toXY(a + 2, 0);
      b.model('金属桁架柱', px, py, z);
    }
    // 拱券右侧每 24 格设重工外凸大扶壁或铜质蒸汽排气管（北墙禁凸红线段严格改贴墙平齐不外凸）
    const pillarPos = a + 7;
    if (pillarPos + 3 >= hi) continue;
    const blockNoProtrude = noProtrudeAt(pillarPos - 1) || noProtrudeAt(pillarPos) || noProtrudeAt(pillarPos + 1) || noProtrudeAt(pillarPos + 2);
    if (!blockNoProtrude) {
      if (mod(pillarPos, 24) < 12) {
        // 重工大扶壁（3 格宽，下段 z 0..13 挑 2 格，上段 z 0..23 挑 1 格 + 金属桁架锚骨 + 暖光吊灯笼）
        fillBand(pillarPos, pillarPos + 3, 1, 2, 0, 23, PALETTE_FORTRESS.framePillar);
        fillBand(pillarPos, pillarPos + 3, 1, 2, 0, 4, PALETTE_FORTRESS.plinth);
        fillBand(pillarPos, pillarPos + 3, 1, 2, 11, 12, '工业铁块');
        fillBand(pillarPos, pillarPos + 3, 1, 2, 19, 20, '黄铜机壳');
        fillBand(pillarPos, pillarPos + 3, 2, 3, 0, 13, PALETTE_FORTRESS.plinth);
        fillBand(pillarPos, pillarPos + 3, 2, 3, 3, 4, '工业铁块');
        for (let k = 0; k < 3; k++) {
          setCell(pillarPos + k, 2, 13, '切制深板岩砖', outStair);
          setCell(pillarPos + k, 1, 23, '切制深板岩砖', outStair);
        }
        const [bx, by] = toXY(pillarPos + 1, 2);
        for (let z = 14; z <= 21; z++) b.model('金属桁架柱', bx, by, z);
        b.model('吊灯笼', bx, by, 22);
      } else {
        // 连续铜质蒸汽排气管（蒸汽哨管为整格 0..1 连续粗管柱，每 6 格用铜机壳法兰固定，顶置蒸汽哨）
        const [px, py] = toXY(pillarPos + 1, 1);
        b.model('铜机壳', px, py, 3);
        for (let z = 4; z <= 25; z++) {
          b.model(z % 6 === 0 ? '铜机壳' : '蒸汽哨管', px, py, z);
        }
        b.model('蒸汽哨', px, py, 26);
        b.model('蒸汽哨管', px, py, 27);
      }
    }
  }

  // 5. 四座登城机械石阶（深板岩阶梯 + 工业铁底座 + 金属护栏，与旧版坐标一致）
  if (stairRange && stairDir) {
    const [s0, s1] = stairRange;
    const count = Math.min(wallHeight, s1 - s0);
    const stepShape: MechShape = alongX
      ? stairDir > 0
        ? 'stairEast'
        : 'stairWest'
      : stairDir > 0
        ? 'stairNorth'
        : 'stairSouth';
    for (let k = 0; k < count; k++) {
      const along = stairDir > 0 ? s0 + k : s1 - 1 - k;
      for (const dOut of [-7, -6]) {
        const [sx, sy] = toXY(along, dOut);
        b.fill(sx, sy, 0, sx + 1, sy + 1, k, k % 4 === 0 ? '切制深板岩砖' : '切制安山岩砖');
        b.set(sx, sy, k, '切制深板岩砖', stepShape);
        if (dOut === -7) b.model('铁栏杆', sx, sy, k + 1);
      }
    }
  }

  // 6. 城墙内侧环城机械景观（悬空检修栈道 / 贴墙内嵌齿轮舱 + 沿墙旋转主传动干线 + 齿轮箱/压力表/灯笼）
  const innerFacing = oppositeSide(side);
  const innerStair = stairFacingOut(innerFacing);
  const shaftAxis = alongX ? 'x' : 'y';
  const flywheelAxis = alongX ? 'y' : 'x';
  const shaftRpm = side === 'north' || side === 'east' ? 16 : -16;

  if (recessedInnerMechOnly) {
    // 北墙东段 x ∈ [20, 72] 内侧：不挑 2 格栈道（防 6-二人登场 第 430 帧下落穿模 & 避让 B2 东运河），
    // 改在 y = 197..198 墙皮向内挖 2 格深大型工业机械拱龛，完整展示黄铜飞轮 + 啮合大小齿轮 + 连续蒸汽铜管 + 贴墙旋转主轴（y = 196, z = 14）
    for (let a = lo + 6; a <= hi - 10; a += 14) {
      clearBand(a, a + 6, -5, -3, 6, 22);
      fillBand(a, a + 6, -3, -2, 6, 22, '切制深板岩砖');
      fillBand(a, a + 6, -5, -3, 5, 6, '工业铁块');
      fillBand(a, a + 6, -5, -3, 21, 22, '黄铜机壳');
      const [cx, cy] = toXY(a + 3, -5);
      // 凹龛内放置完整外露的旋转黄铜飞轮 + 咬合大小齿轮组 + 压力表 + 暖光吊灯笼
      b.wheel({ kind: 'flywheel', x: cx, y: cy, z: 14, axis: flywheelAxis, rpm: 14, network: `wall-${side}` });
      addGearPair(b, {
        x: cx - 2,
        y: cy,
        z: 14,
        axis: flywheelAxis,
        offset: [0, 0, -1],
        driverSize: 'large',
        drivenSize: 'small',
        rpm: 14,
        network: `wall-${side}`,
      });
      b.model('压力表座', cx + 1, cy, 18);
      b.model('应力表头', cx + 1, cy, 19);
      b.model('吊灯笼', cx, cy, 20);
      // 两侧连续竖向铜蒸汽管（蒸汽哨管为整格 0..1 无缝粗铜管 + 底部铜机壳法兰 + 顶部蒸汽哨）
      for (const sideOff of [0, 5]) {
        const [tx, ty] = toXY(a + sideOff, -5);
        b.model('铜机壳', tx, ty, 6);
        for (let z = 7; z <= 19; z++) b.model(z === 13 ? '铜机壳' : '蒸汽哨管', tx, ty, z);
        b.model('蒸汽哨', tx, ty, 20);
      }
    }
    // 贴墙 1 格（y = 196）高程 z = 14 贯通旋转环城传动干线，支架处加金属桁架Z锚入墙体杜绝漂浮感
    const [sx0, sy0] = toXY(lo, -6);
    const [sx1, sy1] = toXY(hi - 1, -6);
    const cogs: number[] = [];
    for (let s = 4; s < hi - lo - 2; s += 14) cogs.push(s);
    addShaftRun(b, {
      from: [sx0, sy0, 14],
      to: [sx1, sy1, 14],
      axis: shaftAxis,
      rpm: shaftRpm,
      bracketEvery: 7,
      bracketPart: '安山机壳',
      cogIndices: cogs,
      network: `wall-ring-${side}`,
    });
    for (let s = 7; s < hi - lo - 1; s += 7) {
      if (cogs.includes(s)) continue;
      const [ax, ay] = toXY(lo + s, -6);
      const [wx, wy] = toXY(lo + s, -5);
      b.model('金属桁架柱', ax, ay, 13);
      b.model('金属桁架Z', wx, wy, 14);
    }
  } else {
    // 其余三面与北墙西/最东段：内墙 z = 14 完整 2 格宽悬空工业铁检修栈道 + 旋转主轴 + 周期黄铜齿轮箱节点 + 暖光灯笼
    const beamPart = alongX ? '金属桁架X' : '金属桁架Z';
    const crossBeamPart = alongX ? '金属桁架Z' : '金属桁架X';
    // 避开 B6 指挥室地块 x ∈ [-25, -12] 附近的北墙西段末端
    const catwalkHi = side === 'north' && hi === -20 ? -26 : hi;

    for (let a = lo; a < catwalkHi; a++) {
      if (inStair(a)) continue;
      const [ix1, iy1] = toXY(a, -6);
      const [ix2, iy2] = toXY(a, -7);
      // 栈道桥面（安山脚手架 + 外沿金属桁架纵梁 + 铁栏杆护栏）
      b.model('安山脚手架', ix1, iy1, 14);
      b.model(beamPart, ix2, iy2, 14);
      if (mod(a, 6) === 0) {
        // 每 6 格设底部斜撑托架与立柱、顶挑暖光吊灯笼
        b.model(crossBeamPart, ix1, iy1, 13);
        b.model(crossBeamPart, ix2, iy2, 13);
        b.model('金属桁架柱', ix2, iy2, 15);
        b.model('金属桁架柱', ix2, iy2, 16);
        b.model('吊灯笼', ix2, iy2, 17);
      } else {
        b.model('铁栏杆', ix2, iy2, 15);
      }
      // 每 24 格内侧实心重工小扶壁（仅 z = 0..13 撑起栈道 + 上段至 z = 24）
      if (mod(a, 24) === 10 && a + 1 < catwalkHi && !inStair(a + 1)) {
        for (let k = 0; k < 2; k++) {
          fillBand(a + k, a + k + 1, -6, -5, 0, 13, PALETTE_FORTRESS.framePillar);
          fillBand(a + k, a + k + 1, -6, -5, 0, 3, PALETTE_FORTRESS.plinth);
          setCell(a + k, -6, 13, '切制深板岩砖', innerStair);
        }
      }
    }

    // 沿内墙 z = 16 贯通旋转环城传动干线（按石阶区间自动分段）
    const shaftSpans: [number, number][] = [];
    if (stairRange) {
      if (stairRange[0] - 2 > lo + 1) shaftSpans.push([lo, stairRange[0] - 3]);
      if (stairRange[1] + 2 < catwalkHi - 1) shaftSpans.push([stairRange[1] + 2, catwalkHi - 1]);
    } else if (catwalkHi - lo >= 4) {
      shaftSpans.push([lo, catwalkHi - 1]);
    }
    for (const [s0, s1] of shaftSpans) {
      const len = s1 - s0 + 1;
      if (len < 3) continue;
      const largeIndices: number[] = [];
      for (let s = 6; s < len - 3; s += 20) largeIndices.push(s);
      const [fx, fy] = toXY(s0, -6);
      const [tx, ty] = toXY(s1, -6);
      addShaftRun(b, {
        from: [fx, fy, 16],
        to: [tx, ty, 16],
        axis: shaftAxis,
        rpm: shaftRpm,
        bracketEvery: 10,
        bracketPart: '黄铜机壳',
        largeCogIndices: largeIndices,
        network: `wall-ring-${side}`,
      });
      // 在每个大齿轮节点下方挂一只反向啮合小齿轮 + 压力表 + 蒸汽排气管
      for (const idx of largeIndices) {
        const [gx, gy] = toXY(s0 + idx, -6);
        b.spinner({
          part: '齿轮',
          x: gx,
          y: gy,
          z: 17,
          axis: shaftAxis,
          rpm: -shaftRpm * 2,
          phase: Math.PI / 8,
          network: `wall-ring-${side}`,
        });
        const [px, py] = toXY(s0 + idx + 1, -6);
        b.model('齿轮箱', px, py, 16);
        b.model('压力表座', px, py, 17);
        b.model('应力表头', px, py, 18);
      }
    }
  }

  return b.finish();
};

// ---------- 北门机械闸门楼（x ∈ [-20, 20]，核心视觉焦点） ----------
// 空间红线精密约束：
// - 主双塔柱与门洞上方翻牌屏严格限定在 x ∈ [-16, 16]（x1 = 16，与北墙禁凸红线 x ∈ [16, 64] 零交集，故可对称向北外凸至 y = 205）；
// - 外侧翼墩 x ∈ [-20, -16] 与 [16, 20] 严格齐平 y ∈ [196, 203]，且顶面保持 z = 28.5 城墙走道，完美兼容 wallTakeoff (16.5, 196.8, 28.5) 与 liuStand (21.6, 198.7, 28.5)；
// - 南面一律停在 y ≥ 196，与 B6 commandRoomPlot (y ≤ 196) 及 B2 eastCanalPlot (y ≤ 196) 零穿模；
// - 严格遵守原型细部修正：门楼本身不挂挤在东屋顶旁的贴面小风车，巨型风车全部交给四角 63m 风车角塔！
const buildMechNorthGatehouse = (): MechScenePart => {
  const b = new MechBuilder([-22, 22, 194, 208, 0, 48]);

  // 1. 东西两座重装翼墩/肩部（x ∈ [-20, -16] & [16, 20], y ∈ [196, 203], z = 0..28.5）
  for (const [x0, x1] of [[-20, -16], [16, 20]] as const) {
    b.fill(x0, 196, 0, x1, 203, wallHeight, PALETTE_FORTRESS.wall);
    b.fill(x0, 196, 0, x1, 203, 4, PALETTE_FORTRESS.plinth);
    b.fill(x0, 196, 3, x1, 203, 4, '工业铁块');
    b.fill(x0, 196, 11, x1, 203, 12, '工业铁块');
    b.fill(x0, 196, 19, x1, 203, 20, '黄铜机壳');
    b.fill(x0, 196, 25, x1, 203, 26, '工业铁块');
    b.fill(x0, 196, 26, x1, 203, wallHeight, PALETTE_FORTRESS.framePillar);
    // 门楼翼墩南侧 y = 196 顶缘用倒梯托座自然收边，顶部保持 z = 28.5 城墙走道（兼容 wallTakeoff [16.5, 196.8, 28.5]）
    for (let x = x0; x < x1; x++) b.set(x, 196, wallHeight - 1, '切制深板岩砖', 'invStairNorth');
    b.fill(x0, 196, wallHeight, x1, 203, wallHeight + 1, '切制安山岩砖', 'slabBottom');
    b.fill(x0, 196, wallHeight, x1, 197, wallHeight + 1, '深板岩瓦', 'slabBottom');
    b.fill(x0, 202, wallHeight, x1, 203, wallHeight + 1, '切制深板岩砖', 'slabBottom');
    // 外沿 y = 202 严格遵守每 4 格两垛两缺
    for (let x = x0; x < x1; x++) {
      if (isMerlon(x)) {
        b.set(x, 202, wallHeight, '切制安山岩砖');
        b.set(x, 202, wallHeight + 1, '切制深板岩砖');
        b.set(x, 202, wallHeight + 2, pickCopperStage(0.75, x, 202, wallHeight + 2, 705), 'slabBottom');
      }
    }
    // 翼墩南北立面开 2×4 无缝工业铁窗（内凹 1 格）
    const wx = x0 + 1;
    for (const [wy, face] of [[196, 'south'], [202, 'north']] as const) {
      b.clearBox(wx, wy, 13, wx + 2, wy + 1, 17);
      b.window({ x: wx, y: wy, z: 13, facing: face, width: 2, height: 4, style: 'industrial' });
      b.clearBox(wx, wy, 21, wx + 2, wy + 1, 25);
      b.window({ x: wx, y: wy, z: 21, facing: face, width: 2, height: 4, style: 'industrial' });
    }
  }

  // 2. 东西双主门楼塔柱（x ∈ [-16, -12] & [12, 16], y ∈ [196, 205], 高 z = 0..38 + 氧化铜四坡尖顶至 z = 44）
  for (const [x0, x1] of [[-16, -12], [12, 16]] as const) {
    const isEast = x0 > 0;
    const towerTop = 38;
    b.fill(x0, 196, 0, x1, 205, towerTop, PALETTE_FORTRESS.wall);
    b.fill(x0, 196, 0, x1, 205, 5, PALETTE_FORTRESS.plinth);
    b.fill(x0, 196, 4, x1, 205, 5, '工业铁块');
    for (const bandZ of [11, 19, 26, 33, 37]) {
      b.fill(x0, 196, bandZ, x1, 205, bandZ + 1, bandZ === 19 || bandZ === 37 ? '黄铜机壳' : '工业铁块');
    }
    // 北侧外凸收分勒脚（y = 205, x ∈ [-16,-12] / [12,16]，x1 <= 16 严格不越红线）
    b.fill(x0, 205, 0, x1, 206, 2, PALETTE_FORTRESS.framePillar);
    for (let x = x0; x < x1; x++) b.set(x, 205, 2, '切制深板岩砖', 'stairSouth');

    // 四角通高深板岩装甲竖棱 + 连续无断点的金属桁架钢骨立柱
    for (const cx of [x0, x1 - 1]) {
      for (const cy of [196, 204]) {
        b.fill(cx, cy, 0, cx + 1, cy + 1, towerTop, PALETTE_FORTRESS.framePillar);
        for (let z = 5; z < towerTop; z++) {
          const outY = cy === 204 ? 205 : 195;
          // 南侧外挂停在 z >= 14，避开下方地面通道/B6 指挥室净空
          if (outY === 205 || z >= 14) b.model('金属桁架柱', cx, outY, z);
        }
      }
    }

    // 南北两面开高挑 2×5 无缝工业铁窗 + 暖光灯笼
    const winX = x0 + 1;
    for (const [wy, face] of [[196, 'south'], [204, 'north']] as const) {
      for (const wz of [12, 20, 28]) {
        const wh = wz === 28 ? 4 : 5;
        b.clearBox(winX, wy, wz, winX + 2, wy + 1, wz + wh);
        b.window({ x: winX, y: wy, z: wz, facing: face, width: 2, height: wh, style: 'industrial' });
      }
    }

    // 城防蓝底黄边长旗（北立面 y = 205，z = 14..24，x 在塔柱外侧两格）
    const flagX = isEast ? 13 : -15;
    for (let z = 14; z <= 24; z++) {
      for (let k = 0; k < 2; k++) {
        if (z === 14 && k === 0) continue; // 燕尾
        b.set(flagX + k, 205, z, z === 24 || z === 15 ? '黄色羊毛' : '蓝色羊毛');
      }
    }
    b.model('吊灯笼', flagX, 205, 13);
    b.model('吊灯笼', flagX + 1, 205, 13);

    // 面向门洞的齿轮驱动观察舱（内侧面 x = -13 / 12, y ∈ [198, 203], z ∈ [21, 26]）
    const innerX = isEast ? 12 : -13;
    b.clearBox(innerX, 198, 21, innerX + 1, 203, 26);
    b.fill(isEast ? 13 : -14, 198, 21, isEast ? 14 : -13, 203, 26, '切制深板岩砖');
    // 驱动舱内咬合旋转大/小齿轮组（与跨门洞绞盘轴严格同轴与 2:1 啮合）
    addGearPair(b, {
      x: innerX,
      y: 200,
      z: 23,
      axis: 'x',
      offset: [0, 1, 0],
      driverSize: 'large',
      drivenSize: 'small',
      rpm: 12,
      network: 'north-gate-winch',
    });
    b.spinner({
      part: '齿轮',
      x: innerX,
      y: 199,
      z: 23,
      axis: 'x',
      rpm: -24,
      phase: Math.PI / 8,
      network: 'north-gate-winch',
    });
    b.model('吊灯笼', innerX, 200, 25);

    // 塔柱顶部四阶氧化渐变铜瓦尖顶（z = 38..44）
    // 塔柱平面宽 4 (x0..x1) × 深 9 (196..205)，用双坡氧化铜瓦顶（屋脊沿 Y 轴）+ 顶脊黄铜蒸汽哨
    for (let s = 0; s < 3; s++) {
      const z = towerTop + s * 2;
      const t01 = clamp01(s / 2);
      const lx = x0 - 1 + s;
      const rx = x1 - s;
      // 严守 x <= 16 红线：东塔柱东檐 s=0 时 rx = 16，停在 x = 15 (x1 <= 16)
      const clampedRx = isEast ? Math.min(15, rx) : rx;
      const clampedLx = !isEast ? lx : Math.max(12, lx);
      for (let y = 196; y < 205; y++) {
        b.set(clampedLx, y, z, pickCopperStage(t01, clampedLx, y, z, 720, 'shingles'));
        b.set(clampedRx, y, z, pickCopperStage(t01, clampedRx, y, z, 720, 'shingles'));
        b.set(clampedLx, y, z + 1, pickCopperStage(t01 + 0.1, clampedLx, y, z + 1, 720, 'shingles'), 'stairEast');
        if (clampedRx > clampedLx) {
          b.set(clampedRx, y, z + 1, pickCopperStage(t01 + 0.1, clampedRx, y, z + 1, 720, 'shingles'), 'stairWest');
        }
        if (clampedRx - clampedLx >= 2) {
          b.fill(clampedLx + 1, y, z, clampedRx, y + 1, z + 2, '深板岩瓦');
        }
      }
    }
    const ridgeX = isEast ? 13 : -14;
    b.fill(ridgeX, 196, towerTop + 5, ridgeX + 2, 205, towerTop + 6, '氧化铜瓦', 'slabBottom');
    b.model('蒸汽哨', ridgeX, 200, towerTop + 6);
    b.model('蒸汽哨管', ridgeX, 200, towerTop + 7);
    b.model('立灯笼', ridgeX + 1, 197, towerTop + 6);
    b.model('立灯笼', ridgeX + 1, 203, towerTop + 6);
  }

  // 3. 门洞上方过街重工桥楼（x ∈ [-12, 12], y ∈ [197, 203], z = 20..28.5）
  b.fill(-12, 197, 20, 12, 203, wallHeight, PALETTE_FORTRESS.wall);
  b.fill(-12, 197, 20, 12, 203, 21, '切制深板岩砖');
  b.fill(-12, 197, 25, 12, 203, 26, '工业铁块');
  b.fill(-12, 197, 26, 12, 203, wallHeight, PALETTE_FORTRESS.framePillar);
  // 过街城墙走道 z = 28.5 连贯贯通
  b.fill(-12, 197, wallHeight, 12, 203, wallHeight + 1, '切制安山岩砖', 'slabBottom');
  b.fill(-12, 197, wallHeight, 12, 198, wallHeight + 1, '深板岩瓦', 'slabBottom');
  b.fill(-12, 202, wallHeight, 12, 203, wallHeight + 1, '切制深板岩砖', 'slabBottom');

  // 门洞尖拱收肩（z = 15..20，工业铁 + 切制深板岩砖双层重工拱券）
  for (const [z, stepCount] of [[19, 6], [18, 4], [17, 3], [16, 2], [15, 1]] as const) {
    for (let k = 0; k < stepCount; k++) {
      const mat: MechBlockName = k === stepCount - 1 ? '工业铁块' : '切制深板岩砖';
      b.fill(-12 + k, 197, z, -11 + k, 203, z + 1, mat);
      b.fill(11 - k, 197, z, 12 - k, 203, z + 1, mat);
    }
  }
  // 门洞南北拱额安山机壳/黄铜铆接边饰与门框暖光灯笼
  b.fill(-12, 202, 20, 12, 203, 21, '黄铜机壳');
  b.fill(-12, 197, 20, 12, 198, 21, '黄铜机壳');
  b.model('吊灯笼', -11, 197, 14);
  b.model('吊灯笼', 10, 197, 14);
  b.model('吊灯笼', -11, 203, 14);
  b.model('吊灯笼', 10, 203, 14);

  // 4. 半吊重型机械铁闸门 + 3 组 Create 真绳索滑轮绞盘 + 裸露旋转横轴与 4 座黄铜飞轮
  // 铁闸门顶梁 z = 19（在门洞内槽 y = 200），竖栅 z = 14..18，尖齿 z = 13
  for (let x = -10; x < 10; x++) {
    if (x >= -6 && x < 6) b.model('金属桁架X', x, 200, 19);
    for (let z = 14; z < 19; z++) {
      // 避开拱肩实心块
      if (z === 18 && (x < -8 || x >= 8)) continue;
      if (z === 17 && (x < -9 || x >= 9)) continue;
      if (z === 16 && (x < -10 || x >= 10)) continue;
      b.model(z === 16 ? '金属桁架十字' : '铁栏杆', x, 200, z);
    }
    if (mod(x, 2) === 0) b.model('铁栏杆', x, 200, 13);
  }
  // 挖出南北贯通的绞盘观察槽（x ∈ [-10, 10], y ∈ [197, 203], z ∈ [21, 26]），从城内外一眼看见旋转大绞盘轴、大齿轮与绳索滑轮！
  b.clearBox(-10, 197, 21, 10, 203, 26);
  // 3 组真实 Create 绳索滑轮（x = -6, 0, 6），绳索与铁链垂直拉至闸门顶梁 z = 19
  for (const px of [-6, 0, 6]) {
    b.model('绳索滑轮', px, 200, 24);
    b.model('绳索卷', px, 200, 23);
    b.model('绳索', px, 200, 22);
    b.model('绳索', px, 200, 21);
    b.model('锁链', px, 200, 20);
    b.model('绳索磁头', px, 200, 19);
    // 前后加金属桁架承重梁框住观察槽 + 槽内暖光吊灯笼打亮机械齿轮
    for (let z = 21; z <= 25; z++) {
      b.model('金属桁架柱', px, 197, z);
      b.model('金属桁架柱', px, 202, z);
    }
    b.model('吊灯笼', px + 1, 200, 25);
  }
  // 24m 跨门洞主绞盘旋转横轴（z = 23, y = 200）+ 4 组大齿轮咬合上方从动小齿轮
  addShaftRun(b, {
    from: [-12, 200, 23],
    to: [11, 200, 23],
    axis: 'x',
    rpm: 12,
    bracketEvery: 0,
    largeCogIndices: [3, 9, 14, 20],
    network: 'north-gate-winch',
  });
  for (const gx of [-9, -3, 2, 8]) {
    b.spinner({
      part: '齿轮',
      x: gx,
      y: 200,
      z: 24,
      axis: 'x',
      rpm: -24,
      phase: Math.PI / 8,
      network: 'north-gate-winch',
    });
  }
  // 门洞南北双面外挂 4 座 2.74m Create 真 OBJ 黄铜飞轮 + 齿轮箱与压力表（x = ±9 远离 x = 16 红线）
  for (const fx of [-9, 8]) {
    const dir = fx < 0 ? 1 : -1;
    // 南立面（城内大街 & 7-回城报告 指挥室东窗正景！）
    b.wheel({ kind: 'flywheel', x: fx, y: 196, z: 23, axis: 'y', rpm: 14 * dir, network: 'north-gate-flywheel' });
    addGearPair(b, {
      x: fx,
      y: 197,
      z: 23,
      axis: 'y',
      offset: [dir * -1, 0, 0],
      driverSize: 'large',
      drivenSize: 'small',
      rpm: 14 * dir,
      network: 'north-gate-flywheel',
    });
    // 北立面（城外俯冲主视面！）
    b.wheel({ kind: 'flywheel', x: fx, y: 203, z: 23, axis: 'y', rpm: -14 * dir, network: 'north-gate-flywheel' });
    b.model('压力表座', fx + (fx < 0 ? 2 : -2), 196, 22);
    b.model('应力表头', fx + (fx < 0 ? 2 : -2), 196, 23);
  }

  // 5. 门楼顶真·Create 机械翻牌屏阵列（彻底替换旧版黑混凝土板！南北双面宏伟呈现，严格 x ∈ [-12, 12] 嵌在双塔柱之间）
  // 屏底架空在 z = 31（下方 z = 28.5..31 留出 2.5m 走道净空供卫兵通行），高 z = 31..40
  // 底座支撑立柱（南北沿每 4 格一根金属桁架柱）
  for (let x = -12; x <= 11; x += 4) {
    for (const y of [197, 202]) {
      b.model('金属桁架柱', x, y, 29);
      b.model('金属桁架柱', x, y, 30);
    }
  }
  // 双层黄铜/安山铆接外框（z = 31 底梁、z = 40 顶梁，覆盖 y ∈ [197, 204]，严格 x ∈ [-12, 12]）
  b.fill(-12, 197, 31, 12, 204, 32, '黄铜机壳');
  b.fill(-12, 197, 40, 12, 204, 41, '黄铜机壳');
  b.fill(-12, 197, 32, -11, 204, 40, '安山机壳');
  b.fill(11, 197, 32, 12, 204, 40, '安山机壳');
  // 核心真 Create 翻牌屏阵列（22×8 巨大整面，北面 y = 203、南面 y = 197 双面可见，中间实心切制深板岩背板防漏光）
  b.fill(-11, 198, 32, 11, 203, 40, '切制深板岩砖');
  b.fill(-11, 203, 32, 11, 204, 40, '翻牌屏');
  b.fill(-11, 197, 32, 11, 198, 40, '翻牌屏');
  // 翻牌屏顶部氧化铜防雨檐 + 蒸汽哨 + 顶部裸露翻牌驱动齿轮组 + 暖光灯笼
  for (let x = -12; x < 12; x++) {
    b.set(x, 203, 41, pickCopperStage(0.7, x, 203, 41, 731), 'slabBottom');
    b.set(x, 197, 41, pickCopperStage(0.7, x, 197, 41, 731), 'slabBottom');
  }
  addShaftRun(b, {
    from: [-10, 200, 41],
    to: [9, 200, 41],
    axis: 'x',
    rpm: 10,
    bracketEvery: 5,
    bracketPart: '齿轮箱',
    largeCogIndices: [2, 9, 17],
    network: 'north-gate-board',
  });
  for (const sx of [-11, 10]) {
    b.model('蒸汽哨', sx, 200, 41);
    b.model('蒸汽哨管', sx, 200, 42);
    b.model('立灯笼', sx, 203, 42);
    b.model('立灯笼', sx, 197, 42);
  }
  // 翻牌屏下方一排工厂仪表与暖灯（面向城内大街，rx = PI/2 竖贴南立面）
  for (let x = -9; x <= 9; x += 6) {
    b.model('工厂仪表亮', x, 196, 31, { rx: Math.PI / 2 });
    b.model('吊灯笼', x, 196, 30);
  }

  return b.finish();
};

// ---------- 六座 36m 墙中机械功能塔（A 型机械哨戒炮塔 / B 型货运悬臂吊车塔交替） ----------
type MidTowerOpts = {
  cx: number;
  cy: number;
  /** 面向城内的方向（吊车悬臂与垂直主传动轴朝此方向） */
  inward: Cardinal;
  variant: 'turret' | 'crane';
};

const buildMechMidTower = (opts: MidTowerOpts): MechScenePart => {
  const { cx, cy, inward, variant } = opts;
  const b = new MechBuilder([cx - 10, cx + 10, cy - 10, cy + 10, 0, 46]);

  // 1. 塔身主体（14×14，高 36m）与 16×16 深板岩收分勒脚
  b.fill(cx - 7, cy - 7, 0, cx + 7, cy + 7, TOWER_H, PALETTE_FORTRESS.wall);
  b.fill(cx - 8, cy - 8, 0, cx + 8, cy + 8, 4, PALETTE_FORTRESS.plinth);
  b.fill(cx - 8, cy - 8, 3, cx + 8, cy + 8, 4, '工业铁块');
  for (let e = -8; e < 8; e++) {
    b.set(cx + e, cy - 8, 4, '切制深板岩砖', 'stairNorth');
    b.set(cx + e, cy + 7, 4, '切制深板岩砖', 'stairSouth');
    b.set(cx - 8, cy + e, 4, '切制深板岩砖', 'stairEast');
    b.set(cx + 7, cy + e, 4, '切制深板岩砖', 'stairWest');
  }
  // 三道装甲腰线与四角深板岩装甲柱 + 连续金属桁架外骨
  for (const bz of [12, 22, 30]) {
    b.fill(cx - 7, cy - 7, bz, cx + 7, cy + 7, bz + 1, bz === 22 ? '黄铜机壳' : '工业铁块');
  }
  for (const [kx, ky, ox, oy] of [
    [cx - 7, cy - 7, -1, -1],
    [cx + 6, cy - 7, 1, -1],
    [cx - 7, cy + 6, -1, 1],
    [cx + 6, cy + 6, 1, 1],
  ] as const) {
    b.fill(kx, ky, 4, kx + 1, ky + 1, TOWER_H, PALETTE_FORTRESS.framePillar);
    for (let z = 5; z < TOWER_H - 1; z++) {
      b.model('金属桁架柱', kx + ox, ky, z);
      b.model('金属桁架柱', kx, ky + oy, z);
    }
  }

  // 2. 四面两层无缝连通工业铁窗（2×4，内凹 1 格）
  for (const wz of [14, 24]) {
    // 南北面
    b.clearBox(cx - 1, cy - 7, wz, cx + 1, cy - 6, wz + 4);
    b.window({ x: cx - 1, y: cy - 7, z: wz, facing: 'south', width: 2, height: 4, style: 'industrial' });
    b.clearBox(cx - 1, cy + 6, wz, cx + 1, cy + 7, wz + 4);
    b.window({ x: cx - 1, y: cy + 6, z: wz, facing: 'north', width: 2, height: 4, style: 'industrial' });
    // 东西面
    b.clearBox(cx - 7, cy - 1, wz, cx - 6, cy + 1, wz + 4);
    b.window({ x: cx - 7, y: cy - 1, z: wz, facing: 'west', width: 2, height: 4, style: 'industrial' });
    b.clearBox(cx + 6, cy - 1, wz, cx + 7, cy + 1, wz + 4);
    b.window({ x: cx + 6, y: cy - 1, z: wz, facing: 'east', width: 2, height: 4, style: 'industrial' });
  }

  // 3. 挑台托座（z = 35）、16×16 顶部平台（z = 36）与氧化铜压顶工业城垛（z = 37..39.5）
  for (let e = -7; e < 7; e++) {
    const mat: MechBlockName = mod(e, 2) === 0 ? '切制深板岩砖' : '工业铁块';
    b.set(cx + e, cy - 8, TOWER_H - 1, mat, 'invStairNorth');
    b.set(cx + e, cy + 7, TOWER_H - 1, mat, 'invStairSouth');
    b.set(cx - 8, cy + e, TOWER_H - 1, mat, 'invStairEast');
    b.set(cx + 7, cy + e, TOWER_H - 1, mat, 'invStairWest');
  }
  for (const [ax, ay] of [[cx - 8, cy - 8], [cx + 7, cy - 8], [cx - 8, cy + 7], [cx + 7, cy + 7]] as const) {
    b.set(ax, ay, TOWER_H - 1, '工业铁块', 'slabTop');
  }
  b.fill(cx - 8, cy - 8, TOWER_H, cx + 8, cy + 8, TOWER_H + 1, '切制深板岩砖');
  b.fill(cx - 7, cy - 7, TOWER_H, cx + 7, cy + 7, TOWER_H + 1, '切制安山岩砖');
  for (let e = 0; e < 16; e++) {
    if (!isTowerMerlon(e, 16)) continue;
    for (const [mx, my] of [
      [cx - 8 + e, cy - 8],
      [cx - 8 + e, cy + 7],
      [cx - 8, cy - 8 + e],
      [cx + 7, cy - 8 + e],
    ] as const) {
      b.set(mx, my, TOWER_H + 1, '切制安山岩砖');
      b.set(mx, my, TOWER_H + 2, '切制深板岩砖');
      b.set(mx, my, TOWER_H + 3, pickCopperStage(0.75, mx, my, TOWER_H + 3, 740), 'slabBottom');
    }
  }
  for (const [lx, ly] of [[cx - 8, cy - 8], [cx + 7, cy - 8], [cx - 8, cy + 7], [cx + 7, cy + 7]] as const) {
    b.model('立灯笼', lx, ly, TOWER_H + 4);
  }

  // 4. 塔身面向城内侧的垂直传动立轴（把环城 z = 14 干线应力输送至塔顶炮台或吊车）
  const inDX = inward === 'east' ? 1 : inward === 'west' ? -1 : 0;
  const inDY = inward === 'north' ? 1 : inward === 'south' ? -1 : 0;
  const shaftX = cx + (inDX !== 0 ? (inDX > 0 ? 7 : -8) : 3);
  const shaftY = cy + (inDY !== 0 ? (inDY > 0 ? 7 : -8) : 3);
  addShaftRun(b, {
    from: [shaftX, shaftY, 14],
    to: [shaftX, shaftY, TOWER_H],
    axis: 'z',
    rpm: variant === 'turret' ? 16 : -16,
    bracketEvery: 6,
    bracketPart: '安山机壳',
    cogIndices: [4, 16],
    network: `mid-tower-${cx}-${cy}`,
  });
  b.model('齿轮箱', shaftX, shaftY, 14);
  b.model('压力表座', shaftX, shaftY, 20);
  b.model('应力表头', shaftX, shaftY, 21);

  // 5. 塔顶功能机械奇观（A 型机械哨戒炮塔 / B 型货运悬臂吊车塔）
  const deckZ = TOWER_H + 1; // 37
  if (variant === 'turret') {
    // A 型：机械哨戒炮台（八角装甲基座 + 旋转大齿轮炮盘 + 黄铜/铁重型连弩与探照灯架 + 蒸汽哨）
    b.fill(cx - 3, cy - 3, deckZ, cx + 3, cy + 3, deckZ + 2, '切制深板岩砖');
    b.fill(cx - 2, cy - 2, deckZ + 2, cx + 2, cy + 2, deckZ + 3, '黄铜机壳');
    b.spinner({ part: '大齿轮', x: cx, y: cy, z: deckZ + 3, axis: 'z', rpm: 4, network: `turret-${cx}-${cy}` });
    b.model('发条轴承', cx, cy, deckZ + 4);
    b.fill(cx - 1, cy - 1, deckZ + 4, cx + 1, cy + 1, deckZ + 6, '工业铁块');
    b.set(cx, cy, deckZ + 5, '黄铜块');
    // 朝向城外的双管机械连弩/探照灯伸臂
    const outDX = -inDX;
    const outDY = -inDY;
    const barrelPart = outDX !== 0 ? '金属桁架X' : '金属桁架Z';
    for (let k = 1; k <= 5; k++) {
      b.model(barrelPart, cx + outDX * k, cy + outDY * k, deckZ + 5);
      if (k <= 3) b.model(barrelPart, cx + outDX * k + (outDY !== 0 ? -1 : 0), cy + outDY * k + (outDX !== 0 ? -1 : 0), deckZ + 4);
    }
    b.model('铜机壳', cx + outDX * 2, cy + outDY * 2, deckZ + 6);
    b.model('立灯笼', cx + outDX * 5, cy + outDY * 5, deckZ + 6);
    // 旁侧驱动齿轮箱与蒸汽哨
    addGearPair(b, {
      x: cx - 3,
      y: cy,
      z: deckZ + 2,
      axis: 'y',
      offset: [0, 0, 1],
      driverSize: 'large',
      drivenSize: 'small',
      rpm: 12,
      network: `turret-${cx}-${cy}`,
    });
    b.model('蒸汽哨', cx + 3, cy - 2, deckZ + 2);
    b.model('蒸汽哨管', cx + 3, cy - 2, deckZ + 3);
  } else {
    // B 型：货运悬臂吊车塔（钢骨绞盘机房 + 黄铜飞轮 + 向城内挑出 7 格龙门桁架吊臂 + 绳索滑轮吊挂货箱！）
    const houseX0 = cx - 2 - inDX * 2;
    const houseY0 = cy - 2 - inDY * 2;
    b.fill(houseX0, houseY0, deckZ, houseX0 + 5, houseY0 + 5, deckZ + 4, '安山机壳');
    b.fill(houseX0, houseY0, deckZ + 4, houseX0 + 5, houseY0 + 5, deckZ + 5, '氧化铜瓦', 'slabBottom');
    // 绞盘机房侧置黄铜飞轮 + 啮合齿轮组
    const flyAxis = inDX !== 0 ? 'y' : 'x';
    b.wheel({
      kind: 'flywheel',
      x: houseX0 + (inDX !== 0 ? 2 : -1),
      y: houseY0 + (inDY !== 0 ? 2 : -1),
      z: deckZ + 2,
      axis: flyAxis,
      rpm: 16,
      network: `crane-${cx}-${cy}`,
    });
    addGearPair(b, {
      x: houseX0 + (inDX !== 0 ? 2 : 5),
      y: houseY0 + (inDY !== 0 ? 2 : 5),
      z: deckZ + 2,
      axis: flyAxis,
      offset: [0, 0, 1],
      driverSize: 'large',
      drivenSize: 'small',
      rpm: 16,
      network: `crane-${cx}-${cy}`,
    });
    // 竖向吊塔桅杆（z = 37..44）
    const mastX = cx + inDX * 4;
    const mastY = cy + inDY * 4;
    for (let z = deckZ; z <= deckZ + 7; z++) {
      b.model('金属桁架柱', mastX, mastY, z);
    }
    b.model('黄铜机壳', mastX, mastY, deckZ + 6);
    // 向城内悬挑 7 格吊臂（超出塔沿 4 格悬空在环城路上空，挂绳索滑轮与补给货箱；龙门轴中原生轴为 Z，故水平旋转 90°）
    const jibPart = inDX !== 0 ? '金属桁架X' : '金属桁架Z';
    const gantryRot = inDX !== 0 ? { ry: Math.PI / 2 } : { rx: Math.PI / 2 };
    for (let step = 1; step <= 8; step++) {
      const jx = mastX + inDX * step;
      const jy = mastY + inDY * step;
      b.model(jibPart, jx, jy, deckZ + 6);
      if (step >= 2 && step <= 7) b.model('龙门轴中', jx, jy, deckZ + 5, gantryRot);
    }
    // 吊臂前端绳索滑轮 + 悬垂 9 格铁链/绳索 + 吊挂捆扎纸箱货盘
    const tipX = mastX + inDX * 8;
    const tipY = mastY + inDY * 8;
    b.model('绳索滑轮', tipX, tipY, deckZ + 5);
    b.model('绳索卷', tipX, tipY, deckZ + 4);
    for (let z = deckZ - 4; z <= deckZ + 3; z++) {
      b.model(z % 2 === 0 ? '锁链' : '绳索', tipX, tipY, z);
    }
    b.model('绳索磁头', tipX, tipY, deckZ - 5);
    b.model('安山脚手架', tipX, tipY, deckZ - 6);
    b.model('捆扎纸箱', tipX, tipY, deckZ - 5, { scale: 0.92 });
    b.model('立灯笼', tipX, tipY, deckZ + 7);
  }

  return b.finish();
};

// ---------- 四座 63m 氧化铜巨型风车角塔（四角 ±240, ±200） ----------
type CornerTowerOpts = {
  cx: number;
  cy: number;
  /** 巨型风车帆的朝向（面向城内/主视角，彻底避开塔体挑台与城墙） */
  windmillFacing: Cardinal;
  rpm: number;
  seed: number;
};

const buildMechCornerWindmillTower = (opts: CornerTowerOpts): MechScenePart => {
  const { cx, cy, windmillFacing, rpm, seed } = opts;
  const b = new MechBuilder([cx - 12, cx + 12, cy - 12, cy + 12, 0, 66]);

  // 1. 第一段：重装深板岩碉堡基座（z = 0..16，底部 18×18 收分勒脚 → 16×16 装甲基座）
  b.fill(cx - 9, cy - 9, 0, cx + 9, cy + 9, 4, PALETTE_FORTRESS.plinth);
  b.fill(cx - 9, cy - 9, 3, cx + 9, cy + 9, 4, '工业铁块');
  for (let e = -9; e < 9; e++) {
    b.set(cx + e, cy - 9, 4, '切制深板岩砖', 'stairNorth');
    b.set(cx + e, cy + 8, 4, '切制深板岩砖', 'stairSouth');
    b.set(cx - 9, cy + e, 4, '切制深板岩砖', 'stairEast');
    b.set(cx + 8, cy + e, 4, '切制深板岩砖', 'stairWest');
  }
  b.fill(cx - 8, cy - 8, 4, cx + 8, cy + 8, 16, PALETTE_FORTRESS.framePillar);
  b.fill(cx - 8, cy - 8, 11, cx + 8, cy + 8, 12, '工业铁块');
  for (let e = -8; e < 8; e++) {
    b.set(cx + e, cy - 8, 16, '切制深板岩砖', 'stairNorth');
    b.set(cx + e, cy + 7, 16, '切制深板岩砖', 'stairSouth');
    b.set(cx - 8, cy + e, 16, '切制深板岩砖', 'stairEast');
    b.set(cx + 7, cy + e, 16, '切制深板岩砖', 'stairWest');
  }

  // 2. 第二段：高耸机械中段塔身（14×14，z = 16..36，切制安山岩砖 + 工业铁/黄铜腰带 + 无缝工业铁窗）
  b.fill(cx - 7, cy - 7, 16, cx + 7, cy + 7, TOWER_H, PALETTE_FORTRESS.wall);
  for (const bz of [21, 28, 34]) {
    b.fill(cx - 7, cy - 7, bz, cx + 7, cy + 7, bz + 1, bz === 28 ? '黄铜机壳' : '工业铁块');
  }
  for (const [kx, ky, ox, oy] of [
    [cx - 7, cy - 7, -1, -1],
    [cx + 6, cy - 7, 1, -1],
    [cx - 7, cy + 6, -1, 1],
    [cx + 6, cy + 6, 1, 1],
  ] as const) {
    b.fill(kx, ky, 16, kx + 1, ky + 1, TOWER_H, PALETTE_FORTRESS.framePillar);
    for (let z = 17; z < TOWER_H - 1; z++) {
      b.model('金属桁架柱', kx + ox, ky, z);
      b.model('金属桁架柱', kx, ky + oy, z);
    }
  }
  // 四面 3×5 无缝工业铁窗（两层，z = 22..27 与 29..34）
  for (const wz of [22, 29]) {
    b.clearBox(cx - 1, cy - 7, wz, cx + 2, cy - 6, wz + 5);
    b.window({ x: cx - 1, y: cy - 7, z: wz, facing: 'south', width: 3, height: 5, style: 'industrial' });
    b.clearBox(cx - 1, cy + 6, wz, cx + 2, cy + 7, wz + 5);
    b.window({ x: cx - 1, y: cy + 6, z: wz, facing: 'north', width: 3, height: 5, style: 'industrial' });
    b.clearBox(cx - 7, cy - 1, wz, cx - 6, cy + 2, wz + 5);
    b.window({ x: cx - 7, y: cy - 1, z: wz, facing: 'west', width: 3, height: 5, style: 'industrial' });
    b.clearBox(cx + 6, cy - 1, wz, cx + 7, cy + 2, wz + 5);
    b.window({ x: cx + 6, y: cy - 1, z: wz, facing: 'east', width: 3, height: 5, style: 'industrial' });
  }

  // 3. 第三段：z = 36 挑台瞭望廊（16×16 + 城垛）与 z = 37..47 上层风车动力舱（12×12）
  for (let e = -7; e < 7; e++) {
    const mat: MechBlockName = mod(e, 2) === 0 ? '切制深板岩砖' : '工业铁块';
    b.set(cx + e, cy - 8, TOWER_H - 1, mat, 'invStairNorth');
    b.set(cx + e, cy + 7, TOWER_H - 1, mat, 'invStairSouth');
    b.set(cx - 8, cy + e, TOWER_H - 1, mat, 'invStairEast');
    b.set(cx + 7, cy + e, TOWER_H - 1, mat, 'invStairWest');
  }
  for (const [ax, ay] of [[cx - 8, cy - 8], [cx + 7, cy - 8], [cx - 8, cy + 7], [cx + 7, cy + 7]] as const) {
    b.set(ax, ay, TOWER_H - 1, '工业铁块', 'slabTop');
  }
  b.fill(cx - 8, cy - 8, TOWER_H, cx + 8, cy + 8, TOWER_H + 1, '切制深板岩砖');
  for (let e = 0; e < 16; e++) {
    if (!isTowerMerlon(e, 16)) continue;
    for (const [mx, my] of [
      [cx - 8 + e, cy - 8],
      [cx - 8 + e, cy + 7],
      [cx - 8, cy - 8 + e],
      [cx + 7, cy - 8 + e],
    ] as const) {
      b.set(mx, my, TOWER_H + 1, '切制安山岩砖');
      b.set(mx, my, TOWER_H + 2, '切制深板岩砖');
      b.set(mx, my, TOWER_H + 3, pickCopperStage(0.65, mx, my, TOWER_H + 3, seed), 'slabBottom');
    }
  }
  for (const [lx, ly] of [[cx - 8, cy - 8], [cx + 7, cy - 8], [cx - 8, cy + 7], [cx + 7, cy + 7]] as const) {
    b.model('立灯笼', lx, ly, TOWER_H + 4);
  }

  // 上层风车动力舱（12×12，z = 37..47）
  const cabinZ0 = TOWER_H + 1; // 37
  const cabinZ1 = 47;
  b.fill(cx - 6, cy - 6, cabinZ0, cx + 6, cy + 6, cabinZ1, PALETTE_FORTRESS.wall);
  b.fill(cx - 6, cy - 6, cabinZ0, cx + 6, cy + 6, cabinZ0 + 1, '黄铜机壳');
  b.fill(cx - 6, cy - 6, cabinZ1 - 1, cx + 6, cy + 6, cabinZ1, '黄铜机壳');
  for (const [kx, ky] of [[cx - 6, cy - 6], [cx + 5, cy - 6], [cx - 6, cy + 5], [cx + 5, cy + 5]] as const) {
    b.fill(kx, ky, cabinZ0, kx + 1, ky + 1, cabinZ1, PALETTE_FORTRESS.framePillar);
  }
  // 动力舱四面 2×5 无缝工业铁窗（避开风车轴承挂装面中心 2 格）
  for (const offset of [-3, 1]) {
    b.clearBox(cx + offset, cy - 6, cabinZ0 + 2, cx + offset + 2, cy - 5, cabinZ0 + 7);
    b.window({ x: cx + offset, y: cy - 6, z: cabinZ0 + 2, facing: 'south', width: 2, height: 5, style: 'industrial' });
    b.clearBox(cx + offset, cy + 5, cabinZ0 + 2, cx + offset + 2, cy + 6, cabinZ0 + 7);
    b.window({ x: cx + offset, y: cy + 5, z: cabinZ0 + 2, facing: 'north', width: 2, height: 5, style: 'industrial' });
    b.clearBox(cx - 6, cy + offset, cabinZ0 + 2, cx - 5, cy + offset + 2, cabinZ0 + 7);
    b.window({ x: cx - 6, y: cy + offset, z: cabinZ0 + 2, facing: 'west', width: 2, height: 5, style: 'industrial' });
    b.clearBox(cx + 5, cy + offset, cabinZ0 + 2, cx + 6, cy + offset + 2, cabinZ0 + 7);
    b.window({ x: cx + 5, y: cy + offset, z: cabinZ0 + 2, facing: 'east', width: 2, height: 5, style: 'industrial' });
  }

  // 4. 巨型 8 翼慢速雄伟风车帆（直径 21 格 radius=10，轴心 z=43，距塔心 10 格，净空避开 ±8 挑台与 z=30.5 城垛！）
  const fdx = windmillFacing === 'east' ? 1 : windmillFacing === 'west' ? -1 : 0;
  const fdy = windmillFacing === 'north' ? 1 : windmillFacing === 'south' ? -1 : 0;
  const hubZ = 43;
  const hubDist = 10;
  const wmX = cx + fdx * hubDist;
  const wmY = cy + fdy * hubDist;
  const shaftAxis = fdx !== 0 ? 'x' : 'y';
  b.windmill({
    x: wmX,
    y: wmY,
    z: hubZ,
    facing: windmillFacing,
    radius: 10,
    rpm,
    blades: 8,
    sailWidth: 2,
    network: `corner-windmill-${cx}-${cy}`,
  });
  // 从风车轴承连入动力舱的 4 格旋转主轴 + 底部金属桁架悬臂托梁 + 过墙黄铜机壳轴承套
  const wallEntryDist = 6;
  addShaftRun(b, {
    from: [cx + fdx * wallEntryDist, cy + fdy * wallEntryDist, hubZ],
    to: [cx + fdx * (hubDist - 1), cy + fdy * (hubDist - 1), hubZ],
    axis: shaftAxis,
    rpm,
    bracketEvery: 0,
    largeCogIndices: [1],
    network: `corner-windmill-${cx}-${cy}`,
  });
  const bracePart = fdx !== 0 ? '金属桁架X' : '金属桁架Z';
  for (let d = wallEntryDist; d < hubDist; d++) {
    b.model(bracePart, cx + fdx * d, cy + fdy * d, hubZ - 1);
  }
  const bearingRz =
    windmillFacing === 'west'
      ? Math.PI / 2
      : windmillFacing === 'east'
        ? -Math.PI / 2
        : windmillFacing === 'south'
          ? Math.PI
          : 0;
  b.model('风车轴承', cx + fdx * (hubDist - 1), cy + fdy * (hubDist - 1), hubZ, bearingRz ? { rz: bearingRz } : undefined);
  b.set(cx + fdx * wallEntryDist, cy + fdy * wallEntryDist, hubZ, '黄铜机壳');
  // 动力舱墙外外露 2:1 增速大/小齿轮组 + 稳速黄铜飞轮 + 垂直主传动轴直通城墙 z = 14 环城干线！
  const gearX = cx + fdx * (wallEntryDist + 1);
  const gearY = cy + fdy * (wallEntryDist + 1);
  addGearPair(b, {
    x: gearX,
    y: gearY,
    z: hubZ - 2,
    axis: shaftAxis,
    offset: [0, 0, -1],
    driverSize: 'large',
    drivenSize: 'small',
    rpm,
    network: `corner-windmill-${cx}-${cy}`,
  });
  b.wheel({
    kind: 'flywheel',
    x: gearX + (fdy !== 0 ? 2 : 0),
    y: gearY + (fdx !== 0 ? 2 : 0),
    z: hubZ - 2,
    axis: shaftAxis,
    rpm: -rpm * 2,
    network: `corner-windmill-${cx}-${cy}`,
  });
  // 垂直主传动轴：紧贴风车同侧偏旁沿塔身直降到 z = 14，汇入四面城墙环城传动主干！
  const downX = cx + (fdx !== 0 ? fdx * 8 : 3);
  const downY = cy + (fdy !== 0 ? fdy * 8 : 3);
  addShaftRun(b, {
    from: [downX, downY, 14],
    to: [downX, downY, hubZ - 3],
    axis: 'z',
    rpm: -rpm * 2,
    bracketEvery: 6,
    bracketPart: '黄铜机壳',
    largeCogIndices: [3, 15, 25],
    network: `corner-windmill-${cx}-${cy}`,
  });
  b.model('齿轮箱', downX, downY, 14);
  b.model('齿轮箱', downX, downY, hubZ - 3);

  // 5. 第四段：四阶氧化渐变铜瓦陡坡尖顶（z = 47..60 2:1 陡坡 + z = 60..63 黄铜避雷尖塔，精准到 z = 63！）
  const halfR = 7;
  let z = cabinZ1; // 47
  for (let k = 0; halfR - k >= 1; k++, z += 2) {
    const minX = cx - halfR + k;
    const maxX = cx + halfR - k - 1;
    const minY = cy - halfR + k;
    const maxY = cy + halfR - k - 1;
    // 归一化老化度：底层檐口 0.08（鲜铜/斑驳），顶层尖锥 0.96（青绿氧化铜），自然渐变
    const t01 = clamp01(0.08 + (k / (halfR - 1)) * 0.88);
    // 下层整块（内部实心防漏光，外圈四阶氧化铜瓦 + 四角深板岩瓦勾出锐利建筑脊线）
    if (maxX - minX >= 2) b.fill(minX + 1, minY + 1, z, maxX, maxY, z + 2, '深板岩瓦');
    for (let x = minX; x <= maxX; x++) {
      for (const y of [minY, maxY]) {
        const isCorner = x === minX || x === maxX;
        const c = isCorner ? '深板岩瓦' : pickCopperStage(t01, x, y, z, seed, 'shingles');
        b.set(x, y, z, c);
      }
      b.set(x, minY, z + 1, x === minX || x === maxX ? '深板岩瓦' : pickCopperStage(t01 + 0.05, x, minY, z + 1, seed, 'shingles'), 'stairNorth');
      b.set(x, maxY, z + 1, x === minX || x === maxX ? '深板岩瓦' : pickCopperStage(t01 + 0.05, x, maxY, z + 1, seed, 'shingles'), 'stairSouth');
    }
    for (let y = minY + 1; y < maxY; y++) {
      for (const x of [minX, maxX]) {
        b.set(x, y, z, pickCopperStage(t01, x, y, z, seed, 'shingles'));
      }
      b.set(minX, y, z + 1, pickCopperStage(t01 + 0.05, minX, y, z + 1, seed, 'shingles'), 'stairEast');
      b.set(maxX, y, z + 1, pickCopperStage(t01 + 0.05, maxX, y, z + 1, seed, 'shingles'), 'stairWest');
    }
  }
  // z = 61..63：黄铜顶座与金属桁架避雷尖针（顶面精准 z = 63 = TOWN_ELEVATIONS.cornerWindmillTopZ）
  b.fill(cx - 1, cy - 1, 61, cx + 1, cy + 1, 62, '黄铜块');
  b.model('金属桁架柱', cx, cy, 62);
  b.model('蒸汽哨', cx - 1, cy - 1, 62);

  return b.finish();
};

/** B1 工班总装入口：四面 28m 机械城墙 + 北门双闸门楼 + 六座 36m 墙中功能塔 + 四座 63m 氧化铜风车角塔 */
export const buildMechWalls = (): MechScenePart => {
  const parts: MechScenePart[] = [
    // 四面机械城墙（按角塔 ±232/±192、墙中塔 ±80/0 ±7、北门楼 ±20 精确切段，零重叠零 Z-fighting）
    buildMechWallRun({ side: 'north', lo: -232, hi: -87, stairRange: [-140, -112], stairDir: 1 }),
    buildMechWallRun({ side: 'north', lo: -73, hi: -20 }),
    // 北墙东段 x ∈ [20, 73)：涵盖 6-城墙瞭望 禁凸红线与 6-二人登场 墙脚净空区
    buildMechWallRun({ side: 'north', lo: 20, hi: 73, recessedInnerMechOnly: true }),
    buildMechWallRun({ side: 'north', lo: 87, hi: 232 }),

    buildMechWallRun({ side: 'south', lo: -232, hi: -87 }),
    buildMechWallRun({ side: 'south', lo: -73, hi: 73 }),
    buildMechWallRun({ side: 'south', lo: 87, hi: 232, stairRange: [113, 141], stairDir: -1 }),

    buildMechWallRun({ side: 'west', lo: -192, hi: -7, stairRange: [-60, -32], stairDir: 1 }),
    buildMechWallRun({ side: 'west', lo: 7, hi: 192 }),

    buildMechWallRun({ side: 'east', lo: -192, hi: -7 }),
    buildMechWallRun({ side: 'east', lo: 7, hi: 192, stairRange: [33, 61], stairDir: -1 }),

    // 北门机械闸门楼（核心视觉焦点）
    buildMechNorthGatehouse(),

    // 六座 36m 墙中功能塔（哨戒炮塔 / 悬臂吊车塔交替，坐标与旧版 100% 对齐）
    buildMechMidTower({ cx: -80, cy: D2, inward: 'south', variant: 'turret' }),
    buildMechMidTower({ cx: 80, cy: D2, inward: 'south', variant: 'crane' }),
    buildMechMidTower({ cx: -80, cy: -D2, inward: 'north', variant: 'crane' }),
    buildMechMidTower({ cx: 80, cy: -D2, inward: 'north', variant: 'turret' }),
    buildMechMidTower({ cx: -W2, cy: 0, inward: 'east', variant: 'turret' }),
    buildMechMidTower({ cx: W2, cy: 0, inward: 'west', variant: 'crane' }),

    // 四座 63m 氧化铜巨型风车角塔（四角 ±240, ±200；5.5~6.0 RPM 防 60fps 频闪，朝城内/主视角全角度舒展）
    buildMechCornerWindmillTower({ cx: W2, cy: D2, windmillFacing: 'west', rpm: 5.5, seed: 801 }),
    buildMechCornerWindmillTower({ cx: -W2, cy: D2, windmillFacing: 'east', rpm: -5.5, seed: 802 }),
    buildMechCornerWindmillTower({ cx: W2, cy: -D2, windmillFacing: 'north', rpm: 6.0, seed: 803 }),
    buildMechCornerWindmillTower({ cx: -W2, cy: -D2, windmillFacing: 'north', rpm: -6.0, seed: 804 }),
  ];

  return mergeMechParts(parts);
};
