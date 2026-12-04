// 城里：街区沿街摆殖民地蓝图房子、院子和树、公园、广场、街上的路灯喷泉岗亭。
import type { BlockName } from '../方块.ts';
import { VoxelGrid } from '../体素.ts';
import { footprint, HouseGrid, placeBlueprint, blueprintTable, turnsToFace, type BlueprintName } from '../蓝图.ts';
import {
  buildBounds,
  mainStreetX,
  mainStreetY,
  streetsX,
  streetsY,
  plazaHalf,
  blockOf,
  mulberry,
  TOWN_ELEVATIONS,
  TOWN_REDLINES,
  type Box2D,
  type Rng,
} from './共用.ts';
import type { Cardinal, MechBlockName, MechPartName, MechScenePart } from '../机械动力/类型.ts';
import { MechBuilder } from '../机械动力/体素.ts';
import {
  PALETTE_FORTRESS,
  PALETTE_FOUNDRY,
  PALETTE_GUILD,
  type ArchitecturePalette,
  addChainConveyorZip,
  addGearPair,
  addShaftRun,
  buildChimneyStack,
  buildCopperGableRoof,
  buildGirderTrussBridge,
  buildRecessedBuildingShell,
  buildSawtoothRoof,
  buildSteamBoilerUnit,
  pickCopperStage,
} from '../机械动力/色板与原语.ts';
import { clamp01, randInt, pick } from '@engine/core/数学.ts';

// ---------- 房子：殖民地的建筑蓝图（蓝图.ts） ----------
// 用户 10-05 定：房子参考殖民地 mod 建好看些。整栋用殖民地自带蓝图（工具/游戏取材/殖民地蓝图.py 导出），沿街排、正门朝街，镜像一半，同种换朝向用。
// 分区：广场四周公共建筑和商铺；靠城墙一圈兵营、箭塔、仓库等夹民居；其余民居掺作坊商铺。
// 竖井口路口（见文件头）四角的街区只放 15 米以下的房子：6-3-5、6-3-6 镜头从高处斜看路口，高楼会挡。
export const dwellings: BlueprintName[] = ['橡木民居3', '橡木民居5', '橡木别居4', '云杉民居3', '云杉民居5', '云杉别居4', '深橡民居4', '深橡别居5', '运河楼橡木', '运河楼橡木4'];
export const workshops: BlueprintName[] = ['铁匠铺云杉', '铁匠铺深橡', '染坊云杉', '石匠铺深橡', '建筑工坊云杉', '送货站橡木', '面包房橡木', '厨房橡木'];
export const publicBuildings: BlueprintName[] = ['市政厅橡木', '医院云杉', '学校深橡', '酒馆云杉', '面包房橡木', '厨房橡木', '花店橡木', '运河楼橡木', '橡木民居5', '云杉民居5'];
export const defenses: BlueprintName[] = ['兵营要塞', '兵营云杉', '箭塔要塞', '箭塔要塞别式', '箭塔深橡', '仓库橡木', '仓库深橡', '小马厩', '铁匠铺深橡'];
const yardProps: BlueprintName[] = ['水井', '小水井', '木料车', '带篷马车'];
export const crossingBlockMaxHeight = 15;

type BlueprintPool = { main: BlueprintName[]; secondary: BlueprintName[]; mainRatio: number; maxHeight?: number };

// 一个街区 [x0, x1)×[y0, y1)：四边沿街摆房子（南、北两排先摆，东、西两排填中间），房子之间隔 1～3 格的小巷；中间剩下的是院子（草地、树、水井、木料车）
export const cityBlock = (grid: VoxelGrid, houseGrid: HouseGrid, x0: number, y0: number, x1: number, y1: number, rand: Rng, pool: BlueprintPool) => {
  const width = x1 - x0;
  const blockDepth = y1 - y0;
  const occ = new Uint8Array(width * blockDepth);
  const free = (ax: number, ay: number, sizeX: number, sizeY: number) => {
    if (ax < x0 || ay < y0 || ax + sizeX > x1 || ay + sizeY > y1) return false;
    // 和已经摆下的房子之间至少隔一格
    for (let y = Math.max(y0, ay - 1); y < Math.min(y1, ay + sizeY + 1); y++)
      for (let x = Math.max(x0, ax - 1); x < Math.min(x1, ax + sizeX + 1); x++) if (occ[(y - y0) * width + (x - x0)]) return false;
    return true;
  };
  const mark = (ax: number, ay: number, sizeX: number, sizeY: number) => {
    for (let y = ay; y < ay + sizeY; y++) for (let x = ax; x < ax + sizeX; x++) occ[(y - y0) * width + (x - x0)] = 1;
  };
  const candidates = () => {
    const list = rand() < pool.mainRatio ? [...pool.main] : [...pool.secondary];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list.filter((n) => !pool.maxHeight || blueprintTable[n].尺寸[2] <= pool.maxHeight);
  };
  // 一排：side 是这排房子面朝的街（南排面朝南）；沿街从头摆到尾
  const placeRow = (side: '南' | '北' | '西' | '东') => {
    const alongX = side === '南' || side === '北';
    const len = alongX ? width : blockDepth;
    let offset = 0;
    while (offset < len - 6) {
      let placed = false;
      for (const name of candidates()) {
        const mirrored = rand() < 0.5;
        const rot = turnsToFace(name, side, mirrored);
        const [fx, fy] = footprint(name, rot);
        const along = alongX ? fx : fy;
        const depth = alongX ? fy : fx;
        if (along > len - offset || depth > (alongX ? blockDepth : width) - 2) continue;
        const ax = alongX ? x0 + offset : side === '西' ? x0 : x1 - depth;
        const ay = alongX ? (side === '南' ? y0 : y1 - depth) : y0 + offset;
        if (!free(ax, ay, fx, fy)) continue;
        placeBlueprint(houseGrid, name, ax, ay, 0, rot, mirrored);
        mark(ax, ay, fx, fy);
        offset += along + randInt(rand, 1, 3);
        placed = true;
        break;
      }
      if (!placed) offset += 2;
    }
  };
  placeRow('南');
  placeRow('北');
  placeRow('西');
  placeRow('东');
  // 院子：没盖房子的地方铺草（比街面高半格），零星几棵树；大一点的院子里放一口井或一辆车
  let fx0 = x1, fy0 = y1, fx1 = x0, fy1 = y0;
  for (let y = y0 + 1; y < y1 - 1; y++)
    for (let x = x0 + 1; x < x1 - 1; x++) {
      if (occ[(y - y0) * width + (x - x0)]) continue;
      // 离房子一格以内不铺（房子自带的台阶、栅栏会伸出来一点）
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (occ[(y + dy - y0) * width + (x + dx - x0)]) { near = true; break; }
      if (near) continue;
      grid.set(x, y, 0, blockOf('草方块'));
      fx0 = Math.min(fx0, x); fy0 = Math.min(fy0, y); fx1 = Math.max(fx1, x + 1); fy1 = Math.max(fy1, y + 1);
    }
  if (fx1 - fx0 >= 9 && fy1 - fy0 >= 9 && rand() < 0.7) {
    const name = pick(rand, yardProps);
    const [sizeX, sizeY] = footprint(name, 0);
    const ax = Math.floor((fx0 + fx1 - sizeX) / 2);
    const ay = Math.floor((fy0 + fy1 - sizeY) / 2);
    if (free(ax, ay, sizeX, sizeY)) {
      placeBlueprint(houseGrid, name, ax, ay, 0, 0, rand() < 0.5);
      mark(ax, ay, sizeX, sizeY);
      // 小品的地面层（井台、车底下的草）和刚铺的草地在 z = 0 同一格，两个网格各画一块会闪：蓝图摆了东西的格子把草拿掉（同喷泉）
      for (let y = ay; y < ay + sizeY; y++) for (let x = ax; x < ax + sizeX; x++) if (houseGrid.c[houseGrid.idx(x, y, 0)]) grid.set(x, y, 0, 0);
    }
  }
  const trees = Math.min(5, Math.floor(((fx1 - fx0) * (fy1 - fy0)) / 120 + rand()));
  for (let t = 0; t < trees; t++) {
    const x = randInt(rand, fx0 + 2, fx1 - 3);
    const y = randInt(rand, fy0 + 2, fy1 - 3);
    let ok = true;
    for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -3; dx <= 3; dx++) if (x + dx < x0 || x + dx >= x1 || y + dy < y0 || y + dy >= y1 || occ[(y + dy - y0) * width + (x + dx - x0)]) { ok = false; break; }
    if (ok && grid.get(x, y, 0)) oakTree(grid, x, y, 1, rand);
  }
};

// ---------- 树、院子 ----------
const oakTree = (grid: VoxelGrid, x: number, y: number, z0: number, rand: Rng) => {
  const height = randInt(rand, 4, 6);
  const leaf = blockOf('橡树叶');
  for (let dz = height - 3; dz <= height; dz++) {
    const rad = dz >= height - 1 ? 1 : 2;
    for (let dx = -rad; dx <= rad; dx++)
      for (let dy = -rad; dy <= rad; dy++) {
        const corner = Math.abs(dx) === rad && Math.abs(dy) === rad;
        if (corner && (dz === height || rand() < 0.5)) continue;
        grid.put(x + dx, y + dy, z0 + dz, leaf);
      }
  }
  for (let dz = 0; dz < height; dz++) grid.set(x, y, z0 + dz, blockOf('橡木原木'));
};

// 公园：整个街区是草地和树，四周一圈石砖矮墙
export const buildPark = (grid: VoxelGrid, x0: number, y0: number, x1: number, y1: number, rand: Rng) => {
  grid.fill(x0, y0, 0, x1, y1, 1, blockOf('草方块'));
  for (let x = x0; x < x1; x++) for (const y of [y0, y1 - 1]) grid.set(x, y, 1, blockOf('石砖', '下半'));
  for (let y = y0; y < y1; y++) for (const x of [x0, x1 - 1]) grid.set(x, y, 1, blockOf('石砖', '下半'));
  // 中间一条十字小路（砂砾）
  const cx = Math.floor((x0 + x1) / 2);
  const cy = Math.floor((y0 + y1) / 2);
  grid.fill(cx - 1, y0, 0, cx + 1, y1, 1, blockOf('砂砾'));
  grid.fill(x0, cy - 1, 0, x1, cy + 1, 1, blockOf('砂砾'));
  for (let t = 0; t < ((x1 - x0) * (y1 - y0)) / 70; t++) {
    const x = randInt(rand, x0 + 3, x1 - 4);
    const y = randInt(rand, y0 + 3, y1 - 4);
    if (Math.abs(x - cx) < 4 || Math.abs(y - cy) < 4) continue;
    if (grid.get(x, y, 1) || grid.get(x + 1, y, 2) || grid.get(x - 1, y, 2)) continue;
    oakTree(grid, x, y, 1, rand);
  }
};

// ---------- 广场 ----------
export const buildPlaza = (grid: VoxelGrid, rand: Rng) => {
  const half = plazaHalf;
  // 铺地：整块石砖（比街面高半格），一圈磨制安山岩的环带
  grid.fill(-half, -half, 0, half, half, 1, blockOf('石砖'));
  for (let x = -half; x < half; x++)
    for (let y = -half; y < half; y++) {
      const ringDist = Math.max(Math.abs(x + 0.5), Math.abs(y + 0.5));
      if ((ringDist > 13 && ringDist < 15) || (ringDist > 33 && ringDist < 35)) grid.set(x, y, 0, blockOf('磨制安山岩'));
    }
  // 传送石碑（Waystones 模组没装，用石砖柱子代替）：两级台座，2×2 的柱子（广场正中，高出地面 9 格），底和顶是錾制石砖
  grid.fill(-5, -5, 1, 5, 5, 2, blockOf('石砖', '下半'));
  grid.fill(-3, -3, 1, 3, 3, 2, blockOf('磨制安山岩'));
  grid.fill(-1, -1, 2, 1, 1, 10, blockOf('净石砖'));
  grid.fill(-1, -1, 2, 1, 1, 3, blockOf('錾制石砖'));
  grid.fill(-1, -1, 9, 1, 1, 10, blockOf('錾制石砖'));
  grid.fill(-1, -1, 10, 1, 1, 11, blockOf('石砖', '下半'));
  // 四角的树（草坛）
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cx = sx * 25 - (sx < 0 ? 1 : 0);
    const cy = sy * 25 - (sy < 0 ? 1 : 0);
    grid.fill(cx - 2, cy - 2, 0, cx + 3, cy + 3, 1, blockOf('草方块'));
    for (let edge = -3; edge <= 3; edge++) {
      for (const [x, y] of [[cx + edge, cy - 3], [cx + edge, cy + 3], [cx - 3, cy + edge], [cx + 3, cy + edge]]) grid.set(x, y, 1, blockOf('石砖', '下半'));
    }
    oakTree(grid, cx, cy, 1, rand);
  }
  // 集市摊位：广场四个象限里各一排，木柱 + 羊毛顶棚（条纹），柜台是云杉台阶，摊边堆木桶、干草
  const awn: [BlockName, BlockName][] = [['红色羊毛', '白色羊毛'], ['黄色羊毛', '白色羊毛'], ['蓝色羊毛', '白色羊毛'], ['绿色羊毛', '白色羊毛'], ['橙色羊毛', '白色羊毛']];
  const stall = (x: number, y: number, along: 'X' | 'Y') => {
    const [sizeX, sizeY] = along === 'X' ? [5, 3] : [3, 5];
    for (const [px, py] of [[x, y], [x + sizeX - 1, y], [x, y + sizeY - 1], [x + sizeX - 1, y + sizeY - 1]]) grid.fill(px, py, 1, px + 1, py + 1, 4, blockOf('去皮橡木原木'));
    const [c1, c2] = pick(rand, awn);
    for (let i = 0; i < sizeX; i++)
      for (let j = 0; j < sizeY; j++) {
        const stripe = along === 'X' ? i % 2 : j % 2;
        grid.set(x + i, y + j, 4, blockOf(stripe ? c2 : c1));
      }
    if (along === 'X') for (let i = 1; i < sizeX - 1; i++) grid.set(x + i, y, 1, blockOf('云杉木板', '下半'));
    else for (let j = 1; j < sizeY - 1; j++) grid.set(x, y + j, 1, blockOf('云杉木板', '下半'));
    if (rand() < 0.7) grid.set(x + sizeX - 2, y + sizeY - 2, 1, blockOf(rand() < 0.5 ? '木桶' : '干草块'));
  };
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    for (let k = 0; k < 3; k++) {
      const x = sx > 0 ? 17 + k * 6 : -22 - k * 6;
      const y = sy > 0 ? 30 : -33;
      stall(x, y, 'X');
      const x2 = sx > 0 ? 30 : -33;
      const y2 = sy > 0 ? 17 + k * 6 : -22 - k * 6;
      if (k < 2) stall(x2, y2, 'Y');
    }
  }
};

