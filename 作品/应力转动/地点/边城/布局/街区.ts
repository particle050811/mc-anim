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
  type ArchitecturePalette,
  addChainConveyorZip,
  addGearPair,
  addShaftRun,
  buildChimneyStack,
  buildGirderTrussBridge,
  buildRecessedBuildingShell,
  buildSteamBoilerUnit,
  cellHash01,
} from '../机械动力/色板与原语.ts';
import { randInt, pick } from '@engine/core/数学.ts';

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

// ---------- B3 工班专属接入口：全城 480×400 真实石木机械动力工业街区群（10 种样板房大改） ----------
// 用户 12-04 实审定调：
//   1. 普通房屋彻底告别铜屋顶（铜在 Create 生存中为贵重工业金属，仅留给蒸汽锅炉流体储罐与蒸汽铜管，以及 B1/B2 极少数市政地标顶）；
//   2. 绝不浪费核心战略矿材安山岩砌民居墙面与地坪，改以花岗岩系为主力，混搭闪长岩/石灰岩/滴水石/凝灰岩/火山渣/赭石/方解石/深板岩瓦/陶瓦/砖木；
//   3. 彻底告别千篇一律人字顶：落地 10 种轮廓、屋顶几何与平面形态截然不同的样板房，在 76 块街区自然错落混排（相邻地块绝不排排复制同款）。
// 严格遵守 4 条边城红线、竖井四角限高 z <= 15m、commandRoomPlot / eastCanalPlot / plazaPlot 零侵入与主干道畅通。

/** B3 完工：关闭旧版 MineColonies 蓝图建筑并启用 buildMechDistricts() */
export const USE_MECH_DISTRICTS = true;

export const DISTRICT_PROTOTYPE_KINDS = [
  'steepSlateHalfTimber', // 样板 1：陡坡深板岩瓦半木民居（老虎窗 + 烟囱）
  'graniteFlatTerrace', // 样板 2：花岗岩砖平顶露台工坊（女儿墙栏杆 + 天窗/吊臂/水箱）
  'hippedGraniteTownhouse', // 样板 3：四坡歇山/攒尖顶花岗岩商宅（陶瓦/泥砖/木瓦四面收坡）
  'lShapeCourtyardWorkshop', // 样板 4：L 形错层双翼庭院作坊（两层低翼 + 三层高阁 + 露天货院齿轮架）
  'mansardGuildHall', // 样板 5：孟莎折线顶商会楼（深板岩瓦/火山渣砖折线顶 + 突出老虎窗）
  'crowStepRowhouses', // 样板 6：阶梯山墙联排商铺（荷兰式 Crow-Step，同地块 2~3 栋高低错落异色）
  'barrelVaultWarehouse', // 样板 7：弧形筒顶重工仓库（扶壁石墙 + 多级阶梯圆筒顶 + 装卸悬臂滑轮）
  'sawtoothSteamFoundry', // 样板 8：红砖/花岗岩锯齿天窗蒸汽铸造厂（深板岩瓦/火山渣锯齿顶 + 烟囱 + 铜锅炉）
  'jettyArcadeShop', // 样板 9：悬挑骑楼街市铺（底层内收石拱柱廊 + 彩色条纹遮阳棚 + 上层悬挑木构）
  'taperedMillWaterTower', // 样板 10：阶梯收分磨坊/蓄水塔楼（风车磨坊塔 / 高架木箍蓄水塔）
] as const;

export type DistrictPrototypeKind = (typeof DISTRICT_PROTOTYPE_KINDS)[number];
type DistrictZone = 'steamFactory' | 'eastCanal' | 'brassGuild' | 'armory' | 'terrace' | 'park';
type KineticStyle = 'gears' | 'flywheel' | 'workshopBay' | 'brassArm' | 'none';

type Rect2D = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

type PrototypeSlot = {
  kind: DistrictPrototypeKind;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  maxZ: number;
  facing: Cardinal;
  zone: DistrictZone;
  seed: number;
  hero: boolean;
  kinetic: KineticStyle;
  rpm: number;
  towerVariant?: 'windmill' | 'waterTank';
};

// ---------- 一、去铜去安山岩 · 真实生存石木色板库（花岗岩为主力 + 多天然石材/砖木混搭） ----------

const PALETTE_GRANITE_MASONRY: ArchitecturePalette = {
  plinth: '深板岩圆石',
  wall: '切制花岗岩砖',
  framePillar: '切制凝灰岩砖',
  frameBeamX: '磨制花岗岩',
  frameBeamY: '磨制花岗岩',
  trim: '切制凝灰岩砖',
  accent: '磨制深板岩',
  windowStyle: 'industrial',
};

const PALETTE_GRANITE_TIMBER: ArchitecturePalette = {
  plinth: '切制花岗岩砖',
  wall: '磨制切制花岗岩',
  framePillar: '去皮深橡立柱',
  frameBeamX: '去皮深橡横梁X',
  frameBeamY: '去皮深橡横梁Y',
  trim: '深橡木板',
  accent: '磨制花岗岩',
  windowStyle: 'ornate',
};

const PALETTE_DIORITE_HALFTIMBER: ArchitecturePalette = {
  plinth: '切制花岗岩砖',
  wall: '切制闪长岩砖',
  framePillar: '去皮云杉立柱',
  frameBeamX: '去皮云杉横梁X',
  frameBeamY: '去皮云杉横梁Y',
  trim: '云杉木板',
  accent: '磨制闪长岩',
  windowStyle: 'ornate',
};

const PALETTE_LIMESTONE_GRANITE: ArchitecturePalette = {
  plinth: '切制花岗岩砖',
  wall: '切制石灰岩砖',
  framePillar: '磨制花岗岩',
  frameBeamX: '切制花岗岩',
  frameBeamY: '切制花岗岩',
  trim: '深橡木板',
  accent: '黄铜机壳',
  windowStyle: 'ornate',
};

const PALETTE_DRIPSTONE_OAK: ArchitecturePalette = {
  plinth: '深板岩圆石',
  wall: '切制滴水石砖',
  framePillar: '去皮深橡立柱',
  frameBeamX: '去皮深橡横梁X',
  frameBeamY: '去皮深橡横梁Y',
  trim: '橡木木板',
  accent: '切制花岗岩砖',
  windowStyle: 'industrial',
};

const PALETTE_BRICK_GRANITE_FACTORY: ArchitecturePalette = {
  plinth: '切制花岗岩砖',
  wall: '砖块',
  framePillar: '切制凝灰岩砖',
  frameBeamX: '工业铁块',
  frameBeamY: '工业铁块',
  trim: '切制凝灰岩砖',
  accent: '风化铁块',
  windowStyle: 'industrial',
};

const PALETTE_OCHRUM_GUILD: ArchitecturePalette = {
  plinth: '磨制深板岩',
  wall: '切制赭石砖',
  framePillar: '去皮深橡立柱',
  frameBeamX: '黄铜机壳',
  frameBeamY: '黄铜机壳',
  trim: '切制方解石砖',
  accent: '黄铜块',
  windowStyle: 'ornate',
};

const PALETTE_CALCITE_GUILD: ArchitecturePalette = {
  plinth: '切制深板岩砖',
  wall: '切制方解石砖',
  framePillar: '去皮深橡立柱',
  frameBeamX: '磨制花岗岩',
  frameBeamY: '磨制花岗岩',
  trim: '黄铜机壳',
  accent: '黄铜块',
  windowStyle: 'ornate',
};

const PALETTE_MUD_PACKED: ArchitecturePalette = {
  plinth: '圆石',
  wall: '夯泥',
  framePillar: '去皮云杉立柱',
  frameBeamX: '去皮云杉横梁X',
  frameBeamY: '去皮云杉横梁Y',
  trim: '泥砖',
  accent: '花岗岩',
  windowStyle: 'ornate',
};

const PALETTE_TERRACOTTA_PLASTER: ArchitecturePalette = {
  plinth: '石砖混裂苔',
  wall: '浅灰陶瓦',
  framePillar: '去皮深橡立柱',
  frameBeamX: '去皮深橡横梁X',
  frameBeamY: '去皮深橡横梁Y',
  trim: '褐色陶瓦',
  accent: '切制花岗岩砖',
  windowStyle: 'ornate',
};

const PALETTE_SANDSTONE_TIMBER: ArchitecturePalette = {
  plinth: '切制花岗岩砖',
  wall: '平滑砂岩',
  framePillar: '去皮云杉立柱',
  frameBeamX: '去皮云杉横梁X',
  frameBeamY: '去皮云杉横梁Y',
  trim: '橡木木板',
  accent: '陶瓦',
  windowStyle: 'ornate',
};

const PALETTE_TUFF_HEAVY: ArchitecturePalette = {
  plinth: '深板岩圆石',
  wall: '切制凝灰岩砖',
  framePillar: '深板岩砖混裂',
  frameBeamX: '工业铁块',
  frameBeamY: '工业铁块',
  trim: '小凝灰岩砖',
  accent: '风化铁块',
  windowStyle: 'industrial',
};

const PALETTE_SCORIA_IRON: ArchitecturePalette = {
  plinth: '深板岩圆石',
  wall: '切制花岗岩砖',
  framePillar: '切制火山渣砖',
  frameBeamX: '风化铁块',
  frameBeamY: '风化铁块',
  trim: '磨制深板岩',
  accent: '工业铁块',
  windowStyle: 'industrial',
};

const RESIDENTIAL_PALETTES: readonly ArchitecturePalette[] = [
  PALETTE_GRANITE_TIMBER,
  PALETTE_DIORITE_HALFTIMBER,
  PALETTE_LIMESTONE_GRANITE,
  PALETTE_DRIPSTONE_OAK,
  PALETTE_GRANITE_MASONRY,
  PALETTE_MUD_PACKED,
  PALETTE_TERRACOTTA_PLASTER,
  PALETTE_SANDSTONE_TIMBER,
];

const GUILD_PALETTES: readonly ArchitecturePalette[] = [
  PALETTE_CALCITE_GUILD,
  PALETTE_OCHRUM_GUILD,
  PALETTE_LIMESTONE_GRANITE,
  PALETTE_GRANITE_TIMBER,
];

const HEAVY_PALETTES: readonly ArchitecturePalette[] = [
  PALETTE_TUFF_HEAVY,
  PALETTE_SCORIA_IRON,
  PALETTE_GRANITE_MASONRY,
  PALETTE_BRICK_GRANITE_FACTORY,
];

/** 真实生存屋顶材质表（零铜瓦！深板岩瓦 / 花岗岩 / 陶瓦 / 砖泥 / 实木 / 火山渣） */
const SLATE_ROOFS: readonly MechBlockName[] = ['深板岩瓦', '深板岩瓦', '裂纹深板岩瓦', '切制火山渣砖'];
const WARM_TILE_ROOFS: readonly MechBlockName[] = ['陶瓦', '褐色陶瓦', '红色陶瓦', '泥砖', '砖块', '切制花岗岩砖', '小花岗岩砖'];
const WOOD_ROOFS: readonly MechBlockName[] = ['深橡木板', '云杉木板', '橡木木板'];
const ALL_SURVIVAL_ROOFS: readonly MechBlockName[] = [
  '深板岩瓦',
  '切制花岗岩砖',
  '褐色陶瓦',
  '深橡木板',
  '陶瓦',
  '云杉木板',
  '小花岗岩砖',
  '红色陶瓦',
  '泥砖',
  '切制火山渣砖',
  '橡木木板',
  '裂纹深板岩瓦',
];

const mixSeed = (seed: number, salt = 0): number => {
  let h = (Math.imul((seed | 0) + 17, 2654435761) ^ Math.imul((salt | 0) + 31, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};

const hashBlockSeed = (colIdx: number, rowIdx: number): number => {
  let h = (Math.imul(colIdx + 11, 374761393) + Math.imul(rowIdx + 23, 668265263) + 20261204) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) % 1000003;
};

const pickRoofBlock = (pool: readonly MechBlockName[], seed: number): MechBlockName =>
  pool[mixSeed(seed, 13) % pool.length]!;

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

const isHeroVisibilityArea = (cx: number, cy: number): boolean =>
  Math.abs(cx) <= 135 && cy >= -95;

/** 室内深板岩退台背板：直接推单盒避免被埋死剔除切碎，彻底消除空壳建筑透过双面无缝窗直穿蓝天的穿帮 */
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

/** 铺设街区 0.5m 抬升工业人行道勒脚与天然石砖庭院（花岗岩/凝灰岩/滴水石/圆石，零安山岩地坪） */
const paveDistrictBase = (
  b: MechBuilder,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  yardBlock: MechBlockName,
  curbBlock: MechBlockName = '切制凝灰岩砖',
): void => {
  b.fill(x0, y0, 0, x1, y1, 1, yardBlock);
  b.fill(x0, y0, 0, x1, y0 + 1, 1, curbBlock);
  b.fill(x0, y1 - 1, 0, x1, y1, 1, curbBlock);
  b.fill(x0, y0 + 1, 0, x0 + 1, y1 - 1, 1, curbBlock);
  b.fill(x1 - 1, y0 + 1, 0, x1, y1 - 1, 1, curbBlock);
};

// ---------- 二、公共石木屋顶原语（全零铜瓦，高贪心合批率） ----------

/** 通用石/木/陶瓦封闭双坡人字顶（零铜瓦；屋脊完全封口，严格返回顶面 z1） */
const buildStoneGableRoof = (
  b: MechBuilder,
  opts: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    baseZ: number;
    ridgeAxis: 'x' | 'y';
    overhang: number;
    roofBlock: MechBlockName;
    altRoofBlock?: MechBlockName;
    trimBlock: MechBlockName;
    gableWall: MechBlockName;
    seed: number;
    maxZ?: number;
  },
): number => {
  const { x0, y0, x1, y1, baseZ, ridgeAxis, overhang, roofBlock, altRoofBlock, trimBlock, gableWall, seed, maxZ = 99 } = opts;
  const span = ridgeAxis === 'x' ? y1 - y0 : x1 - x0;
  const fullSteps = Math.max(1, Math.floor((span + overhang * 2 + 1) / 2));
  const cappedSteps = Math.max(1, Math.min(fullSteps, maxZ - baseZ));

  for (let s = 0; s < cappedSteps; s++) {
    const z = baseZ + s;
    const isTopCap = s === cappedSteps - 1 && cappedSteps < fullSteps;
    if (ridgeAxis === 'x') {
      const ySouth = y0 - overhang + s;
      const yNorth = y1 - 1 + overhang - s;
      if (isTopCap && yNorth > ySouth) {
        // 限高截平收顶，保证绝不敞口
        b.fill(x0 - overhang, ySouth, z, x1 + overhang, yNorth + 1, z + 1, trimBlock, 'slabBottom');
        break;
      }
      for (let x = x0 - overhang; x < x1 + overhang; x++) {
        const isEdge = x === x0 - overhang || x === x1 + overhang - 1;
        const pickMat = (yy: number) =>
          isEdge
            ? trimBlock
            : altRoofBlock && cellHash01(Math.floor(x / 3), yy, z, seed) < 0.16
              ? altRoofBlock
              : roofBlock;
        if (yNorth > ySouth) {
          b.set(x, ySouth, z, pickMat(ySouth), 'stairNorth');
          b.set(x, yNorth, z, pickMat(yNorth), 'stairSouth');
        } else if (yNorth === ySouth) {
          b.set(x, ySouth, z, trimBlock, 'slabBottom');
        }
      }
      if (yNorth - ySouth >= 2) {
        b.fill(x0, ySouth + 1, z, x0 + 1, yNorth, z + 1, gableWall);
        b.fill(x1 - 1, ySouth + 1, z, x1, yNorth, z + 1, gableWall);
      }
    } else {
      const xWest = x0 - overhang + s;
      const xEast = x1 - 1 + overhang - s;
      if (isTopCap && xEast > xWest) {
        b.fill(xWest, y0 - overhang, z, xEast + 1, y1 + overhang, z + 1, trimBlock, 'slabBottom');
        break;
      }
      for (let y = y0 - overhang; y < y1 + overhang; y++) {
        const isEdge = y === y0 - overhang || y === y1 + overhang - 1;
        const pickMat = (xx: number) =>
          isEdge
            ? trimBlock
            : altRoofBlock && cellHash01(xx, Math.floor(y / 3), z, seed) < 0.16
              ? altRoofBlock
              : roofBlock;
        if (xEast > xWest) {
          b.set(xWest, y, z, pickMat(xWest), 'stairEast');
          b.set(xEast, y, z, pickMat(xEast), 'stairWest');
        } else if (xEast === xWest) {
          b.set(xWest, y, z, trimBlock, 'slabBottom');
        }
      }
      if (xEast - xWest >= 2) {
        b.fill(xWest + 1, y0, z, xEast, y0 + 1, z + 1, gableWall);
        b.fill(xWest + 1, y1 - 1, z, xEast, y1, z + 1, gableWall);
      }
    }
  }
  return baseZ + cappedSteps;
};