// ---------- 街上：路灯、公园的喷泉、城门里的岗亭（也是殖民地的蓝图） ----------
// 路灯立在两条大街（南北大街 x ±12、东西大街 y ±6）的两边，每 24 格一盏，灯臂顺着街；横街路口前后 4 格、广场里不立（路口、广场要空着，
// 竖井口那个路口也因此不会有灯）。
export const streetProps = (grid: VoxelGrid, houseGrid: HouseGrid) => {
  const nearEastWestStreet = (y: number) => [...streetsY, mainStreetY].some(([lo, hi]) => y > lo - 5 && y < hi + 4);
  const nearNorthSouthStreet = (x: number) => [...streetsX, mainStreetX].some(([lo, hi]) => x > lo - 5 && x < hi + 4);
  const inPlaza = (x: number, y: number) => Math.abs(x) < plazaHalf + 3 && Math.abs(y) < plazaHalf + 3;
  for (let y = -180; y <= 176; y += 24) {
    if (nearEastWestStreet(y) || inPlaza(0, y)) continue;
    for (const x of [mainStreetX[0] + 1, mainStreetX[1] - 2]) placeBlueprint(houseGrid, '路灯', x, y - 1, 0, 1, false, true);
  }
  for (let x = -216; x <= 216; x += 24) {
    if (nearNorthSouthStreet(x) || inPlaza(x, 0)) continue;
    for (const y of [mainStreetY[0] + 1, mainStreetY[1] - 2]) placeBlueprint(houseGrid, '路灯', x - 1, y, 0, 0, false, true);
  }
  // 公园中间的十字小路正中放一座小喷泉
  for (const [x0, y0, x1, y1] of [[-146, -136, -98, -94], [148, 46, 192, 97]]) {
    const cx = Math.floor((x0 + x1) / 2);
    const cy = Math.floor((y0 + y1) / 2);
    grid.fill(cx - 3, cy - 3, 0, cx + 4, cy + 4, 1, 0); // 喷泉底下的草地、砂砾拿掉（两个网格同一格各画一块会闪）
    placeBlueprint(houseGrid, '喷泉', cx - 3, cy - 3, 0, 0, false);
  }
  // 北门里面，大街两边各一座岗亭（门朝街）
  placeBlueprint(houseGrid, '岗亭', mainStreetX[0], 176, 0, turnsToFace('岗亭', '东'), false);
  placeBlueprint(houseGrid, '岗亭', mainStreetX[1] - 4, 176, 0, turnsToFace('岗亭', '西'), false);
};

// ---------- B3 工班专属接入口：全城 480×400 机械动力工坊与工业街区群 ----------
// 彻底替换 MineColonies 村屋，按五大分区色板与四级天际线铺满全城：
//   1. 西工业区蒸汽动力厂区（P3 锯齿天窗厂房 + 30~40m 红砖烟囱 + 铜储罐蒸汽锅炉 + 运转飞轮与传动轴）
//   2. 东运河外侧铜瓦工坊带（四阶氧化渐变铜瓦斜顶，北段标高呼应 z=16~20 跑酷视觉，外挂齿轮/漏斗/压块机/钻机）
//   3. 广场周边黄铜精密工坊与商会区（Palette C 黄铜镶边 + 深橡立柱 + 哥特 ornate 拱窗 + 氧化铜孟莎顶 + z=16 桁架天桥）
//   4. 外环重工城防军械库带（Palette A 安山/深板岩兵营军械库 + 平顶垛口 + 屋顶龙门吊臂与烟囱）
//   5. 中环维多利亚红砖联排工坊住宅（Palette B P5 退台错落联排 + 货栈纸箱打包机 + 穿街传动杆 z=10 + 7 座 P1 风车塔 + 2 处工业公园）
// 严格避让 commandRoomPlot、eastCanalPlot、plazaPlot（含城主府书房保护盒）、竖井 10m 净空与四角 15m 限高红线。

/** B3 完工：关闭旧版 MineColonies 蓝图建筑并启用 buildMechDistricts() */
export const USE_MECH_DISTRICTS = true;

type DistrictZone = 'steamFactory' | 'eastCanal' | 'brassGuild' | 'armory' | 'terrace' | 'park';

type Rect2D = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

/** 扩展色板：红砖工业铁蒸汽厂房（Palette B 重工变体） */
const PALETTE_RED_FACTORY: ArchitecturePalette = {
  plinth: '切制深板岩砖',
  wall: '砖块',
  framePillar: '工业铁块',
  frameBeamX: '工业铁块',
  frameBeamY: '工业铁块',
  trim: '安山机壳',
  accent: '铜机壳',
  windowStyle: 'industrial',
};

/** 扩展色板：黄铜商会石灰岩枢纽（Palette C 行政/精密工坊变体） */
const PALETTE_BRASS_HUB: ArchitecturePalette = {
  plinth: '切制深板岩砖',
  wall: '方解石',
  framePillar: '去皮深橡立柱',
  frameBeamX: '黄铜机壳',
  frameBeamY: '黄铜机壳',
  trim: '黄铜机壳',
  accent: '黄铜块',
  windowStyle: 'ornate',
};

/** 扩展色板：泥砖深橡工坊（Palette B 街区联排调剂变体） */
const PALETTE_MUD_WORKSHOP: ArchitecturePalette = {
  plinth: '深板岩砖混裂',
  wall: '泥砖',
  framePillar: '去皮深橡立柱',
  frameBeamX: '去皮深橡横梁X',
  frameBeamY: '去皮深橡横梁Y',
  trim: '安山机壳',
  accent: '铜机壳',
  windowStyle: 'industrial',
};

const freeAxisIntervals = (lo: number, hi: number, cuts: readonly [number, number][]): [number, number][] => {
  const sorted = [...cuts].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let cursor = lo;
  for (const [c0, c1] of sorted) {
    if (c0 > cursor) out.push([cursor, Math.min(c0, hi)]);
    cursor = Math.max(cursor, c1);
  }
  if (cursor < hi) out.push([cursor, hi]);
  return out.filter(([s, e]) => e - s >= 6);
};

const rectOverlaps = (a: Rect2D, b: Box2D): boolean =>
  a.x1 > b.x0 && a.x0 < b.x1 && a.y1 > b.y0 && a.y0 < b.y1;

const inCrossingCorner = (r: Rect2D): boolean =>
  TOWN_REDLINES.crossingCornerBoxes.some((cb) => rectOverlaps(r, cb));

/** 是否位于主视野近中景带（用于分配精细动态蒸汽活塞与密集外墙机械，控制远区渲染开销） */
const isHeroVisibilityArea = (cx: number, cy: number): boolean =>
  Math.abs(cx) <= 130 && cy >= -95;

/** 室内深板岩退台背板：位于外墙透明无缝窗后 0.5m，彻底消除空壳建筑透过双面窗直穿蓝天的穿帮；
 *  直接推单个整盒（b.cuboid）而非逐格进体素网格，避免被 culls 切碎成数千块单窗小贴片，每栋仅占 1 盒。 */
const fillInteriorBacking = (
  b: MechBuilder,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z0: number,
  z1: number,
): void => {
  if (x1 - x0 <= 2 || y1 - y0 <= 2 || z1 <= z0) return;
  b.cuboid(x0 + 1, y0 + 1, z0, x1 - x0 - 2, y1 - y0 - 2, z1 - z0, '深板岩');
};

/** 封闭式四阶氧化铜瓦双坡人字顶：在 B0 原语基础上补封出檐引起的屋脊收口层，并返回精确顶标高 z1 */
const buildClosedCopperGableRoof = (
  b: MechBuilder,
  opts: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    baseZ: number;
    ridgeAxis: 'x' | 'y';
    overhang?: number;
    gableWall?: MechBlockName;
    ridgeCap?: MechBlockName;
    variant?: 'shingles' | 'tiles';
    agingBias?: number;
    seed?: number;
    clustered?: boolean;
  },
): number => {
  const {
    x0,
    y0,
    x1,
    y1,
    baseZ,
    ridgeAxis,
    overhang = 1,
    gableWall = '切制安山岩砖',
    ridgeCap = '深板岩瓦',
    variant = 'shingles',
    agingBias = 0.08,
    seed = 2026,
    clustered = false,
  } = opts;
  const span = ridgeAxis === 'x' ? y1 - y0 : x1 - x0;
  const fullSpan = span + overhang * 2;
  const fullSteps = Math.max(1, Math.floor((fullSpan + 1) / 2));

  // 近中景直接走 B0 原语 buildCopperGableRoof 保留单格细腻铜瓦肌理，并补封出檐后的屋脊顶层；
  // 远外圈按 2 格聚类采样铜瓦阶段以显著减少长方体碎盒，提升 4K 全城俯冲帧率。
  if (!clustered) {
    const rawPeak = buildCopperGableRoof(b, {
      x0,
      y0,
      x1,
      y1,
      baseZ,
      ridgeAxis,
      overhang,
      gableWall,
      ridgeCap,
      variant,
      agingBias,
      seed,
    });
    const rawSteps = rawPeak - baseZ;
    for (let s = rawSteps; s < fullSteps; s++) {
      const z = baseZ + s;
      const t01 = clamp01(0.92 + agingBias);
      if (ridgeAxis === 'x') {
        const ySouth = y0 - overhang + s;
        const yNorth = y1 - 1 + overhang - s;
        for (let x = x0 - overhang; x < x1 + overhang; x++) {
          const isEdge = x === x0 - overhang || x === x1 + overhang - 1;
          const cSouth = isEdge ? ridgeCap : pickCopperStage(t01, x, ySouth, z, seed, variant);
          const cNorth = isEdge ? ridgeCap : pickCopperStage(t01, x, yNorth, z, seed, variant);
          if (yNorth > ySouth) {
            b.set(x, ySouth, z, cSouth, 'stairNorth');
            b.set(x, yNorth, z, cNorth, 'stairSouth');
          } else if (yNorth === ySouth) {
            b.set(x, ySouth, z, ridgeCap, 'slabBottom');
          }
        }
        if (yNorth - ySouth >= 2) {
          b.fill(x0, ySouth + 1, z, x0 + 1, yNorth, z + 1, gableWall);
          b.fill(x1 - 1, ySouth + 1, z, x1, yNorth, z + 1, gableWall);
        }
      } else {
        const xWest = x0 - overhang + s;
        const xEast = x1 - 1 + overhang - s;
        for (let y = y0 - overhang; y < y1 + overhang; y++) {
          const isEdge = y === y0 - overhang || y === y1 + overhang - 1;
          const cWest = isEdge ? ridgeCap : pickCopperStage(t01, xWest, y, z, seed, variant);
          const cEast = isEdge ? ridgeCap : pickCopperStage(t01, xEast, y, z, seed, variant);
          if (xEast > xWest) {
            b.set(xWest, y, z, cWest, 'stairEast');
            b.set(xEast, y, z, cEast, 'stairWest');
          } else if (xEast === xWest) {
            b.set(xWest, y, z, ridgeCap, 'slabBottom');
          }
        }
        if (xEast - xWest >= 2) {
          b.fill(xWest + 1, y0, z, xEast, y0 + 1, z + 1, gableWall);
          b.fill(xWest + 1, y1 - 1, z, xEast, y1, z + 1, gableWall);
        }
      }
    }
    return baseZ + fullSteps;
  }

  for (let s = 0; s < fullSteps; s++) {
    const z = baseZ + s;
    const t01 = clamp01((fullSteps > 1 ? s / (fullSteps - 1) : 1) * 0.88 + agingBias);
    if (ridgeAxis === 'x') {
      const ySouth = y0 - overhang + s;
      const yNorth = y1 - 1 + overhang - s;
      for (let x = x0 - overhang; x < x1 + overhang; x++) {
        const isEdge = x === x0 - overhang || x === x1 + overhang - 1;
        const qx = Math.floor(x / 4) * 4;
        const cSouth = isEdge ? ridgeCap : pickCopperStage(t01, qx, ySouth, z, seed, variant);
        const cNorth = isEdge ? ridgeCap : pickCopperStage(t01, qx, yNorth, z, seed, variant);
        if (yNorth > ySouth) {
          b.set(x, ySouth, z, cSouth, 'stairNorth');
          b.set(x, yNorth, z, cNorth, 'stairSouth');
        } else if (yNorth === ySouth) {
          b.set(x, ySouth, z, ridgeCap, 'slabBottom');
        }
      }
      if (yNorth - ySouth >= 2) {
        b.fill(x0, ySouth + 1, z, x0 + 1, yNorth, z + 1, gableWall);
        b.fill(x1 - 1, ySouth + 1, z, x1, yNorth, z + 1, gableWall);
      }
    } else {
      const xWest = x0 - overhang + s;
      const xEast = x1 - 1 + overhang - s;
      for (let y = y0 - overhang; y < y1 + overhang; y++) {
        const isEdge = y === y0 - overhang || y === y1 + overhang - 1;
        const qy = Math.floor(y / 4) * 4;
        const cWest = isEdge ? ridgeCap : pickCopperStage(t01, xWest, qy, z, seed, variant);
        const cEast = isEdge ? ridgeCap : pickCopperStage(t01, xEast, qy, z, seed, variant);
        if (xEast > xWest) {
          b.set(xWest, y, z, cWest, 'stairEast');
          b.set(xEast, y, z, cEast, 'stairWest');
        } else if (xEast === xWest) {
          b.set(xWest, y, z, ridgeCap, 'slabBottom');
        }
      }
      if (xEast - xWest >= 2) {
        b.fill(xWest + 1, y0, z, xEast, y0 + 1, z + 1, gableWall);
        b.fill(xWest + 1, y1 - 1, z, xEast, y1, z + 1, gableWall);
      }
    }
  }
  return baseZ + fullSteps;
};

/** 黄铜商会专属：两段折线氧化铜孟莎顶（Mansard），带黄铜挑檐与老虎窗，呼应奥术/Create 枢纽美学 */
const buildMansardCopperRoof = (
  b: MechBuilder,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  baseZ: number,
  height: number,
  agingBias: number,
  seed: number,
): number => {
  const tiers = Math.max(3, Math.min(5, height));
  // 底部一圈出檐铜瓦台阶 + 黄铜角座
  for (let x = x0 - 1; x <= x1; x++) {
    b.set(x, y0 - 1, baseZ, '深板岩瓦', 'invStairNorth');
    b.set(x, y1, baseZ, '深板岩瓦', 'invStairSouth');
  }
  for (let y = y0; y < y1; y++) {
    b.set(x0 - 1, y, baseZ, '深板岩瓦', 'invStairEast');
    b.set(x1, y, baseZ, '深板岩瓦', 'invStairWest');
  }
  // 陡坡中段（2 层近似 65° 折线收分，氧化铜顶砖 + 铜瓦渐变）
  const steepH = tiers - 2;
  for (let dz = 0; dz < steepH; dz++) {
    const z = baseZ + dz;
    const inset = dz >= 2 ? 1 : 0;
    const t01 = clamp01(0.45 + (dz / Math.max(1, tiers - 1)) * 0.5 + agingBias);
    const rx0 = x0 + inset;
    const rx1 = x1 - inset;
    const ry0 = y0 + inset;
    const ry1 = y1 - inset;
    for (let x = rx0; x < rx1; x++) {
      const qx = Math.floor(x / 4) * 4;
      b.set(x, ry0, z, pickCopperStage(t01, qx, ry0, z, seed, 'tiles'));
      b.set(x, ry1 - 1, z, pickCopperStage(t01, qx, ry1 - 1, z, seed, 'tiles'));
    }
    for (let y = ry0 + 1; y < ry1 - 1; y++) {
      const qy = Math.floor(y / 4) * 4;
      b.set(rx0, y, z, pickCopperStage(t01, rx0, qy, z, seed, 'tiles'));
      b.set(rx1 - 1, y, z, pickCopperStage(t01, rx1 - 1, qy, z, seed, 'tiles'));
    }
    b.cuboid(rx0 + 1, ry0 + 1, z, rx1 - rx0 - 2, ry1 - ry0 - 2, 1, '深板岩');
  }
  // 顶冠收口 + 黄铜饰线 + 中央采光顶灯楼
  const capZ = baseZ + steepH;
  const cx0 = x0 + 1;
  const cx1 = x1 - 1;
  const cy0 = y0 + 1;
  const cy1 = y1 - 1;
  if (cx1 - cx0 >= 4 && cy1 - cy0 >= 4) {
    b.fill(cx0, cy0, capZ, cx1, cy1, capZ + 1, '氧化铜顶砖');
    for (let x = cx0; x < cx1; x++) {
      b.set(x, cy0, capZ, '黄铜机壳');
      b.set(x, cy1 - 1, capZ, '黄铜机壳');
    }
    for (let y = cy0 + 1; y < cy1 - 1; y++) {
      b.set(cx0, y, capZ, '黄铜机壳');
      b.set(cx1 - 1, y, capZ, '黄铜机壳');
    }
    // 顶部铜穹/采光小阁楼（高 2 格）
    const lx0 = cx0 + 2;
    const lx1 = cx1 - 2;
    const ly0 = cy0 + 2;
    const ly1 = cy1 - 2;
    if (lx1 - lx0 >= 3 && ly1 - ly0 >= 3) {
      b.fill(lx0, ly0, capZ + 1, lx1, ly1, capZ + 2, '氧化铜瓦', 'slabBottom');
      const midX = Math.floor((lx0 + lx1) / 2);
      const midY = Math.floor((ly0 + ly1) / 2);
      b.set(midX, midY, capZ + 1, '黄铜块');
    }
  }
  return baseZ + tiers;
};

/** 外环城防兵营与军械库平顶：深板岩瓦女墙垛口 + 屋顶悬臂龙门吊与货笼 + 短排烟囱 */
const buildArmoryBattlementRoof = (
  b: MechBuilder,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  baseZ: number,
  withCrane: boolean,
  craneFacing: Cardinal,
): number => {
  // 女墙压顶与厚重双格垛口（每 4 格两垛两缺，与城墙军工节奏一致并显著减省零碎长方体）
  for (let x = x0; x < x1; x++) {
    b.set(x, y0, baseZ, '切制深板岩砖');
    b.set(x, y1 - 1, baseZ, '切制深板岩砖');
    if ((x - x0) % 4 < 2) {
      b.set(x, y0, baseZ + 1, '深板岩瓦', 'slabBottom');
      b.set(x, y1 - 1, baseZ + 1, '深板岩瓦', 'slabBottom');
    }
  }
  for (let y = y0 + 1; y < y1 - 1; y++) {
    b.set(x0, y, baseZ, '切制深板岩砖');
    b.set(x1 - 1, y, baseZ, '切制深板岩砖');
    if ((y - y0) % 4 < 2) {
      b.set(x0, y, baseZ + 1, '深板岩瓦', 'slabBottom');
      b.set(x1 - 1, y, baseZ + 1, '深板岩瓦', 'slabBottom');
    }
  }
  // 屋顶内部工业铁地坪 + 中央低矮采光脊
  b.fill(x0 + 1, y0 + 1, baseZ, x1 - 1, y1 - 1, baseZ + 1, '深板岩瓦', 'slabBottom');
  if (x1 - x0 >= 8 && y1 - y0 >= 8) {
    b.fill(x0 + 3, y0 + 3, baseZ, x1 - 3, y1 - 3, baseZ + 1, '安山机壳');
    b.fill(x0 + 3, y0 + 3, baseZ + 1, x1 - 3, y1 - 3, baseZ + 2, '锈蚀铜瓦', 'slabBottom');
  }
  let topZ = baseZ + 2;
  if (withCrane && x1 - x0 >= 9 && y1 - y0 >= 9) {
    // 屋顶悬臂吊车（严格收在建筑外框 [x0, x1)×[y0, y1) 内，不向外越界）
    const cx = craneFacing === 'east' ? x1 - 4 : craneFacing === 'west' ? x0 + 3 : Math.floor((x0 + x1) / 2);
    const cy = craneFacing === 'north' ? y1 - 4 : craneFacing === 'south' ? y0 + 3 : Math.floor((y0 + y1) / 2);
    for (let dz = 0; dz < 4; dz++) b.model('金属桁架柱', cx, cy, baseZ + dz);
    b.model('齿轮箱', cx, cy, baseZ + 4);
    const dx = craneFacing === 'east' ? 1 : craneFacing === 'west' ? -1 : 0;
    const dy = craneFacing === 'north' ? 1 : craneFacing === 'south' ? -1 : 0;
    const beamPart: MechPartName = dx !== 0 ? '金属桁架X' : '金属桁架Z';
    for (let step = 1; step <= 3; step++) {
      const bx = cx + dx * step;
      const by = cy + dy * step;
      b.model(step === 3 ? '龙门轴端' : beamPart, bx, by, baseZ + 4);
    }
    // 吊臂末端挂铁链与纸箱货笼
    const tipX = cx + dx * 3;
    const tipY = cy + dy * 3;
    b.model('锁链', tipX, tipY, baseZ + 3);
    b.model('捆扎纸箱', tipX, tipY, baseZ + 2);
    topZ = baseZ + 5;
  }
  return topZ;
};

/** 建筑外立面机械细节（铜管、悬臂工业灯笼、黄铜标牌/工厂仪表），坐标始终严格落在外墙外 1 格内 */
const addFacadeIndustrialDetails = (
  b: MechBuilder,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  wallZ1: number,
  facing: Cardinal,
  opts: { maxZ?: number; withPipe?: boolean; withLamps?: boolean; withSign?: boolean; withGauge?: boolean },
): void => {
  const { maxZ = 99, withPipe = true, withLamps = true, withSign = false, withGauge = false } = opts;
  const alongX = facing === 'north' || facing === 'south';
  const lo = alongX ? x0 : y0;
  const hi = alongX ? x1 : y1;
  const outCoord = facing === 'south' ? y0 - 1 : facing === 'north' ? y1 : facing === 'west' ? x0 - 1 : x1;
  const armPart: MechPartName = alongX ? '金属桁架Z' : '金属桁架X';

  if (withPipe && hi - lo >= 7) {
    const pPos = lo + 2;
    const pipeTop = Math.min(wallZ1, maxZ - 1);
    for (let z = 1; z < pipeTop; z++) {
      const px = alongX ? pPos : outCoord;
      const py = alongX ? outCoord : pPos;
      // 铜管Y 仅含上下端面两片无侧壁，立面竖直铜蒸汽管统一采用满高实体 蒸汽哨管 + 铜管节 法兰
      b.model(z === 1 || z === pipeTop - 1 || z % 4 === 1 ? '铜管节' : '蒸汽哨管', px, py, z);
    }
    if (pipeTop < maxZ) {
      b.model('蒸汽哨', alongX ? pPos : outCoord, alongX ? outCoord : pPos, pipeTop);
    }
  }

  if (withLamps && hi - lo >= 8 && wallZ1 >= 6) {
    const lampZ = Math.min(5, wallZ1 - 2);
    if (lampZ + 1 <= maxZ) {
      const positions = hi - lo >= 14 ? [lo + 3, hi - 4] : [Math.floor((lo + hi) / 2)];
      for (const pos of positions) {
        const lx = alongX ? pos : outCoord;
        const ly = alongX ? outCoord : pos;
        b.model(armPart, lx, ly, lampZ);
        b.model('吊灯笼', lx, ly, lampZ - 1);
      }
    }
  }

  if (withSign && hi - lo >= 9) {
    const mid = Math.floor((lo + hi) / 2);
    const sx = alongX ? mid : outCoord;
    const sy = alongX ? outCoord : mid;
    if (4 <= maxZ) b.model('标牌座', sx, sy, 3);
  }

  if (withGauge && hi - lo >= 10) {
    const gx = alongX ? hi - 3 : outCoord;
    const gy = alongX ? outCoord : hi - 3;
    if (4 <= maxZ) b.model('工厂仪表亮', gx, gy, 3);
  }
};

/**
 * 在建筑立面外 1 格加装物理啮合的 Create 运转机械（绝不悬空自转，背后必有安山/黄铜机壳过墙轴承）：
 * - 'gears'：大齿轮+小齿轮 2:1 反向对角啮合 + 过墙传动杆
 * - 'flywheel'：黄铜飞轮 + 同轴小齿轮啮合链
 * - 'workshopBay'：临街开放工坊机械（黄铜漏斗 + 压块机/钻机 + 竖轴驱动 + 纸箱货垛）
 */