/** 四坡歇山/攒尖屋顶（Hipped Roof：四面同时向内收坡，彻底不同于双坡人字顶） */
const buildHippedRoof = (
  b: MechBuilder,
  opts: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    baseZ: number;
    overhang: number;
    roofBlock: MechBlockName;
    ridgeBlock: MechBlockName;
    maxZ?: number;
  },
): number => {
  const { x0, y0, x1, y1, baseZ, overhang, roofBlock, ridgeBlock, maxZ = 99 } = opts;
  let rx0 = x0 - overhang;
  let ry0 = y0 - overhang;
  let rx1 = x1 + overhang;
  let ry1 = y1 + overhang;
  let z = baseZ;

  while (rx0 < rx1 && ry0 < ry1 && z < maxZ) {
    const w = rx1 - rx0;
    const d = ry1 - ry0;
    if (w <= 2 || d <= 2 || z === maxZ - 1) {
      b.fill(rx0, ry0, z, rx1, ry1, z + 1, ridgeBlock, 'slabBottom');
      z++;
      break;
    }
    // 内部衬一层深板岩防楼梯缝隙漏天光
    if (w >= 4 && d >= 4) b.cuboid(rx0 + 1, ry0 + 1, z, w - 2, d - 2, 1, '深板岩');
    for (let x = rx0; x < rx1; x++) {
      b.set(x, ry0, z, roofBlock, 'stairNorth');
      b.set(x, ry1 - 1, z, roofBlock, 'stairSouth');
    }
    for (let y = ry0 + 1; y < ry1 - 1; y++) {
      b.set(rx0, y, z, roofBlock, 'stairEast');
      b.set(rx1 - 1, y, z, roofBlock, 'stairWest');
    }
    rx0++;
    ry0++;
    rx1--;
    ry1--;
    z++;
  }
  return z;
};

/** 石瓦/火山渣锯齿天窗厂房屋顶（零铜瓦！深板岩瓦/火山渣砖/小花岗岩砖单坡 + 北/东向连续工业天窗） */
const buildStoneSawtoothRoof = (
  b: MechBuilder,
  opts: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    baseZ: number;
    baySpan: number;
    repeatAxis: 'x' | 'y';
    roofBlock: MechBlockName;
    gableWall: MechBlockName;
    maxZ?: number;
  },
): number => {
  const { x0, y0, x1, y1, baseZ, baySpan, repeatAxis, roofBlock, gableWall, maxZ = 99 } = opts;
  const toothH = Math.max(2, Math.min(4, maxZ - baseZ, baySpan - 2));
  if (toothH < 2) return baseZ;
  if (repeatAxis === 'y') {
    for (let by = y0; by < y1 - 2; by += baySpan) {
      const byEnd = Math.min(y1, by + baySpan);
      const span = byEnd - by;
      const h = Math.min(toothH, span - 1);
      const winW = Math.max(1, x1 - x0 - 2);
      if (winW >= 1 && h >= 2) {
        b.window({ x: x0 + 1, y: byEnd - 1, z: baseZ, facing: 'north', width: winW, height: h - 1, style: 'industrial' });
      }
      for (let step = 0; step < span; step++) {
        const y = by + step;
        const dz = Math.min(h - 1, Math.floor((step * h) / Math.max(1, span - 1)));
        const z = baseZ + dz;
        b.fill(x0, y, z, x1, y + 1, z + 1, roofBlock, 'stairNorth');
        if (dz > 0) {
          b.fill(x0, y, baseZ, x0 + 1, y + 1, z, gableWall);
          b.fill(x1 - 1, y, baseZ, x1, y + 1, z, gableWall);
        }
      }
    }
  } else {
    for (let bx = x0; bx < x1 - 2; bx += baySpan) {
      const bxEnd = Math.min(x1, bx + baySpan);
      const span = bxEnd - bx;
      const h = Math.min(toothH, span - 1);
      const winW = Math.max(1, y1 - y0 - 2);
      if (winW >= 1 && h >= 2) {
        b.window({ x: bxEnd - 1, y: y0 + 1, z: baseZ, facing: 'east', width: winW, height: h - 1, style: 'industrial' });
      }
      for (let step = 0; step < span; step++) {
        const x = bx + step;
        const dz = Math.min(h - 1, Math.floor((step * h) / Math.max(1, span - 1)));
        const z = baseZ + dz;
        b.fill(x, y0, z, x + 1, y1, z + 1, roofBlock, 'stairEast');
        if (dz > 0) {
          b.fill(x, y0, baseZ, x + 1, y0 + 1, z, gableWall);
          b.fill(x, y1 - 1, baseZ, x + 1, y1, z, gableWall);
        }
      }
    }
  }
  return baseZ + toothH;
};

// ---------- 三、外立面机械动力组件与管道灯具（严格留在外墙外 1 格内，零浮空、零穿模） ----------

/** 建筑立面工业细件：实心蒸汽铜管（用满高 蒸汽哨管 + 铜管节 法兰）、悬臂暖灯笼、标牌、仪表 */
const addFacadeIndustrialDetails = (
  b: MechBuilder,
  wx0: number,
  wy0: number,
  wx1: number,
  wy1: number,
  wallZ1: number,
  facing: Cardinal,
  opts: { maxZ?: number; withPipe?: boolean; withLamps?: boolean; withSign?: boolean; withGauge?: boolean },
): void => {
  const { maxZ = 99, withPipe = false, withLamps = true, withSign = false, withGauge = false } = opts;
  const alongX = facing === 'north' || facing === 'south';
  const lo = alongX ? wx0 : wy0;
  const hi = alongX ? wx1 : wy1;
  const outCoord = facing === 'south' ? wy0 - 1 : facing === 'north' ? wy1 : facing === 'west' ? wx0 - 1 : wx1;
  const armPart: MechPartName = alongX ? '金属桁架Z' : '金属桁架X';

  if (withPipe && hi - lo >= 7) {
    const pPos = lo + 2;
    const pipeTop = Math.min(wallZ1, maxZ - 1);
    for (let z = 1; z < pipeTop; z++) {
      const px = alongX ? pPos : outCoord;
      const py = alongX ? outCoord : pPos;
      // 铜管Y 仅含两片端面，实体竖管统一用 蒸汽哨管 + 铜管节 法兰
      b.model(z === 1 || z === pipeTop - 1 || z % 4 === 1 ? '铜管节' : '蒸汽哨管', px, py, z);
    }
    if (pipeTop < maxZ) {
      b.model('蒸汽哨', alongX ? pPos : outCoord, alongX ? outCoord : pPos, pipeTop);
    }
  }

  if (withLamps && hi - lo >= 7 && wallZ1 >= 6) {
    const lampZ = Math.min(5, wallZ1 - 2);
    if (lampZ + 1 <= maxZ) {
      const positions = hi - lo >= 13 ? [lo + 2, hi - 3] : [Math.floor((lo + hi) / 2)];
      for (const pos of positions) {
        const lx = alongX ? pos : outCoord;
        const ly = alongX ? outCoord : pos;
        b.model(armPart, lx, ly, lampZ);
        b.model('吊灯笼', lx, ly, lampZ - 1);
      }
    }
  }

  if (withSign && hi - lo >= 8 && 4 <= maxZ) {
    const mid = Math.floor((lo + hi) / 2);
    b.model('标牌座', alongX ? mid : outCoord, alongX ? outCoord : mid, 3);
  }

  if (withGauge && hi - lo >= 9 && 4 <= maxZ) {
    b.model('工厂仪表亮', alongX ? hi - 3 : outCoord, alongX ? outCoord : hi - 3, 3);
  }
};