const addWallKineticCluster = (
  b: MechBuilder,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  wallZ1: number,
  facing: Cardinal,
  style: 'gears' | 'flywheel' | 'workshopBay' | 'brassArm',
  rpmBase: number,
  maxZ = 99,
  network?: string,
): void => {
  const alongX = facing === 'north' || facing === 'south';
  const lo = alongX ? x0 : y0;
  const hi = alongX ? x1 : y1;
  if (hi - lo < 8 || wallZ1 < 7) return;
  const wallCoord = facing === 'south' ? y0 : facing === 'north' ? y1 - 1 : facing === 'west' ? x0 : x1 - 1;
  const outCoord = facing === 'south' ? y0 - 1 : facing === 'north' ? y1 : facing === 'west' ? x0 - 1 : x1;
  const spinAxis = alongX ? ('y' as const) : ('x' as const);
  const mid = Math.floor((lo + hi) / 2);
  // 将立面飞轮/齿轮稳定置于人眼至中层立面（z = 5..7），既醒目又彻底避让 z = 8..12 檐下贯通传动杆
  const zMid = Math.min(7, Math.min(Math.max(4, wallZ1 - 4), maxZ - 3));
  if (zMid < 3) return;

  const atOut = (u: number, z: number): [number, number, number] =>
    alongX ? [u, outCoord, z] : [outCoord, u, z];
  const atWall = (u: number, z: number): [number, number, number] =>
    alongX ? [u, wallCoord, z] : [wallCoord, u, z];

  // 背后过墙轴承套（确保机械动力溯源入墙）
  const [bx, by, bz] = atWall(mid, zMid);
  b.set(bx, by, bz, style === 'brassArm' || style === 'flywheel' ? '黄铜机壳' : '安山机壳');

  if (style === 'gears') {
    const [gx, gy, gz] = atOut(mid, zMid);
    const offset: [number, number, number] = alongX ? [1, 0, 1] : [0, 1, 1];
    const { drivenRpm, drivenPhase } = addGearPair(b, {
      x: gx,
      y: gy,
      z: gz,
      axis: spinAxis,
      offset,
      driverSize: 'large',
      drivenSize: 'small',
      rpm: rpmBase,
      network,
    });
    // 从动轮再咬合一组同尺寸小齿轮形成三级可见传动链
    if (mid + 2 < hi - 1 && gz + 1 < maxZ - 1) {
      const [sx, sy, sz] = atOut(mid + 2, gz + 1);
      b.spinner({ part: '齿轮', x: sx, y: sy, z: sz, axis: spinAxis, rpm: -drivenRpm, phase: -drivenPhase + Math.PI / 8, network });
      const [wx2, wy2, wz2] = atWall(mid + 2, gz + 1);
      b.set(wx2, wy2, wz2, '安山机壳');
    }
    return;
  }

  if (style === 'flywheel') {
    const [fx, fy, fz] = atOut(mid, zMid);
    b.wheel({ kind: 'flywheel', x: fx, y: fy, z: fz, axis: spinAxis, rpm: rpmBase, network });
    // 飞轮旁挂一对竖直啮合小齿轮与压力表
    if (mid - 2 > lo + 1 && fz + 2 < maxZ) {
      const [gx, gy, gz] = atOut(mid - 2, fz);
      addGearPair(b, {
        x: gx,
        y: gy,
        z: gz,
        axis: spinAxis,
        offset: [0, 0, 1],
        driverSize: 'small',
        drivenSize: 'small',
        rpm: -rpmBase * 1.5,
        network,
      });
      const [wx2, wy2, wz2] = atWall(mid - 2, fz);
      b.set(wx2, wy2, wz2, '齿轮箱');
    }
    if (mid + 2 < hi - 1) {
      const [px, py, pz] = atOut(mid + 2, Math.min(3, fz));
      b.model('压力表座', px, py, pz);
    }
    return;
  }

  if (style === 'workshopBay') {
    // 临街外置加工工位（黄铜漏斗 + 机械压块机/钻机 + 竖向传动轴 + 纸箱货垛）
    const [mx, my] = atOut(mid, 1);
    b.model('置物台', mx, my, 1);
    b.model('压块机头', mx, my, 2);
    b.model('压块机座', mx, my, 3);
    if (4 < maxZ) {
      b.spinner({ part: '传动杆', x: mx, y: my, z: 4, axis: 'z', rpm: rpmBase * 2, network });
      b.model('齿轮箱', mx, my, 5);
    }
    if (mid + 2 < hi - 1) {
      const [hx, hy] = atOut(mid + 2, 1);
      b.model('木桶', hx, hy, 1);
      b.model('黄铜漏斗', hx, hy, 2);
      b.model('钻机座', hx, hy, 3);
      b.spinner({ part: '大齿轮', x: hx, y: hy, z: 4, axis: spinAxis, rpm: rpmBase, network });
      const [wx2, wy2] = atWall(mid + 2, 4);
      b.set(wx2, wy2, 4, '安山机壳');
    }
    if (mid - 2 > lo + 1) {
      const [cx, cy] = atOut(mid - 2, 1);
      b.model('捆扎纸箱', cx, cy, 1);
      b.model('纸箱', cx, cy, 2);
    }
    return;
  }

  // 'brassArm'：黄铜精密工坊橱窗外置动力臂 + 翻牌屏 + 黄铜飞轮
  const [ax, ay] = atOut(mid, 1);
  b.model('黄铜机壳', ax, ay, 1);
  b.model('动力臂座', ax, ay, 2);
  b.model('动力臂下', ax, ay, 3);
  b.model('动力臂上', ax, ay, 4);
  if (mid - 2 > lo + 1) {
    const [dx, dy] = atOut(mid - 2, 1);
    b.model('翻牌屏', dx, dy, 3);
    b.model('翻牌屏', dx, dy, 4);
  }
  if (mid + 2 < hi - 1 && zMid + 1 < maxZ) {
    const [fx, fy, fz] = atOut(mid + 2, Math.max(4, zMid));
    b.wheel({ kind: 'flywheel', x: fx, y: fy, z: fz, axis: spinAxis, rpm: rpmBase, network });
    const [wx2, wy2, wz2] = atWall(mid + 2, Math.max(4, zMid));
    b.set(wx2, wy2, wz2, '黄铜机壳');
  }
};

/** 庭院工业货栈与物流小品（Create 6.0 纸箱、打包机、蛙港、木桶、立灯笼、小转轴） */
const addIndustrialYardProps = (
  b: MechBuilder,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rand: Rng,
  maxZ = 99,
  withShaft = false,
): void => {
  if (x1 - x0 < 5 || y1 - y0 < 5) return;
  const cx = Math.floor((x0 + x1) / 2);
  const cy = Math.floor((y0 + y1) / 2);
  // 纸箱打包货堆
  b.model('捆扎纸箱', cx - 1, cy - 1, 1);
  b.model('纸箱', cx, cy - 1, 1);
  b.model('打包机', cx + 1, cy - 1, 1);
  if (rand() < 0.7) b.model('蛙港', cx + 1, cy - 1, 2);
  if (rand() < 0.65) b.model('捆扎纸箱', cx - 1, cy - 1, 2);
  b.model('木桶', cx - 1, cy + 1, 1);
  b.model('木桶', cx, cy + 1, 1);
  // 庭院工业灯柱
  if (maxZ >= 6) {
    b.model('安山机壳', cx + 1, cy + 1, 1);
    b.model('金属桁架柱', cx + 1, cy + 1, 2);
    b.model('金属桁架柱', cx + 1, cy + 1, 3);
    b.model('立灯笼', cx + 1, cy + 1, 4);
  }
  if (withShaft && maxZ >= 5 && x1 - x0 >= 9) {
    addShaftRun(b, {
      from: [x0 + 1, cy, 2],
      to: [x1 - 2, cy, 2],
      axis: 'x',
      rpm: 20,
      bracketEvery: 4,
      cogIndices: [2, x1 - x0 - 5],
    });
  }
};

/** 铺设街区 0.5m 抬升工业人行道勒脚与石砖庭院（z=0 整格，顶面 z=1.0 绝不与 z=0.5 街面石半砖闪烁） */
const paveDistrictBase = (
  b: MechBuilder,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  yardBlock: MechBlockName = '切制安山岩砖',
  curbBlock: MechBlockName = '切制深板岩砖',
): void => {
  b.fill(x0, y0, 0, x1, y1, 1, yardBlock);
  b.fill(x0, y0, 0, x1, y0 + 1, 1, curbBlock);
  b.fill(x0, y1 - 1, 0, x1, y1, 1, curbBlock);
  b.fill(x0, y0 + 1, 0, x0 + 1, y1 - 1, 1, curbBlock);
  b.fill(x1 - 1, y0 + 1, 0, x1, y1 - 1, 1, curbBlock);
};

/** 单栋标准铜瓦斜顶工坊 / 维多利亚红砖联排（P2 / P5），严格遵守 maxZ 上限 */
const buildCopperWorkshop = (
  b: MechBuilder,
  opts: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    wallZ1: number;
    maxZ?: number;
    palette: ArchitecturePalette;
    ridgeAxis: 'x' | 'y';
    overhang?: number;
    agingBias: number;
    variant?: 'shingles' | 'tiles';
    seed: number;
    clusteredRoof?: boolean;
    mainFacing: Cardinal;
    kineticStyle?: 'gears' | 'flywheel' | 'workshopBay' | 'brassArm' | 'none';
    rpm?: number;
    withShortChimney?: boolean;
    network?: string;
  },
): number => {
  const {
    x0,
    y0,
    x1,
    y1,
    maxZ = 99,
    palette,
    ridgeAxis,
    overhang = 1,
    agingBias,
    variant = 'shingles',
    seed,
    clusteredRoof = false,
    mainFacing,
    kineticStyle = 'gears',
    rpm = 16,
    withShortChimney = false,
    network,
  } = opts;
  const span = ridgeAxis === 'x' ? y1 - y0 : x1 - x0;
  const fullRoofSteps = Math.max(1, Math.floor((span + overhang * 2 + 1) / 2));
  const wallZ1 = Math.max(7, Math.min(opts.wallZ1, maxZ - fullRoofSteps));
  const plinthH = wallZ1 >= 12 ? 3 : 2;
  const floorH = wallZ1 >= 13 ? 5 : 4;

  buildRecessedBuildingShell(b, {
    x0,
    y0,
    x1,
    y1,
    z0: 0,
    z1: wallZ1,
    palette,
    plinthH,
    baySpan: 4,
    floorH,
  });
  fillInteriorBacking(b, x0, y0, x1, y1, plinthH, wallZ1 - 1);

  const peakZ = buildClosedCopperGableRoof(b, {
    x0,
    y0,
    x1,
    y1,
    baseZ: wallZ1,
    ridgeAxis,
    overhang,
    gableWall: palette.wall,
    ridgeCap: '深板岩瓦',
    variant,
    agingBias,
    seed,
    clustered: clusteredRoof,
  });

  // 立面工业细节与机械动力
  addFacadeIndustrialDetails(b, x0, y0, x1, y1, wallZ1, mainFacing, {
    maxZ,
    withPipe: true,
    withLamps: true,
    withSign: seed % 3 === 0,
    withGauge: seed % 2 === 0,
  });
  if (kineticStyle !== 'none') {
    addWallKineticCluster(b, x0, y0, x1, y1, wallZ1, mainFacing, kineticStyle, rpm, maxZ, network);
  }

  // 非限高区加一根错落砖烟囱拉动天际线节奏
  if (withShortChimney && peakZ + 5 <= maxZ && x1 - x0 >= 8 && y1 - y0 >= 8) {
    const chH = Math.min(peakZ + 6, maxZ);
    buildChimneyStack(b, x1 - 3, y1 - 3, 0, chH, palette.wall === '砖块' ? '砖块' : '切制深板岩砖');
  }

  return peakZ;
};

/** P3 西工业区锯齿天窗蒸汽厂房（Sawtooth Skylight + 高耸红砖烟囱 + 墙外铜蒸汽锅炉与飞轮） */
const buildSteamFactory = (
  b: MechBuilder,
  opts: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    wallZ1: number;
    palette: ArchitecturePalette;
    repeatAxis: 'x' | 'y';
    seed: number;
    mainFacing: Cardinal;
    chimneyHeight: number;
    chimneyCorner: 'nw' | 'ne' | 'sw' | 'se';
    withAnimatedBoiler: boolean;
    boilerSide?: Cardinal;
    rpm: number;
  },
): void => {
  const {
    x0,
    y0,
    x1,
    y1,
    wallZ1,
    palette,
    repeatAxis,
    seed,
    mainFacing,
    chimneyHeight,
    chimneyCorner,
    withAnimatedBoiler,
    boilerSide,
    rpm,
  } = opts;

  buildRecessedBuildingShell(b, {
    x0,
    y0,
    x1,
    y1,
    z0: 0,
    z1: wallZ1,
    palette,
    plinthH: 3,
    baySpan: 5,
    floorH: 5,
  });
  fillInteriorBacking(b, x0, y0, x1, y1, 3, wallZ1 - 1);

  // 锯齿天窗屋顶（对齐 6 格倍数的跨度保证每跨天窗整齐连贯）
  const sawX1 = repeatAxis === 'x' ? x0 + Math.floor((x1 - x0) / 6) * 6 : x1;
  const sawY1 = repeatAxis === 'y' ? y0 + Math.floor((y1 - y0) / 6) * 6 : y1;
  buildSawtoothRoof(b, {
    x0,
    y0,
    x1: Math.max(x0 + 6, sawX1),
    y1: Math.max(y0 + 6, sawY1),
    baseZ: wallZ1,
    baySpan: 6,
    repeatAxis,
    windowStyle: 'industrial',
    gableWall: palette.wall,
    seed,
  });
  // 若有余边，用深板岩瓦平檐收口
  if (repeatAxis === 'y' && sawY1 < y1) b.fill(x0, sawY1, wallZ1, x1, y1, wallZ1 + 1, '深板岩瓦', 'slabBottom');
  if (repeatAxis === 'x' && sawX1 < x1) b.fill(sawX1, y0, wallZ1, x1, y1, wallZ1 + 1, '深板岩瓦', 'slabBottom');

  // 高耸红砖烟囱（严格落在厂房占地内角，绝不越出街区）
  const chX = chimneyCorner === 'nw' || chimneyCorner === 'sw' ? x0 + 1 : x1 - 3;
  const chY = chimneyCorner === 'sw' || chimneyCorner === 'se' ? y0 + 1 : y1 - 3;
  buildChimneyStack(b, chX, chY, 0, chimneyHeight, '砖块');

  // 立面细节 + 飞轮/齿轮动力展示
  addFacadeIndustrialDetails(b, x0, y0, x1, y1, wallZ1, mainFacing, {
    withPipe: true,
    withLamps: true,
    withGauge: true,
  });
  addWallKineticCluster(b, x0, y0, x1, y1, wallZ1, mainFacing, 'flywheel', rpm, 99, `steam-${seed}`);

  // 墙外成排铜流体储罐蒸汽锅炉（主视野区配真实往复活塞与飞轮，远区用静态铜储罐省 draw call）
  if (boilerSide) {
    const bx = boilerSide === 'east' ? x1 + 1 : boilerSide === 'west' ? x0 - 3 : Math.floor((x0 + x1) / 2) - 1;
    const by = boilerSide === 'north' ? y1 + 1 : boilerSide === 'south' ? y0 - 3 : Math.floor((y0 + y1) / 2) - 1;
    if (withAnimatedBoiler) {
      buildSteamBoilerUnit(b, {
        x: bx,
        y: by,
        z: 1,
        size: 2,
        height: 5,
        engineFacing: boilerSide,
        rpm: 40,
        network: `boiler-${seed}`,
      });
    } else {
      b.fill(bx, by, 1, bx + 2, by + 2, 2, '工业铁块');
      b.fill(bx, by, 2, bx + 2, by + 2, 3, '流体储罐底');
      b.fill(bx, by, 3, bx + 2, by + 2, 5, '流体储罐窗');
      b.fill(bx, by, 5, bx + 2, by + 2, 6, '流体储罐顶');
      b.model('蒸汽哨', bx, by, 6);
      b.model('蒸汽哨管', bx, by, 7);
    }
  }
};

/** P8 广场周边黄铜精密工坊与商会楼（Palette C + 哥特 ornate 拱窗 + 氧化铜孟莎顶 + 黄铜动力臂/飞轮） */
const buildBrassGuildHall = (
  b: MechBuilder,
  opts: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    wallZ1: number;
    palette: ArchitecturePalette;
    seed: number;
    mainFacing: Cardinal;
    rpm: number;
    useMansard: boolean;
  },
): void => {
  const { x0, y0, x1, y1, wallZ1, palette, seed, mainFacing, rpm, useMansard } = opts;
  buildRecessedBuildingShell(b, {
    x0,
    y0,
    x1,
    y1,
    z0: 0,
    z1: wallZ1,
    palette,
    plinthH: 3,
    baySpan: 4,
    floorH: 4,
  });
  fillInteriorBacking(b, x0, y0, x1, y1, 3, wallZ1 - 1);

  if (useMansard) {
    buildMansardCopperRoof(b, x0, y0, x1, y1, wallZ1, 5, 0.22, seed);
  } else {
    buildClosedCopperGableRoof(b, {
      x0,
      y0,
      x1,
      y1,
      baseZ: wallZ1,
      ridgeAxis: x1 - x0 >= y1 - y0 ? 'x' : 'y',
      overhang: 1,
      gableWall: palette.wall,
      ridgeCap: '黄铜机壳',
      variant: 'tiles',
      agingBias: 0.25,
      seed,
    });
  }

  addFacadeIndustrialDetails(b, x0, y0, x1, y1, wallZ1, mainFacing, {
    withPipe: true,
    withLamps: true,
    withSign: true,
    withGauge: true,
  });
  addWallKineticCluster(b, x0, y0, x1, y1, wallZ1, mainFacing, seed % 2 === 0 ? 'brassArm' : 'flywheel', rpm, 99, `guild-${seed}`);
};

/** P4 外环城防兵营与军械库（Palette A 铁血重工 + 垛口平顶 + 屋顶龙门吊臂 + 外墙压块机与齿轮） */
const buildFortressArmory = (
  b: MechBuilder,
  opts: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    wallZ1: number;
    seed: number;
    mainFacing: Cardinal;
    withCrane: boolean;
    withChimney: boolean;
    withKinetics: boolean;
    rpm: number;
  },
): void => {
  const { x0, y0, x1, y1, wallZ1, seed, mainFacing, withCrane, withChimney, withKinetics, rpm } = opts;
  buildRecessedBuildingShell(b, {
    x0,
    y0,
    x1,
    y1,
    z0: 0,
    z1: wallZ1,
    palette: PALETTE_FORTRESS,
    plinthH: 3,
    baySpan: 4,
    floorH: 4,
  });
  fillInteriorBacking(b, x0, y0, x1, y1, 3, wallZ1 - 1);
  buildArmoryBattlementRoof(b, x0, y0, x1, y1, wallZ1, withCrane, mainFacing);

  if (withChimney && x1 - x0 >= 10 && y1 - y0 >= 10) {
    buildChimneyStack(b, x0 + 1, y0 + 1, 0, wallZ1 + 9, '切制深板岩砖');
  }
  addFacadeIndustrialDetails(b, x0, y0, x1, y1, wallZ1, mainFacing, {
    withPipe: true,
    withLamps: true,
    withGauge: seed % 2 === 0,
  });
  if (withKinetics) {
    addWallKineticCluster(b, x0, y0, x1, y1, wallZ1, mainFacing, seed % 2 === 0 ? 'gears' : 'workshopBay', rpm, 99, `armory-${seed}`);
  }
};

/** P1 全城天际线地标：巨型 Create 风车磨坊塔（34~38m 氧化铜尖顶塔 + 7~8m 白帆风车轮 + 塔侧减速齿轮箱） */
const buildWindmillMillTower = (
  b: MechBuilder,
  cx: number,
  cy: number,
  wallTopZ: number,
  facing: Cardinal,
  radius: number,
  rpm: number,
  seed: number,
): void => {
  const half = 5;
  const x0 = cx - half;
  const x1 = cx + half;
  const y0 = cy - half;
  const y1 = cy + half;

  // 厚重深板岩基座（0..5）
  b.fill(x0 - 1, y0 - 1, 0, x1 + 1, y1 + 1, 5, '切制深板岩砖');
  b.fill(x0, y0, 5, x1, y1, wallTopZ, '切制安山岩砖');
  // 四角深橡/工业铁立柱与腰线
  for (const [px, py] of [[x0, y0], [x1 - 1, y0], [x0, y1 - 1], [x1 - 1, y1 - 1]] as const) {
    b.fill(px, py, 5, px + 1, py + 1, wallTopZ, '去皮深橡立柱');
  }
  for (const bz of [10, 16, 22]) {
    if (bz >= wallTopZ) continue;
    b.fill(x0, y0, bz, x1, y1, bz + 1, '安山机壳');
  }
  // 塔身四面开哥特拱窗
  for (const wz of [12, 18]) {
    if (wz + 3 >= wallTopZ) continue;
    b.clearBox(cx - 1, y0, wz, cx + 1, y0 + 1, wz + 3);
    b.window({ x: cx - 1, y: y0, z: wz, facing: 'south', width: 2, height: 3, style: 'ornate' });
    b.clearBox(cx - 1, y1 - 1, wz, cx + 1, y1, wz + 3);
    b.window({ x: cx - 1, y: y1 - 1, z: wz, facing: 'north', width: 2, height: 3, style: 'ornate' });
    b.clearBox(x0, cy - 1, wz, x0 + 1, cy + 1, wz + 3);
    b.window({ x: x0, y: cy - 1, z: wz, facing: 'west', width: 2, height: 3, style: 'ornate' });
    b.clearBox(x1 - 1, cy - 1, wz, x1, cy + 1, wz + 3);
    b.window({ x: x1 - 1, y: cy - 1, z: wz, facing: 'east', width: 2, height: 3, style: 'ornate' });
  }
  fillInteriorBacking(b, x0, y0, x1, y1, 5, wallTopZ - 1);

  // 四阶氧化铜四坡尖塔顶（收至黄铜避雷针）
  let z = wallTopZ;
  for (let r = half + 1; r >= 1; r--, z += 2) {
    const t01 = clamp01(0.2 + ((half + 1 - r) / (half + 1)) * 0.78);
    const rx0 = cx - r;
    const rx1 = cx + r;
    const ry0 = cy - r;
    const ry1 = cy + r;
    b.fill(rx0, ry0, z, rx1, ry1, z + 1, pickCopperStage(t01, cx, cy, z, seed, 'shingles'));
    for (let x = rx0; x < rx1; x++) {
      b.set(x, ry0, z + 1, pickCopperStage(t01, x, ry0, z + 1, seed, 'shingles'), 'stairNorth');
      b.set(x, ry1 - 1, z + 1, pickCopperStage(t01, x, ry1 - 1, z + 1, seed, 'shingles'), 'stairSouth');
    }
    for (let y = ry0 + 1; y < ry1 - 1; y++) {
      b.set(rx0, y, z + 1, pickCopperStage(t01, rx0, y, z + 1, seed, 'shingles'), 'stairEast');
      b.set(rx1 - 1, y, z + 1, pickCopperStage(t01, rx1 - 1, y, z + 1, seed, 'shingles'), 'stairWest');
    }
  }
  b.fill(cx - 1, cy - 1, z, cx + 1, cy + 1, z + 2, '黄铜机壳');
  b.model('金属桁架柱', cx, cy, z + 2);
  b.model('金属桁架柱', cx, cy, z + 3);

  // 风车帆轮（置于塔面外 1 格，下沿高于周边屋顶，零穿模）
  const wmZ = wallTopZ - 3;
  const wmX = facing === 'east' ? x1 + 1 : facing === 'west' ? x0 - 2 : cx;
  const wmY = facing === 'north' ? y1 + 1 : facing === 'south' ? y0 - 2 : cy;
  const hubX = facing === 'east' ? x1 : facing === 'west' ? x0 - 1 : cx;
  const hubY = facing === 'north' ? y1 : facing === 'south' ? y0 - 1 : cy;
  b.model('风车轴承', hubX, hubY, wmZ);
  b.windmill({
    x: wmX,
    y: wmY,
    z: wmZ,
    facing,
    radius,
    rpm,
    blades: 4,
    sailWidth: 2,
    network: `windmill-${seed}`,
  });

  // 塔侧垂落减速齿轮传动轴（将风车动力导入地面工坊）
  const shaftX = facing === 'east' || facing === 'west' ? cx : x1;
  const shaftY = facing === 'east' || facing === 'west' ? y0 - 1 : cy;
  addShaftRun(b, {
    from: [shaftX, shaftY, 3],
    to: [shaftX, shaftY, wmZ],
    axis: 'z',
    rpm: rpm * 2,
    bracketEvery: 5,
    largeCogIndices: [2, 8],
    cogIndices: [5, 11],
    network: `windmill-${seed}`,
  });
};

/** 工业绿化小公园：保留 2 处调节城市节奏，升级为铁艺护栏 + 氧化铜钟楼水景凉亭 + 树木 + 工业灯笼 */
const buildIndustrialPark = (b: MechBuilder, x0: number, y0: number, x1: number, y1: number, rand: Rng): void => {
  b.fill(x0, y0, 0, x1, y1, 1, '草方块');
  // 四周切制深板岩砖矮墙与铁栏杆
  for (let x = x0; x < x1; x++) {
    for (const y of [y0, y1 - 1]) {
      b.set(x, y, 0, '切制深板岩砖');
      if (Math.abs(x - (x0 + x1) / 2) > 3) b.model('铁栏杆', x, y, 1);
    }
  }
  for (let y = y0 + 1; y < y1 - 1; y++) {
    for (const x of [x0, x1 - 1]) {
      b.set(x, y, 0, '切制深板岩砖');
      if (Math.abs(y - (y0 + y1) / 2) > 3) b.model('铁栏杆', x, y, 1);
    }
  }
  // 十字切制安山岩砖步道
  const cx = Math.floor((x0 + x1) / 2);
  const cy = Math.floor((y0 + y1) / 2);
  b.fill(cx - 2, y0, 0, cx + 2, y1, 1, '切制安山岩砖');
  b.fill(x0, cy - 2, 0, x1, cy + 2, 1, '切制安山岩砖');

  // 中央机械喷泉水景 + 氧化铜四角小亭
  b.fill(cx - 4, cy - 4, 0, cx + 4, cy + 4, 1, '切制深板岩砖');
  b.fill(cx - 3, cy - 3, 1, cx + 3, cy + 3, 2, '切制安山岩砖');
  b.clearBox(cx - 2, cy - 2, 1, cx + 2, cy + 2, 2);
  b.water({ x0: cx - 2, x1: cx + 2, y0: cy - 2, y1: cy + 2, z: 1.75 });
  b.fill(cx - 1, cy - 1, 1, cx + 1, cy + 1, 4, '黄铜机壳');
  b.spinner({ part: '大齿轮', x: cx, y: cy, z: 4, axis: 'z', rpm: 10, network: `park-${x0}-${y0}` });
  for (const [px, py] of [[cx - 3, cy - 3], [cx + 2, cy - 3], [cx - 3, cy + 2], [cx + 2, cy + 2]] as const) {
    for (let z = 2; z <= 5; z++) b.model('金属桁架柱', px, py, z);
    b.model('吊灯笼', px, py, 5);
  }
  b.fill(cx - 3, cy - 3, 6, cx + 3, cy + 3, 7, '氧化铜瓦', 'slabBottom');

  // 四象限树木与蒸汽公园路灯
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const qx0 = sx < 0 ? x0 + 4 : cx + 5;
    const qx1 = sx < 0 ? cx - 5 : x1 - 4;
    const qy0 = sy < 0 ? y0 + 4 : cy + 5;
    const qy1 = sy < 0 ? cy - 5 : y1 - 4;
    const count = Math.min(3, Math.max(1, Math.floor(((qx1 - qx0) * (qy1 - qy0)) / 95)));
    for (let t = 0; t < count; t++) {
      const tx = randInt(rand, qx0 + 1, Math.max(qx0 + 1, qx1 - 2));
      const ty = randInt(rand, qy0 + 1, Math.max(qy0 + 1, qy1 - 2));
      const h = randInt(rand, 4, 6);
      for (let dz = h - 2; dz <= h; dz++) {
        const rad = dz === h ? 1 : 2;
        for (let dx = -rad; dx <= rad; dx++) {
          for (let dy = -rad; dy <= rad; dy++) {
            if (Math.abs(dx) === rad && Math.abs(dy) === rad && (dz === h || rand() < 0.45)) continue;
            b.put(tx + dx, ty + dy, 1 + dz, '橡树叶');
          }
        }
      }
      b.fill(tx, ty, 1, tx + 1, ty + 1, 1 + h, '橡木原木');
    }
    const lx = sx < 0 ? cx - 4 : cx + 3;
    const ly = sy < 0 ? cy - 4 : cy + 3;
    b.model('金属桁架柱', lx, ly, 1);
    b.model('金属桁架柱', lx, ly, 2);
    b.model('金属桁架柱', lx, ly, 3);
    b.model('立灯笼', lx, ly, 4);
  }
};