/** 建筑立面物理啮合 Create 运转机械（外墙过墙轴承套由 安山机壳/黄铜机壳/齿轮箱 承担，零悬空自转） */
const addWallKineticCluster = (
  b: MechBuilder,
  wx0: number,
  wy0: number,
  wx1: number,
  wy1: number,
  wallZ1: number,
  facing: Cardinal,
  style: KineticStyle,
  rpmBase: number,
  maxZ = 99,
  network?: string,
): void => {
  if (style === 'none') return;
  const alongX = facing === 'north' || facing === 'south';
  const lo = alongX ? wx0 : wy0;
  const hi = alongX ? wx1 : wy1;
  if (hi - lo < 7 || wallZ1 < 7) return;
  const wallCoord = facing === 'south' ? wy0 : facing === 'north' ? wy1 - 1 : facing === 'west' ? wx0 : wx1 - 1;
  const outCoord = facing === 'south' ? wy0 - 1 : facing === 'north' ? wy1 : facing === 'west' ? wx0 - 1 : wx1;
  const spinAxis = alongX ? ('y' as const) : ('x' as const);
  const mid = Math.floor((lo + hi) / 2);
  const zMid = Math.min(7, Math.min(Math.max(4, wallZ1 - 4), maxZ - 3));
  if (zMid < 3) return;

  const atOut = (u: number, z: number): [number, number, number] =>
    alongX ? [u, outCoord, z] : [outCoord, u, z];
  const atWall = (u: number, z: number): [number, number, number] =>
    alongX ? [u, wallCoord, z] : [wallCoord, u, z];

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
    const [mx, my] = atOut(mid, 1);
    b.model('置物台', mx, my, 1);
    b.model('压块机头', mx, my, 2);
    b.model('压块机座', mx, my, 3);
    if (5 < maxZ) {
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

  // 'brassArm'：黄铜商会橱窗外置动力臂 + 翻牌屏 + 黄铜飞轮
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

/** 庭院工业货栈与物流小品 */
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
  b.model('捆扎纸箱', cx - 1, cy - 1, 1);
  b.model('纸箱', cx, cy - 1, 1);
  b.model('打包机', cx + 1, cy - 1, 1);
  if (rand() < 0.7) b.model('蛙港', cx + 1, cy - 1, 2);
  if (rand() < 0.65) b.model('捆扎纸箱', cx - 1, cy - 1, 2);
  b.model('木桶', cx - 1, cy + 1, 1);
  b.model('木桶', cx, cy + 1, 1);
  if (maxZ >= 6) {
    b.set(cx + 1, cy + 1, 1, '切制花岗岩砖');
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

// ---------- 四、10 种形态截然不同的机械动力真实石木建筑样板房（全部严守外框 [x0,x1)×[y0,y1)×[0,maxZ)） ----------

/** 样板 1 · 陡坡深板岩瓦半木民居：花岗岩/圆石勒脚 + 闪长岩/方解石/泥砖半木上墙 + 陡坡深板岩瓦顶 + 突出老虎窗 + 砖/花岗岩烟囱 */
const buildProto1SteepSlateHalfTimber = (b: MechBuilder, s: PrototypeSlot): void => {
  const wx0 = s.x0 + 1;
  const wy0 = s.y0 + 1;
  const wx1 = s.x1 - 1;
  const wy1 = s.y1 - 1;
  if (wx1 - wx0 < 6 || wy1 - wy0 < 6) return;

  const palettes: readonly ArchitecturePalette[] = [
    PALETTE_DIORITE_HALFTIMBER,
    PALETTE_MUD_PACKED,
    PALETTE_GRANITE_TIMBER,
    PALETTE_TERRACOTTA_PLASTER,
    PALETTE_DRIPSTONE_OAK,
  ];
  const pal = palettes[s.seed % palettes.length]!;
  const ridgeAxis: 'x' | 'y' = wx1 - wx0 >= wy1 - wy0 ? 'x' : 'y';
  const span = ridgeAxis === 'x' ? wy1 - wy0 : wx1 - wx0;
  const roofSteps = Math.max(2, Math.floor((span + 3) / 2));
  const desiredWall = s.maxZ <= 15 ? 9 : 10 + (s.seed % 3);
  const wallZ1 = Math.max(7, Math.min(desiredWall, s.maxZ - roofSteps));
  const plinthH = wallZ1 >= 11 ? 3 : 2;

  buildRecessedBuildingShell(b, {
    x0: wx0,
    y0: wy0,
    x1: wx1,
    y1: wy1,
    z0: 0,
    z1: wallZ1,
    palette: pal,
    plinthH,
    baySpan: 4,
    floorH: 4,
  });
  fillInteriorBacking(b, wx0, wy0, wx1, wy1, plinthH, wallZ1 - 1);

  const roofMat = pickRoofBlock(SLATE_ROOFS, s.seed);
  const peakZ = buildStoneGableRoof(b, {
    x0: wx0,
    y0: wy0,
    x1: wx1,
    y1: wy1,
    baseZ: wallZ1,
    ridgeAxis,
    overhang: 1,
    roofBlock: roofMat,
    altRoofBlock: roofMat === '深板岩瓦' ? '裂纹深板岩瓦' : '深板岩瓦',
    trimBlock: '切制凝灰岩砖',
    gableWall: pal.wall,
    seed: s.seed,
    maxZ: s.maxZ,
  });

  // 突出坡顶的老虎窗（Dormer），打破平直屋面
  if (peakZ - wallZ1 >= 4 && wallZ1 + 3 <= s.maxZ) {
    const mx = Math.floor((wx0 + wx1) / 2);
    const my = Math.floor((wy0 + wy1) / 2);
    if (ridgeAxis === 'x' && wx1 - wx0 >= 8) {
      const dy = s.facing === 'north' ? wy1 - 2 : wy0 + 1;
      b.fill(mx - 1, dy, wallZ1, mx + 2, dy + 1, wallZ1 + 2, pal.framePillar);
      b.clearBox(mx, dy, wallZ1, mx + 1, dy + 1, wallZ1 + 2);
      b.window({ x: mx, y: dy, z: wallZ1, facing: s.facing === 'north' ? 'north' : 'south', width: 1, height: 2, style: 'ornate' });
      b.fill(mx - 1, dy, wallZ1 + 2, mx + 2, dy + 1, wallZ1 + 3, '深橡木板', 'slabBottom');
    } else if (ridgeAxis === 'y' && wy1 - wy0 >= 8) {
      const dx = s.facing === 'east' ? wx1 - 2 : wx0 + 1;
      b.fill(dx, my - 1, wallZ1, dx + 1, my + 2, wallZ1 + 2, pal.framePillar);
      b.clearBox(dx, my, wallZ1, dx + 1, my + 1, wallZ1 + 2);
      b.window({ x: dx, y: my, z: wallZ1, facing: s.facing === 'east' ? 'east' : 'west', width: 1, height: 2, style: 'ornate' });
      b.fill(dx, my - 1, wallZ1 + 2, dx + 1, my + 2, wallZ1 + 3, '深橡木板', 'slabBottom');
    }
  }

  // 细砖/花岗岩家用烟囱（严格不超过 maxZ）
  const chTop = Math.min(peakZ + 3, s.maxZ);
  if (chTop > wallZ1 + 2) {
    const cx = wx0 + 1;
    const cy = wy1 - 2;
    b.fill(cx, cy, wallZ1, cx + 1, cy + 1, chTop - 1, s.seed % 2 === 0 ? '砖块' : '切制花岗岩砖');
    b.set(cx, cy, chTop - 1, '切制凝灰岩砖', 'slabBottom');
  }

  addFacadeIndustrialDetails(b, wx0, wy0, wx1, wy1, wallZ1, s.facing, {
    maxZ: s.maxZ,
    withPipe: s.hero && s.seed % 3 === 0,
    withLamps: true,
    withSign: s.seed % 2 === 0,
  });
  addWallKineticCluster(b, wx0, wy0, wx1, wy1, wallZ1, s.facing, s.kinetic, s.rpm, s.maxZ, `p1-${s.seed}`);
};

/** 样板 2 · 花岗岩砖平顶露台工坊：花岗岩主体 + 凝灰岩女儿墙栏杆露台 + 屋顶天窗/木水箱/吊臂/货箱（零斜坡！） */
const buildProto2GraniteFlatTerrace = (b: MechBuilder, s: PrototypeSlot): void => {
  const wx0 = s.x0 + 1;
  const wy0 = s.y0 + 1;
  const wx1 = s.x1 - 1;
  const wy1 = s.y1 - 1;
  if (wx1 - wx0 < 6 || wy1 - wy0 < 6) return;

  const pal = s.zone === 'armory' ? PALETTE_SCORIA_IRON : s.seed % 2 === 0 ? PALETTE_GRANITE_MASONRY : PALETTE_GRANITE_TIMBER;
  const roofExtra = 4; // 露台栏杆 + 屋顶天窗/吊臂占高 4 格
  const desiredWall = s.zone === 'armory' ? 14 : s.maxZ <= 15 ? 10 : 12 + (s.seed % 3);
  const wallZ1 = Math.max(8, Math.min(desiredWall, s.maxZ - roofExtra));

  buildRecessedBuildingShell(b, {
    x0: wx0,
    y0: wy0,
    x1: wx1,
    y1: wy1,
    z0: 0,
    z1: wallZ1,
    palette: pal,
    plinthH: 3,
    baySpan: 4,
    floorH: 4,
  });
  fillInteriorBacking(b, wx0, wy0, wx1, wy1, 3, wallZ1 - 1);

  // 平顶露台压顶（磨制花岗岩/切制花岗岩/凝灰岩露台地板 + 女儿墙花岗岩垛角 + 铁栏杆护栏）
  const deckMat = pickRoofBlock(['磨制花岗岩', '切制花岗岩砖', '小花岗岩砖', '切制凝灰岩砖'], s.seed + 11);
  b.fill(wx0, wy0, wallZ1 - 1, wx1, wy1, wallZ1, deckMat);
  for (let x = wx0; x < wx1; x++) {
    const corner = x === wx0 || x === wx1 - 1 || (x - wx0) % 4 === 0;
    for (const y of [wy0, wy1 - 1]) {
      if (corner) {
        b.set(x, y, wallZ1, '切制凝灰岩砖');
        if (wallZ1 + 1 < s.maxZ) b.set(x, y, wallZ1 + 1, '切制花岗岩砖', 'slabBottom');
      } else {
        b.set(x, y, wallZ1, '切制花岗岩砖', 'slabBottom');
        if (wallZ1 + 1 < s.maxZ) b.model('铁栏杆', x, y, wallZ1 + 1);
      }
    }
  }
  for (let y = wy0 + 1; y < wy1 - 1; y++) {
    const corner = (y - wy0) % 4 === 0;
    for (const x of [wx0, wx1 - 1]) {
      if (corner) {
        b.set(x, y, wallZ1, '切制凝灰岩砖');
        if (wallZ1 + 1 < s.maxZ) b.set(x, y, wallZ1 + 1, '切制花岗岩砖', 'slabBottom');
      } else {
        b.set(x, y, wallZ1, '切制花岗岩砖', 'slabBottom');
        if (wallZ1 + 1 < s.maxZ) b.model('铁栏杆', x, y, wallZ1 + 1);
      }
    }
  }

  // 露台屋顶功能设施：交替布置采光天窗 / 屋顶木蓄水箱 / 屋顶悬臂吊车 + 货箱
  const rw = wx1 - wx0;
  const rd = wy1 - wy0;
  const cx = Math.floor((wx0 + wx1) / 2);
  const cy = Math.floor((wy0 + wy1) / 2);
  if (rw >= 8 && rd >= 8 && wallZ1 + 3 <= s.maxZ) {
    const propMode = mixSeed(s.seed, 41) % 3;
    if (propMode === 0) {
      // 屋顶悬臂小吊车 + 纸箱货垛
      for (let dz = 0; dz < 3; dz++) b.model('金属桁架柱', cx - 1, cy, wallZ1 + dz);
      b.model('齿轮箱', cx - 1, cy, wallZ1 + 3);
      b.model('金属桁架X', cx, cy, wallZ1 + 3);
      b.model('龙门轴端', cx + 1, cy, wallZ1 + 3);
      b.model('锁链', cx + 1, cy, wallZ1 + 2);
      b.model('捆扎纸箱', cx + 1, cy, wallZ1 + 1);
      b.model('木桶', wx0 + 2, wy0 + 2, wallZ1);
      b.model('捆扎纸箱', wx0 + 3, wy0 + 2, wallZ1);
    } else if (propMode === 1) {
      // 屋顶条形玻璃采光天窗脊
      const sx0 = wx0 + 2;
      const sx1 = wx1 - 2;
      const sy0 = cy - 1;
      const sy1 = cy + 2;
      b.fill(sx0, sy0, wallZ1, sx1, sy1, wallZ1 + 1, '工业铁窗整块');
      b.fill(sx0, sy0, wallZ1 + 1, sx1, sy1, wallZ1 + 2, '深板岩瓦', 'slabBottom');
      b.model('捆扎纸箱', wx0 + 2, wy0 + 2, wallZ1);
      b.model('立灯笼', wx1 - 3, wy1 - 3, wallZ1);
    } else {
      // 屋顶高架木蓄水箱 + 竖向小管道
      b.model('金属桁架柱', cx - 1, cy - 1, wallZ1);
      b.model('金属桁架柱', cx + 1, cy - 1, wallZ1);
      b.model('金属桁架柱', cx - 1, cy + 1, wallZ1);
      b.model('金属桁架柱', cx + 1, cy + 1, wallZ1);
      b.fill(cx - 1, cy - 1, wallZ1 + 1, cx + 2, cy + 2, wallZ1 + 3, '云杉木板');
      b.fill(cx - 1, cy - 1, wallZ1 + 3, cx + 2, cy + 2, wallZ1 + 4, '深板岩瓦', 'slabBottom');
      b.model('木桶', wx0 + 2, wy1 - 3, wallZ1);
    }
  }

  addFacadeIndustrialDetails(b, wx0, wy0, wx1, wy1, wallZ1, s.facing, {
    maxZ: s.maxZ,
    withPipe: s.hero,
    withLamps: true,
    withGauge: true,
  });
  addWallKineticCluster(b, wx0, wy0, wx1, wy1, wallZ1, s.facing, s.kinetic, s.rpm, s.maxZ, `p2-${s.seed}`);
};

/** 样板 3 · 四坡歇山/攒尖顶花岗岩商宅：石灰岩/闪长岩/砂岩墙 + 花岗岩壁柱 + 陶瓦/泥砖/木瓦四面收坡屋顶 */
const buildProto3HippedGraniteTownhouse = (b: MechBuilder, s: PrototypeSlot): void => {
  const wx0 = s.x0 + 1;
  const wy0 = s.y0 + 1;
  const wx1 = s.x1 - 1;
  const wy1 = s.y1 - 1;
  if (wx1 - wx0 < 6 || wy1 - wy0 < 6) return;

  const palettes: readonly ArchitecturePalette[] = [
    PALETTE_LIMESTONE_GRANITE,
    PALETTE_SANDSTONE_TIMBER,
    PALETTE_DIORITE_HALFTIMBER,
    PALETTE_GRANITE_MASONRY,
    PALETTE_TERRACOTTA_PLASTER,
  ];
  const pal = palettes[s.seed % palettes.length]!;
  const minSpan = Math.min(wx1 - wx0, wy1 - wy0);
  const hipSteps = Math.max(2, Math.floor((minSpan + 2) / 2));
  const desiredWall = s.maxZ <= 15 ? 9 : 11 + (s.seed % 3);
  const wallZ1 = Math.max(7, Math.min(desiredWall, s.maxZ - hipSteps));

  buildRecessedBuildingShell(b, {
    x0: wx0,
    y0: wy0,
    x1: wx1,
    y1: wy1,
    z0: 0,
    z1: wallZ1,
    palette: pal,
    plinthH: 3,
    baySpan: 4,
    floorH: 4,
  });
  // 四角与腰线强化花岗岩壁柱质感
  for (const [cx, cy] of [[wx0, wy0], [wx1 - 1, wy0], [wx0, wy1 - 1], [wx1 - 1, wy1 - 1]] as const) {
    b.fill(cx, cy, 0, cx + 1, cy + 1, wallZ1, '切制花岗岩砖');
  }
  fillInteriorBacking(b, wx0, wy0, wx1, wy1, 3, wallZ1 - 1);

  const roofPool: readonly MechBlockName[] = [...WARM_TILE_ROOFS, ...WOOD_ROOFS];
  const roofBlock = pickRoofBlock(roofPool, s.seed + 3);
  buildHippedRoof(b, {
    x0: wx0,
    y0: wy0,
    x1: wx1,
    y1: wy1,
    baseZ: wallZ1,
    overhang: 1,
    roofBlock,
    ridgeBlock: '切制花岗岩砖',
    maxZ: s.maxZ,
  });

  addFacadeIndustrialDetails(b, wx0, wy0, wx1, wy1, wallZ1, s.facing, {
    maxZ: s.maxZ,
    withPipe: false,
    withLamps: true,
    withSign: true,
  });
  addWallKineticCluster(b, wx0, wy0, wx1, wy1, wallZ1, s.facing, s.kinetic, s.rpm, s.maxZ, `p3-${s.seed}`);
};

/** 样板 4 · L 形错层双翼庭院作坊：2 层低矮花岗岩工坊翼 + 垂直相接的 3 层高阁楼翼，围出非对称露天齿轮货院 */
const buildProto4LShapeCourtyardWorkshop = (b: MechBuilder, s: PrototypeSlot): void => {
  const wx0 = s.x0 + 1;
  const wy0 = s.y0 + 1;
  const wx1 = s.x1 - 1;
  const wy1 = s.y1 - 1;
  const rw = wx1 - wx0;
  const rd = wy1 - wy0;
  if (rw < 9 || rd < 9) {
    buildProto2GraniteFlatTerrace(b, s);
    return;
  }

  // 主翼（高 3 层阁楼）+ 副翼（矮 2 层工坊）垂直交错成 L 形，空角留作露天机械庭院
  const flipX = s.seed % 2 === 1;
  const flipY = Math.floor(s.seed / 2) % 2 === 1;
  const splitX = wx0 + Math.floor(rw * 0.54);
  const splitY = wy0 + Math.floor(rd * 0.54);

  const tallPal = s.seed % 2 === 0 ? PALETTE_DRIPSTONE_OAK : PALETTE_BRICK_GRANITE_FACTORY;
  const lowPal = PALETTE_GRANITE_MASONRY;

  // 高翼（占全深或全宽的一侧）
  const tx0 = flipX ? splitX - 1 : wx0;
  const tx1 = flipX ? wx1 : splitX + 1;
  const ty0 = wy0;
  const ty1 = wy1;
  const tallSpan = tx1 - tx0;
  const tallRoofH = Math.max(2, Math.floor((tallSpan + 1) / 2));
  const tallWallZ = Math.max(8, Math.min(s.maxZ <= 15 ? 10 : 12 + (s.seed % 2), s.maxZ - tallRoofH));

  buildRecessedBuildingShell(b, {
    x0: tx0,
    y0: ty0,
    x1: tx1,
    y1: ty1,
    z0: 0,
    z1: tallWallZ,
    palette: tallPal,
    plinthH: 2,
    baySpan: 4,
    floorH: 4,
  });
  fillInteriorBacking(b, tx0, ty0, tx1, ty1, 2, tallWallZ - 1);
  buildStoneGableRoof(b, {
    x0: tx0,
    y0: ty0,
    x1: tx1,
    y1: ty1,
    baseZ: tallWallZ,
    ridgeAxis: 'y',
    overhang: 0,
    roofBlock: pickRoofBlock([...SLATE_ROOFS, '小花岗岩砖', '褐色陶瓦'], s.seed),
    trimBlock: '切制凝灰岩砖',
    gableWall: tallPal.wall,
    seed: s.seed,
    maxZ: s.maxZ,
  });

  // 低矮副翼（垂直延伸形成 L 形）
  const lx0 = flipX ? wx0 : splitX + 1;
  const lx1 = flipX ? splitX - 1 : wx1;
  const ly0 = flipY ? splitY : wy0;
  const ly1 = flipY ? wy1 : splitY;
  if (lx1 - lx0 >= 5 && ly1 - ly0 >= 5) {
    const lowWallZ = Math.min(7, s.maxZ - 3);
    buildRecessedBuildingShell(b, {
      x0: lx0,
      y0: ly0,
      x1: lx1,
      y1: ly1,
      z0: 0,
      z1: lowWallZ,
      palette: lowPal,
      plinthH: 2,
      baySpan: 4,
      floorH: 4,
    });
    fillInteriorBacking(b, lx0, ly0, lx1, ly1, 2, lowWallZ - 1);
    // 单坡披屋顶（Lean-to roof）靠在高翼侧墙上，极有错层作坊味道
    const leanMat = pickRoofBlock(WOOD_ROOFS, s.seed + 1);
    const leanSpan = lx1 - lx0;
    for (let step = 0; step < leanSpan; step++) {
      const x = flipX ? lx0 + step : lx1 - 1 - step;
      const dz = Math.min(2, Math.floor((step * 3) / Math.max(1, leanSpan)));
      const z = Math.min(lowWallZ + dz, s.maxZ - 1);
      b.fill(x, ly0, z, x + 1, ly1, z + 1, leanMat, flipX ? 'stairEast' : 'stairWest');
    }
  }

  // L 形围合出的露天小院：铺圆石/花岗岩 + 木桶货箱 + 露天齿轮架 + 暖灯柱
  const cy0 = flipY ? wy0 : splitY;
  const cy1 = flipY ? splitY : wy1;
  if (lx1 - lx0 >= 4 && cy1 - cy0 >= 4) {
    b.fill(lx0, cy0, 0, lx1, cy1, 1, '圆石');
    const mx = Math.floor((lx0 + lx1) / 2);
    const my = Math.floor((cy0 + cy1) / 2);
    b.model('捆扎纸箱', lx0 + 1, cy0 + 1, 1);
    b.model('木桶', lx0 + 2, cy0 + 1, 1);
    b.model('打包机', mx, my, 1);
    b.model('安山机壳', mx, my + 1, 1);
    b.model('安山机壳', mx, my + 1, 2);
    addGearPair(b, {
      x: mx,
      y: my + 1,
      z: 3,
      axis: 'y',
      offset: [1, 0, 1],
      driverSize: 'large',
      drivenSize: 'small',
      rpm: s.rpm,
      network: `p4-yard-${s.seed}`,
    });
    b.model('金属桁架柱', lx1 - 1, cy1 - 1, 1);
    b.model('金属桁架柱', lx1 - 1, cy1 - 1, 2);
    b.model('立灯笼', lx1 - 1, cy1 - 1, 3);
  }

  addFacadeIndustrialDetails(b, tx0, ty0, tx1, ty1, tallWallZ, s.facing, {
    maxZ: s.maxZ,
    withPipe: s.hero,
    withLamps: true,
    withGauge: true,
  });
};

/** 样板 5 · 孟莎折线顶商会楼（Mansard）：方解石/石灰岩/切制赭石砖 + 哥特拱窗 + 深板岩瓦/火山渣砖两段折线孟莎顶 + 突出老虎窗 */
const buildProto5MansardGuildHall = (b: MechBuilder, s: PrototypeSlot): void => {
  const wx0 = s.x0 + 1;
  const wy0 = s.y0 + 1;
  const wx1 = s.x1 - 1;
  const wy1 = s.y1 - 1;
  if (wx1 - wx0 < 7 || wy1 - wy0 < 7) return;

  const pal = GUILD_PALETTES[s.seed % GUILD_PALETTES.length]!;
  const mansardH = s.maxZ <= 15 ? 4 : 5;
  const wallZ1 = Math.max(8, Math.min(s.maxZ <= 15 ? 11 : 14 + (s.seed % 2), s.maxZ - mansardH));

  buildRecessedBuildingShell(b, {
    x0: wx0,
    y0: wy0,
    x1: wx1,
    y1: wy1,
    z0: 0,
    z1: wallZ1,
    palette: pal,
    plinthH: 3,
    baySpan: 4,
    floorH: 4,
  });
  fillInteriorBacking(b, wx0, wy0, wx1, wy1, 3, wallZ1 - 1);

  // 零铜！采用深板岩瓦 / 切制火山渣砖 / 切制花岗岩砖两段折线孟莎顶 + 切制花岗岩/黄铜檐口
  const mansardMat = pickRoofBlock(['深板岩瓦', '裂纹深板岩瓦', '切制火山渣砖', '切制花岗岩砖'], s.seed + 19);
  // 出檐倒梯托座
  for (let x = wx0 - 1; x <= wx1; x++) {
    b.set(x, wy0 - 1, wallZ1, '切制花岗岩砖', 'invStairNorth');
    b.set(x, wy1, wallZ1, '切制花岗岩砖', 'invStairSouth');
  }
  for (let y = wy0; y < wy1; y++) {
    b.set(wx0 - 1, y, wallZ1, '切制花岗岩砖', 'invStairEast');
    b.set(wx1, y, wallZ1, '切制花岗岩砖', 'invStairWest');
  }
  const steepH = mansardH - 2;
  for (let dz = 0; dz < steepH; dz++) {
    const z = wallZ1 + dz;
    const inset = dz >= 2 ? 1 : 0;
    const rx0 = wx0 + inset;
    const rx1 = wx1 - inset;
    const ry0 = wy0 + inset;
    const ry1 = wy1 - inset;
    b.fill(rx0, ry0, z, rx1, ry0 + 1, z + 1, mansardMat);
    b.fill(rx0, ry1 - 1, z, rx1, ry1, z + 1, mansardMat);
    b.fill(rx0, ry0 + 1, z, rx0 + 1, ry1 - 1, z + 1, mansardMat);
    b.fill(rx1 - 1, ry0 + 1, z, rx1, ry1 - 1, z + 1, mansardMat);
    if (rx1 - rx0 > 2 && ry1 - ry0 > 2) b.cuboid(rx0 + 1, ry0 + 1, z, rx1 - rx0 - 2, ry1 - ry0 - 2, 1, '深板岩');
  }
  // 孟莎陡坡开出突出老虎窗
  if (steepH >= 2) {
    const mx = Math.floor((wx0 + wx1) / 2);
    const my = Math.floor((wy0 + wy1) / 2);
    if (wx1 - wx0 >= 9) {
      b.clearBox(mx - 1, wy0, wallZ1, mx + 1, wy0 + 1, wallZ1 + 2);
      b.window({ x: mx - 1, y: wy0, z: wallZ1, facing: 'south', width: 2, height: 2, style: 'ornate' });
      b.clearBox(mx - 1, wy1 - 1, wallZ1, mx + 1, wy1, wallZ1 + 2);
      b.window({ x: mx - 1, y: wy1 - 1, z: wallZ1, facing: 'north', width: 2, height: 2, style: 'ornate' });
    }
    if (wy1 - wy0 >= 9) {
      b.clearBox(wx0, my - 1, wallZ1, wx0 + 1, my + 1, wallZ1 + 2);
      b.window({ x: wx0, y: my - 1, z: wallZ1, facing: 'west', width: 2, height: 2, style: 'ornate' });
      b.clearBox(wx1 - 1, my - 1, wallZ1, wx1, my + 1, wallZ1 + 2);
      b.window({ x: wx1 - 1, y: my - 1, z: wallZ1, facing: 'east', width: 2, height: 2, style: 'ornate' });
    }
  }
  // 顶冠收口（深板岩瓦平冠 + 黄铜/花岗岩饰边 + 小天窗脊）
  const capZ = wallZ1 + steepH;
  const cx0 = wx0 + 1;
  const cx1 = wx1 - 1;
  const cy0 = wy0 + 1;
  const cy1 = wy1 - 1;
  if (cx1 - cx0 >= 4 && cy1 - cy0 >= 4 && capZ < s.maxZ) {
    b.fill(cx0, cy0, capZ, cx1, cy1, capZ + 1, '深板岩瓦');
    const rimMat: MechBlockName = s.zone === 'brassGuild' ? '黄铜机壳' : '切制花岗岩砖';
    b.fill(cx0, cy0, capZ, cx1, cy0 + 1, capZ + 1, rimMat);
    b.fill(cx0, cy1 - 1, capZ, cx1, cy1, capZ + 1, rimMat);
    b.fill(cx0, cy0 + 1, capZ, cx0 + 1, cy1 - 1, capZ + 1, rimMat);
    b.fill(cx1 - 1, cy0 + 1, capZ, cx1, cy1 - 1, capZ + 1, rimMat);
    if (capZ + 1 < s.maxZ && cx1 - cx0 >= 6 && cy1 - cy0 >= 6) {
      b.fill(cx0 + 2, cy0 + 2, capZ + 1, cx1 - 2, cy1 - 2, capZ + 2, '裂纹深板岩瓦', 'slabBottom');
    }
  }

  addFacadeIndustrialDetails(b, wx0, wy0, wx1, wy1, wallZ1, s.facing, {
    maxZ: s.maxZ,
    withPipe: s.hero,
    withLamps: true,
    withSign: true,
    withGauge: true,
  });
  addWallKineticCluster(b, wx0, wy0, wx1, wy1, wallZ1, s.facing, s.kinetic === 'none' ? 'brassArm' : s.kinetic, s.rpm, s.maxZ, `p5-${s.seed}`);
};

/** 样板 6 · 阶梯山墙联排商铺（荷兰式 Crow-Step Gable）：同地块紧拼 2~3 栋窄面宽、高低错落、异色石砖的阶梯山墙联排 */
const buildProto6CrowStepRowhouses = (b: MechBuilder, s: PrototypeSlot): void => {
  const wx0 = s.x0 + 1;
  const wy0 = s.y0 + 1;
  const wx1 = s.x1 - 1;
  const wy1 = s.y1 - 1;
  const alongX = s.facing === 'north' || s.facing === 'south';
  const frontage = alongX ? wx1 - wx0 : wy1 - wy0;
  const depth = alongX ? wy1 - wy0 : wx1 - wx0;
  if (frontage < 10 || depth < 6) {
    buildProto1SteepSlateHalfTimber(b, s);
    return;
  }

  const unitCount = frontage >= 16 ? 3 : 2;
  const unitSpan = Math.floor(frontage / unitCount);
  const rowPalettes: readonly ArchitecturePalette[] = [
    PALETTE_GRANITE_MASONRY,
    PALETTE_BRICK_GRANITE_FACTORY,
    PALETTE_DRIPSTONE_OAK,
    PALETTE_LIMESTONE_GRANITE,
    PALETTE_OCHRUM_GUILD,
    PALETTE_DIORITE_HALFTIMBER,
    PALETTE_MUD_PACKED,
  ];
  const heightOffsets = [0, 2, -1];

  for (let i = 0; i < unitCount; i++) {
    const u0 = (alongX ? wx0 : wy0) + i * unitSpan;
    const u1 = i === unitCount - 1 ? (alongX ? wx1 : wy1) : u0 + unitSpan;
    const ux0 = alongX ? u0 : wx0;
    const ux1 = alongX ? u1 : wx1;
    const uy0 = alongX ? wy0 : u0;
    const uy1 = alongX ? wy1 : u1;
    const uw = u1 - u0;
    if (uw < 5) continue;

    const pal = rowPalettes[(s.seed + i * 2) % rowPalettes.length]!;
    const roofSteps = Math.max(2, Math.floor((uw + 1) / 2));
    // 阶梯山墙高出屋脊 1 格作为立面剪影，因此 wallZ1 预留 roofSteps + 1
    const baseWall = s.maxZ <= 15 ? 9 : 11;
    const wallZ1 = Math.max(7, Math.min(baseWall + heightOffsets[i % 3]!, s.maxZ - roofSteps - 1));

    buildRecessedBuildingShell(b, {
      x0: ux0,
      y0: uy0,
      x1: ux1,
      y1: uy1,
      z0: 0,
      z1: wallZ1,
      palette: pal,
      plinthH: 2,
      baySpan: Math.min(4, Math.max(3, uw - 2)),
      floorH: 4,
    });
    fillInteriorBacking(b, ux0, uy0, ux1, uy1, 2, wallZ1 - 1);

    // 屋脊垂直于临街面，让荷兰式阶梯山墙正对街道展示！
    const roofMat = pickRoofBlock(ALL_SURVIVAL_ROOFS, s.seed + i * 5);
    buildStoneGableRoof(b, {
      x0: ux0,
      y0: uy0,
      x1: ux1,
      y1: uy1,
      baseZ: wallZ1,
      ridgeAxis: alongX ? 'y' : 'x',
      overhang: 0,
      roofBlock: roofMat,
      trimBlock: pal.plinth,
      gableWall: pal.wall,
      seed: s.seed + i * 11,
      maxZ: s.maxZ - 1,
    });

    // 标志性荷兰阶梯山墙女儿墙（Crow-Step Gable：沿两头山墙面逐级向上阶梯收分 + 石半砖压顶）
    const capMat: MechBlockName = i % 2 === 0 ? '切制花岗岩砖' : '切制凝灰岩砖';
    for (let step = 0; step < roofSteps; step++) {
      const z = wallZ1 + step;
      if (z >= s.maxZ) break;
      const a = u0 + step;
      const c = u1 - 1 - step;
      if (a > c) break;
      if (alongX) {
        for (const fy of [uy0, uy1 - 1]) {
          b.fill(a, fy, z, c + 1, fy + 1, z + 1, pal.wall);
          if (z + 1 < s.maxZ) {
            b.set(a, fy, z + 1, capMat, 'slabBottom');
            b.set(c, fy, z + 1, capMat, 'slabBottom');
          }
        }
      } else {
        for (const fx of [ux0, ux1 - 1]) {
          b.fill(fx, a, z, fx + 1, c + 1, z + 1, pal.wall);
          if (z + 1 < s.maxZ) {
            b.set(fx, a, z + 1, capMat, 'slabBottom');
            b.set(fx, c, z + 1, capMat, 'slabBottom');
          }
        }
      }
    }

    if (i === 0) {
      addFacadeIndustrialDetails(b, ux0, uy0, ux1, uy1, wallZ1, s.facing, {
        maxZ: s.maxZ,
        withPipe: s.hero,
        withLamps: true,
        withSign: true,
      });
    }
  }

  addWallKineticCluster(b, wx0, wy0, wx1, wy1, Math.min(10, s.maxZ - 3), s.facing, s.kinetic, s.rpm, s.maxZ, `p6-${s.seed}`);
};

/** 样板 7 · 弧形筒顶重工仓库（Barrel-Vault）：凝灰岩/深板岩圆石/花岗岩扶壁墙 + 多级阶梯拱形圆筒屋顶 + 装卸雨棚吊架 */
const buildProto7BarrelVaultWarehouse = (b: MechBuilder, s: PrototypeSlot): void => {
  const wx0 = s.x0 + 1;
  const wy0 = s.y0 + 1;
  const wx1 = s.x1 - 1;
  const wy1 = s.y1 - 1;
  if (wx1 - wx0 < 7 || wy1 - wy0 < 7) return;

  const pal = HEAVY_PALETTES[mixSeed(s.seed, 23) % HEAVY_PALETTES.length]!;
  const vaultAxis: 'x' | 'y' = wx1 - wx0 >= wy1 - wy0 ? 'x' : 'y';
  const span = vaultAxis === 'x' ? wy1 - wy0 : wx1 - wx0;
  const vaultH = Math.min(5, Math.max(3, Math.floor(span / 2.6)));
  const wallZ1 = Math.max(7, Math.min(s.maxZ <= 15 ? 10 : 12 + (s.seed % 3), s.maxZ - vaultH));

  buildRecessedBuildingShell(b, {
    x0: wx0,
    y0: wy0,
    x1: wx1,
    y1: wy1,
    z0: 0,
    z1: wallZ1,
    palette: pal,
    plinthH: 3,
    baySpan: 4,
    floorH: 4,
  });
  fillInteriorBacking(b, wx0, wy0, wx1, wy1, 3, wallZ1 - 1);

  // 外侧厚重石扶壁（突出在 [s.x0, s.x1)×[s.y0, s.y1) 内，绝不越出地块！）
  const buttressMat: MechBlockName = s.seed % 2 === 0 ? '切制花岗岩砖' : '深板岩圆石';
  if (vaultAxis === 'x') {
    for (let x = wx0 + 2; x < wx1 - 1; x += 4) {
      b.fill(x, s.y0, 0, x + 1, s.y0 + 1, wallZ1 - 2, buttressMat);
      b.set(x, s.y0, wallZ1 - 2, buttressMat, 'stairNorth');
      b.fill(x, s.y1 - 1, 0, x + 1, s.y1, wallZ1 - 2, buttressMat);
      b.set(x, s.y1 - 1, wallZ1 - 2, buttressMat, 'stairSouth');
    }
  } else {
    for (let y = wy0 + 2; y < wy1 - 1; y += 4) {
      b.fill(s.x0, y, 0, s.x0 + 1, y + 1, wallZ1 - 2, buttressMat);
      b.set(s.x0, y, wallZ1 - 2, buttressMat, 'stairEast');
      b.fill(s.x1 - 1, y, 0, s.x1, y + 1, wallZ1 - 2, buttressMat);
      b.set(s.x1 - 1, y, wallZ1 - 2, buttressMat, 'stairWest');
    }
  }

  // 弧形筒顶（Barrel Vault）：下陡（整块肩部）→ 中 45°（楼梯）→ 上缓（台阶拱顶）形成明显圆弧轮廓
  const vaultMat = pickRoofBlock(['深板岩瓦', '切制花岗岩砖', '切制火山渣砖', '褐色陶瓦', '深橡木板', '泥砖'], s.seed + 29);
  const half = (span - 1) / 2;
  for (let i = 0; i < span; i++) {
    const norm = Math.abs(i - half) / Math.max(1, half); // 0 = 穹顶心, 1 = 墙沿
    const arcZ = Math.sqrt(Math.max(0, 1 - norm * norm * 0.92)) * (vaultH - 0.5);
    const iz = Math.min(vaultH - 1, Math.floor(arcZ));
    const frac = arcZ - iz;
    const z = wallZ1 + iz;
    if (z >= s.maxZ) continue;
    const shape =
      norm < 0.28
        ? frac >= 0.45
          ? 'full'
          : 'slabBottom'
        : vaultAxis === 'x'
          ? i < half
            ? 'stairNorth'
            : 'stairSouth'
          : i < half
            ? 'stairEast'
            : 'stairWest';
    if (vaultAxis === 'x') {
      const y = wy0 + i;
      b.fill(wx0, y, z, wx1, y + 1, z + 1, vaultMat, shape);
      if (iz > 0) {
        b.fill(wx0, y, wallZ1, wx0 + 1, y + 1, z, pal.wall);
        b.fill(wx1 - 1, y, wallZ1, wx1, y + 1, z, pal.wall);
      }
    } else {
      const x = wx0 + i;
      b.fill(x, wy0, z, x + 1, wy1, z + 1, vaultMat, shape);
      if (iz > 0) {
        b.fill(x, wy0, wallZ1, x + 1, wy0 + 1, z, pal.wall);
        b.fill(x, wy1 - 1, wallZ1, x + 1, wy1, z, pal.wall);
      }
    }
  }

  // 山墙端装卸悬臂滑轮架与货垛（在 [s.x0,s.x1)×[s.y0,s.y1) 内）
  const mx = Math.floor((wx0 + wx1) / 2);
  const my = Math.floor((wy0 + wy1) / 2);
  const hoistZ = Math.min(wallZ1 - 1, s.maxZ - 1);
  if (vaultAxis === 'x') {
    const hx = s.facing === 'west' ? s.x0 : s.x1 - 1;
    b.model('龙门轴端', hx, my, hoistZ);
    b.model('锁链', hx, my, hoistZ - 1);
    b.model('捆扎纸箱', hx, my, hoistZ - 2);
    b.model('木桶', hx, my - 1, 1);
    b.model('捆扎纸箱', hx, my + 1, 1);
  } else {
    const hy = s.facing === 'south' ? s.y0 : s.y1 - 1;
    b.model('龙门轴端', mx, hy, hoistZ);
    b.model('锁链', mx, hy, hoistZ - 1);
    b.model('捆扎纸箱', mx, hy, hoistZ - 2);
    b.model('木桶', mx - 1, hy, 1);
    b.model('捆扎纸箱', mx + 1, hy, 1);
  }

  addWallKineticCluster(b, wx0, wy0, wx1, wy1, wallZ1, s.facing, s.kinetic, s.rpm, s.maxZ, `p7-${s.seed}`);
};

/** 样板 8 · 红砖/花岗岩锯齿天窗蒸汽铸造厂（深板岩瓦/火山渣锯齿顶 + 30~38m 烟囱 + 仅锅炉罐与管用铜！） */
const buildProto8SawtoothSteamFoundry = (
  b: MechBuilder,
  s: PrototypeSlot,
  opts?: { chimneyHeight?: number; withAnimatedBoiler?: boolean; boilerSide?: Cardinal; repeatAxis?: 'x' | 'y' },
): void => {
  const wx0 = s.x0 + 1;
  const wy0 = s.y0 + 1;
  const wx1 = s.x1 - 1;
  const wy1 = s.y1 - 1;
  if (wx1 - wx0 < 8 || wy1 - wy0 < 8) {
    buildProto2GraniteFlatTerrace(b, s);
    return;
  }

  const pal = s.seed % 3 === 0 ? PALETTE_GRANITE_MASONRY : PALETTE_BRICK_GRANITE_FACTORY;
  const repeatAxis = opts?.repeatAxis ?? (wy1 - wy0 >= wx1 - wx0 ? 'y' : 'x');
  const wallZ1 = Math.max(9, Math.min(s.hero ? 15 : 13, s.maxZ - 4));

  buildRecessedBuildingShell(b, {
    x0: wx0,
    y0: wy0,
    x1: wx1,
    y1: wy1,
    z0: 0,
    z1: wallZ1,
    palette: pal,
    plinthH: 3,
    baySpan: 5,
    floorH: 5,
  });
  fillInteriorBacking(b, wx0, wy0, wx1, wy1, 3, wallZ1 - 1);

  const sawX1 = repeatAxis === 'x' ? wx0 + Math.floor((wx1 - wx0) / 6) * 6 : wx1;
  const sawY1 = repeatAxis === 'y' ? wy0 + Math.floor((wy1 - wy0) / 6) * 6 : wy1;
  const sawMat: MechBlockName = s.seed % 3 === 0 ? '切制火山渣砖' : s.seed % 3 === 1 ? '深板岩瓦' : '小花岗岩砖';
  buildStoneSawtoothRoof(b, {
    x0: wx0,
    y0: wy0,
    x1: Math.max(wx0 + 6, sawX1),
    y1: Math.max(wy0 + 6, sawY1),
    baseZ: wallZ1,
    baySpan: 6,
    repeatAxis,
    roofBlock: sawMat,
    gableWall: pal.wall,
    maxZ: s.maxZ,
  });
  if (repeatAxis === 'y' && sawY1 < wy1) b.fill(wx0, sawY1, wallZ1, wx1, wy1, wallZ1 + 1, '深板岩瓦', 'slabBottom');
  if (repeatAxis === 'x' && sawX1 < wx1) b.fill(sawX1, wy0, wallZ1, wx1, wy1, wallZ1 + 1, '深板岩瓦', 'slabBottom');

  // 红砖/花岗岩高耸烟囱（30~38m 锚定全城天际线，严守 maxZ）
  const chimneyH = Math.min(opts?.chimneyHeight ?? 32 + (s.seed % 6), s.maxZ);
  if (chimneyH >= wallZ1 + 6) {
    const chX = s.seed % 2 === 0 ? wx0 + 1 : wx1 - 3;
    const chY = wy1 - 3;
    buildChimneyStack(b, chX, chY, 0, chimneyH, s.seed % 3 === 0 ? '切制花岗岩砖' : '砖块');
  }

  addFacadeIndustrialDetails(b, wx0, wy0, wx1, wy1, wallZ1, s.facing, {
    maxZ: s.maxZ,
    withPipe: true,
    withLamps: true,
    withGauge: true,
  });
  addWallKineticCluster(b, wx0, wy0, wx1, wy1, wallZ1, s.facing, 'flywheel', s.rpm, s.maxZ, `p8-${s.seed}`);

  // 墙外铜蒸汽锅炉（铜材质只用于真实蒸汽锅炉罐与蒸汽管！）
  if (opts?.boilerSide) {
    const side = opts.boilerSide;
    const bx = side === 'east' ? wx1 + 1 : side === 'west' ? wx0 - 3 : Math.floor((wx0 + wx1) / 2) - 1;
    const by = side === 'north' ? wy1 + 1 : side === 'south' ? wy0 - 3 : Math.floor((wy0 + wy1) / 2) - 1;
    if (opts.withAnimatedBoiler) {
      buildSteamBoilerUnit(b, {
        x: bx,
        y: by,
        z: 1,
        size: 2,
        height: 5,
        engineFacing: side,
        rpm: 40,
        network: `p8-boiler-${s.seed}`,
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

/** 样板 9 · 悬挑骑楼街市铺（Jetty Arcade）：底层内收石拱柱廊 + 彩色条纹遮阳棚与货摊 + 上层外挑 1 格半木灰泥楼 + 暖坡顶 */
const buildProto9JettyArcadeShop = (b: MechBuilder, s: PrototypeSlot): void => {
  // 底层内收 1 格腾出骑楼拱廊，上层向外悬挑 1 格但仍严格收在 [s.x0, s.x1)×[s.y0, s.y1) 内！
  const alongX = s.facing === 'north' || s.facing === 'south';
  const gx0 = s.facing === 'west' ? s.x0 + 2 : s.x0 + 1;
  const gx1 = s.facing === 'east' ? s.x1 - 2 : s.x1 - 1;
  const gy0 = s.facing === 'south' ? s.y0 + 2 : s.y0 + 1;
  const gy1 = s.facing === 'north' ? s.y1 - 2 : s.y1 - 1;
  if (gx1 - gx0 < 5 || gy1 - gy0 < 5) {
    buildProto1SteepSlateHalfTimber(b, s);
    return;
  }

  // 上层外框向临街侧悬挑 1 格
  const ux0 = s.facing === 'west' ? s.x0 + 1 : gx0;
  const ux1 = s.facing === 'east' ? s.x1 - 1 : gx1;
  const uy0 = s.facing === 'south' ? s.y0 + 1 : gy0;
  const uy1 = s.facing === 'north' ? s.y1 - 1 : gy1;

  const upperPalettes: readonly ArchitecturePalette[] = [
    PALETTE_DIORITE_HALFTIMBER,
    PALETTE_SANDSTONE_TIMBER,
    PALETTE_TERRACOTTA_PLASTER,
    PALETTE_MUD_PACKED,
    PALETTE_LIMESTONE_GRANITE,
  ];
  const pal = upperPalettes[s.seed % upperPalettes.length]!;
  const ridgeAxis: 'x' | 'y' = ux1 - ux0 >= uy1 - uy0 ? 'x' : 'y';
  const span = ridgeAxis === 'x' ? uy1 - uy0 : ux1 - ux0;
  const roofSteps = Math.max(2, Math.floor((span + 1) / 2));
  const wallZ1 = Math.max(9, Math.min(s.maxZ <= 15 ? 10 : 12 + (s.seed % 2), s.maxZ - roofSteps));

  // 1. 底层内收店面实墙（z = 0..4）+ 临街深花岗岩石柱廊（z = 0..4）
  b.fill(gx0, gy0, 0, gx1, gy1, 4, '切制花岗岩砖');
  fillInteriorBacking(b, gx0, gy0, gx1, gy1, 1, 4);
  const arcadeCoord = s.facing === 'west' ? ux0 : s.facing === 'east' ? ux1 - 1 : s.facing === 'south' ? uy0 : uy1 - 1;
  const awningCoord = s.facing === 'west' ? s.x0 : s.facing === 'east' ? s.x1 - 1 : s.facing === 'south' ? s.y0 : s.y1 - 1;
  const lo = alongX ? ux0 : uy0;
  const hi = alongX ? ux1 : uy1;

  // 柱廊立柱与骑楼拱梁 + 货摊木桶
  for (let u = lo; u < hi; u++) {
    const isPier = u === lo || u === hi - 1 || (u - lo) % 3 === 0;
    const px = alongX ? u : arcadeCoord;
    const py = alongX ? arcadeCoord : u;
    if (isPier) {
      b.fill(px, py, 0, px + 1, py + 1, 4, '切制花岗岩砖');
    } else {
      // 骑楼拱顶横梁 + 廊下木桶货箱
      b.set(px, py, 3, '去皮深橡横梁X');
      if ((u - lo) % 3 === 1) b.model('木桶', px, py, 1);
      else if ((u - lo) % 3 === 2) b.model('捆扎纸箱', px, py, 1);
    }
  }

  // 2. 彩色条纹集市遮阳棚（沿临街外沿 z = 3，零侵占外部车道！）
  const awningColors: readonly MechBlockName[] = ['红色羊毛', '蓝色羊毛', '橙色羊毛', '黄色羊毛'];
  const stripeColor = awningColors[s.seed % awningColors.length]!;
  for (let u = lo + 1; u < hi - 1; u++) {
    const ax = alongX ? u : awningCoord;
    const ay = alongX ? awningCoord : u;
    const wool = (u - lo) % 2 === 0 ? stripeColor : '白色羊毛';
    const stairShape =
      s.facing === 'north'
        ? 'stairSouth'
        : s.facing === 'south'
          ? 'stairNorth'
          : s.facing === 'east'
            ? 'stairWest'
            : 'stairEast';
    b.set(ax, ay, 3, wool, stairShape);
  }

  // 3. 悬挑上层（z = 4..wallZ1）：木构退台大窗，悬出 1 格压在骑楼柱廊之上
  buildRecessedBuildingShell(b, {
    x0: ux0,
    y0: uy0,
    x1: ux1,
    y1: uy1,
    z0: 4,
    z1: wallZ1,
    palette: pal,
    plinthH: 1,
    baySpan: 4,
    floorH: 4,
  });
  fillInteriorBacking(b, ux0, uy0, ux1, uy1, 4, wallZ1 - 1);

  // 4. 暖陶瓦/实木/深板岩坡顶（overhang = 0 严格锁在悬挑外框内）
  const roofMat = pickRoofBlock([...WARM_TILE_ROOFS, ...WOOD_ROOFS, '深板岩瓦'], s.seed + 7);
  buildStoneGableRoof(b, {
    x0: ux0,
    y0: uy0,
    x1: ux1,
    y1: uy1,
    baseZ: wallZ1,
    ridgeAxis,
    overhang: 0,
    roofBlock: roofMat,
    trimBlock: '深橡木板',
    gableWall: pal.wall,
    seed: s.seed + 7,
    maxZ: s.maxZ,
  });

  // 悬挑上层正立面加暖灯与齿轮机械
  addWallKineticCluster(b, ux0, uy0, ux1, uy1, wallZ1, s.facing, s.kinetic === 'workshopBay' ? 'gears' : s.kinetic, s.rpm, s.maxZ, `p9-${s.seed}`);
};

/** 样板 10 · 阶梯收分磨坊/蓄水塔楼（零铜顶！含 10A 风车磨坊塔 与 10B 工业高架木箍蓄水塔双形态） */
const buildProto10TaperedMillWaterTower = (b: MechBuilder, s: PrototypeSlot): void => {
  const cx = Math.floor((s.x0 + s.x1) / 2);
  const cy = Math.floor((s.y0 + s.y1) / 2);
  const half = Math.min(5, Math.floor(Math.min(s.x1 - s.x0, s.y1 - s.y0) / 2) - 2);
  if (half < 3) {
    buildProto2GraniteFlatTerrace(b, s);
    return;
  }

  const variant = s.towerVariant ?? (s.seed % 2 === 0 ? 'waterTank' : 'windmill');
  const shaftMat: MechBlockName = s.seed % 3 === 0 ? '切制花岗岩砖' : s.seed % 3 === 1 ? '切制凝灰岩砖' : '切制滴水石砖';
  const baseMat: MechBlockName = s.seed % 2 === 0 ? '深板岩圆石' : '切制花岗岩砖';

  if (variant === 'waterTank') {
    // 10B · 阶梯收分石基 + 铁箍实木高架蓄水塔（22~27m，打破天际线！）
    const stoneH = Math.min(14, s.maxZ - 10);
    // 底层宽石座（0..5）
    b.fill(cx - half, cy - half, 0, cx + half, cy + half, 5, baseMat);
    // 中段收分 1 格石塔身（5..stoneH）
    const sh = Math.max(2, half - 1);
    b.fill(cx - sh, cy - sh, 5, cx + sh, cy + sh, stoneH, shaftMat);
    for (const [px, py] of [[cx - sh, cy - sh], [cx + sh - 1, cy - sh], [cx - sh, cy + sh - 1], [cx + sh - 1, cy + sh - 1]] as const) {
      b.fill(px, py, 5, px + 1, py + 1, stoneH, '深板岩砖混裂');
    }
    // 木桁架支撑层（stoneH..stoneH+2）
    const tankZ0 = stoneH + 2;
    for (const [px, py] of [[cx - sh, cy - sh], [cx + sh - 1, cy - sh], [cx - sh, cy + sh - 1], [cx + sh - 1, cy + sh - 1]] as const) {
      b.fill(px, py, stoneH, px + 1, py + 1, tankZ0, '去皮深橡立柱');
    }
    b.fill(cx - sh, cy - sh, tankZ0 - 1, cx + sh, cy + sh, tankZ0, '深橡木板');
    // 外挑铁箍实木大水箱（tankZ0..tankZ0+5）
    const th = half;
    const tankTop = Math.min(tankZ0 + 5, s.maxZ - 3);
    b.fill(cx - th, cy - th, tankZ0, cx + th, cy + th, tankTop, s.seed % 2 === 0 ? '云杉木板' : '橡木木板');
    // 两道工业铁紧箍
    for (const hz of [tankZ0 + 1, tankTop - 2]) {
      if (hz >= tankZ0 && hz < tankTop) {
        b.fill(cx - th, cy - th, hz, cx + th, cy - th + 1, hz + 1, '工业铁块');
        b.fill(cx - th, cy + th - 1, hz, cx + th, cy + th, hz + 1, '工业铁块');
        b.fill(cx - th, cy - th + 1, hz, cx - th + 1, cy + th - 1, hz + 1, '工业铁块');
        b.fill(cx + th - 1, cy - th + 1, hz, cx + th, cy + th - 1, hz + 1, '工业铁块');
      }
    }
    // 锥形深板岩瓦帽顶（零铜！）
    buildHippedRoof(b, {
      x0: cx - th,
      y0: cy - th,
      x1: cx + th,
      y1: cy + th,
      baseZ: tankTop,
      overhang: 1,
      roofBlock: '深板岩瓦',
      ridgeBlock: '切制花岗岩砖',
      maxZ: s.maxZ,
    });
    // 塔侧立管输水 + 泵水转轴
    for (let z = 1; z < tankZ0; z++) {
      b.model(z % 4 === 1 ? '铜管节' : '蒸汽哨管', cx, cy - sh - 1, z);
    }
    addShaftRun(b, {
      from: [cx + sh, cy, 3],
      to: [cx + sh, cy, stoneH],
      axis: 'z',
      rpm: s.rpm,
      bracketEvery: 4,
      cogIndices: [3, 7],
      network: `p10-water-${s.seed}`,
    });
    return;
  }

  // 10A · 阶梯收分石基木阁风车磨坊塔（深板岩瓦/花岗岩砖陡坡尖顶，零铜！）
  const wallTopZ = Math.min(25, s.maxZ - 11);
  // 宽石座（0..6）
  b.fill(cx - half - 1, cy - half - 1, 0, cx + half + 1, cy + half + 1, 6, baseMat);
  // 中段石塔（6..16）
  b.fill(cx - half, cy - half, 6, cx + half, cy + half, 16, shaftMat);
  // 上段略收分的木构磨坊阁楼（16..wallTopZ）
  const uh = Math.max(3, half - 1);
  b.fill(cx - uh, cy - uh, 16, cx + uh, cy + uh, wallTopZ, s.seed % 2 === 0 ? '切制闪长岩砖' : '切制花岗岩砖');
  for (const [px, py] of [[cx - uh, cy - uh], [cx + uh - 1, cy - uh], [cx - uh, cy + uh - 1], [cx + uh - 1, cy + uh - 1]] as const) {
    b.fill(px, py, 16, px + 1, py + 1, wallTopZ, '去皮深橡立柱');
  }
  for (const bz of [11, 16, 21]) {
    if (bz >= wallTopZ) continue;
    const bh = bz < 16 ? half : uh;
    b.fill(cx - bh, cy - bh, bz, cx + bh, cy + bh, bz + 1, '切制凝灰岩砖');
  }
  // 塔身四面开哥特拱窗
  for (const wz of [12, 18]) {
    if (wz + 3 >= wallTopZ) continue;
    const bh = wz < 16 ? half : uh;
    b.clearBox(cx - 1, cy - bh, wz, cx + 1, cy - bh + 1, wz + 3);
    b.window({ x: cx - 1, y: cy - bh, z: wz, facing: 'south', width: 2, height: 3, style: 'ornate' });
    b.clearBox(cx - 1, cy + bh - 1, wz, cx + 1, cy + bh, wz + 3);
    b.window({ x: cx - 1, y: cy + bh - 1, z: wz, facing: 'north', width: 2, height: 3, style: 'ornate' });
    b.clearBox(cx - bh, cy - 1, wz, cx - bh + 1, cy + 1, wz + 3);
    b.window({ x: cx - bh, y: cy - 1, z: wz, facing: 'west', width: 2, height: 3, style: 'ornate' });
    b.clearBox(cx + bh - 1, cy - 1, wz, cx + bh, cy + 1, wz + 3);
    b.window({ x: cx + bh - 1, y: cy - 1, z: wz, facing: 'east', width: 2, height: 3, style: 'ornate' });
  }
  fillInteriorBacking(b, cx - uh, cy - uh, cx + uh, cy + uh, 6, wallTopZ - 1);

  // 陡坡深板岩瓦 / 花岗岩砖四坡尖顶（零铜！）
  const spireMat: MechBlockName = s.seed % 3 === 0 ? '切制花岗岩砖' : '深板岩瓦';
  const spireAlt: MechBlockName = spireMat === '深板岩瓦' ? '裂纹深板岩瓦' : '小花岗岩砖';
  let z = wallTopZ;
  for (let r = uh + 1; r >= 1 && z + 1 < s.maxZ; r--, z += 2) {
    const rx0 = cx - r;
    const rx1 = cx + r;
    const ry0 = cy - r;
    const ry1 = cy + r;
    b.fill(rx0, ry0, z, rx1, ry1, z + 1, r % 2 === 0 ? spireMat : spireAlt);
    for (let x = rx0; x < rx1; x++) {
      b.set(x, ry0, z + 1, spireMat, 'stairNorth');
      b.set(x, ry1 - 1, z + 1, spireMat, 'stairSouth');
    }
    for (let y = ry0 + 1; y < ry1 - 1; y++) {
      b.set(rx0, y, z + 1, spireMat, 'stairEast');
      b.set(rx1 - 1, y, z + 1, spireMat, 'stairWest');
    }
  }
  if (z + 2 <= s.maxZ) {
    b.fill(cx - 1, cy - 1, z, cx + 1, cy + 1, z + 1, '深橡木板');
    b.model('金属桁架柱', cx, cy, z + 1);
  }

  // 风车帆轮（置于塔面外 1 格，下沿高于周边屋顶）
  const wmZ = wallTopZ - 3;
  const radius = Math.abs(s.rpm) <= 5.5 ? 8 : 7;
  const wmX = s.facing === 'east' ? cx + uh + 1 : s.facing === 'west' ? cx - uh - 2 : cx;
  const wmY = s.facing === 'north' ? cy + uh + 1 : s.facing === 'south' ? cy - uh - 2 : cy;
  const hubX = s.facing === 'east' ? cx + uh : s.facing === 'west' ? cx - uh - 1 : cx;
  const hubY = s.facing === 'north' ? cy + uh : s.facing === 'south' ? cy - uh - 1 : cy;
  b.model('风车轴承', hubX, hubY, wmZ);
  b.windmill({
    x: wmX,
    y: wmY,
    z: wmZ,
    facing: s.facing,
    radius,
    rpm: s.rpm,
    blades: 4,
    sailWidth: 2,
    network: `p10-windmill-${s.seed}`,
  });
  const shaftX = s.facing === 'east' || s.facing === 'west' ? cx : cx + half;
  const shaftY = s.facing === 'east' || s.facing === 'west' ? cy - half - 1 : cy;
  addShaftRun(b, {
    from: [shaftX, shaftY, 3],
    to: [shaftX, shaftY, wmZ],
    axis: 'z',
    rpm: s.rpm * 2,
    bracketEvery: 5,
    largeCogIndices: [2, 8],
    cogIndices: [5, 11],
    network: `p10-windmill-${s.seed}`,
  });
};

/** 统一分发建造 10 种样板房 */
const buildPrototypeSlot = (
  b: MechBuilder,
  slot: PrototypeSlot,
  foundryOpts?: { chimneyHeight?: number; withAnimatedBoiler?: boolean; boilerSide?: Cardinal; repeatAxis?: 'x' | 'y' },
): void => {
  switch (slot.kind) {
    case 'steepSlateHalfTimber':
      buildProto1SteepSlateHalfTimber(b, slot);
      break;
    case 'graniteFlatTerrace':
      buildProto2GraniteFlatTerrace(b, slot);
      break;
    case 'hippedGraniteTownhouse':
      buildProto3HippedGraniteTownhouse(b, slot);
      break;
    case 'lShapeCourtyardWorkshop':
      buildProto4LShapeCourtyardWorkshop(b, slot);
      break;
    case 'mansardGuildHall':
      buildProto5MansardGuildHall(b, slot);
      break;
    case 'crowStepRowhouses':
      buildProto6CrowStepRowhouses(b, slot);
      break;
    case 'barrelVaultWarehouse':
      buildProto7BarrelVaultWarehouse(b, slot);
      break;
    case 'sawtoothSteamFoundry':
      buildProto8SawtoothSteamFoundry(b, slot, foundryOpts);
      break;
    case 'jettyArcadeShop':
      buildProto9JettyArcadeShop(b, slot);
      break;
    case 'taperedMillWaterTower':
      buildProto10TaperedMillWaterTower(b, slot);
      break;
  }
};

/** 工业绿化小公园（2 处）：切制花岗岩砖十字步道 + 铁栏杆 + 深板岩瓦/花岗岩机械水景凉亭 + 树木，零铜瓦零安山岩 */
const buildIndustrialPark = (b: MechBuilder, x0: number, y0: number, x1: number, y1: number, rand: Rng): void => {
  b.fill(x0, y0, 0, x1, y1, 1, '草方块');
  for (let x = x0; x < x1; x++) {
    for (const y of [y0, y1 - 1]) {
      b.set(x, y, 0, '切制凝灰岩砖');
      if (Math.abs(x - (x0 + x1) / 2) > 3) b.model('铁栏杆', x, y, 1);
    }
  }
  for (let y = y0 + 1; y < y1 - 1; y++) {
    for (const x of [x0, x1 - 1]) {
      b.set(x, y, 0, '切制凝灰岩砖');
      if (Math.abs(y - (y0 + y1) / 2) > 3) b.model('铁栏杆', x, y, 1);
    }
  }
  const cx = Math.floor((x0 + x1) / 2);
  const cy = Math.floor((y0 + y1) / 2);
  b.fill(cx - 2, y0, 0, cx + 2, y1, 1, '切制花岗岩砖');
  b.fill(x0, cy - 2, 0, x1, cy + 2, 1, '切制花岗岩砖');

  // 中央机械喷泉水景 + 深板岩瓦/花岗岩四角小亭
  b.fill(cx - 4, cy - 4, 0, cx + 4, cy + 4, 1, '切制凝灰岩砖');
  b.fill(cx - 3, cy - 3, 1, cx + 3, cy + 3, 2, '切制花岗岩砖');
  b.clearBox(cx - 2, cy - 2, 1, cx + 2, cy + 2, 2);
  b.water({ x0: cx - 2, x1: cx + 2, y0: cy - 2, y1: cy + 2, z: 1.75 });
  b.fill(cx - 1, cy - 1, 1, cx + 1, cy + 1, 4, '黄铜机壳');
  b.spinner({ part: '大齿轮', x: cx, y: cy, z: 4, axis: 'z', rpm: 10, network: `park-${x0}-${y0}` });
  for (const [px, py] of [[cx - 3, cy - 3], [cx + 2, cy - 3], [cx - 3, cy + 2], [cx + 2, cy + 2]] as const) {
    for (let z = 2; z <= 5; z++) b.model('金属桁架柱', px, py, z);
    b.model('吊灯笼', px, py, 5);
  }
  b.fill(cx - 3, cy - 3, 6, cx + 3, cy + 3, 7, '深板岩瓦', 'slabBottom');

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

// ---------- 五、全城 76 街区确定性混搭调度器（相邻地块绝不排排复制同款样板） ----------

/** 从候选样板池里按确定性 2D 混合哈希挑选，且主动避开相邻街区样板 */
const pickDistinctPrototype = (
  pool: readonly DistrictPrototypeKind[],
  seed: number,
  avoidA?: DistrictPrototypeKind,
  avoidB?: DistrictPrototypeKind,
): DistrictPrototypeKind => {
  const start = mixSeed(seed, 37) % pool.length;
  for (let offset = 0; offset < pool.length; offset++) {
    const candidate = pool[(start + offset) % pool.length]!;
    if (candidate !== avoidA && candidate !== avoidB) return candidate;
  }
  return pool[start]!;
};

/** 竖井路口四角限高街区（严守 z <= 15m）：密集混排 6 种形态迥异的低层样板房，彻底打破同质斜顶 */
const buildCrossingCornerBlock = (
  b: MechBuilder,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  isEastSide: boolean,
  rand: Rng,
  seedBase: number,
  counts: Record<DistrictPrototypeKind, number>,
): void => {
  const yardPool: readonly MechBlockName[] = ['切制花岗岩砖', '切制凝灰岩砖', '圆石', '石砖混裂苔'];
  paveDistrictBase(b, x0, y0, x1, y1, yardPool[seedBase % yardPool.length]!, '切制凝灰岩砖');
  const maxZ = TOWN_ELEVATIONS.crossingCapZ; // 15

  const emit = (slot: PrototypeSlot) => {
    counts[slot.kind]++;
    buildPrototypeSlot(b, slot);
  };

  if (isEastSide) {
    // 东侧紧邻 eastCanalPlot（已裁切为 [26, 40]，宽 14）：外框取 [27, 40) 严格绝不侵入 x < 26
    const hasHeroBoilerPocket = y0 === 103 && y1 === 150;
    const rows: readonly { sy0: number; sy1: number; kind: DistrictPrototypeKind; kinetic: KineticStyle; rpm: number }[] =
      hasHeroBoilerPocket
        ? [
            // 6-追进竖井 第 30 帧正面背景：骑楼遮阳棚 + 花岗岩平顶露台 + 铜蒸汽锅炉口袋 + 荷兰阶梯山墙联排！
            { sy0: 104, sy1: 118, kind: 'jettyArcadeShop', kinetic: 'gears', rpm: 16 },
            { sy0: 119, sy1: 131, kind: 'graniteFlatTerrace', kinetic: 'workshopBay', rpm: -14 },
            { sy0: 137, sy1: 149, kind: 'crowStepRowhouses', kinetic: 'flywheel', rpm: 16 },
          ]
        : [
            { sy0: y0 + 1, sy1: y0 + 16, kind: 'barrelVaultWarehouse', kinetic: 'gears', rpm: 16 },
            { sy0: y0 + 18, sy1: y0 + 32, kind: 'hippedGraniteTownhouse', kinetic: 'workshopBay', rpm: -14 },
            { sy0: y0 + 34, sy1: y1 - 1, kind: 'steepSlateHalfTimber', kinetic: 'flywheel', rpm: 16 },
          ];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      emit({
        kind: row.kind,
        x0: x0 + 1, // 27（墙体起于 28，立面/挑檐在 27，绝不进入 eastCanalPlot [12, 26)）
        y0: row.sy0,
        x1,
        y1: row.sy1,
        maxZ,
        facing: 'west',
        zone: 'eastCanal',
        seed: seedBase + i * 37,
        hero: true,
        kinetic: row.kinetic,
        rpm: row.rpm,
      });
    }
    if (hasHeroBoilerPocket) {
      // 6-追进竖井 核心蒸汽锅炉口袋（铜仅用于真实锅炉储罐与蒸汽管！严格 x>=28, z<=8）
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
    // 贴墙贯通檐下传动轴（x=27 紧贴西立面，z=8 位于飞轮上方不穿模）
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

  // 西侧路口限高街区（[-40, -12]，宽 28）：东列紧贴南北大街（6-二人登场 视野核心前景！），6 栋各不相同样板混排！
  const eastX: [number, number] = [x1 - 13, x1 - 1]; // [-25, -13]，宽 12
  const westX: [number, number] = [x0 + 1, x0 + 14]; // [-39, -26]，宽 13
  const eastKinds: readonly DistrictPrototypeKind[] =
    y0 >= 100
      ? ['crowStepRowhouses', 'graniteFlatTerrace', 'jettyArcadeShop']
      : ['hippedGraniteTownhouse', 'barrelVaultWarehouse', 'steepSlateHalfTimber'];
  const westKinds: readonly DistrictPrototypeKind[] =
    y0 >= 100
      ? ['lShapeCourtyardWorkshop', 'hippedGraniteTownhouse', 'mansardGuildHall']
      : ['graniteFlatTerrace', 'crowStepRowhouses', 'jettyArcadeShop'];

  const usableY = y1 - y0 - 2;
  const segLen = Math.floor((usableY - 2) / 3);
  for (let colIdx = 0; colIdx < 2; colIdx++) {
    const [px0, px1] = colIdx === 0 ? eastX : westX;
    const facing: Cardinal = colIdx === 0 ? 'east' : 'west';
    const kinds = colIdx === 0 ? eastKinds : westKinds;
    for (let i = 0; i < 3; i++) {
      const sy0 = y0 + 1 + i * (segLen + 1);
      const sy1 = Math.min(y1 - 1, sy0 + segLen);
      if (sy1 - sy0 < 9) continue;
      emit({
        kind: kinds[i]!,
        x0: px0,
        y0: sy0,
        x1: px1,
        y1: sy1,
        maxZ,
        facing,
        zone: 'terrace',
        seed: seedBase + colIdx * 101 + i * 29,
        hero: true,
        kinetic: colIdx === 0 ? (i === 0 ? 'flywheel' : i === 1 ? 'gears' : 'workshopBay') : i === 1 ? 'gears' : 'none',
        rpm: (i + colIdx) % 2 === 0 ? 16 : -18,
      });
    }
  }
  // 东列贴墙 z=8 贯通传动轴（x = x1 - 2 = -14）
  addShaftRun(b, {
    from: [x1 - 2, y0 + 5, 8],
    to: [x1 - 2, y1 - 6, 8],
    axis: 'y',
    rpm: 24,
    bracketEvery: 7,
    largeCogIndices: [6, 20, 34],
    network: `west-cross-ave-${seedBase}`,
  });
  addIndustrialYardProps(b, x0 + 13, y0 + 16, x1 - 13, y1 - 16, rand, maxZ, false);
};

/** 单个分区街区总装调度器：所有 10 种样板房按功能分区有机混排，杜绝单调复制 */
const buildDistrictBlock = (
  b: MechBuilder,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  zone: DistrictZone,
  rand: Rng,
  seed: number,
  counts: Record<DistrictPrototypeKind, number>,
  avoidA?: DistrictPrototypeKind,
  avoidB?: DistrictPrototypeKind,
): DistrictPrototypeKind | undefined => {
  const w = x1 - x0;
  const d = y1 - y0;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const hero = isHeroVisibilityArea(cx, cy);
  let primaryKind: DistrictPrototypeKind | undefined;

  const emit = (
    slot: PrototypeSlot,
    foundryOpts?: { chimneyHeight?: number; withAnimatedBoiler?: boolean; boilerSide?: Cardinal; repeatAxis?: 'x' | 'y' },
  ) => {
    if (!primaryKind) primaryKind = slot.kind;
    counts[slot.kind]++;
    buildPrototypeSlot(b, slot, foundryOpts);
  };

  if (zone === 'park') {
    buildIndustrialPark(b, x0, y0, x1, y1, rand);
    return undefined;
  }

  if (inCrossingCorner({ x0, y0, x1, y1 })) {
    buildCrossingCornerBlock(b, x0, y0, x1, y1, x0 >= 12, rand, seed, counts);
    return undefined;
  }

  // 特殊预留裁切块：北门西侧紧邻 B6 指挥室地块（commandRoomPlot: x∈[-25,-12], y∈[183,196]）
  if (x0 === -40 && x1 === -12 && y0 === 156 && y1 === 189) {
    paveDistrictBase(b, x0, y0, x1, 181, '切制花岗岩砖', '切制凝灰岩砖');
    emit(
      {
        kind: 'sawtoothSteamFoundry',
        x0: x0 + 1,
        y0: y0 + 1,
        x1: x1 - 1,
        y1: 175,
        maxZ: 40,
        facing: 'east',
        zone: 'steamFactory',
        seed,
        hero: true,
        kinetic: 'flywheel',
        rpm: 16,
      },
      { chimneyHeight: 34, withAnimatedBoiler: true, boilerSide: 'north', repeatAxis: 'y' },
    );
    // 西北小块 [-40, -27] × [181, 189]：花岗岩平顶补给小库（严格 x <= -27，绝不碰 [-26,-12]×[182,197]）
    paveDistrictBase(b, x0, 181, -27, y1, '圆石', '切制凝灰岩砖');
    emit({
      kind: 'graniteFlatTerrace',
      x0: x0 + 1,
      y0: 181,
      x1: -27,
      y1,
      maxZ: 15,
      facing: 'west',
      zone: 'steamFactory',
      seed: seed + 19,
      hero: true,
      kinetic: 'none',
      rpm: 0,
    });
    return primaryKind;
  }

  // 东运河北段紧邻 eastCanalPlot（已裁切为 [26, 40] × [156, 189]，宽 14，跑酷起跳背景！屋顶 z=17..20）
  if (zone === 'eastCanal' && w <= 16) {
    paveDistrictBase(b, x0, y0, x1, y1, '切制花岗岩砖', '切制凝灰岩砖');
    const midY = Math.floor((y0 + y1) / 2);
    emit({
      kind: 'crowStepRowhouses',
      x0: x0 + 1, // 27，绝不侵入 eastCanalPlot [12, 26)
      y0: y0 + 1,
      x1,
      y1: midY,
      maxZ: 20,
      facing: 'west',
      zone: 'eastCanal',
      seed: seed + 1,
      hero: true,
      kinetic: 'flywheel',
      rpm: 14,
    });
    emit({
      kind: 'graniteFlatTerrace',
      x0: x0 + 1,
      y0: midY + 1,
      x1,
      y1: y1 - 1,
      maxZ: 19,
      facing: 'west',
      zone: 'eastCanal',
      seed: seed + 2,
      hero: true,
      kinetic: 'gears',
      rpm: -16,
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
    return primaryKind;
  }

  const yardMat: MechBlockName =
    zone === 'armory'
      ? '深板岩圆石'
      : zone === 'brassGuild'
        ? '切制滴水石砖'
        : zone === 'steamFactory'
          ? '切制凝灰岩砖'
          : seed % 3 === 0
            ? '切制花岗岩砖'
            : seed % 3 === 1
              ? '圆石'
              : '石砖混裂苔';
  paveDistrictBase(b, x0, y0, x1, y1, yardMat, '切制凝灰岩砖');

  // ---------- 1. 西工业区蒸汽动力厂区（样板 8 锯齿铸造厂 + 样板 7 弧形筒顶仓库 + 样板 10 磨坊/蓄水塔） ----------
  if (zone === 'steamFactory') {
    const splitX = x0 + Math.floor(w * 0.56);
    const hasWindmill = x0 === -92 && y0 === 103;
    const hasWaterTower = x0 === -146 && y0 === 46;
    emit(
      {
        kind: 'sawtoothSteamFoundry',
        x0: x0 + 1,
        y0: y0 + 1,
        x1: splitX - 1,
        y1: y1 - 7,
        maxZ: 42,
        facing: 'east',
        zone,
        seed,
        hero,
        kinetic: 'flywheel',
        rpm: 16,
      },
      {
        chimneyHeight: hero ? 34 + (seed % 5) : 30 + (seed % 5),
        withAnimatedBoiler: hero,
        boilerSide: 'north',
        repeatAxis: 'y',
      },
    );
    if (hasWindmill || hasWaterTower) {
      emit({
        kind: 'taperedMillWaterTower',
        x0: splitX + 1,
        y0: y0 + 16,
        x1: x1 - 1,
        y1: y1 - 1,
        maxZ: 40,
        facing: 'east',
        zone,
        seed: seed + 77,
        hero,
        kinetic: 'none',
        rpm: 5.5,
        towerVariant: hasWindmill ? 'windmill' : 'waterTank',
      });
      emit({
        kind: hasWindmill ? 'barrelVaultWarehouse' : 'graniteFlatTerrace',
        x0: splitX + 1,
        y0: y0 + 1,
        x1: x1 - 1,
        y1: y0 + 15,
        maxZ: 20,
        facing: 'east',
        zone,
        seed: seed + 11,
        hero,
        kinetic: 'workshopBay',
        rpm: -18,
      });
    } else {
      const midY = Math.floor((y0 + y1) / 2);
      emit({
        kind: seed % 2 === 0 ? 'barrelVaultWarehouse' : 'graniteFlatTerrace',
        x0: splitX + 1,
        y0: y0 + 1,
        x1: x1 - 1,
        y1: midY - 2,
        maxZ: 22,
        facing: 'east',
        zone,
        seed: seed + 31,
        hero,
        kinetic: 'gears',
        rpm: -14,
      });
      emit({
        kind: mixSeed(seed, 5) % 2 === 0 ? 'lShapeCourtyardWorkshop' : 'crowStepRowhouses',
        x0: splitX + 1,
        y0: midY + 1,
        x1: x1 - 1,
        y1: y1 - 1,
        maxZ: 21,
        facing: 'east',
        zone,
        seed: seed + 43,
        hero,
        kinetic: hero ? 'workshopBay' : 'none',
        rpm: 16,
      });
    }
    return primaryKind;
  }

  // ---------- 2. 东运河外侧工坊带（col 6: [46, 92]，多样石木工坊 + 东侧 P1 风车塔/蓄水塔，零铜顶） ----------
  if (zone === 'eastCanal') {
    const midX = Math.floor((x0 + x1) / 2);
    const midY = Math.floor((y0 + y1) / 2);
    const hasWindmill = x0 === 46 && y0 === 103;
    const westPool: readonly DistrictPrototypeKind[] = ['crowStepRowhouses', 'graniteFlatTerrace', 'jettyArcadeShop', 'hippedGraniteTownhouse', 'mansardGuildHall'];
    const k1 = pickDistinctPrototype(westPool, seed, avoidA, avoidB);
    const k2 = pickDistinctPrototype(westPool, seed + 5, k1, avoidB);
    emit({
      kind: k1,
      x0: x0 + 1,
      y0: y0 + 1,
      x1: midX - 1,
      y1: midY - 1,
      maxZ: 20,
      facing: 'west',
      zone,
      seed: seed + 5,
      hero: true,
      kinetic: 'flywheel',
      rpm: 14,
    });
    emit({
      kind: k2,
      x0: x0 + 1,
      y0: midY + 1,
      x1: midX - 1,
      y1: y1 - 1,
      maxZ: 20,
      facing: 'west',
      zone,
      seed: seed + 9,
      hero: true,
      kinetic: 'workshopBay',
      rpm: -16,
    });
    if (hasWindmill) {
      emit({
        kind: 'taperedMillWaterTower',
        x0: midX + 1,
        y0: y0 + 6,
        x1: x1 - 1,
        y1: y1 - 6,
        maxZ: 40,
        facing: 'west',
        zone,
        seed: seed + 88,
        hero: true,
        kinetic: 'none',
        rpm: -5.5,
        towerVariant: 'windmill',
      });
    } else {
      const eastBackPool: readonly DistrictPrototypeKind[] = ['barrelVaultWarehouse', 'lShapeCourtyardWorkshop', 'steepSlateHalfTimber', 'graniteFlatTerrace', 'hippedGraniteTownhouse'];
      const eb1 = pickDistinctPrototype(eastBackPool, seed + 17, k1);
      const eb2 = pickDistinctPrototype(eastBackPool, seed + 23, eb1, k2);
      emit({
        kind: eb1,
        x0: midX + 1,
        y0: y0 + 1,
        x1: x1 - 1,
        y1: midY,
        maxZ: 21,
        facing: 'south',
        zone,
        seed: seed + 17,
        hero: true,
        kinetic: 'gears',
        rpm: 14,
      });
      emit({
        kind: eb2,
        x0: midX + 1,
        y0: midY + 2,
        x1: x1 - 1,
        y1: y1 - 1,
        maxZ: 20,
        facing: 'north',
        zone,
        seed: seed + 23,
        hero: true,
        kinetic: 'gears',
        rpm: 18,
      });
    }
    return primaryKind;
  }

  // ---------- 3. 广场周边商会与精密工坊区（样板 5 深板岩孟莎顶 + 样板 3 四坡花岗岩商宅 + 样板 9 悬挑骑楼 + 样板 6 阶梯山墙） ----------
  if (zone === 'brassGuild') {
    const facePlaza: Cardinal = x1 <= -40 ? 'east' : x0 >= 40 ? 'west' : 'north';
    const frontPool: readonly DistrictPrototypeKind[] = ['mansardGuildHall', 'jettyArcadeShop', 'hippedGraniteTownhouse', 'crowStepRowhouses'];
    const backPool: readonly DistrictPrototypeKind[] = ['graniteFlatTerrace', 'lShapeCourtyardWorkshop', 'steepSlateHalfTimber', 'mansardGuildHall'];
    if (w >= 38) {
      const midX = Math.floor((x0 + x1) / 2);
      const midY = Math.floor((y0 + y1) / 2);
      const frontX0 = facePlaza === 'east' ? midX : x0 + 1;
      const frontX1 = facePlaza === 'east' ? x1 - 1 : midX;
      const backX0 = facePlaza === 'east' ? x0 + 1 : midX + 1;
      const backX1 = facePlaza === 'east' ? midX - 1 : x1 - 1;
      const f1 = pickDistinctPrototype(frontPool, seed, avoidA, avoidB);
      const f2 = pickDistinctPrototype(frontPool, seed + 3, f1);
      const b1 = pickDistinctPrototype(backPool, seed + 7, f1);
      const b2 = pickDistinctPrototype(backPool, seed + 11, b1, f2);
      emit({ kind: f1, x0: frontX0, y0: y0 + 1, x1: frontX1, y1: midY - 1, maxZ: 22, facing: facePlaza, zone, seed: seed + 1, hero: true, kinetic: 'brassArm', rpm: 14 });
      emit({ kind: f2, x0: frontX0, y0: midY + 1, x1: frontX1, y1: y1 - 1, maxZ: 21, facing: facePlaza, zone, seed: seed + 2, hero: true, kinetic: 'flywheel', rpm: -16 });
      emit({ kind: b1, x0: backX0, y0: y0 + 1, x1: backX1, y1: midY - 1, maxZ: 20, facing: facePlaza === 'east' ? 'west' : 'east', zone, seed: seed + 3, hero: true, kinetic: 'gears', rpm: 16 });
      emit({ kind: b2, x0: backX0, y0: midY + 1, x1: backX1, y1: y1 - 1, maxZ: 19, facing: 'north', zone, seed: seed + 4, hero: true, kinetic: 'gears', rpm: -14 });
    } else {
      const midY = Math.floor((y0 + y1) / 2);
      emit({ kind: 'mansardGuildHall', x0: x0 + 1, y0: midY + 1, x1: x1 - 1, y1: y1 - 1, maxZ: 22, facing: 'north', zone, seed: seed + 5, hero: true, kinetic: 'brassArm', rpm: 12 });
      emit({
        kind: x1 <= -12 ? 'jettyArcadeShop' : 'crowStepRowhouses',
        x0: x0 + 1,
        y0: y0 + 1,
        x1: x1 - 1,
        y1: midY - 1,
        maxZ: 20,
        facing: x1 <= -12 ? 'east' : 'west',
        zone,
        seed: seed + 6,
        hero: true,
        kinetic: 'flywheel',
        rpm: -16,
      });
    }
    return primaryKind;
  }

  // ---------- 4. 外环重工城防军械与外城工坊带（7 种样板 × 3 种空间划分错落混排，杜绝单调排排屋！） ----------
  if (zone === 'armory') {
    const faceInward: Cardinal =
      x0 === -buildBounds.x ? 'east' : x1 === buildBounds.x ? 'west' : y0 === -buildBounds.y ? 'north' : 'south';
    const armoryPool: readonly DistrictPrototypeKind[] = [
      'graniteFlatTerrace',
      'barrelVaultWarehouse',
      'lShapeCourtyardWorkshop',
      'crowStepRowhouses',
      'hippedGraniteTownhouse',
      'steepSlateHalfTimber',
      'mansardGuildHall',
    ];
    const midX = Math.floor((x0 + x1) / 2);
    const midY = Math.floor((y0 + y1) / 2);
    if (w <= 34) {
      const a1 = pickDistinctPrototype(armoryPool, seed, avoidA, avoidB);
      const a2 = pickDistinctPrototype(armoryPool, seed + 13, a1, avoidA);
      const a3 = d >= 44 ? pickDistinctPrototype(armoryPool, seed + 29, a2, a1) : undefined;
      if (a3 && mixSeed(seed, 53) % 2 === 0) {
        const yCut1 = y0 + Math.floor(d / 3);
        const yCut2 = y0 + Math.floor((d * 2) / 3);
        emit({ kind: a1, x0: x0 + 1, y0: y0 + 1, x1: x1 - 1, y1: yCut1 - 1, maxZ: 20, facing: faceInward, zone, seed: seed + 1, hero, kinetic: hero ? 'gears' : 'none', rpm: 14 });
        emit({ kind: a2, x0: x0 + 1, y0: yCut1 + 1, x1: x1 - 1, y1: yCut2 - 1, maxZ: 22, facing: faceInward, zone, seed: seed + 2, hero, kinetic: 'none', rpm: 0 });
        emit({ kind: a3, x0: x0 + 1, y0: yCut2 + 1, x1: x1 - 1, y1: y1 - 1, maxZ: 19, facing: faceInward, zone, seed: seed + 3, hero, kinetic: hero ? 'workshopBay' : 'none', rpm: -16 });
      } else {
        emit({ kind: a1, x0: x0 + 1, y0: y0 + 1, x1: x1 - 1, y1: midY - 1, maxZ: 21, facing: faceInward, zone, seed: seed + 1, hero, kinetic: hero ? 'gears' : 'none', rpm: 14 });
        emit({ kind: a2, x0: x0 + 1, y0: midY + 1, x1: x1 - 1, y1: y1 - 1, maxZ: 20, facing: faceInward, zone, seed: seed + 2, hero, kinetic: hero ? 'workshopBay' : 'none', rpm: -16 });
      }
    } else {
      const layoutMode = mixSeed(seed, 61) % 3;
      if (layoutMode === 0 && d >= 30) {
        // 布局 A：4 象限混合外环工坊街区（与内城天际线自然融接）
        const quads: readonly [number, number, number, number, Cardinal][] = [
          [x0 + 1, y0 + 1, midX - 1, midY - 1, faceInward],
          [midX + 1, y0 + 1, x1 - 1, midY - 1, faceInward],
          [x0 + 1, midY + 1, midX - 1, y1 - 1, faceInward],
          [midX + 1, midY + 1, x1 - 1, y1 - 1, faceInward],
        ];
        let prev1 = avoidA;
        let prev2 = avoidB;
        for (let i = 0; i < quads.length; i++) {
          const [qx0, qy0, qx1, qy1, facing] = quads[i]!;
          if (qx1 - qx0 < 8 || qy1 - qy0 < 8) continue;
          const kind = pickDistinctPrototype(armoryPool, seed + i * 17, prev1, prev2);
          prev2 = prev1;
          prev1 = kind;
          emit({
            kind,
            x0: qx0,
            y0: qy0,
            x1: qx1,
            y1: qy1,
            maxZ: 18 + (mixSeed(seed + i, 67) % 5),
            facing,
            zone,
            seed: seed + i * 23,
            hero,
            kinetic: hero && i === 0 ? 'gears' : 'none',
            rpm: i % 2 === 0 ? 14 : -16,
          });
        }
      } else if (layoutMode === 1 && d >= 30) {
        // 布局 B：三栋非对称错层军工院（一侧两栋中小样板 + 另一侧锯齿铸造厂或蓄水塔）
        const flipSide = mixSeed(seed, 71) % 2 === 1;
        const smallX0 = flipSide ? midX + 1 : x0 + 1;
        const smallX1 = flipSide ? x1 - 1 : midX - 1;
        const bigX0 = flipSide ? x0 + 1 : midX + 1;
        const bigX1 = flipSide ? midX - 1 : x1 - 1;
        const a1 = pickDistinctPrototype(armoryPool, seed + 3, avoidA, avoidB);
        const a2 = pickDistinctPrototype(armoryPool, seed + 19, a1, avoidA);
        emit({ kind: a1, x0: smallX0, y0: y0 + 1, x1: smallX1, y1: midY - 1, maxZ: 21, facing: faceInward, zone, seed: seed + 3, hero, kinetic: hero ? 'gears' : 'none', rpm: 16 });
        emit({ kind: a2, x0: smallX0, y0: midY + 1, x1: smallX1, y1: y1 - 1, maxZ: 19, facing: faceInward, zone, seed: seed + 19, hero, kinetic: 'none', rpm: 0 });
        if (mixSeed(seed, 73) % 2 === 0) {
          emit(
            { kind: 'sawtoothSteamFoundry', x0: bigX0, y0: y0 + 2, x1: bigX1, y1: y1 - 2, maxZ: 34, facing: faceInward, zone, seed: seed + 31, hero, kinetic: 'flywheel', rpm: -14 },
            { chimneyHeight: 28 + (mixSeed(seed, 79) % 5), withAnimatedBoiler: false, repeatAxis: 'y' },
          );
        } else {
          emit({
            kind: 'taperedMillWaterTower',
            x0: bigX0 + 2,
            y0: y0 + 6,
            x1: bigX1 - 2,
            y1: y1 - 6,
            maxZ: 30,
            facing: faceInward,
            zone,
            seed: seed + 37,
            hero,
            kinetic: 'none',
            rpm: 12,
            towerVariant: 'waterTank',
          });
        }
      } else {
        // 布局 C：横跨南北双栋（打破纯纵列，屋脊东西向与邻块正交）
        const a1 = pickDistinctPrototype(armoryPool, seed + 7, avoidA, avoidB);
        const a2 = pickDistinctPrototype(armoryPool, seed + 29, a1, avoidB);
        emit({ kind: a1, x0: x0 + 1, y0: y0 + 1, x1: x1 - 1, y1: midY - 1, maxZ: 22, facing: faceInward, zone, seed: seed + 7, hero, kinetic: hero ? 'gears' : 'none', rpm: 14 });
        emit({ kind: a2, x0: x0 + 1, y0: midY + 1, x1: x1 - 1, y1: y1 - 1, maxZ: 20, facing: faceInward, zone, seed: seed + 29, hero, kinetic: hero ? 'workshopBay' : 'none', rpm: -14 });
      }
    }
    return primaryKind;
  }

  // ---------- 5. 中环多样石木工坊住宅街区（全部 10 种样板错落混排 + 5 座风车塔 + 4 座高架蓄水塔） ----------
  const landmarkKey = `${x0},${y0}`;
  const towerLandmarks: Record<string, { facing: Cardinal; rpm: number; towerVariant: 'windmill' | 'waterTank' }> = {
    '-146,6': { facing: 'north', rpm: 5, towerVariant: 'windmill' },
    '98,-40': { facing: 'west', rpm: -5, towerVariant: 'windmill' },
    '98,-136': { facing: 'north', rpm: 6, towerVariant: 'windmill' },
    '-194,-88': { facing: 'east', rpm: -6, towerVariant: 'windmill' },
    '148,103': { facing: 'south', rpm: 5.5, towerVariant: 'windmill' },
    '-194,103': { facing: 'east', rpm: 14, towerVariant: 'waterTank' },
    '148,-40': { facing: 'west', rpm: -14, towerVariant: 'waterTank' },
    '-92,-136': { facing: 'north', rpm: 12, towerVariant: 'waterTank' },
    '46,-136': { facing: 'north', rpm: -12, towerVariant: 'waterTank' },
  };
  const lm = towerLandmarks[landmarkKey];
  const midX = Math.floor((x0 + x1) / 2);
  const midY = Math.floor((y0 + y1) / 2);

  if (lm) {
    emit({
      kind: 'taperedMillWaterTower',
      x0: midX - 8,
      y0: midY - 8,
      x1: midX + 8,
      y1: midY + 8,
      maxZ: 40,
      facing: lm.facing,
      zone,
      seed: seed + 50,
      hero,
      kinetic: 'none',
      rpm: lm.rpm,
      towerVariant: lm.towerVariant,
    });
    // 塔周错落两栋低矮附屋（确保风车下沿高于周边屋顶）
    emit({ kind: 'graniteFlatTerrace', x0: x0 + 1, y0: y0 + 1, x1: x0 + 13, y1: y0 + 14, maxZ: 14, facing: 'south', zone, seed: seed + 61, hero, kinetic: 'gears', rpm: 16 });
    emit({ kind: 'hippedGraniteTownhouse', x0: x1 - 13, y0: y1 - 14, x1: x1 - 1, y1: y1 - 1, maxZ: 15, facing: 'north', zone, seed: seed + 62, hero, kinetic: hero ? 'workshopBay' : 'none', rpm: -16 });
    return primaryKind;
  }

  // 标准中环街区：4 个象限分别从 8 种住宅/工坊/商铺样板中无重复混排，相邻建筑屋顶几何与石色截然不同！
  const terracePool: readonly DistrictPrototypeKind[] = [
    'steepSlateHalfTimber',
    'graniteFlatTerrace',
    'hippedGraniteTownhouse',
    'lShapeCourtyardWorkshop',
    'crowStepRowhouses',
    'barrelVaultWarehouse',
    'jettyArcadeShop',
    'mansardGuildHall',
  ];

  if (w >= 36 && d >= 32) {
    const gap = 4;
    const quads: readonly [number, number, number, number, Cardinal][] = [
      [x0 + 1, y0 + 1, midX - 1, midY - 1, 'south'],
      [midX + 1, y0 + 1, x1 - 1, midY - 1, 'east'],
      [x0 + 1, midY + 1, midX - 1, y1 - 1, 'west'],
      [midX + 1, midY + 1, x1 - 1, y1 - 1, 'north'],
    ];
    let prevA: DistrictPrototypeKind | undefined = avoidA;
    let prevB: DistrictPrototypeKind | undefined = avoidB;
    for (let i = 0; i < quads.length; i++) {
      const [qx0, qy0, qx1, qy1, facing] = quads[i]!;
      if (qx1 - qx0 < 9 || qy1 - qy0 < 9) continue;
      const kind = pickDistinctPrototype(terracePool, seed + i * 7, prevA, prevB);
      prevB = prevA;
      prevA = kind;
      const showKinetic = hero || i === 0;
      const kinetic: KineticStyle = !showKinetic ? 'none' : i === 0 ? 'gears' : i === 1 ? 'workshopBay' : i === 2 ? 'flywheel' : 'none';
      emit({
        kind,
        x0: qx0,
        y0: qy0,
        x1: qx1,
        y1: qy1,
        maxZ: 17 + (mixSeed(seed + i, 83) % 5), // 17..21m 自然错落天际线
        facing,
        zone,
        seed: seed + i * 19,
        hero,
        kinetic,
        rpm: i % 2 === 0 ? 16 : -14,
      });
    }
    addIndustrialYardProps(b, midX - gap, midY - gap, midX + gap, midY + gap, rand, 99, hero);
  } else {
    const mid = Math.floor((y0 + y1) / 2);
    const k1 = pickDistinctPrototype(terracePool, seed, avoidA, avoidB);
    const k2 = pickDistinctPrototype(terracePool, seed + 5, k1, avoidA);
    const face: Cardinal = x1 <= -12 ? 'east' : 'west';
    emit({ kind: k1, x0: x0 + 1, y0: y0 + 1, x1: x1 - 1, y1: mid - 1, maxZ: 20, facing: face, zone, seed: seed + 1, hero, kinetic: 'gears', rpm: 16 });
    emit({ kind: k2, x0: x0 + 1, y0: mid + 1, x1: x1 - 1, y1: y1 - 1, maxZ: 19, facing: face, zone, seed: seed + 2, hero, kinetic: 'workshopBay', rpm: -16 });
  }
  return primaryKind;
};

/**
 * 全城机械连网基建：
 * 1. z=16 高空金属桁架传动天桥 + 并行实心铜蒸汽管；
 * 2. 支街上空 z=10 穿街传动杆与外挂齿轮；
 * 3. 8 条跨工业街区 Create 6.0 高空 chain_conveyor 货运滑索；
 * 4. 维多利亚工业蒸汽路灯（严格避让主干车道、竖井 10m 净空与 B2/B6 预留地块）。
 */
const addCityWideConnectorsAndStreetProps = (b: MechBuilder): void => {
  const skyBridges: readonly { x0: number; y0: number; x1: number; y1: number; axis: 'x' | 'y'; rpm: number }[] = [
    { x0: -76, y0: -47, x1: -72, y1: -39, axis: 'y', rpm: 20 },
    { x0: -60, y0: 39, x1: -56, y1: 47, axis: 'y', rpm: -20 },
    { x0: 72, y0: -47, x1: 76, y1: -39, axis: 'y', rpm: 20 },
    { x0: 56, y0: 39, x1: 60, y1: 47, axis: 'y', rpm: -20 },
    { x0: -99, y0: 120, x1: -91, y1: 124, axis: 'x', rpm: 24 },
    { x0: -99, y0: 70, x1: -91, y1: 74, axis: 'x', rpm: -24 },
    { x0: -72, y0: 149, x1: -68, y1: 157, axis: 'y', rpm: 22 },
    { x0: 39, y0: 166, x1: 47, y1: 170, axis: 'x', rpm: 24 },
    { x0: 91, y0: 122, x1: 99, y1: 126, axis: 'x', rpm: -22 },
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

  const lowShafts: readonly { from: [number, number, number]; to: [number, number, number]; axis: 'x' | 'y'; rpm: number }[] = [
    { from: [-47, 68, 10], to: [-39, 68, 10], axis: 'x', rpm: 24 },
    { from: [-47, 126, 10], to: [-39, 126, 10], axis: 'x', rpm: -24 },
    { from: [-47, -64, 10], to: [-39, -64, 10], axis: 'x', rpm: 20 },
    { from: [39, 72, 10], to: [47, 72, 10], axis: 'x', rpm: 24 },
    { from: [39, 126, 10], to: [47, 126, 10], axis: 'x', rpm: -24 },
    { from: [39, -64, 10], to: [47, -64, 10], axis: 'x', rpm: 20 },
    { from: [-153, 22, 10], to: [-145, 22, 10], axis: 'x', rpm: 18 },
    { from: [-153, 124, 10], to: [-145, 124, 10], axis: 'x', rpm: -22 },
    { from: [91, 22, 10], to: [99, 22, 10], axis: 'x', rpm: 18 },
    { from: [91, -66, 10], to: [99, -66, 10], axis: 'x', rpm: -20 },
    { from: [141, 124, 10], to: [149, 124, 10], axis: 'x', rpm: 22 },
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

  const freightZips: readonly { from: [number, number, number]; to: [number, number, number]; rpm: number }[] = [
    { from: [-106, 134, 20], to: [-78, 134, 19], rpm: 24 },
    { from: [-72, 166, 20], to: [-72, 138, 19], rpm: 26 },
    { from: [-108, 76, 19], to: [-78, 76, 20], rpm: -24 },
    { from: [60, 174, 20], to: [60, 138, 19], rpm: 26 },
    { from: [76, 80, 19], to: [112, 80, 20], rpm: 22 },
    { from: [-68, 24, 20], to: [-68, -24, 20], rpm: 22 },
    { from: [68, 24, 20], to: [68, -24, 20], rpm: -22 },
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

  const placeSteamLamp = (x: number, y: number, armDir: Cardinal) => {
    const [sx, sy] = TOWN_REDLINES.shaftCenter;
    if (Math.hypot(x + 0.5 - sx, y + 0.5 - sy) < TOWN_REDLINES.shaftClearRadius + 2) return;
    const armPart: MechPartName = armDir === 'east' || armDir === 'west' ? '金属桁架X' : '金属桁架Z';
    const ax = armDir === 'east' ? x + 1 : armDir === 'west' ? x - 1 : x;
    const ay = armDir === 'north' ? y + 1 : armDir === 'south' ? y - 1 : y;
    b.set(x, y, 0, '切制凝灰岩砖');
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
  for (let y = -176; y <= 176; y += 22) {
    if (nearEWStreet(y) || Math.abs(y) < plazaHalf + 4) continue;
    placeSteamLamp(-12, y, 'north');
    if (y < -plazaHalf - 4) placeSteamLamp(11, y, 'north');
  }
  for (let x = -214; x <= 214; x += 26) {
    if (nearNSStreet(x) || Math.abs(x) < plazaHalf + 4) continue;
    placeSteamLamp(x, -7, 'east');
    placeSteamLamp(x, 6, 'east');
  }
};

const classifyZone = (x0: number, y0: number, x1: number, y1: number): DistrictZone => {
  if ((x0 === -146 && y0 === -136) || (x0 === 148 && y0 === 46)) return 'park';
  if (x0 >= -146 && x1 <= -12 && y0 >= 46 && y1 <= 189 && !inCrossingCorner({ x0, y0, x1, y1 })) {
    return 'steamFactory';
  }
  if (x0 >= 12 && x1 <= 92 && y0 >= 46 && y1 <= 189) {
    return 'eastCanal';
  }
  if (x0 >= -92 && x1 <= 92 && y0 >= -88 && y1 <= 40) {
    return 'brassGuild';
  }
  const isOuter = x0 === -buildBounds.x || x1 === buildBounds.x || y0 === -buildBounds.y || y1 === buildBounds.y;
  if (isOuter) return 'armory';
  return 'terrace';
};

/** 建造全城机械动力街区并同时产出 10 种样板房分布统计与邻接矩阵（供单测核验多样性，与正式建造走完全同一套代码） */
export const buildMechDistrictsDetailed = (): {
  part: MechScenePart;
  prototypeCounts: Record<DistrictPrototypeKind, number>;
  blockPrimaryGrid: (DistrictPrototypeKind | undefined)[][];
} => {
  const b = new MechBuilder([-buildBounds.x - 4, buildBounds.x + 4, -buildBounds.y - 4, buildBounds.y + 4, 0, 48]);
  const rand = mulberry(20261204);
  const prototypeCounts = Object.fromEntries(DISTRICT_PROTOTYPE_KINDS.map((k) => [k, 0])) as Record<DistrictPrototypeKind, number>;

  const xs = freeAxisIntervals(-buildBounds.x, buildBounds.x, [...streetsX, mainStreetX]);
  const ys = freeAxisIntervals(-buildBounds.y, buildBounds.y, [...streetsY, mainStreetY]);
  const blockPrimaryGrid: (DistrictPrototypeKind | undefined)[][] = xs.map(() => ys.map(() => undefined));

  for (let colIdx = 0; colIdx < xs.length; colIdx++) {
    const [rawX0, rawX1] = xs[colIdx]!;
    for (let rowIdx = 0; rowIdx < ys.length; rowIdx++) {
      const [rawY0, rawY1] = ys[rowIdx]!;
      const blockSeed = hashBlockSeed(colIdx, rowIdx);
      if (rectOverlaps({ x0: rawX0, y0: rawY0, x1: rawX1, y1: rawY1 }, TOWN_REDLINES.plazaPlot)) continue;

      let x0 = rawX0;
      const x1 = rawX1;
      const y0 = rawY0;
      const y1 = rawY1;

      if (rectOverlaps({ x0, y0, x1, y1 }, TOWN_REDLINES.eastCanalPlot)) {
        x0 = Math.max(x0, TOWN_REDLINES.eastCanalPlot.x1);
      }
      if (x1 - x0 < 10 || y1 - y0 < 10) continue;

      const avoidLeft = colIdx > 0 ? blockPrimaryGrid[colIdx - 1]![rowIdx] : undefined;
      const avoidSouth = rowIdx > 0 ? blockPrimaryGrid[colIdx]![rowIdx - 1] : undefined;
      const zone = classifyZone(rawX0, rawY0, rawX1, rawY1);
      blockPrimaryGrid[colIdx]![rowIdx] = buildDistrictBlock(
        b,
        x0,
        y0,
        x1,
        y1,
        zone,
        rand,
        blockSeed,
        prototypeCounts,
        avoidLeft,
        avoidSouth,
      );
    }
  }

  addCityWideConnectorsAndStreetProps(b);
  return { part: b.finish(true), prototypeCounts, blockPrimaryGrid };
};

/** B3 总装入口：生成 480×400 全城真实石木（花岗岩主力、零铜顶、省安山岩）10 样板房机械动力街区 */
export const buildMechDistricts = (): MechScenePart => buildMechDistrictsDetailed().part;