/** 竖井路口四角限高街区（严守 z <= 15，紧贴 6-追进竖井 与 6-举锤砸穿 核心镜头，极高工业立面密度） */
const buildCrossingCornerBlock = (
  b: MechBuilder,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  isEastSide: boolean,
  rand: Rng,
  seedBase: number,
): void => {
  paveDistrictBase(b, x0, y0, x1, y1, '切制安山岩砖', '切制深板岩砖');
  const maxZ = TOWN_ELEVATIONS.crossingCapZ; // 15
  const palettes: readonly ArchitecturePalette[] = [PALETTE_GUILD, PALETTE_FOUNDRY, PALETTE_MUD_WORKSHOP];

  if (isEastSide) {
    // 东侧紧邻 eastCanalPlot（已被裁剪为 [26, 40]，宽 14）：整排 3 栋精雕氧化铜瓦低矮工坊面西朝向运河与跑酷走廊
    const bx0 = x0 + 2; // 28（含 overhang=1 后西檐到 27，立面外挂机械在 27，绝不侵入 [12, 26)）
    const bx1 = x1 - 2; // 38（宽 10，overhang=1 后满坡 6 级，wallZ1=9 时屋脊顶精确落在 z=15）
    const hasHeroBoilerPocket = y0 === 103 && y1 === 150;
    const rows: readonly { sy0: number; sy1: number; ridge: 'x' | 'y'; kStyle: 'gears' | 'workshopBay' | 'flywheel'; aging: number; variant: 'shingles' | 'tiles' }[] =
      hasHeroBoilerPocket
        ? [
            { sy0: 105, sy1: 118, ridge: 'y', kStyle: 'gears', aging: 0.06, variant: 'shingles' },
            { sy0: 120, sy1: 130, ridge: 'x', kStyle: 'workshopBay', aging: 0.02, variant: 'tiles' },
            { sy0: 138, sy1: 149, ridge: 'y', kStyle: 'flywheel', aging: 0.28, variant: 'shingles' },
          ]
        : [
            { sy0: y0 + 2, sy1: y0 + 16, ridge: 'y', kStyle: 'gears', aging: 0.06, variant: 'shingles' },
            { sy0: y0 + 19, sy1: y0 + 29, ridge: 'x', kStyle: 'workshopBay', aging: 0.16, variant: 'tiles' },
            { sy0: y0 + 33, sy1: y1 - 2, ridge: 'y', kStyle: 'flywheel', aging: 0.3, variant: 'shingles' },
          ];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      if (row.sy1 - row.sy0 < 8) continue;
      const pal = palettes[(seedBase + i) % palettes.length]!;
      buildCopperWorkshop(b, {
        x0: bx0,
        y0: row.sy0,
        x1: bx1,
        y1: row.sy1,
        wallZ1: 9,
        maxZ,
        palette: pal,
        ridgeAxis: row.ridge,
        overhang: 1,
        agingBias: row.aging,
        variant: row.variant,
        seed: seedBase + i * 37,
        mainFacing: 'west',
        kineticStyle: row.kStyle,
        rpm: i % 2 === 0 ? 16 : -14,
        network: `east-cross-${seedBase}-${i}`,
      });
    }
    if (hasHeroBoilerPocket) {
      // 6-追进竖井 核心背景口袋：2×2 铜储罐蒸汽锅炉 + 往复活塞 + 黄铜飞轮 + 蒸汽哨（x∈[28,34], z<=8 严格守住运河与 15m 限高）
      b.fill(34, 132, 1, 36, 136, 8, '砖块');
      b.fill(34, 132, 8, 36, 136, 9, '深板岩瓦', 'slabBottom');
      buildSteamBoilerUnit(b, {
        x: 31,
        y: 133,
        z: 1,
        size: 2,
        height: 4,
        engineFacing: 'west',
        rpm: 40,
        network: 'east-cross-hero-boiler',
      });
    }
    // 沿运河东沿贴墙拉一条连贯檐下传动轴（x=27 贴紧 x=28 外墙，z=8 处于飞轮上方、檐口下方，零穿模）
    addShaftRun(b, {
      from: [x0 + 1, y0 + 4, 8],
      to: [x0 + 1, y1 - 5, 8],
      axis: 'y',
      rpm: 20,
      bracketEvery: 8,
      cogIndices: [4, 14, 24, 34],
      network: `east-cross-main-${seedBase}`,
    });
    return;
  }

  // 西侧路口限高街区（[-40, -12]，宽 28）：东列紧贴南北大街（6-追进竖井 第 30 帧正对背景！）+ 西列退台工坊
  const eastCol: [number, number] = [x1 - 12, x1 - 2]; // [-24, -14]，宽 10，东立面机械在 x=-14/-13
  const westCol: [number, number] = [x0 + 2, x0 + 12]; // [-38, -28]，宽 10
  const rowCount = 3;
  const usableY = y1 - y0 - 4;
  const segLen = Math.floor((usableY - (rowCount - 1) * 2) / rowCount);
  for (let colIdx = 0; colIdx < 2; colIdx++) {
    const [bx0, bx1] = colIdx === 0 ? eastCol : westCol;
    const mainFacing: Cardinal = colIdx === 0 ? 'east' : 'west';
    for (let i = 0; i < rowCount; i++) {
      const sy0 = y0 + 2 + i * (segLen + 2);
      const sy1 = Math.min(y1 - 2, sy0 + segLen);
      if (sy1 - sy0 < 8) continue;
      const pal = palettes[(seedBase + colIdx * 2 + i) % palettes.length]!;
      const kStyle = colIdx === 0 ? (i === 0 ? 'flywheel' : i === 1 ? 'gears' : 'workshopBay') : i === 1 ? 'gears' : 'none';
      buildCopperWorkshop(b, {
        x0: bx0,
        y0: sy0,
        x1: bx1,
        y1: sy1,
        wallZ1: 9,
        maxZ,
        palette: pal,
        ridgeAxis: i === 1 && colIdx === 0 ? 'x' : 'y',
        overhang: 1,
        agingBias: 0.04 + ((i + colIdx) % 3) * 0.15,
        variant: (i + colIdx) % 2 === 0 ? 'shingles' : 'tiles',
        seed: seedBase + colIdx * 101 + i * 29,
        mainFacing,
        kineticStyle: kStyle,
        rpm: (i + colIdx) % 2 === 0 ? 16 : -18,
        network: `west-cross-${seedBase}-${colIdx}-${i}`,
      });
    }
  }
  // 东列建筑外墙贴墙 z=8 贯通小传动轴（x = x1 - 2 = -14 紧贴 x=-15 外墙，位于飞轮上方不穿模且严格 z<=15）
  addShaftRun(b, {
    from: [x1 - 2, y0 + 5, 8],
    to: [x1 - 2, y1 - 6, 8],
    axis: 'y',
    rpm: 24,
    bracketEvery: 7,
    largeCogIndices: [6, 20, 34],
    network: `west-cross-ave-${seedBase}`,
  });
  // 中间窄巷货栈
  addIndustrialYardProps(b, x0 + 13, y0 + 14, x1 - 13, y1 - 14, rand, maxZ, false);
};

/** 单个分区街区总装调度器 */
const buildDistrictBlock = (
  b: MechBuilder,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  zone: DistrictZone,
  rand: Rng,
  seed: number,
): void => {
  const w = x1 - x0;
  const d = y1 - y0;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const hero = isHeroVisibilityArea(cx, cy);
  // 近镜核心带（北大街、竖井四角、东运河带与近广场区）保留逐格细腻铜瓦，其余中远区按 4 格斑块渐变控盒数
  const clustered = !(Math.abs(cx) <= 95 && cy >= 35);

  if (zone === 'park') {
    buildIndustrialPark(b, x0, y0, x1, y1, rand);
    return;
  }

  // 竖井路口四角限高街区走独立精雕模板，绝对锁死 z <= 15
  if (inCrossingCorner({ x0, y0, x1, y1 })) {
    buildCrossingCornerBlock(b, x0, y0, x1, y1, x0 >= 12, rand, seed);
    return;
  }

  // 特殊预留裁切块：北门西侧紧邻 B6 指挥室地块（commandRoomPlot: x∈[-25,-12], y∈[183,196]）
  if (x0 === -40 && x1 === -12 && y0 === 156 && y1 === 189) {
    // 南半区 [-40, -12] × [156, 181]：P3 红砖锯齿蒸汽厂房 + 高耸烟囱 + 锅炉（距指挥室南沿留足安全空隙）
    paveDistrictBase(b, x0, y0, x1, 181, '切制安山岩砖', '切制深板岩砖');
    buildSteamFactory(b, {
      x0: x0 + 2,
      y0: y0 + 2,
      x1: x1 - 2,
      y1: 174,
      wallZ1: 14,
      palette: PALETTE_RED_FACTORY,
      repeatAxis: 'y',
      seed,
      mainFacing: 'east',
      chimneyHeight: 34,
      chimneyCorner: 'nw',
      withAnimatedBoiler: true,
      boilerSide: 'north',
      rpm: 16,
    });
    // 西北小块 [-40, -27] × [181, 189]：低矮铜顶机械补给库（严格 x <= -27，绝不碰 [-26,-12]×[182,197]）
    paveDistrictBase(b, x0, 181, -27, y1, '切制安山岩砖', '切制深板岩砖');
    buildCopperWorkshop(b, {
      x0: x0 + 2,
      y0: 182,
      x1: -28,
      y1: y1 - 1,
      wallZ1: 9,
      maxZ: 15,
      palette: PALETTE_FOUNDRY,
      ridgeAxis: 'x',
      overhang: 0,
      agingBias: 0.25,
      seed: seed + 19,
      mainFacing: 'west',
      kineticStyle: 'none',
    });
    return;
  }

  // 东运河北段紧邻 eastCanalPlot（已被裁剪为 [26, 40] × [156, 189]，宽 14，跑酷起跳背景！）
  if (zone === 'eastCanal' && w <= 16) {
    paveDistrictBase(b, x0, y0, x1, y1, '切制安山岩砖', '切制深板岩砖');
    const bx0 = x0 + 2; // 28（overhang=1 后西檐到 27，外挂机械在 27，绝不侵入 [12, 26)）
    const bx1 = x1 - 2; // 38
    const midY = Math.floor((y0 + y1) / 2);
    buildCopperWorkshop(b, {
      x0: bx0,
      y0: y0 + 2,
      x1: bx1,
      y1: midY - 1,
      wallZ1: 14, // 屋脊顶 z = 20，完美呼应跑酷 z = 16~20
      palette: PALETTE_GUILD,
      ridgeAxis: 'y',
      overhang: 1,
      agingBias: 0.08,
      variant: 'shingles',
      seed: seed + 1,
      mainFacing: 'west',
      kineticStyle: 'flywheel',
      rpm: 14,
      network: `parkour-east-s`,
    });
    buildCopperWorkshop(b, {
      x0: bx0,
      y0: midY + 1,
      x1: bx1,
      y1: y1 - 2,
      wallZ1: 13, // 屋脊顶 z = 19，阶梯节奏呼应城墙跃落
      palette: PALETTE_FOUNDRY,
      ridgeAxis: 'y',
      overhang: 1,
      agingBias: 0.26,
      variant: 'tiles',
      seed: seed + 2,
      mainFacing: 'west',
      kineticStyle: 'gears',
      rpm: -16,
      network: `parkour-east-n`,
    });
    addShaftRun(b, {
      from: [x0 + 1, y0 + 4, 12],
      to: [x0 + 1, y1 - 5, 12],
      axis: 'y',
      rpm: 20,
      bracketEvery: 7,
      largeCogIndices: [5, 19],
      network: 'parkour-east-spine',
    });
    return;
  }

  paveDistrictBase(
    b,
    x0,
    y0,
    x1,
    y1,
    zone === 'armory' ? '深板岩砖混裂' : zone === 'brassGuild' ? '磨制安山岩' : '切制安山岩砖',
    '切制深板岩砖',
  );

  // ---------- 1. 西工业区蒸汽动力厂区（P3 锯齿天窗厂房 + 红砖高烟囱 + 铜蒸汽锅炉） ----------
  if (zone === 'steamFactory') {
    const splitX = x0 + Math.floor(w * 0.56);
    const hasWindmill = x0 === -92 && y0 === 103;
    // 主大型锯齿天窗蒸汽厂房（西半块）
    buildSteamFactory(b, {
      x0: x0 + 2,
      y0: y0 + 2,
      x1: splitX - 2,
      y1: y1 - 8,
      wallZ1: hero ? 15 : 14,
      palette: seed % 2 === 0 ? PALETTE_RED_FACTORY : PALETTE_FOUNDRY,
      repeatAxis: 'y',
      seed,
      mainFacing: 'east',
      chimneyHeight: hero ? 36 + (seed % 5) : 32 + (seed % 5),
      chimneyCorner: 'nw',
      withAnimatedBoiler: hero,
      boilerSide: 'north',
      rpm: 16,
    });
    if (hasWindmill) {
      // NW 工业区地标 P1 风车塔（高耸在竖井西侧远景之上）
      buildWindmillMillTower(b, Math.floor((splitX + x1) / 2), Math.floor((y0 + y1) / 2) + 4, 26, 'east', 8, 5.5, seed + 77);
      // 塔南附设一栋蒸汽副厂房
      buildCopperWorkshop(b, {
        x0: splitX + 2,
        y0: y0 + 2,
        x1: x1 - 2,
        y1: y0 + 16,
        wallZ1: 11,
        palette: PALETTE_RED_FACTORY,
        ridgeAxis: 'x',
        overhang: 1,
        agingBias: 0.12,
        seed: seed + 11,
        mainFacing: 'east',
        kineticStyle: 'workshopBay',
        rpm: -18,
      });
    } else {
      // 东半块：双联副厂房 / 锅炉车间，面朝南北大街方向（中间留足锅炉与飞轮旋转庭院）
      const midY = Math.floor((y0 + y1) / 2);
      buildSteamFactory(b, {
        x0: splitX + 2,
        y0: y0 + 2,
        x1: x1 - 2,
        y1: midY - 4,
        wallZ1: 13,
        palette: PALETTE_RED_FACTORY,
        repeatAxis: 'x',
        seed: seed + 31,
        mainFacing: 'east',
        chimneyHeight: 30 + (seed % 6),
        chimneyCorner: 'se',
        withAnimatedBoiler: hero && x1 === -46,
        boilerSide: 'north',
        rpm: -14,
      });
      buildCopperWorkshop(b, {
        x0: splitX + 2,
        y0: midY + 4,
        x1: x1 - 2,
        y1: y1 - 2,
        wallZ1: 12,
        palette: PALETTE_GUILD,
        ridgeAxis: 'y',
        overhang: 1,
        agingBias: 0.18,
        seed: seed + 43,
        clusteredRoof: clustered,
        mainFacing: 'east',
        kineticStyle: hero ? 'gears' : 'none',
        rpm: 16,
        withShortChimney: true,
      });
    }
    return;
  }

  // ---------- 2. 东运河外侧铜瓦工坊带（col 6: [46, 92]，高密度四阶氧化铜瓦 + 机械外景 + P1 风车） ----------
  if (zone === 'eastCanal') {
    const midX = Math.floor((x0 + x1) / 2);
    const midY = Math.floor((y0 + y1) / 2);
    const hasWindmill = x0 === 46 && y0 === 103;
    // 西列紧邻运河后街，面向西侧主镜头铺满高密度氧化铜瓦坡顶（屋脊 z = 17..20）
    buildCopperWorkshop(b, {
      x0: x0 + 2,
      y0: y0 + 2,
      x1: midX - 2,
      y1: midY - 1,
      wallZ1: 12,
      palette: PALETTE_GUILD,
      ridgeAxis: 'y',
      overhang: 1,
      agingBias: 0.04,
      variant: 'shingles',
      seed: seed + 5,
      mainFacing: 'west',
      kineticStyle: 'flywheel',
      rpm: 14,
      withShortChimney: true,
    });
    buildCopperWorkshop(b, {
      x0: x0 + 2,
      y0: midY + 2,
      x1: midX - 2,
      y1: y1 - 2,
      wallZ1: 13,
      palette: PALETTE_FOUNDRY,
      ridgeAxis: 'y',
      overhang: 1,
      agingBias: 0.24,
      variant: 'tiles',
      seed: seed + 9,
      mainFacing: 'west',
      kineticStyle: 'workshopBay',
      rpm: -16,
    });
    if (hasWindmill) {
      buildWindmillMillTower(b, Math.floor((midX + x1) / 2), midY, 26, 'west', 8, -5.5, seed + 88);
    } else {
      buildSteamFactory(b, {
        x0: midX + 2,
        y0: y0 + 2,
        x1: x1 - 2,
        y1: midY - 1,
        wallZ1: 13,
        palette: PALETTE_FOUNDRY,
        repeatAxis: 'y',
        seed: seed + 17,
        mainFacing: 'south',
        chimneyHeight: 28,
        chimneyCorner: 'ne',
        withAnimatedBoiler: false,
        boilerSide: 'north',
        rpm: 14,
      });
      buildCopperWorkshop(b, {
        x0: midX + 2,
        y0: midY + 4,
        x1: x1 - 2,
        y1: y1 - 2,
        wallZ1: 12,
        palette: PALETTE_GUILD,
        ridgeAxis: 'x',
        overhang: 1,
        agingBias: 0.34,
        seed: seed + 23,
        mainFacing: 'north',
        kineticStyle: 'gears',
        rpm: 18,
      });
    }
    return;
  }

  // ---------- 3. 广场周边黄铜精密工坊与商会区（P8 Palette C 黄铜枢纽 + 哥特拱窗 + 孟莎铜顶） ----------
  if (zone === 'brassGuild') {
    const facePlaza: Cardinal = x1 <= -40 ? 'east' : x0 >= 40 ? 'west' : 'north';
    if (w >= 38) {
      const midX = Math.floor((x0 + x1) / 2);
      const midY = Math.floor((y0 + y1) / 2);
      // 面向广场侧两栋标志性 P8 黄铜商会楼（孟莎顶 + 哥特拱窗）
      const frontX0 = facePlaza === 'east' ? midX + 1 : x0 + 2;
      const frontX1 = facePlaza === 'east' ? x1 - 2 : midX - 1;
      const backX0 = facePlaza === 'east' ? x0 + 2 : midX + 2;
      const backX1 = facePlaza === 'east' ? midX - 2 : x1 - 2;
      buildBrassGuildHall(b, {
        x0: frontX0,
        y0: y0 + 2,
        x1: frontX1,
        y1: midY - 1,
        wallZ1: 15,
        palette: PALETTE_BRASS_HUB,
        seed: seed + 1,
        mainFacing: facePlaza,
        rpm: 14,
        useMansard: true,
      });
      buildBrassGuildHall(b, {
        x0: frontX0,
        y0: midY + 2,
        x1: frontX1,
        y1: y1 - 2,
        wallZ1: 14,
        palette: PALETTE_GUILD,
        seed: seed + 2,
        mainFacing: facePlaza,
        rpm: -16,
        useMansard: d >= 38,
      });
      // 后排精密工坊（配齿轮与货运庭院）
      buildBrassGuildHall(b, {
        x0: backX0,
        y0: y0 + 2,
        x1: backX1,
        y1: midY,
        wallZ1: 13,
        palette: PALETTE_GUILD,
        seed: seed + 3,
        mainFacing: facePlaza === 'east' ? 'west' : 'east',
        rpm: 16,
        useMansard: false,
      });
      buildCopperWorkshop(b, {
        x0: backX0,
        y0: midY + 2,
        x1: backX1,
        y1: y1 - 2,
        wallZ1: 12,
        palette: PALETTE_BRASS_HUB,
        ridgeAxis: 'x',
        overhang: 1,
        agingBias: 0.32,
        variant: 'tiles',
        seed: seed + 4,
        mainFacing: 'north',
        kineticStyle: 'gears',
        rpm: -14,
      });
    } else {
      // 广场南侧紧邻南北大街的窄块（w = 28）：两栋面向广场与大街的黄铜精密商会馆
      const midY = Math.floor((y0 + y1) / 2);
      buildBrassGuildHall(b, {
        x0: x0 + 2,
        y0: midY + 2,
        x1: x1 - 2,
        y1: y1 - 2,
        wallZ1: 15,
        palette: PALETTE_BRASS_HUB,
        seed: seed + 5,
        mainFacing: 'north',
        rpm: 12,
        useMansard: true,
      });
      buildBrassGuildHall(b, {
        x0: x0 + 2,
        y0: y0 + 2,
        x1: x1 - 2,
        y1: midY - 1,
        wallZ1: 14,
        palette: PALETTE_GUILD,
        seed: seed + 6,
        mainFacing: x1 <= -12 ? 'east' : 'west',
        rpm: -16,
        useMansard: false,
      });
    }
    return;
  }

  // ---------- 4. 外环重工城防军械库带（P4 Palette A 铁血重工兵营/弹药工坊/龙门吊平顶） ----------
  if (zone === 'armory') {
    const faceInward: Cardinal =
      x0 === -buildBounds.x ? 'east' : x1 === buildBounds.x ? 'west' : y0 === -buildBounds.y ? 'north' : 'south';
    if (w <= 34) {
      // 东西城墙外环窄长街区（w = 29..31）
      const midY = Math.floor((y0 + y1) / 2);
      buildFortressArmory(b, {
        x0: x0 + 2,
        y0: y0 + 2,
        x1: x1 - 2,
        y1: midY - 1,
        wallZ1: 16,
        seed: seed + 1,
        mainFacing: faceInward,
        withCrane: true,
        withChimney: seed % 2 === 0,
        withKinetics: hero || seed % 2 === 0,
        rpm: 14,
      });
      buildFortressArmory(b, {
        x0: x0 + 2,
        y0: midY + 2,
        x1: x1 - 2,
        y1: y1 - 2,
        wallZ1: 15,
        seed: seed + 2,
        mainFacing: faceInward,
        withCrane: seed % 2 === 1,
        withChimney: seed % 2 === 1,
        withKinetics: hero,
        rpm: -16,
      });
    } else {
      // 南北城墙外环宽街区（w = 42..48）：东西两翼重工兵营军械库 + 中央军械货场
      const midX = Math.floor((x0 + x1) / 2);
      buildFortressArmory(b, {
        x0: x0 + 2,
        y0: y0 + 2,
        x1: midX - 2,
        y1: y1 - 2,
        wallZ1: 16,
        seed: seed + 3,
        mainFacing: faceInward,
        withCrane: true,
        withChimney: true,
        withKinetics: hero || seed % 2 === 0,
        rpm: 16,
      });
      if (seed % 3 === 0) {
        // 每隔三块外环插入一栋军工锯齿铸造厂丰富外环轮廓
        buildSteamFactory(b, {
          x0: midX + 2,
          y0: y0 + 3,
          x1: x1 - 2,
          y1: y1 - 3,
          wallZ1: 14,
          palette: PALETTE_FORTRESS,
          repeatAxis: 'y',
          seed: seed + 4,
          mainFacing: faceInward,
          chimneyHeight: 30,
          chimneyCorner: 'ne',
          withAnimatedBoiler: false,
          rpm: -14,
        });
      } else {
        buildFortressArmory(b, {
          x0: midX + 2,
          y0: y0 + 2,
          x1: x1 - 2,
          y1: y1 - 2,
          wallZ1: 15,
          seed: seed + 5,
          mainFacing: faceInward,
          withCrane: seed % 2 === 0,
          withChimney: false,
          withKinetics: hero,
          rpm: -14,
        });
      }
    }
    return;
  }

  // ---------- 5. 中环维多利亚红砖联排工坊住宅（Palette B P5 退台错落联排 + 货栈 + 5 座地标 P1 风车塔） ----------
  const windmillKey = `${x0},${y0}`;
  const windmillSpecs: Record<string, { facing: Cardinal; radius: number; rpm: number }> = {
    '-146,6': { facing: 'north', radius: 8, rpm: 5 },
    '98,-40': { facing: 'west', radius: 8, rpm: -5 },
    '98,-136': { facing: 'north', radius: 7, rpm: 6 },
    '-194,-88': { facing: 'east', radius: 7, rpm: -6 },
    '148,103': { facing: 'south', radius: 7, rpm: 5.5 },
  };
  const wmSpec = windmillSpecs[windmillKey];

  const palettes: readonly ArchitecturePalette[] = [PALETTE_GUILD, PALETTE_FOUNDRY, PALETTE_MUD_WORKSHOP, PALETTE_RED_FACTORY];
  const midX = Math.floor((x0 + x1) / 2);
  const midY = Math.floor((y0 + y1) / 2);

  if (wmSpec) {
    // 街区中央偏一侧矗立 P1 巨型风车磨坊塔，其余象限围合红砖铜瓦联排工坊
    buildWindmillMillTower(b, midX, midY, 25, wmSpec.facing, wmSpec.radius, wmSpec.rpm, seed + 50);
    // 南北两侧低矮附屋（确保风车下沿 z >= 15 绝不扫到屋顶）
    const subH = 9;
    buildCopperWorkshop(b, {
      x0: x0 + 2,
      y0: y0 + 2,
      x1: x0 + 13,
      y1: y0 + 14,
      wallZ1: subH,
      maxZ: 15,
      palette: PALETTE_GUILD,
      ridgeAxis: 'x',
      overhang: 1,
      agingBias: 0.14,
      seed: seed + 61,
      clusteredRoof: clustered,
      mainFacing: 'south',
      kineticStyle: 'gears',
      rpm: 16,
    });
    buildCopperWorkshop(b, {
      x0: x1 - 13,
      y0: y1 - 14,
      x1: x1 - 2,
      y1: y1 - 2,
      wallZ1: subH,
      maxZ: 15,
      palette: PALETTE_FOUNDRY,
      ridgeAxis: 'y',
      overhang: 1,
      agingBias: 0.28,
      seed: seed + 62,
      clusteredRoof: clustered,
      mainFacing: 'north',
      kineticStyle: hero ? 'workshopBay' : 'none',
      rpm: -16,
    });
    return;
  }

  // 标准维多利亚错落四合联排街区（4 栋高低错落红砖/安山岩铜瓦工坊围合中心货运庭院）
  if (w >= 36 && d >= 32) {
    const gap = 4;
    const quads: readonly [number, number, number, number, Cardinal, 'x' | 'y'][] = [
      [x0 + 2, y0 + 2, midX - 2, midY - 2, 'south', 'x'],
      [midX + 2, y0 + 2, x1 - 2, midY - 2, 'east', 'y'],
      [x0 + 2, midY + 2, midX - 2, y1 - 2, 'west', 'y'],
      [midX + 2, midY + 2, x1 - 2, y1 - 2, 'north', 'x'],
    ];
    for (let i = 0; i < quads.length; i++) {
      const [qx0, qy0, qx1, qy1, facing, ridge] = quads[i]!;
      if (qx1 - qx0 < 8 || qy1 - qy0 < 8) continue;
      // 控制屋脊跨度不超过 12 格，保持维多利亚联排紧凑陡坡轮廓（总高 15..20m 错落有致）
      const bx0 = qx0;
      const bx1 = ridge === 'y' ? Math.min(qx1, qx0 + 12) : qx1;
      const by0 = qy0;
      const by1 = ridge === 'x' ? Math.min(qy1, qy0 + 12) : qy1;
      const pal = palettes[(seed + i) % palettes.length]!;
      const wallZ1 = 10 + ((seed + i * 3) % 4); // 10..13m 错落墙高
      const aging = 0.03 + (((seed + i * 7) % 5) * 0.1);
      const showKinetic = hero || i === 0;
      const kStyle = !showKinetic ? 'none' : i === 0 ? 'gears' : i === 1 ? 'workshopBay' : i === 2 ? 'flywheel' : 'none';
      buildCopperWorkshop(b, {
        x0: bx0,
        y0: by0,
        x1: bx1,
        y1: by1,
        wallZ1,
        palette: pal,
        ridgeAxis: ridge,
        overhang: 1,
        agingBias: aging,
        variant: (seed + i) % 3 === 0 ? 'tiles' : 'shingles',
        seed: seed + i * 19,
        clusteredRoof: clustered,
        mainFacing: facing,
        kineticStyle: kStyle,
        rpm: i % 2 === 0 ? 16 : -14,
        withShortChimney: i === 0 && (seed + i) % 2 === 0,
      });
    }
    addIndustrialYardProps(b, midX - gap, midY - gap, midX + gap, midY + gap, rand, 99, hero);
  } else {
    // 较窄中环块（如 col 4/5 南段 w = 28）：东西两栋临街高联排工坊
    const mid = Math.floor((y0 + y1) / 2);
    buildCopperWorkshop(b, {
      x0: x0 + 2,
      y0: y0 + 2,
      x1: x1 - 2,
      y1: mid - 2,
      wallZ1: 12,
      palette: palettes[seed % palettes.length]!,
      ridgeAxis: 'x',
      overhang: 1,
      agingBias: 0.1,
      seed: seed + 1,
      clusteredRoof: clustered,
      mainFacing: x1 <= -12 ? 'east' : 'west',
      kineticStyle: 'gears',
      rpm: 16,
      withShortChimney: true,
    });
    buildCopperWorkshop(b, {
      x0: x0 + 2,
      y0: mid + 2,
      x1: x1 - 2,
      y1: y1 - 2,
      wallZ1: 11,
      palette: palettes[(seed + 1) % palettes.length]!,
      ridgeAxis: 'x',
      overhang: 1,
      agingBias: 0.28,
      seed: seed + 2,
      clusteredRoof: clustered,
      mainFacing: x1 <= -12 ? 'east' : 'west',
      kineticStyle: 'workshopBay',
      rpm: -16,
    });
  }
};

/**
 * 全城机械连网基建：
 * 1. 广场周边 P8 商会区与西工业区 z=16 高空金属桁架传动天桥 + 平行铜管；
 * 2. 支街上空 z=10 穿街传动杆与外挂齿轮；
 * 3. 8 条跨工业街区 Create 6.0 高空 chain_conveyor 货运滑索；
 * 4. 维多利亚工业蒸汽路灯（严格避让所有主干车道、竖井 10m 净空与 B2/B6 预留地块）。
 */
const addCityWideConnectorsAndStreetProps = (b: MechBuilder): void => {
  // 1. z = 16 高空金属桁架传动天桥 + 并行高空铜管道（全避开北主街、eastCanalPlot、plazaPlot、竖井四角限高）
  const skyBridges: readonly { x0: number; y0: number; x1: number; y1: number; axis: 'x' | 'y'; rpm: number }[] = [
    // 广场西侧黄铜商会区内部跨横街天桥（y = -46..-40 与 y = 40..46）
    { x0: -76, y0: -47, x1: -72, y1: -39, axis: 'y', rpm: 20 },
    { x0: -60, y0: 39, x1: -56, y1: 47, axis: 'y', rpm: -20 },
    // 广场东侧黄铜商会区跨横街天桥
    { x0: 72, y0: -47, x1: 76, y1: -39, axis: 'y', rpm: 20 },
    { x0: 56, y0: 39, x1: 60, y1: 47, axis: 'y', rpm: -20 },
    // 西工业区蒸汽厂房之间跨纵街（x = -98..-92）与跨横街（y = 97..103、y = 150..156）天桥
    { x0: -99, y0: 120, x1: -91, y1: 124, axis: 'x', rpm: 24 },
    { x0: -99, y0: 70, x1: -91, y1: 74, axis: 'x', rpm: -24 },
    { x0: -72, y0: 149, x1: -68, y1: 157, axis: 'y', rpm: 22 },
    // 东运河外侧北段（y = 166..170，严格在限高区以北 y >= 156！）跨支街 x = 40..46 天桥，呼应跑酷视野
    { x0: 39, y0: 166, x1: 47, y1: 170, axis: 'x', rpm: 24 },
    // 东区跨纵街（x = 92..98）天桥
    { x0: 91, y0: 122, x1: 99, y1: 126, axis: 'x', rpm: -22 },
    // 南城黄铜商会跨南大街（y = -70..-66，高空 z=16 不挡地面）
    { x0: -13, y0: -70, x1: 13, y1: -66, axis: 'x', rpm: 20 },
  ];
  for (const br of skyBridges) {
    buildGirderTrussBridge(b, {
      x0: br.x0,
      y0: br.y0,
      x1: br.x1,
      y1: br.y1,
      deckZ: TOWN_ELEVATIONS.skyBridgeZ,
      axis: br.axis,
      withShaft: true,
      rpm: br.rpm,
      network: 'sky-bridge',
    });
    // 桥侧并行高空实心铜蒸汽管道（采用旋转 蒸汽哨管 + 铜管节 法兰）
    const pipeZ = TOWN_ELEVATIONS.skyBridgeZ + 1;
    if (br.axis === 'x') {
      for (let x = br.x0; x < br.x1; x++) {
        if (x === br.x0 || x === br.x1 - 1) b.model('铜管节', x, br.y0 - 1, pipeZ);
        else b.model('蒸汽哨管', x, br.y0 - 1, pipeZ, { ry: Math.PI / 2 });
      }
    } else {
      for (let y = br.y0; y < br.y1; y++) {
        if (y === br.y0 || y === br.y1 - 1) b.model('铜管节', br.x0 - 1, y, pipeZ);
        else b.model('蒸汽哨管', br.x0 - 1, y, pipeZ, { rx: Math.PI / 2 });
      }
    }
  }

  // 2. z = 10 穿街传动杆（沿各次要支街把相邻联排街区连成整体传动网）
  const lowShafts: readonly { from: [number, number, number]; to: [number, number, number]; axis: 'x' | 'y'; rpm: number }[] = [
    // 跨越 x = -46..-40（西商业/蒸汽区接竖井西街区，z=10 严格 <= 15！）
    { from: [-47, 68, 10], to: [-39, 68, 10], axis: 'x', rpm: 24 },
    { from: [-47, 126, 10], to: [-39, 126, 10], axis: 'x', rpm: -24 },
    { from: [-47, -64, 10], to: [-39, -64, 10], axis: 'x', rpm: 20 },
    // 跨越 x = 40..46（东运河工坊带接东中环，z=10 严格 <= 15！）
    { from: [39, 72, 10], to: [47, 72, 10], axis: 'x', rpm: 24 },
    { from: [39, 126, 10], to: [47, 126, 10], axis: 'x', rpm: -24 },
    { from: [39, -64, 10], to: [47, -64, 10], axis: 'x', rpm: 20 },
    // 跨越西/东次级支街
    { from: [-153, 22, 10], to: [-145, 22, 10], axis: 'x', rpm: 18 },
    { from: [-153, 124, 10], to: [-145, 124, 10], axis: 'x', rpm: -22 },
    { from: [91, 22, 10], to: [99, 22, 10], axis: 'x', rpm: 18 },
    { from: [91, -66, 10], to: [99, -66, 10], axis: 'x', rpm: -20 },
    { from: [141, 124, 10], to: [149, 124, 10], axis: 'x', rpm: 22 },
    // 跨越东西横街（y = 40..46、-94..-88、150..156）
    { from: [-122, 39, 10], to: [-122, 47, 10], axis: 'y', rpm: 20 },
    { from: [70, 149, 10], to: [70, 157, 10], axis: 'y', rpm: -22 },
    { from: [-70, -95, 10], to: [-70, -87, 10], axis: 'y', rpm: 18 },
    { from: [70, -95, 10], to: [70, -87, 10], axis: 'y', rpm: -18 },
  ];
  for (const s of lowShafts) {
    addShaftRun(b, {
      from: s.from,
      to: s.to,
      axis: s.axis,
      rpm: s.rpm,
      bracketEvery: 4,
      cogIndices: [2, 6],
      network: 'cross-street-shaft',
    });
  }

  // 3. Create 6.0 高空 chain_conveyor 工业货运滑索（8 条，全避开 B2 运河、广场、B6 指挥室与竖井四角限高）
  const freightZips: readonly { from: [number, number, number]; to: [number, number, number]; rpm: number }[] = [
    // 西工业区蒸汽厂房之间高空输料索道
    { from: [-106, 134, 20], to: [-78, 134, 19], rpm: 24 },
    { from: [-72, 166, 20], to: [-72, 138, 19], rpm: 26 },
    { from: [-108, 76, 19], to: [-78, 76, 20], rpm: -24 },
    // 东工坊带高空输料索道（在 x >= 52，不碰 eastCanalPlot 与限高四角）
    { from: [60, 174, 20], to: [60, 138, 19], rpm: 26 },
    { from: [76, 80, 19], to: [112, 80, 20], rpm: 22 },
    // 广场东西黄铜商会高空物流滑索（在 |x| >= 56，绝不入 plazaPlot）
    { from: [-68, 24, 20], to: [-68, -24, 20], rpm: 22 },
    { from: [68, 24, 20], to: [68, -24, 20], rpm: -22 },
    // 南区跨南大街高空货运滑索（y = -114）
    { from: [-30, -114, 19], to: [30, -114, 19], rpm: 24 },
  ];
  for (const zl of freightZips) {
    addChainConveyorZip(b, {
      from: zl.from,
      to: zl.to,
      rpm: zl.rpm,
      packageCount: 3,
      sag: 0.4,
      network: 'district-freight-zip',
    });
  }

  // 4. 维多利亚工业蒸汽路灯（安山机壳基座 + 金属桁架柱 + 悬臂 + 吊灯笼），严守主干道与竖井 10m 净空
  const placeSteamLamp = (x: number, y: number, armDir: Cardinal) => {
    const [sx, sy] = TOWN_REDLINES.shaftCenter;
    if (Math.hypot(x + 0.5 - sx, y + 0.5 - sy) < TOWN_REDLINES.shaftClearRadius + 2) return;
    const armPart: MechPartName = armDir === 'east' || armDir === 'west' ? '金属桁架X' : '金属桁架Z';
    const ax = armDir === 'east' ? x + 1 : armDir === 'west' ? x - 1 : x;
    const ay = armDir === 'north' ? y + 1 : armDir === 'south' ? y - 1 : y;
    b.set(x, y, 0, '安山机壳');
    b.model('金属桁架柱', x, y, 1);
    b.model('金属桁架柱', x, y, 2);
    b.model('金属桁架柱', x, y, 3);
    b.model('金属桁架柱', x, y, 4);
    b.model('安山机壳', x, y, 5);
    b.model(armPart, ax, ay, 5);
    b.model('吊灯笼', ax, ay, 4);
  };

  const nearEWStreet = (y: number) => [...streetsY, mainStreetY].some(([lo, hi]) => y > lo - 5 && y < hi + 4);
  const nearNSStreet = (x: number) => [...streetsX, mainStreetX].some(([lo, hi]) => x > lo - 5 && x < hi + 4);
  // 南北大街西沿（x = -12，严格不侵入 x∈[-11, 11] 车道，灯臂顺街朝北，且避让 B6 commandRoomPlot y>=180）与南段东沿（y < -40，避让 B2 eastCanalPlot）
  for (let y = -176; y <= 176; y += 22) {
    if (nearEWStreet(y) || Math.abs(y) < plazaHalf + 4) continue;
    placeSteamLamp(-12, y, 'north');
    if (y < -plazaHalf - 4) placeSteamLamp(11, y, 'north'); // 仅广场以南，不碰东运河与北主街
  }
  // 东西大街南北沿（y = -7 / y = 6 贴街区路缘，灯臂顺街朝东，绝不堵车道）
  for (let x = -214; x <= 214; x += 26) {
    if (nearNSStreet(x) || Math.abs(x) < plazaHalf + 4) continue;
    placeSteamLamp(x, -7, 'east');
    placeSteamLamp(x, 6, 'east');
  }
};

/** 判定 480×400 街区网格中每个街区的功能分区 */
const classifyZone = (x0: number, y0: number, x1: number, y1: number): DistrictZone => {
  // 保留 2 处工业绿化小公园调节城市节奏
  if ((x0 === -146 && y0 === -136) || (x0 === 148 && y0 === 46)) return 'park';
  // 西工业区蒸汽动力厂区（含北门西侧厂区）
  if (x0 >= -146 && x1 <= -12 && y0 >= 46 && y1 <= 189 && !inCrossingCorner({ x0, y0, x1, y1 })) {
    return 'steamFactory';
  }
  // 东运河外侧铜瓦工坊带（x ∈ [12, 92], y ∈ [46, 189]）
  if (x0 >= 12 && x1 <= 92 && y0 >= 46 && y1 <= 189) {
    return 'eastCanal';
  }
  // 广场周边黄铜精密工坊与商会区（环绕 plazaPlot [-40, 40]² 的东西南三面街区）
  const nearPlazaX = x0 >= -92 && x1 <= 92;
  const nearPlazaY = y0 >= -88 && y1 <= 40;
  if (nearPlazaX && nearPlazaY) {
    return 'brassGuild';
  }
  // 外环重工城防军械库带（紧邻四面城墙内环）
  const isOuter = x0 === -buildBounds.x || x1 === buildBounds.x || y0 === -buildBounds.y || y1 === buildBounds.y;
  if (isOuter) return 'armory';
  // 其余中环全部为维多利亚红砖联排工坊住宅
  return 'terrace';
};

/** B3 总装入口：生成 480×400 全城机械动力工坊、蒸汽厂房、军械库、黄铜商会与红砖联排街区 */
export const buildMechDistricts = (): MechScenePart => {
  const b = new MechBuilder([-buildBounds.x - 4, buildBounds.x + 4, -buildBounds.y - 4, buildBounds.y + 4, 0, 48]);
  const rand = mulberry(20261204);

  const xs = freeAxisIntervals(-buildBounds.x, buildBounds.x, [...streetsX, mainStreetX]);
  const ys = freeAxisIntervals(-buildBounds.y, buildBounds.y, [...streetsY, mainStreetY]);

  let blockSeed = 100;
  for (const [rawX0, rawX1] of xs) {
    for (const [rawY0, rawY1] of ys) {
      blockSeed += 17;
      // 完整留空中央广场 plazaPlot（[-40, 40]²，同时自然避让城主府书房保护盒）
      if (rectOverlaps({ x0: rawX0, y0: rawY0, x1: rawX1, y1: rawY1 }, TOWN_REDLINES.plazaPlot)) continue;

      let x0 = rawX0;
      const x1 = rawX1;
      const y0 = rawY0;
      const y1 = rawY1;

      // 完整留空 B2 独占的东侧水车运河走廊 eastCanalPlot（x ∈ [12, 26], y ∈ [46, 196]）
      if (rectOverlaps({ x0, y0, x1, y1 }, TOWN_REDLINES.eastCanalPlot)) {
        x0 = Math.max(x0, TOWN_REDLINES.eastCanalPlot.x1);
      }
      if (x1 - x0 < 10 || y1 - y0 < 10) continue;

      const zone = classifyZone(rawX0, rawY0, rawX1, rawY1);
      buildDistrictBlock(b, x0, y0, x1, y1, zone, rand, blockSeed);
    }
  }

  addCityWideConnectorsAndStreetProps(b);
  return b.finish(true);
};
