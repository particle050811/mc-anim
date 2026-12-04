// B2 工班专属文件：边城机械动力地标、东侧 5m 大水车引水运河、52m 中央应力钟楼、Create 6.0 高空链式滑索与主干传动网。
// 纯模块，不引 react、three、asset:；严格守住北墙禁凸、竖井 10m 净空、四角 15m 限高与城主府书房保护盒 4 条红线。
import type { V3 } from '@engine/core/坐标.ts';
import { MechBuilder } from '../机械动力/体素.ts';
import {
  mergeMechParts,
  type Axis,
  type Cardinal,
  type MechBlockName,
  type MechScenePart,
} from '../机械动力/类型.ts';
import {
  addChainConveyorZip,
  addGearPair,
  addShaftRun,
  buildGirderTrussBridge,
  buildRecessedBuildingShell,
  buildSteamBoilerUnit,
  cellHash01,
  pickCopperStage,
  type ArchitecturePalette,
} from '../机械动力/色板与原语.ts';
import { TOWN_ELEVATIONS, TOWN_REDLINES, plazaHalf } from './共用.ts';

/**
 * B2 完工中央广场 52m 应力钟楼与放射状传动地沟：
 * 布局.ts 自动关闭旧版石砖传送石碑与集市摊位（buildPlaza），避免穿模。
 */
export const USE_MECH_PLAZA = true;

/**
 * B2（地标/滑索/水车）与 B5（6-追进竖井 立体跑酷路线）共同锁死的精确空间锚点（边城局部坐标，Z 朝上，北 = +Y）：
 * 所有屋顶起跳台、大水车轮缘踏点、滑索起止挂点、龙门桁架蹬跳点、井北俯冲起跳点均与本文件构建的实心几何体 100% 严丝合缝。
 */
export const PARKOUR_LANDMARK_ANCHORS = {
  /** 1. 北墙东门楼旁墙顶起跃点（衔接 6-二人登场 方案 A 末 2 秒起冲） */
  wallTakeoff: [16.5, 196.8, TOWN_ELEVATIONS.wallWalkZ] as V3,
  /** 2. 东侧首栋铜瓦工坊坡顶着陆踏步点（实心铜瓦挑台 x∈[18,21], y∈[176,181], z=15 下半砖顶面精确 15.5） */
  firstCopperRoof: [18.5, 178.0, 15.5] as V3,
  /** 3. Create 6.0 高空 chain_conveyor 北门中继链轮座中心（悬于运河正上空，7-回城报告 东窗直望） */
  zipGatePulley: [16.5, 192.0, 21.0] as V3,
  /** 4. Create 6.0 高空 chain_conveyor 主滑索北端链轮座中心（立于北工坊铜瓦高台西挑臂，z = 19.0） */
  zipNorthPulley: [16.5, 172.0, 19.0] as V3,
  /** 5. Create 6.0 高空 chain_conveyor 运河横街中继链轮座中心（跨于 y=152 运河开阔天际，6-追进竖井 清晰入画） */
  zipMidCanalPulley: [16.5, 152.0, 15.5] as V3,
  /** 6. Create 6.0 高空 chain_conveyor 主滑索南端中继链轮座中心（严守四角 15m 限高，轮体占 z∈[13.5,14.5]） */
  zipSouthPulley: [16.5, 132.0, 14.0] as V3,
  /** 7. Create 6.0 高空 chain_conveyor 龙门终端链轮座中心（斜降直抵井北龙门桁架东塔，z = 12.5） */
  zipGantryPulley: [13.0, 117.0, 12.5] as V3,
  /** 7. 南北大街东侧第 3 座 5m 大水车顶部轮缘踏点（水车轴心 [15.5, 130.5, 4.5]，半径 2.438m → 轮顶精确 6.94） */
  waterwheelRimPad: [15.5, 130.5, 6.94] as V3,
  /** 8. 北门跨街机械天桥桥面中心顶面（deckZ = 16，供 7-回城报告 东窗构图及高空连廊对照） */
  skybridgeDeckCenter: [0.0, 180.0, 17.0] as V3,
  /** 9. 竖井北侧横跨大街龙门桁架南挑最终跃起冲刺点（实心铁台顶面精确 z = 11.2，距井心 12m 守住 10m 净空） */
  gantryLaunch: [4.5, 112.5, 11.2] as V3,
  /** 10. 粗糙塌陷竖井北沿纵身扎入点 */
  shaftDiveLip: [1.8, 104.2, 1.5] as V3,
  /** 11. 竖井中心街面坐标（与 TOWN_REDLINES.shaftCenter 严格一致） */
  shaftCenter: [TOWN_REDLINES.shaftCenter[0], TOWN_REDLINES.shaftCenter[1], TOWN_ELEVATIONS.groundTop] as V3,
  /** 北门东侧 7-回城报告 东窗直望 5m 大水车轴心（与下方 4 座跑酷水车构成 5 座 5m 大水车运河阵） */
  canalNorthGateWaterwheel: [15, 185, 4] as V3,
  /** 东侧 4 座 5m 巨型大水车跑酷主阵轴心坐标（轴向 X，顶缘向南运转助推跑酷，底缘浸入 z = 2.35 运河水面） */
  canalLargeWaterwheels: [
    [15, 162, 4] as V3,
    [15, 146, 4] as V3,
    [15, 130, 4] as V3,
    [15, 114, 4] as V3,
  ] as readonly V3[],
  /** 中央广场 52m 应力钟楼中心（偏北避让城主府书房保护盒 y ∈ [-20, -9]） */
  clocktowerCenter: [0, 12, 0] as V3,
} as const;

// ---------- 局部共用几何与物理传动辅助 ----------

/** 城主府书房保护盒留 1 格缓冲，防止广场地坪、地沟或装饰件擦边侵入（红线 4） */
const isNearLordStudy = (x: number, y: number): boolean => {
  const ls = TOWN_REDLINES.lordStudyClearance;
  return x >= ls.x0 - 1 && x < ls.x1 + 1 && y >= ls.y0 - 1 && y < ls.y1 + 1;
};

/**
 * 在共享中继节点的后续滑索上仅补挂「新终端」一侧的真 OBJ chain_conveyor 链轮座，
 * 避免与前一段已挂好的中继链轮座重叠产生 z-fighting。
 */
const addTerminalChainPulley = (
  b: MechBuilder,
  pt: V3,
  from: V3,
  rpm: number,
  phase: number,
  network: string,
): void => {
  const yaw = Math.atan2(pt[1] - from[1], pt[0] - from[0]) + Math.PI;
  const [x, y, z] = pt;
  b.staticObj({ kind: 'chainCasing', x, y, z, yaw });
  b.staticObj({ kind: 'chainPorts', x, y, z, yaw });
  b.wheel({ kind: 'chainWheel', x, y, z, axis: 'z', rpm, phase, network });
  b.wheel({ kind: 'chainShaft', x, y, z, axis: 'z', rpm, phase, network });
};

/** 建一盏 Create 维多利亚工业悬臂路灯（金属桁架立柱 + 横臂 + 铁链暖光吊灯笼） */
const buildIndustrialLamp = (b: MechBuilder, x: number, y: number, zBase: number, armDir: Cardinal, height = 5): void => {
  b.set(x, y, zBase, '切制深板岩砖');
  for (let dz = 1; dz < height; dz++) {
    b.model('金属桁架柱', x, y, zBase + dz);
  }
  const dx = armDir === 'east' ? 1 : armDir === 'west' ? -1 : 0;
  const dy = armDir === 'north' ? 1 : armDir === 'south' ? -1 : 0;
  const beam = dx !== 0 ? '金属桁架X' : '金属桁架Z';
  b.model('安山机壳', x, y, zBase + height);
  b.model(beam, x + dx, y + dy, zBase + height);
  b.model('吊灯笼', x + dx, y + dy, zBase + height - 1);
};

// ---------- 一、中央应力广场与 52m 巨型应力钟楼（plazaPlot: [-40, 40]²） ----------

/**
 * 建造中央应力广场地坪、十字沉降式传动地沟与四角蒸汽锅炉动力亭。
 * 广场地面抬至 z = 0..1（高出街面 0.5m，同原版广场节奏），地沟内双股实转主轴置于 z = 0.55..0.95，
 * 严密避开南侧城主府书房保护盒 x∈[-6,7], y∈[-20,-9], z∈[0,14]。
 */
const buildStressPlaza = (b: MechBuilder): void => {
  const half = plazaHalf;
  const [cx, cy] = PARKOUR_LANDMARK_ANCHORS.clocktowerCenter;
  const ls = TOWN_REDLINES.lordStudyClearance;

  // 1. 广场整体拼花石坪（切制安山岩砖基底 + 深板岩几何星盘环 + 外缘深板岩压边）
  for (let x = -half; x < half; x++) {
    for (let y = -half; y < half; y++) {
      // 城主府书房保护盒内严禁落块（留底面原生平滑石半砖，保证 7-起疑 室内零侵入）
      if (x >= ls.x0 && x < ls.x1 && y >= ls.y0 && y < ls.y1) continue;
      const distTower = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const border = Math.abs(x + 0.5) > half - 2 || Math.abs(y + 0.5) > half - 2;
      const ring =
        (distTower >= 13 && distTower < 15) ||
        (distTower >= 23 && distTower < 24.5) ||
        (distTower >= 34 && distTower < 35.5);
      const diag = Math.abs(Math.abs(x - cx) - Math.abs(y - cy)) <= 0.6 && distTower > 14 && distTower < 35;
      const block: MechBlockName = border
        ? '切制深板岩砖'
        : ring || diag
          ? '深板岩瓦'
          : (Math.abs(x) + Math.abs(y)) % 4 === 0
            ? '磨制安山岩'
            : '切制安山岩砖';
      b.set(x, y, 0, block);
    }
  }

  // 2. 四向放射沉降式透明/铁栏传动地沟（内含奔流转动的双股主轴与啮合小齿轮）
  const carveTrenchY = (tx: number, y0: number, y1: number, rpm: number) => {
    for (let y = y0; y < y1; y++) {
      if (isNearLordStudy(tx, y) || isNearLordStudy(tx - 1, y) || isNearLordStudy(tx + 1, y)) continue;
      // 沟槽清空 z=0 整砖露出街面石板，两侧以深板岩砖+安山机壳框边
      b.clearBox(tx, y, 0, tx + 1, y + 1, 1);
      b.set(tx - 1, y, 0, y % 6 === 0 ? '黄铜机壳' : '切制深板岩砖');
      b.set(tx + 1, y, 0, y % 6 === 0 ? '黄铜机壳' : '切制深板岩砖');
      // 沟底旋转主轴（中心 z = 0.85，干净悬于 z = 0.5 原生石半砖上方）
      const isCog = y % 5 === 0;
      b.spinner({ part: isCog ? '齿轮' : '传动杆', x: tx, y, z: 0.35, axis: 'y', rpm, network: 'plaza_trench' });
      // 间隔铁栏杆/铁活板门透明检修格栅（每隔 3 格留 2 格敞口便于看清底下飞转的齿轮轴）
      if (y % 4 === 0) {
        b.model('铁活板门', tx, y, 1, { scale: 0.98 });
      }
    }
  };

  const carveTrenchX = (ty: number, x0: number, x1: number, rpm: number) => {
    for (let x = x0; x < x1; x++) {
      if (isNearLordStudy(x, ty) || isNearLordStudy(x, ty - 1) || isNearLordStudy(x, ty + 1)) continue;
      b.clearBox(x, ty, 0, x + 1, ty + 1, 1);
      b.set(x, ty - 1, 0, x % 6 === 0 ? '黄铜机壳' : '切制深板岩砖');
      b.set(x, ty + 1, 0, x % 6 === 0 ? '黄铜机壳' : '切制深板岩砖');
      const isCog = x % 5 === 0;
      b.spinner({ part: isCog ? '齿轮' : '传动杆', x, y: ty, z: 0.35, axis: 'x', rpm, network: 'plaza_trench' });
      if (x % 4 === 0) {
        b.model('铁活板门', x, ty, 1, { scale: 0.98 });
      }
    }
  };

  // 北干线（接通南北大街北向、接收东运河动力）、东西双干线、南侧分流干线（优雅绕开城主府书房）
  carveTrenchY(0, 22, 39, 24);
  carveTrenchY(-1, 22, 39, -24);
  carveTrenchX(12, 10, 39, 24);
  carveTrenchX(11, 10, 39, -24);
  carveTrenchX(12, -39, -10, -24);
  carveTrenchX(11, -39, -10, 24);
  // 南向短沟止于 y = -7（距城主府书房 y = -9 留足 2m 缓冲），由黄铜分动枢纽分叉向东西两侧绕行至南大街
  carveTrenchY(0, -6, 3, -24);
  carveTrenchY(-1, -6, 3, 24);
  b.fill(-2, -8, 0, 2, -6, 2, '切制深板岩砖');
  b.set(-1, -7, 1, '黄铜机壳');
  b.set(0, -7, 1, '黄铜机壳');
  b.model('应力表头', -1, -7, 2);
  b.model('转速表头', 0, -7, 2);
  carveTrenchY(-11, -39, 6, 20);
  carveTrenchY(10, -39, 6, -20);

  // 3. 广场四角蒸汽动力引擎底座（4 组 2×2×5 铜流体储罐锅炉 + 往复活塞 + 黄铜飞轮 + 铜管干线）
  const boilerCorners: readonly { x: number; y: number; facing: Cardinal; pipeAxis: 'x' | 'y' }[] = [
    { x: -30, y: 26, facing: 'east', pipeAxis: 'y' },
    { x: 28, y: 26, facing: 'west', pipeAxis: 'y' },
    { x: -30, y: -28, facing: 'east', pipeAxis: 'x' },
    { x: 28, y: -28, facing: 'west', pipeAxis: 'x' },
  ];
  for (const bc of boilerCorners) {
    // 深板岩+黄铜底座围台
    b.fill(bc.x - 1, bc.y - 1, 0, bc.x + 3, bc.y + 3, 2, '切制深板岩砖');
    b.set(bc.x - 1, bc.y - 1, 2, '黄铜机壳');
    b.set(bc.x + 2, bc.y - 1, 2, '黄铜机壳');
    b.set(bc.x - 1, bc.y + 2, 2, '黄铜机壳');
    b.set(bc.x + 2, bc.y + 2, 2, '黄铜机壳');
    buildSteamBoilerUnit(b, {
      x: bc.x,
      y: bc.y,
      z: 1,
      size: 2,
      height: 5,
      engineFacing: bc.facing,
      rpm: 42,
      network: 'plaza_steam',
    });
    // 锅炉旁配压力表与立式暖灯笼
    b.model('工厂仪表亮', bc.x - 1, bc.y, 2);
    b.model('立灯笼', bc.x + 2, bc.y + 2, 3);
    // 顶部实心铜蒸汽管排汽弧（避开仅两片端面的空壳 铜管Y）
    for (let dz = 2; dz <= 6; dz++) {
      b.model(dz === 2 || dz === 6 ? '铜管节' : '蒸汽哨管', bc.x + 2, bc.y, dz);
    }
    b.model('蒸汽哨', bc.x + 2, bc.y, 7);
    if (bc.pipeAxis === 'y') {
      b.model('立灯笼', bc.x - 1, bc.y + 2, 3);
    }
  }

  // 4. 广场外圈维多利亚机械路灯阵与黄铜应力仪表亭
  const lampCoords: readonly [number, number, Cardinal][] = [
    [-14, 34, 'east'],
    [13, 34, 'west'],
    [-14, 24, 'east'],
    [13, 24, 'west'],
    [-22, 16, 'south'],
    [21, 16, 'south'],
    [-22, 7, 'north'],
    [21, 7, 'north'],
    [-14, -4, 'east'],
    [13, -4, 'west'],
    [-14, -26, 'east'],
    [13, -26, 'west'],
    [-34, 16, 'east'],
    [33, 16, 'west'],
    [-34, 7, 'east'],
    [33, 7, 'west'],
  ];
  for (const [lx, ly, dir] of lampCoords) {
    buildIndustrialLamp(b, lx, ly, 1, dir, 5);
  }
};

/**
 * 建造 52m 巨型中央应力钟楼（中心 [0, 12, 0]，顶尖精确 z = 52）。
 * 结构按 6 级维多利亚重工退台分层：
 *   1. z = 0..7   重装深板岩台基与四向地沟动力入口拱门（18×18）
 *   2. z = 7..21  大机械心脏展厅（14×14，四面深凹拱龛嵌巨型黄铜飞轮 + 2:1 啮合齿轮花窗 + 高耸 ornate 哥特铁窗；
 *                 南立面 y=5、z=4..21.5 正对 7-起疑 乔雷夫北窗正中，窗外一览震撼动态机械奇观！）
 *   3. z = 21..28 氧化铜挑檐回廊 + 高耸细长尖拱塔身（12×12，透视内部竖向主传动轴与大齿轮）
 *   4. z = 28..39 四面巨型机械钟盘阁（14×14 挑出，四面发条轴承 + 方解石表盘 + 黄铜指针齿轮 + 飞轮）
 *   5. z = 39..47 四阶氧化渐变铜瓦孟莎折线陡坡顶 + 四面黄铜老虎窗
 *   6. z = 47..52 镂空黄铜灯笼亭 + 水平应力信标大齿轮 + 避雷尖针（顶精确 z = 52）
 */
const buildCentralStressClocktower = (b: MechBuilder): void => {
  const [cx, cy] = PARKOUR_LANDMARK_ANCHORS.clocktowerCenter; // [0, 12]

  // 辅助：画以 (cx, cy) 为中心、半宽 half 的实心层或空心框墙（占 [cx-half, cx+half)×[cy-half, cy+half)）
  const fillSquare = (half: number, z0: number, z1: number, block: MechBlockName) => {
    b.fill(cx - half, cy - half, z0, cx + half, cy + half, z1, block);
  };
  const fillHollow = (half: number, z0: number, z1: number, block: MechBlockName, wallThick = 1) => {
    fillSquare(half, z0, z1, block);
    if (half > wallThick) {
      b.clearBox(cx - half + wallThick, cy - half + wallThick, z0, cx + half - wallThick, cy + half - wallThick, z1);
    }
  };

  // ---------- 第 1 层：重装深板岩基座与四向应力拱门（z = 0..7，18×18） ----------
  fillSquare(9, 0, 3, '切制深板岩砖');
  // 四周收分勒脚楼梯（z = 3，外圈半宽 9）
  for (let i = -9; i < 9; i++) {
    b.set(cx + i, cy - 9, 3, '切制深板岩砖', 'stairNorth');
    b.set(cx + i, cy + 8, 3, '切制深板岩砖', 'stairSouth');
    b.set(cx - 9, cy + i, 3, '切制深板岩砖', 'stairEast');
    b.set(cx + 8, cy + i, 3, '切制深板岩砖', 'stairWest');
  }
  // 基座主墙体（16×16，z = 3..7）
  fillHollow(8, 3, 7, '切制安山岩砖', 2);
  // 四角 3×3 装甲重墩（深板岩混裂 + 工业铁 + 黄铜压冠）
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const px = sx < 0 ? cx - 9 : cx + 6;
    const py = sy < 0 ? cy - 9 : cy + 6;
    b.fill(px, py, 0, px + 3, py + 3, 7, '深板岩砖混裂');
    b.fill(px, py, 3, px + 3, py + 3, 4, '工业铁块');
    b.fill(px, py, 6, px + 3, py + 3, 7, '黄铜机壳');
    // 墩顶暖灯笼与氧化铜小锥帽
    b.set(px + 1, py + 1, 7, '氧化铜瓦');
    b.model('立灯笼', px + 1, py + 1, 8);
  }
  // 第 1 层顶部黄铜+工业铁重型腰线（z = 6..7）
  fillHollow(8, 6, 7, '黄铜机壳', 1);
  // 四向开放机械动力拱门（宽 4、高 5，接入广场十字传动地沟）
  b.clearBox(cx - 2, cy - 9, 1, cx + 2, cy - 5, 6);
  b.clearBox(cx - 2, cy + 5, 1, cx + 2, cy + 9, 6);
  b.clearBox(cx - 9, cy - 2, 1, cx - 5, cy + 2, 6);
  b.clearBox(cx + 5, cy - 2, 1, cx + 9, cy + 2, 6);
  // 拱门内实转大齿轮与齿轮箱汇流
  for (const [gx, gy, axis] of [
    [cx, cy - 7, 'y'],
    [cx, cy + 6, 'y'],
    [cx - 7, cy, 'x'],
    [cx + 6, cy, 'x'],
  ] as readonly [number, number, Axis][]) {
    b.model('齿轮箱', gx, gy, 1);
    b.spinner({ part: '大齿轮', x: gx, y: gy, z: 3, axis, rpm: 12, network: 'clocktower_core' });
    b.spinner({ part: '齿轮', x: gx + (axis === 'y' ? 1 : 0), y: gy + (axis === 'x' ? 1 : 0), z: 4, axis, rpm: -24, phase: Math.PI / 8, network: 'clocktower_core' });
    b.model('吊灯笼', gx, gy, 5);
  }

  // ---------- 第 2 层：大机械心脏展厅（z = 7..21，核心 14×14，正中 7-起疑 窗景！） ----------
  fillHollow(7, 7, 20, '切制安山岩砖', 2);
  // 中心内部深色背墙，让拱龛与无缝高窗呈现出深邃的高对比工业暗影
  fillHollow(4, 7, 20, '深板岩瓦', 1);
  // 四角外凸重型扶壁柱（深板岩砖 + 黄铜节点 + 外贴金属桁架竖骨）
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const px = sx < 0 ? cx - 7 : cx + 5;
    const py = sy < 0 ? cy - 7 : cy + 5;
    b.fill(px, py, 7, px + 2, py + 2, 20, '切制深板岩砖');
    for (const bz of [7, 11, 15, 19]) {
      b.fill(px, py, bz, px + 2, py + 2, bz + 1, '黄铜机壳');
    }
    const ox = sx < 0 ? cx - 8 : cx + 7;
    const oy = sy < 0 ? cy - 8 : cy + 7;
    for (let z = 7; z < 19; z++) {
      b.model('金属桁架柱', ox, py + (sy < 0 ? 0 : 1), z);
      b.model('金属桁架柱', px + (sx < 0 ? 0 : 1), oy, z);
    }
  }
  // 水平工业铁/黄铜腰线（z = 11, 18）
  fillHollow(7, 18, 19, '黄铜机壳', 1);
  fillHollow(7, 19, 20, '工业铁块', 1);

  // 四面巨型机械心脏展龛 + 两侧 2×9 高耸无缝 ornate 哥特拱窗
  const addLowerMechanicalFacade = (facing: Cardinal) => {
    const alongX = facing === 'south' || facing === 'north';
    const wallCoord = facing === 'south' ? cy - 7 : facing === 'north' ? cy + 6 : facing === 'west' ? cx - 7 : cx + 6;
    const inStep = facing === 'south' || facing === 'west' ? 1 : -1;
    const outStep = -inStep;
    const spinAxis: Axis = alongX ? 'y' : 'x';

    // 1. 中央深凹 2 格的巨型机械拱龛（宽 6：偏移 -3..2，高 9：z = 8..17；上沿氧化铜与黄铜拱冠落在 z=14..16，在 7-起疑 窗框内完整入画）
    if (alongX) {
      const yMin = Math.min(wallCoord, wallCoord + inStep);
      const yMax = Math.max(wallCoord, wallCoord + inStep) + 1;
      b.clearBox(cx - 3, yMin, 8, cx + 3, yMax, 17);
      // 拱龛上冠：黄铜机壳挑券 + 氧化铜瓦拱眉（z=14..16，与下方巨型黄铜飞轮形成金绿撞色）
      b.set(cx - 3, wallCoord, 14, '黄铜机壳');
      b.set(cx + 2, wallCoord, 14, '黄铜机壳');
      b.set(cx - 2, wallCoord, 15, '黄铜块');
      b.set(cx + 1, wallCoord, 15, '黄铜块');
      b.fill(cx - 1, wallCoord, 15, cx + 1, wallCoord + 1, 16, '氧化铜瓦');
      b.fill(cx - 2, wallCoord, 16, cx + 2, wallCoord + 1, 17, '斑驳铜瓦');
      // 两侧 2 格宽 × 9 格高无缝 ornate 拱窗（位置 -5..-4 与 +3..+4，z = 8..17；内设浅色内衬与暖灯提亮哥特铁花轮廓）
      for (const wx of [cx - 5, cx + 3]) {
        b.clearBox(wx, yMin, 8, wx + 2, yMax, 17);
        b.window({ x: wx, y: wallCoord, z: 8, facing, width: 2, height: 9, style: 'ornate' });
        b.model('立灯笼', wx, wallCoord + inStep, 9);
        b.model('吊灯笼', wx + 1, wallCoord + inStep, 14);
      }
      // 龛底深板岩+黄铜窗台与暖光灯笼
      b.fill(cx - 3, wallCoord + outStep, 7, cx + 3, wallCoord + outStep + 1, 8, '黄铜机壳');
      b.model('立灯笼', cx - 3, wallCoord + outStep, 8);
      b.model('立灯笼', cx + 2, wallCoord + outStep, 8);
      b.model('吊灯笼', cx - 1, wallCoord, 14);
      b.model('吊灯笼', cx, wallCoord, 14);
    } else {
      const xMin = Math.min(wallCoord, wallCoord + inStep);
      const xMax = Math.max(wallCoord, wallCoord + inStep) + 1;
      b.clearBox(xMin, cy - 3, 8, xMax, cy + 3, 17);
      b.set(wallCoord, cy - 3, 14, '黄铜机壳');
      b.set(wallCoord, cy + 2, 14, '黄铜机壳');
      b.set(wallCoord, cy - 2, 15, '黄铜块');
      b.set(wallCoord, cy + 1, 15, '黄铜块');
      b.fill(wallCoord, cy - 1, 15, wallCoord + 1, cy + 1, 16, '氧化铜瓦');
      b.fill(wallCoord, cy - 2, 16, wallCoord + 1, cy + 2, 17, '斑驳铜瓦');
      for (const wy of [cy - 5, cy + 3]) {
        b.clearBox(xMin, wy, 8, xMax, wy + 2, 17);
        b.window({ x: wallCoord, y: wy, z: 8, facing, width: 2, height: 9, style: 'ornate' });
        b.model('立灯笼', wallCoord + inStep, wy, 9);
        b.model('吊灯笼', wallCoord + inStep, wy + 1, 14);
      }
      b.fill(wallCoord + outStep, cy - 3, 7, wallCoord + outStep + 1, cy + 3, 8, '黄铜机壳');
      b.model('立灯笼', wallCoord + outStep, cy - 3, 8);
      b.model('立灯笼', wallCoord + outStep, cy + 2, 8);
      b.model('吊灯笼', wallCoord, cy - 1, 14);
      b.model('吊灯笼', wallCoord, cy, 14);
    }

    // 2. 拱龛中央巨型黄铜飞轮（center z = 11.1，1.22× 缩放 ≈ 3.35m 直径，占 z∈[9.4,12.8]，在 7-起疑 第 60/540 帧北窗内 100% 完整不裁顶！）
    const hubX = alongX ? cx - 0.5 : wallCoord;
    const hubY = alongX ? wallCoord : cy - 0.5;
    b.wheel({
      kind: 'flywheel',
      x: hubX,
      y: hubY,
      z: 10.6,
      axis: spinAxis,
      rpm: facing === 'south' || facing === 'east' ? 14 : -14,
      scale: 1.22,
      network: 'clocktower_heart',
    });
    // 飞轮左右对称 2:1 啮合大小齿轮玫瑰组（清晰露在飞轮外围两侧，零遮挡、满足真实 Create 1:2 对角啮合）
    const gearDepth = wallCoord + inStep * 0.55;
    const gCoord = (lat: number, gz: number): [number, number, number] =>
      alongX ? [cx + lat, gearDepth, gz] : [gearDepth, cy + lat, gz];
    const [gx0, gy0, gz0] = gCoord(-2.2, 9.2);
    addGearPair(b, {
      x: gx0,
      y: gy0,
      z: gz0,
      axis: spinAxis,
      offset: alongX ? [1, 0, 1] : [0, 1, 1],
      driverSize: 'large',
      drivenSize: 'small',
      rpm: 12,
      network: 'clocktower_heart',
    });
    const [gx1, gy1, gz1] = gCoord(1.2, 9.2);
    addGearPair(b, {
      x: gx1,
      y: gy1,
      z: gz1,
      axis: spinAxis,
      offset: alongX ? [-1, 0, 1] : [0, -1, 1],
      driverSize: 'large',
      drivenSize: 'small',
      rpm: -12,
      network: 'clocktower_heart',
    });
    // 飞轮上侧左右对称再嵌一对反向小齿轮与中心黄铜应力表，构成满框时钟发条构图
    const [gx2, gy2, gz2] = gCoord(-1.8, 12.6);
    addGearPair(b, {
      x: gx2,
      y: gy2,
      z: gz2,
      axis: spinAxis,
      offset: alongX ? [1, 0, 1] : [0, 1, 1],
      driverSize: 'small',
      drivenSize: 'large',
      rpm: 24,
      network: 'clocktower_heart',
    });
    const [mx, my, mz] = gCoord(-0.5, 8.2);
    b.model('工厂仪表亮', mx, my, mz);
  };

  addLowerMechanicalFacade('south');
  addLowerMechanicalFacade('north');
  addLowerMechanicalFacade('east');
  addLowerMechanicalFacade('west');

  // ---------- 氧化铜挑檐观景廊（z = 19..21，外挑 1 格至 16×16，刚好框入 7-起疑 第 540 帧上沿！） ----------
  for (let i = -8; i < 8; i++) {
    const cS = pickCopperStage(0.45, cx + i, cy - 8, 20, 701, 'shingles');
    const cN = pickCopperStage(0.45, cx + i, cy + 7, 20, 701, 'shingles');
    const cW = pickCopperStage(0.45, cx - 8, cy + i, 20, 701, 'shingles');
    const cE = pickCopperStage(0.45, cx + 7, cy + i, 20, 701, 'shingles');
    b.set(cx + i, cy - 8, 19, '切制深板岩砖', 'invStairNorth');
    b.set(cx + i, cy + 7, 19, '切制深板岩砖', 'invStairSouth');
    b.set(cx - 8, cy + i, 19, '切制深板岩砖', 'invStairEast');
    b.set(cx + 7, cy + i, 19, '切制深板岩砖', 'invStairWest');
    b.set(cx + i, cy - 8, 20, cS, 'stairNorth');
    b.set(cx + i, cy + 7, 20, cN, 'stairSouth');
    b.set(cx - 8, cy + i, 20, cW, 'stairEast');
    b.set(cx + 7, cy + i, 20, cE, 'stairWest');
  }
  // 观景廊护栏与角灯
  for (let i = -7; i < 7; i += 2) {
    b.model('铁栏杆', cx + i, cy - 7, 21);
    b.model('铁栏杆', cx + i, cy + 6, 21);
    b.model('铁栏杆', cx - 7, cy + i, 21);
    b.model('铁栏杆', cx + 6, cy + i, 21);
  }
  for (const [lx, ly] of [[cx - 7, cy - 7], [cx + 6, cy - 7], [cx - 7, cy + 6], [cx + 6, cy + 6]]) {
    b.set(lx, ly, 21, '黄铜机壳');
    b.model('立灯笼', lx, ly, 22);
  }

  // ---------- 第 3 层：高耸细长尖拱塔身（z = 21..28，12×12） ----------
  fillHollow(6, 21, 28, '切制安山岩砖', 1);
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const px = sx < 0 ? cx - 6 : cx + 5;
    const py = sy < 0 ? cy - 6 : cy + 5;
    b.fill(px, py, 21, px + 1, py + 1, 28, '切制深板岩砖');
    b.set(px, py, 24, '黄铜机壳');
    b.set(px, py, 27, '黄铜机壳');
    // 四角外贴竖向铜蒸汽导管直贯钟楼阁
    const ox = sx < 0 ? cx - 7 : cx + 6;
    const oy = sy < 0 ? cy - 7 : cy + 6;
    for (let z = 21; z <= 27; z++) {
      const pipePart = z === 21 || z === 24 || z === 27 ? '铜管节' : '蒸汽哨管';
      b.model(pipePart, ox, py, z);
      b.model(pipePart, px, oy, z);
    }
  }
  // 四面 4×5 高耸无缝 ornate 窗，透视塔芯竖直旋转主应力轴与多层大齿轮
  for (const facing of ['south', 'north', 'east', 'west'] as const) {
    if (facing === 'south' || facing === 'north') {
      const fy = facing === 'south' ? cy - 6 : cy + 5;
      b.clearBox(cx - 2, fy, 22, cx + 2, fy + 1, 27);
      b.window({ x: cx - 2, y: fy, z: 22, facing, width: 4, height: 5, style: 'ornate' });
    } else {
      const fx = facing === 'west' ? cx - 6 : cx + 5;
      b.clearBox(fx, cy - 2, 22, fx + 1, cy + 2, 27);
      b.window({ x: fx, y: cy - 2, z: 22, facing, width: 4, height: 5, style: 'ornate' });
    }
  }
  // 塔芯贯通 45 米的垂直旋转主应力传动轴（精确居中于塔心 [cx, cy]，每隔 6 格挂一只大齿轮！）
  addShaftRun(b, {
    from: [cx - 0.5, cy - 0.5, 3],
    to: [cx - 0.5, cy - 0.5, 47],
    axis: 'z',
    rpm: 12,
    bracketEvery: 0,
    largeCogIndices: [3, 9, 15, 21, 27, 33, 39, 44],
    network: 'clocktower_core',
  });

  // ---------- 第 4 层：四面巨型机械钟盘阁（z = 28..39，外挑至 14×14） ----------
  // 托座过渡（z = 28）
  for (let i = -7; i < 7; i++) {
    b.set(cx + i, cy - 7, 28, '切制深板岩砖', 'invStairNorth');
    b.set(cx + i, cy + 6, 28, '切制深板岩砖', 'invStairSouth');
    b.set(cx - 7, cy + i, 28, '切制深板岩砖', 'invStairEast');
    b.set(cx + 6, cy + i, 28, '切制深板岩砖', 'invStairWest');
  }
  fillHollow(7, 29, 39, '切制深板岩砖', 2);
  // 四角黄铜角柱与顶部挑檐（z = 38..39）
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const px = sx < 0 ? cx - 7 : cx + 5;
    const py = sy < 0 ? cy - 7 : cy + 5;
    b.fill(px, py, 29, px + 2, py + 2, 39, '黄铜机壳');
    b.set(px + (sx < 0 ? 0 : 1), py + (sy < 0 ? 0 : 1), 38, '黄铜块');
  }
  fillHollow(7, 29, 30, '黄铜机壳', 1);
  fillHollow(7, 38, 39, '黄铜机壳', 1);

  // 四面 8×8 机械钟盘（方解石表底 + 黄铜 12/3/6/9 刻度 + 发条轴承 + 旋转大齿轮与飞轮指针！）
  const clockZ = 33; // 钟盘圆心高度 z = 33.5
  const addClockFace = (facing: Cardinal) => {
    const alongX = facing === 'south' || facing === 'north';
    const facePos = facing === 'south' ? cy - 7 : facing === 'north' ? cy + 6 : facing === 'west' ? cx - 7 : cx + 6;
    const inStep = facing === 'south' || facing === 'west' ? 1 : -1;
    const outStep = -inStep;
    const axis: Axis = alongX ? 'y' : 'x';
    const bearingRz = facing === 'south' ? 0 : facing === 'north' ? Math.PI : facing === 'east' ? Math.PI / 2 : -Math.PI / 2;

    // 雕凿 8×8 浅凹表盘，四角斜切呈八角黄铜表框
    for (let u = -4; u < 4; u++) {
      for (let dz = -4; dz < 4; dz++) {
        const ax = Math.abs(u + 0.5);
        const az = Math.abs(dz + 0.5);
        const r = Math.hypot(ax, az);
        const gz = clockZ + dz;
        if (r > 4.2) continue;
        const isRim = r > 3.2;
        const isHourMark = (Math.abs(u + 0.5) < 0.8 && Math.abs(dz + 0.5) > 2.2) || (Math.abs(dz + 0.5) < 0.8 && Math.abs(u + 0.5) > 2.2);
        const dialBlock: MechBlockName = isRim ? '黄铜块' : isHourMark ? '工业铁块' : '方解石';
        if (alongX) {
          b.clearBox(cx + u, facePos, gz, cx + u + 1, facePos + 1, gz + 1);
          b.set(cx + u, facePos + inStep, gz, dialBlock);
        } else {
          b.clearBox(facePos, cy + u, gz, facePos + 1, cy + u + 1, gz + 1);
          b.set(facePos + inStep, cy + u, gz, dialBlock);
        }
      }
    }
    // 钟盘中心 Create 发条轴承 + 慢速运转黄铜指针大齿轮 + 外圈 1.55× 巨型黄铜飞轮表圈（严格对心 z = clockZ）
    const bx = alongX ? cx - 0.5 : facePos;
    const by = alongX ? facePos : cy - 0.5;
    b.model('发条轴承', bx, by, clockZ - 0.5, { rz: bearingRz });
    b.wheel({
      kind: 'flywheel',
      x: bx,
      y: by,
      z: clockZ - 0.5,
      axis,
      rpm: 4,
      scale: 1.55,
      network: 'clocktower_dial',
    });
    // 表盘外立面四隅旋转齿轮（随钟摆慢转，远近景都极有机械动感）
    const cogPos = facePos + outStep * 0.25;
    b.spinner({
      part: '大齿轮',
      x: alongX ? cx - 2 : cogPos,
      y: alongX ? cogPos : cy - 2,
      z: clockZ + 2,
      axis,
      rpm: -8,
      network: 'clocktower_dial',
    });
    b.spinner({
      part: '齿轮',
      x: alongX ? cx - 1 : cogPos,
      y: alongX ? cogPos : cy - 1,
      z: clockZ + 3,
      axis,
      rpm: 16,
      phase: Math.PI / 8,
      network: 'clocktower_dial',
    });
    // 表盘正上方暖色照明吊灯笼
    b.model('吊灯笼', alongX ? cx : facePos + outStep, alongX ? facePos + outStep : cy, clockZ + 4);
  };

  addClockFace('south');
  addClockFace('north');
  addClockFace('east');
  addClockFace('west');

  // 钟楼阁顶重型深板岩倒梯挑檐（z = 38）
  for (let i = -8; i < 8; i++) {
    b.set(cx + i, cy - 8, 38, '切制深板岩砖', 'invStairNorth');
    b.set(cx + i, cy + 7, 38, '切制深板岩砖', 'invStairSouth');
    b.set(cx - 8, cy + i, 38, '切制深板岩砖', 'invStairEast');
    b.set(cx + 7, cy + i, 38, '切制深板岩砖', 'invStairWest');
  }

  // ---------- 第 5 层：四阶氧化渐变铜瓦孟莎折线顶（z = 39..47） ----------
  const mansardLevels: readonly { z: number; half: number; t01: number }[] = [
    { z: 39, half: 8, t01: 0.08 },
    { z: 40, half: 7, t01: 0.2 },
    { z: 41, half: 7, t01: 0.34 },
    { z: 42, half: 6, t01: 0.48 },
    { z: 43, half: 6, t01: 0.62 },
    { z: 44, half: 5, t01: 0.74 },
    { z: 45, half: 5, t01: 0.85 },
    { z: 46, half: 4, t01: 0.94 },
  ];
  for (const lv of mansardLevels) {
    const h = lv.half;
    // 内核封实防漏光
    if (h > 1) fillSquare(h - 1, lv.z, lv.z + 1, '深板岩瓦');
    for (let i = -h; i < h; i++) {
      const isCorner = i === -h || i === h - 1;
      const matS: MechBlockName = isCorner ? '黄铜块' : pickCopperStage(lv.t01, cx + i, cy - h, lv.z, 709, 'shingles');
      const matN: MechBlockName = isCorner ? '黄铜块' : pickCopperStage(lv.t01, cx + i, cy + h - 1, lv.z, 709, 'shingles');
      const matW: MechBlockName = isCorner ? '黄铜块' : pickCopperStage(lv.t01, cx - h, cy + i, lv.z, 709, 'shingles');
      const matE: MechBlockName = isCorner ? '黄铜块' : pickCopperStage(lv.t01, cx + h - 1, cy + i, lv.z, 709, 'shingles');
      const shapeS = lv.z % 2 === 1 ? 'stairNorth' : 'full';
      const shapeN = lv.z % 2 === 1 ? 'stairSouth' : 'full';
      const shapeW = lv.z % 2 === 1 ? 'stairEast' : 'full';
      const shapeE = lv.z % 2 === 1 ? 'stairWest' : 'full';
      b.set(cx + i, cy - h, lv.z, matS, isCorner ? 'full' : shapeS);
      b.set(cx + i, cy + h - 1, lv.z, matN, isCorner ? 'full' : shapeN);
      b.set(cx - h, cy + i, lv.z, matW, isCorner ? 'full' : shapeW);
      b.set(cx + h - 1, cy + i, lv.z, matE, isCorner ? 'full' : shapeE);
    }
  }
  // 孟莎顶四面突出黄铜老虎窗（z = 40..43）
  for (const facing of ['south', 'north', 'east', 'west'] as const) {
    if (facing === 'south' || facing === 'north') {
      const dy = facing === 'south' ? cy - 7 : cy + 6;
      b.fill(cx - 2, dy, 40, cx + 2, dy + 1, 43, '黄铜机壳');
      b.clearBox(cx - 1, dy, 40, cx + 1, dy + 1, 42);
      b.window({ x: cx - 1, y: dy, z: 40, facing, width: 2, height: 2, style: 'ornate' });
      b.fill(cx - 1, dy, 43, cx + 1, dy + 1, 44, '氧化铜瓦');
    } else {
      const dx = facing === 'west' ? cx - 7 : cx + 6;
      b.fill(dx, cy - 2, 40, dx + 1, cy + 2, 43, '黄铜机壳');
      b.clearBox(dx, cy - 1, 40, dx + 1, cy + 1, 42);
      b.window({ x: dx, y: cy - 1, z: 40, facing, width: 2, height: 2, style: 'ornate' });
      b.fill(dx, cy - 1, 43, dx + 1, cy + 1, 44, '氧化铜瓦');
    }
  }

  // ---------- 第 6 层：镂空黄铜灯笼亭与 52m 避雷尖顶（z = 47..52，精确封顶 z = 52） ----------
  fillSquare(3, 47, 48, '黄铜机壳');
  // 四角立柱支撑穹顶，四面镂空露出顶部高速水平应力信标大齿轮与暖灯
  for (const [lx, ly] of [[cx - 2, cy - 2], [cx + 1, cy - 2], [cx - 2, cy + 1], [cx + 1, cy + 1]]) {
    b.model('金属桁架柱', lx, ly, 48);
    b.model('金属桁架柱', lx, ly, 49);
    b.model('立灯笼', lx, ly, 48);
  }
  b.wheel({ kind: 'flywheel', x: cx - 0.5, y: cy - 0.5, z: 48, axis: 'z', rpm: 18, scale: 1.15, network: 'clocktower_core' });
  fillSquare(2, 50, 51, '氧化铜瓦');
  // 顶尖黄铜避雷针尖（z = 51..52，精确触达 TOWN_ELEVATIONS.clocktowerTopZ = 52）
  b.cuboid(cx - 0.35, cy - 0.35, 51, 0.7, 0.7, 1.0, '黄铜块');
};

// ---------- 二、东运河动力带、5 座 5m 大水车阵、跨街天桥、井北龙门桁架与 Create 6.0 高空滑索 ----------

/**
 * 在东运河（x∈[12,26], y∈[46,196]）架设单座 5m Create 真 OBJ 大水车及其完整物理传动链：
 * - 西岸深板岩轴承墩 + X 轴传动杆连入大水车轮毂
 * - 东侧外露 16 齿大齿轮（rpm = +10，与 OBJ 大水车 rpm = -10 物理同向！）+ 对角 2:1 啮合 8 齿小齿轮（rpm = -20，错半齿不穿齿）
 * - 齿轮箱换向垂直传动杆直攀 z = 10 主动力干线，并可选外挂 2.75m 旋转黄铜飞轮！
 */
const buildCanalWaterwheelBay = (
  b: MechBuilder,
  wy: number,
  opts: { withFlywheel: boolean; maxRiserZ: number; network: string },
): void => {
  // 1. 5m Create 真 OBJ 大水车（中心 [15.5, wy+0.5, 4.5]，半径 2.438m，底浸 z=2.35 水面，顶精确 6.94）
  // 符号约定：SpinningObjKindBatch axis='x' 的局部 Y 映射至世界 -X，故 rpm=-10 时水车顶部向南(-Y)推进跑酷，
  // 与同轴 SpinningBlockBatch（axis='x' 绕 +X 转）的 rpm=+10 物理转向 100% 同步。
  const wheelObjRpm = -10;
  const shaftRpm = 10;
  b.wheel({ kind: 'largeWater', x: 15, y: wy, z: 4, axis: 'x', rpm: wheelObjRpm, network: opts.network });

  // 2. 西岸重型深板岩+桁架轴承墩与临街外露 2:1 物理啮合齿轮箱（x = 12..14，面向主街阳光直观展示齿轮咬合！）
  b.fill(12, wy - 1, 0, 14, wy + 2, 3, '切制深板岩砖');
  b.set(13, wy, 3, '工业铁块');
  b.set(13, wy, 4, '安山机壳');
  b.model('立灯笼', 12, wy - 1, 3);
  b.model('金属桁架柱', 12, wy - 1, 3);
  b.model('金属桁架柱', 12, wy - 1, 4);
  b.model('金属桁架柱', 12, wy + 1, 3);
  b.model('金属桁架柱', 12, wy + 1, 4);
  b.model('金属桁架Z', 12, wy, 5);
  // 西轴杆连进轮毂，并穿出西墩在 x = 12 临街侧展示 16 齿大齿轮 ↔ 8 齿小齿轮 2:1 物理反向啮合！
  b.spinner({ part: '传动杆', x: 14, y: wy, z: 4, axis: 'x', rpm: shaftRpm, network: opts.network });
  addGearPair(b, {
    x: 12,
    y: wy,
    z: 4,
    axis: 'x',
    offset: [0, 1, 1],
    driverSize: 'large',
    drivenSize: 'small',
    rpm: shaftRpm,
    phase: 0,
    network: opts.network,
  });
  b.model('黄铜机壳', 13, wy + 1, 5);
  b.model('应力表头', 12, wy + 1, 6);
  if (opts.withFlywheel) {
    // 临街外挂 2.75m 旋转黄铜飞轮（与二级高速小齿轮联动，在 6-追进竖井 侧视与望远特写中耀眼夺目！）
    b.wheel({
      kind: 'flywheel',
      x: 12.2,
      y: wy - 1,
      z: 5.5,
      axis: 'x',
      rpm: 20,
      scale: 0.78,
      network: opts.network,
    });
  }

  // 3. 东侧外露 2:1 物理啮合齿轮箱组（x = 16..18）
  b.spinner({ part: '传动杆', x: 16, y: wy, z: 4, axis: 'x', rpm: shaftRpm, network: opts.network });
  // 对角 1 格（[0, 1, 1]，中心距 √2 ≈ 1.414m，大齿 r=0.94 + 小齿 r=0.56 = 1.50m）：Create 真 2:1 反向咬合
  const { drivenRpm, drivenPhase } = addGearPair(b, {
    x: 17,
    y: wy,
    z: 4,
    axis: 'x',
    offset: [0, 1, 1],
    driverSize: 'large',
    drivenSize: 'small',
    rpm: shaftRpm,
    phase: 0,
    network: opts.network,
  });
  // 二级齿轮再咬合一只同平面正交小齿轮（1:1 反向）把动力推至竖向齿轮箱
  b.spinner({
    part: '齿轮',
    x: 17,
    y: wy + 2,
    z: 5,
    axis: 'x',
    rpm: -drivenRpm,
    phase: -drivenPhase + Math.PI / 8,
    network: opts.network,
  });
  b.set(18, wy, 4, '黄铜机壳');
  b.model('齿轮箱', 18, wy + 1, 5);
  // 竖向实转立轴爬升接入 z = maxRiserZ（10m 标准高程主动力干线）
  addShaftRun(b, {
    from: [18, wy + 1, 6],
    to: [18, wy + 1, opts.maxRiserZ - 1],
    axis: 'z',
    rpm: drivenRpm,
    bracketEvery: 3,
    bracketPart: '安山机壳',
    cogIndices: [2],
    network: opts.network,
  });
  b.model('齿轮箱', 18, wy + 1, opts.maxRiserZ);
  b.model('应力表头', 18, wy, 5);

  // 4. 可选外挂 2.75m 旋转黄铜飞轮（与二级轴同速，增强日光金属反光与近景望远机械密度）
  if (opts.withFlywheel) {
    b.spinner({ part: '传动杆', x: 17, y: wy + 1, z: 5, axis: 'x', rpm: drivenRpm, network: opts.network });
    b.wheel({
      kind: 'flywheel',
      x: 17,
      y: wy + 2,
      z: 6,
      axis: 'x',
      rpm: drivenRpm, // OBJ X轴反号后恰好与相邻齿轮视觉呼应
      scale: 0.92,
      network: opts.network,
    });
    b.model('安山机壳', 18, wy + 2, 6);
  }
};

/** 建一座横跨东运河的低矮深板岩拱券过街桥（用于 y∈[97,103] 与 y∈[150,156] 横街） */
const buildCanalCulvertBridge = (b: MechBuilder, y0: number, y1: number): void => {
  // 桥台立于运河两岸 x = 12 与 x = 18，拱跨留出 z = 0..3 给水面通过
  b.fill(12, y0, 0, 13, y1, 3, '切制深板岩砖');
  b.fill(18, y0, 0, 19, y1, 3, '切制深板岩砖');
  b.fill(12, y0, 3, 19, y1, 4, '切制安山岩砖', 'slabBottom');
  // 桥面南北两缘工业铁栏杆与角灯
  for (let x = 12; x <= 18; x++) {
    b.model('铁栏杆', x, y0, 4);
    b.model('铁栏杆', x, y1 - 1, 4);
  }
  b.model('立灯笼', 12, y0, 4);
  b.model('立灯笼', 12, y1 - 1, 4);
};

// ---------- 东运河三段工坊专用生存石材色板与屋顶原语 ----------
// 用户 12-04 定：民用与动力小工坊不用昂贵绿铜屋顶，也不把重要原材料安山岩用来砌普通墙面，改用花岗岩、深板岩瓦、凝灰岩、火山渣与砖木。

const CANAL_GRANITE_PALETTE: ArchitecturePalette = {
  plinth: '切制深板岩砖',
  wall: '切制花岗岩砖',
  framePillar: '去皮云杉立柱',
  frameBeamX: '去皮云杉横梁X',
  frameBeamY: '去皮云杉横梁Y',
  trim: '磨制深板岩',
  accent: '安山机壳',
  windowStyle: 'industrial',
};

const CANAL_BRICK_GRANITE_PALETTE: ArchitecturePalette = {
  plinth: '切制深板岩砖',
  wall: '砖块',
  framePillar: '去皮深橡立柱',
  frameBeamX: '去皮深橡横梁X',
  frameBeamY: '去皮深橡横梁Y',
  trim: '切制花岗岩砖',
  accent: '磨制花岗岩',
  windowStyle: 'ornate',
};

const CANAL_TUFF_FOUNDRY_PALETTE: ArchitecturePalette = {
  plinth: '深板岩砖混裂',
  wall: '切制凝灰岩砖',
  framePillar: '去皮深橡立柱',
  frameBeamX: '去皮深橡横梁X',
  frameBeamY: '去皮深橡横梁Y',
  trim: '深橡木板',
  accent: '安山机壳',
  windowStyle: 'industrial',
};

/** 建一座工业生存石瓦/木瓦双坡人字屋顶（支持主瓦+风化次瓦自然混拼、花岗岩/石材山墙压边与屋脊封口） */
const buildStoneGableRoof = (
  b: MechBuilder,
  opts: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    baseZ: number;
    overhang: number;
    primaryTile: MechBlockName;
    weatheredTile: MechBlockName;
    weatheredRatio: number;
    edgeTrim: MechBlockName;
    gableWall: MechBlockName;
    ridgeCap: MechBlockName;
    seed: number;
  },
): void => {
  const {
    x0,
    y0,
    x1,
    y1,
    baseZ,
    overhang,
    primaryTile,
    weatheredTile,
    weatheredRatio,
    edgeTrim,
    gableWall,
    ridgeCap,
    seed,
  } = opts;
  const span = x1 - x0;
  const steps = Math.max(1, Math.floor((span + 1) / 2));
  for (let s = 0; s < steps; s++) {
    const z = baseZ + s;
    const xWest = x0 - overhang + s;
    const xEast = x1 - 1 + overhang - s;
    for (let y = y0 - overhang; y < y1 + overhang; y++) {
      const isEdge = y === y0 - overhang || y === y1 + overhang - 1;
      const pickMat = (x: number): MechBlockName =>
        isEdge ? edgeTrim : cellHash01(x, y, z, seed) < weatheredRatio ? weatheredTile : primaryTile;
      b.set(xWest, y, z, pickMat(xWest), 'stairEast');
      if (xEast > xWest) b.set(xEast, y, z, pickMat(xEast), 'stairWest');
      else b.set(xWest, y, z, ridgeCap, 'slabBottom');
    }
    // 南北两侧山墙封实
    if (xEast - xWest >= 2) {
      b.fill(xWest + 1, y0, z, xEast, y0 + 1, z + 1, gableWall);
      b.fill(xWest + 1, y1 - 1, z, xEast, y1, z + 1, gableWall);
    }
  }
};

/** 建一座工业花岗岩平顶露台屋面（带切制花岗岩女儿墙、3 座高窗采光天窗与木箱/木桶装卸杂物，严守 z1 ≤ 15m） */
const buildGraniteTerraceRoof = (b: MechBuilder, x0: number, y0: number, x1: number, y1: number, baseZ: number): void => {
  // 露台底板（深板岩瓦与磨制花岗岩耐压格拼）
  for (let x = x0; x < x1; x++) {
    for (let y = y0; y < y1; y++) {
      const block: MechBlockName = (x + y) % 3 === 0 ? '磨制花岗岩' : '深板岩瓦';
      b.set(x, y, baseZ, block);
    }
  }
  // 四周切制花岗岩砖女儿墙（凹凸垛口节奏，顶面 z = baseZ + 1.5 ≤ 13.5）
  for (let x = x0; x < x1; x++) {
    b.set(x, y0, baseZ + 1, '切制花岗岩砖', 'slabBottom');
    b.set(x, y1 - 1, baseZ + 1, '切制花岗岩砖', 'slabBottom');
  }
  for (let y = y0; y < y1; y++) {
    const isPier = y === y0 || y === y1 - 1 || (y - y0) % 6 === 0;
    b.set(x0, y, baseZ + 1, isPier ? '磨制花岗岩' : '切制花岗岩砖', isPier ? 'full' : 'slabBottom');
    b.set(x1 - 1, y, baseZ + 1, isPier ? '磨制花岗岩' : '切制花岗岩砖', isPier ? 'full' : 'slabBottom');
    if (isPier && (y - y0) % 12 === 0) {
      b.model('立灯笼', x0, y, baseZ + 2);
    }
  }
  // 3 座错落工业采光天窗（z = baseZ + 1..baseZ + 2.5，总高不超 13.5m）
  for (const sy of [y0 + 5, y0 + 18, y0 + 31]) {
    if (sy + 6 >= y1 - 1) continue;
    b.fill(x0 + 1, sy, baseZ + 1, x1 - 1, sy + 6, baseZ + 2, '工业铁窗整块');
    b.set(x0 + 1, sy, baseZ + 1, '深橡木板');
    b.set(x1 - 2, sy, baseZ + 1, '深橡木板');
    b.set(x0 + 1, sy + 5, baseZ + 1, '深橡木板');
    b.set(x1 - 2, sy + 5, baseZ + 1, '深橡木板');
    b.fill(x0 + 1, sy, baseZ + 2, x1 - 1, sy + 6, baseZ + 3, '深板岩瓦', 'slabBottom');
  }
  // 露台露天储货木箱、木桶与蒸汽排气管（丰富中景与俯瞰工业生活质感）
  for (const [cx, cy, part] of [
    [x0 + 2, y0 + 2, '捆扎纸箱'],
    [x0 + 3, y0 + 2, '木桶'],
    [x0 + 2, y0 + 13, '纸箱'],
    [x0 + 3, y0 + 14, '捆扎纸箱'],
    [x0 + 2, y0 + 26, '木桶'],
    [x0 + 3, y0 + 27, '纸箱'],
    [x0 + 2, y0 + 38, '捆扎纸箱'],
  ] as readonly [number, number, '捆扎纸箱' | '纸箱' | '木桶'][]) {
    if (cy < y1 - 1) b.model(part, cx, cy, baseZ + 1);
  }
  b.model('蒸汽哨管', x1 - 2, y0 + 14, baseZ + 1);
  b.model('铜管节', x1 - 2, y0 + 14, baseZ + 2);
};

/**
 * 建造东运河全线（x∈[12,26], y∈[46,196]）、5 座 5m 大水车阵、沿河石瓦动力工坊、
 * 北门跨街传送带天桥（y≈180, z=16）、井北重型龙门吊桁架（y∈[112,120], z=10..14）
 * 与 Create 6.0 四跨连续高空 chain_conveyor 链式滑索网。
 */
const buildEastCanalAndAerialKinetics = (b: MechBuilder): void => {
  // ---------- 1. 深板岩引水明渠与动画水面（x∈[12,19], y∈[48,195]） ----------
  // 渠底深板岩瓦实铺（z = 0..1，彻底压盖城内 z = 0.5 惨白石半砖地面，零穿帮）
  b.fill(13, 48, 0, 18, 195, 1, '深板岩瓦');
  // 西岸河堤（x = 12，收薄顶缘至 z = 2.28 贴近水面，配临街横向铜管与黄铜节点，让街面视角也能看到奔涌蓝水与精致工业堤壁）
  b.fill(12, 48, 0, 13, 195, 2, '切制深板岩砖');
  b.cuboid(12, 48, 2.0, 1, 147, 0.28, '深板岩瓦');
  b.fill(18, 48, 0, 19, 195, 3, '切制深板岩砖');
  // 动画流动水面（z = 2.25，5m 大水车底缘 z = 2.06 恰好浸入水中 0.19m 翻涌水花，且与西堤顶齐平不遮水）
  b.water({ x0: 13, x1: 18, y0: 48, y1: 195, z: 2.25 });
  // 西岸河堤每隔 6 格挂铜管与黄铜监测表，打破长石墙单调感
  for (let y = 52; y <= 192; y += 6) {
    if ((y >= 96 && y <= 104) || (y >= 149 && y <= 157)) continue;
    if ([114, 130, 146, 162, 185].some((wy) => Math.abs(y - wy) <= 2)) continue;
    b.set(12, y, 1, '安山机壳');
    b.model('铜管节', 11.75, y, 1);
    if (y % 12 === 0) b.model('黄铜机壳', 12, y, 1.5, { scale: 0.96 });
  }

  // 两条东西横街处的石拱过河桥（y∈[150,156] 与 y∈[97,103]，均远离竖井 10m 净空）
  buildCanalCulvertBridge(b, 150, 156);
  buildCanalCulvertBridge(b, 97, 103);

  // 北端进水闸门头（y∈[192,196]，接北城墙水系）
  b.fill(12, 193, 0, 19, 196, 6, '切制深板岩砖');
  b.clearBox(13, 193, 1, 18, 196, 4);
  for (let x = 13; x < 18; x++) {
    b.model('铁栏杆', x, 193, 3);
    b.model('铁栏杆', x, 193, 4);
  }
  b.fill(12, 193, 5, 19, 196, 6, '黄铜机壳');
  b.model('绳索滑轮', 15, 193, 6);
  b.model('立灯笼', 12, 193, 6);
  b.model('立灯笼', 18, 193, 6);

  // 南端暗渠分流闸门（y∈[46,49]，把运河水与主轴送入中央应力广场）
  b.fill(12, 46, 0, 19, 49, 5, '切制深板岩砖');
  b.clearBox(13, 46, 1, 18, 49, 3);
  for (let x = 13; x < 18; x++) {
    b.model('铁栏杆', x, 48, 2);
  }
  b.fill(12, 46, 4, 19, 49, 5, '安山机壳');
  b.model('立灯笼', 12, 48, 5);
  b.model('立灯笼', 18, 48, 5);

  // 西岸河堤每隔 10 格一盏低位工业铁柱灯笼（避开水车位与横街）
  for (let y = 54; y <= 190; y += 10) {
    if ((y >= 96 && y <= 104) || (y >= 149 && y <= 157)) continue;
    if ([114, 130, 146, 162, 185].some((wy) => Math.abs(y - wy) <= 3)) continue;
    b.model('金属桁架柱', 12, y, 3);
    b.model('立灯笼', 12, y, 4);
  }

  // ---------- 2. 五座 5m Create 真 OBJ 大水车阵（+ 南段辅助小水车涡轮） ----------
  const largeWheels: readonly { y: number; flywheel: boolean }[] = [
    { y: PARKOUR_LANDMARK_ANCHORS.canalNorthGateWaterwheel[1], flywheel: true }, // 185：7-回城报告 东窗核心前景
    { y: PARKOUR_LANDMARK_ANCHORS.canalLargeWaterwheels[0][1], flywheel: true }, // 162
    { y: PARKOUR_LANDMARK_ANCHORS.canalLargeWaterwheels[1][1], flywheel: false }, // 146
    { y: PARKOUR_LANDMARK_ANCHORS.canalLargeWaterwheels[2][1], flywheel: true }, // 130：waterwheelRimPad 踏点水车
    { y: PARKOUR_LANDMARK_ANCHORS.canalLargeWaterwheels[3][1], flywheel: false }, // 114：井北龙门东塔联轴水车
  ];
  for (const w of largeWheels) {
    buildCanalWaterwheelBay(b, w.y, { withFlywheel: w.flywheel, maxRiserZ: 10, network: 'east_canal_wheels' });
  }
  // 南段运河补充 1 座 3m 标准水车（保持南段水渠动态活力，严守 15m 限高）
  b.wheel({ kind: 'smallWater', x: 15, y: 72, z: 3, axis: 'x', rpm: -16, network: 'east_canal_wheels' });
  b.spinner({ part: '传动杆', x: 16, y: 72, z: 3, axis: 'x', rpm: 16, network: 'east_canal_wheels' });
  addGearPair(b, {
    x: 17,
    y: 72,
    z: 3,
    axis: 'x',
    offset: [0, 1, 1],
    driverSize: 'large',
    drivenSize: 'small',
    rpm: 16,
    network: 'east_canal_wheels',
  });
  b.model('齿轮箱', 18, 73, 4);
  addShaftRun(b, { from: [18, 73, 5], to: [18, 73, 9], axis: 'z', rpm: -32, bracketEvery: 3, network: 'east_canal_wheels' });
  b.model('齿轮箱', 18, 73, 10);

  // ---------- 3. 沿运河东岸全线贯通的 z = 10 主动力传动干线 + 工业铁桁架检修栈道（z = 7） ----------
  addShaftRun(b, {
    from: [18, 40, TOWN_ELEVATIONS.lowPipeZ],
    to: [18, 193, TOWN_ELEVATIONS.lowPipeZ],
    axis: 'y',
    rpm: 20,
    bracketEvery: 8,
    bracketPart: '安山机壳',
    cogIndices: [14, 38, 74, 90, 106, 122, 145],
    network: 'east_canal_trunk',
  });
  // 从运河东岸主干线（x=18, y=40, z=10）经十字换向入广场北传动轴（把运河水力并入中央广场应力网）
  b.model('齿轮箱', 18, 40, TOWN_ELEVATIONS.lowPipeZ);
  addShaftRun(b, {
    from: [1, 40, TOWN_ELEVATIONS.lowPipeZ],
    to: [17, 40, TOWN_ELEVATIONS.lowPipeZ],
    axis: 'x',
    rpm: -20,
    bracketEvery: 5,
    bracketPart: '金属桁架柱',
    network: 'east_canal_trunk',
  });
  b.model('齿轮箱', 0, 40, TOWN_ELEVATIONS.lowPipeZ);
  addShaftRun(b, {
    from: [0, 40, 1],
    to: [0, 40, TOWN_ELEVATIONS.lowPipeZ - 1],
    axis: 'z',
    rpm: 20,
    bracketEvery: 3,
    bracketPart: '安山机壳',
    network: 'east_canal_trunk',
  });

  // 沿东岸 x = 18..19 架设 z = 7 工业铁桁架检修栈道（在水车之间向西探出观景平台，轮顶上方完全敞开不挡跑酷踩轮！）
  for (let y = 50; y <= 191; y++) {
    if ((y >= 97 && y < 103) || (y >= 150 && y < 156)) continue;
    b.model('金属桁架Z', 18, y, 7);
    b.model('安山脚手架', 19, y, 7);
    if (y % 8 === 0) {
      b.model('金属桁架柱', 19, y, 4);
      b.model('金属桁架柱', 19, y, 5);
      b.model('金属桁架柱', 19, y, 6);
      b.model('吊灯笼', 18, y, 6);
    }
    const nearWheel = largeWheels.some((w) => Math.abs(y - w.y) <= 3);
    if (!nearWheel) {
      b.model('铁栏杆', 18, y, 8);
    }
  }

  // ---------- 4. 运河东岸三段 Create 工业生存石材动力工坊（x∈[20,26]，告别亮绿铜顶、珍惜安山岩，中南两段严格 ≤ 15m 限高！） ----------
  // 4A. 北段花岗岩深板岩瓦水力工坊（y∈[164,191]，在 crossingCornerBoxes y1=150 以北；花岗岩墙 + 深板岩瓦/裂纹深板岩瓦人字顶）
  buildRecessedBuildingShell(b, {
    x0: 20,
    y0: 164,
    x1: 26,
    y1: 191,
    z0: 0,
    z1: 14,
    palette: CANAL_GRANITE_PALETTE,
    plinthH: 3,
    baySpan: 5,
    floorH: 5,
    windowFaces: ['west', 'north', 'south'],
    protrudeFrame: false,
  });
  buildStoneGableRoof(b, {
    x0: 20,
    y0: 164,
    x1: 26,
    y1: 191,
    baseZ: 14,
    overhang: 1,
    primaryTile: '深板岩瓦',
    weatheredTile: '裂纹深板岩瓦',
    weatheredRatio: 0.28,
    edgeTrim: '切制花岗岩砖',
    gableWall: '切制花岗岩砖',
    ridgeCap: '磨制深板岩',
    seed: 2041,
  });
  // 精确对齐 PARKOUR_LANDMARK_ANCHORS.firstCopperRoof = [18.5, 178.0, 15.5] 的实心深板岩瓦/花岗岩挑台（键名与坐标原样锁定保 B5 跑酷）
  b.fill(18, 176, 14, 21, 181, 15, '切制深板岩砖');
  for (let x = 18; x < 21; x++) {
    for (let y = 176; y < 181; y++) {
      const isBorder = x === 18 || y === 176 || y === 180;
      const padMat: MechBlockName = isBorder ? '切制花岗岩砖' : cellHash01(x, y, 15, 2042) < 0.3 ? '裂纹深板岩瓦' : '深板岩瓦';
      b.set(x, y, 15, padMat, 'slabBottom');
    }
  }
  b.model('金属桁架柱', 18, 176, 12);
  b.model('金属桁架柱', 18, 176, 13);
  b.model('金属桁架柱', 18, 180, 12);
  b.model('金属桁架柱', 18, 180, 13);

  // 4B. 中段限高运河红砖花岗岩平顶露台动力房（y∈[106,148]，屋顶天窗与货箱露台形态错开，严格压在 z1 ≤ 14.0 ≤ 15.0 守红线 3！）
  buildRecessedBuildingShell(b, {
    x0: 20,
    y0: 106,
    x1: 26,
    y1: 148,
    z0: 0,
    z1: 11,
    palette: CANAL_BRICK_GRANITE_PALETTE,
    plinthH: 3,
    baySpan: 5,
    floorH: 4,
    windowFaces: ['west', 'north', 'south'],
    protrudeFrame: false,
  });
  buildGraniteTerraceRoof(b, 20, 106, 26, 148, 11);
  // 中段工坊西立面挂铜管、工厂仪表与外露暖灯（让 6-追进竖井 侧视极其丰富）
  for (let y = 110; y <= 144; y += 8) {
    for (let z = 3; z <= 10; z++) {
      b.model(z === 3 || z === 7 ? '铜管节' : '蒸汽哨管', 19, y, z);
    }
    b.model('铜管节', 19, y, 11);
    b.model('工厂仪表亮', 19, y + 2, 8);
    b.model('吊灯笼', 19, y + 4, 10);
  }

  // 4C. 南段限高运河凝灰岩火山渣坡顶蒸汽泵房（y∈[51,95]，凝灰岩墙 + 切制火山渣砖/深橡瓦低坡顶，严格压在 z1 ≤ 14.0 ≤ 15.0 守红线 3！）
  buildRecessedBuildingShell(b, {
    x0: 20,
    y0: 51,
    x1: 26,
    y1: 95,
    z0: 0,
    z1: 11,
    palette: CANAL_TUFF_FOUNDRY_PALETTE,
    plinthH: 3,
    baySpan: 6,
    floorH: 4,
    windowFaces: ['west', 'north', 'south'],
    protrudeFrame: false,
  });
  buildStoneGableRoof(b, {
    x0: 20,
    y0: 51,
    x1: 26,
    y1: 95,
    baseZ: 11,
    overhang: 0,
    primaryTile: '切制火山渣砖',
    weatheredTile: '深橡木板',
    weatheredRatio: 0.24,
    edgeTrim: '切制花岗岩砖',
    gableWall: '切制凝灰岩砖',
    ridgeCap: '深板岩瓦',
    seed: 2049,
  });

  // ---------- 5. 北门南侧跨街金属桁架传送带天桥（y∈[178,182], z=16；7-回城报告 东窗绝美中景！） ----------
  buildGirderTrussBridge(b, {
    x0: -12,
    y0: 178,
    x1: 19,
    y1: 182,
    deckZ: TOWN_ELEVATIONS.skyBridgeZ,
    axis: 'x',
    withShaft: true,
    rpm: 24,
    network: 'north_skybridge',
  });
  // 西端贴主街西沿双立柱支撑塔（x = -12，严避西侧 B3 街区与 commandRoomPlot y≥183）
  for (const py of [178, 181]) {
    b.fill(-12, py, 0, -11, py + 1, 3, '切制深板岩砖');
    for (let z = 3; z < TOWN_ELEVATIONS.skyBridgeZ; z++) {
      b.model('金属桁架柱', -12, py, z);
    }
    b.model('安山机壳', -12, py, TOWN_ELEVATIONS.skyBridgeZ - 1);
  }
  // 东端与北工坊之间加密桁架支撑
  for (const py of [178, 181]) {
    for (let z = 8; z < TOWN_ELEVATIONS.skyBridgeZ; z++) {
      b.model('金属桁架柱', 18, py, z);
    }
  }
  // 天桥桥面真实 Create 传送带（沿 X 轴旋转 90°）+ 沿途黄铜漏斗与纸箱货运 + 桥底齿轮组与暖吊灯
  for (let x = -10; x <= 16; x++) {
    const isEnd = x === -10 || x === 16;
    b.model(isEnd ? '传送带端' : '传送带中', x, 179, TOWN_ELEVATIONS.skyBridgeZ + 1, { rz: Math.PI / 2 });
    if (x % 7 === 0) {
      b.model(x % 14 === 0 ? '捆扎纸箱' : '纸箱', x, 179, TOWN_ELEVATIONS.skyBridgeZ + 2, { scale: 0.78 });
    }
    if (x === -6 || x === 2 || x === 10) {
      // 桥底外露啮合齿轮与暖色挂灯（从大街和指挥室窗外仰视极具机械层次）
      addGearPair(b, {
        x,
        y: 180,
        z: TOWN_ELEVATIONS.skyBridgeZ - 1,
        axis: 'x',
        offset: [0, 1, -1],
        driverSize: 'large',
        drivenSize: 'small',
        rpm: 24,
        network: 'north_skybridge',
      });
      b.model('吊灯笼', x, 178, TOWN_ELEVATIONS.skyBridgeZ - 1);
      b.model('吊灯笼', x, 181, TOWN_ELEVATIONS.skyBridgeZ - 1);
    }
  }
  b.model('黄铜漏斗', -10, 179, TOWN_ELEVATIONS.skyBridgeZ + 2, { rz: Math.PI / 2 });
  b.model('黄铜漏斗', 16, 179, TOWN_ELEVATIONS.skyBridgeZ + 2, { rz: -Math.PI / 2 });

  // ---------- 6. 竖井北侧重型工业铁龙门吊桁架与滑车（y∈[114,120], z=10..14；距井心 ≥ 11.5m，严守红线 2 & 3！） ----------
  // 6A. 西龙门塔墩（位于主街西沿 x∈[-12,-10], y∈[114,120]，主街中间 x∈[-10,12] 宽达 22m×10m 净空通透无阻）
  b.fill(-12, 114, 0, -10, 116, 3, '切制深板岩砖');
  b.fill(-12, 118, 0, -10, 120, 3, '切制深板岩砖');
  for (const ty of [114, 119]) {
    for (let z = 3; z <= 13; z++) {
      b.model('金属桁架柱', -12, ty, z);
      b.model('金属桁架柱', -11, ty, z);
    }
    b.model('工业铁块', -12, ty, 10);
    b.model('黄铜机壳', -11, ty, 13);
  }
  for (let y = 115; y <= 118; y++) {
    b.model('金属桁架Z', -11, y, 6);
    b.model('金属桁架Z', -11, y, 10);
    b.model('金属桁架Z', -11, y, 13);
  }
  // 西塔立轴把动力送上龙门横梁
  addShaftRun(b, { from: [-10, 117, 1], to: [-10, 117, 10], axis: 'z', rpm: 24, bracketEvery: 3, network: 'gantry_truss' });
  b.model('齿轮箱', -10, 117, 11);

  // 6B. 东龙门塔墩（立于运河东岸 x∈[12,15], y∈[114,120]，所有构件 z1 ≤ 14.0 严守四角 15m 限高）
  for (const ty of [116, 119]) {
    b.fill(12, ty, 0, 14, ty + 1, 3, '切制深板岩砖');
    for (let z = 3; z <= 12; z++) {
      b.model('金属桁架柱', 12, ty, z);
      b.model('金属桁架柱', 13, ty, z);
    }
  }
  // 东塔顶部滑索终端底座（中心 [13.0, 117.0]，z=11..12 黄铜机壳严密托住上方 z∈[12,13] 的 chain_conveyor 终端链轮座！）
  b.set(12, 117, 11, '工业铁块');
  b.model('黄铜机壳', 12.5, 116.5, 11);
  b.set(13, 116, 11, '安山机壳');
  b.set(13, 118, 11, '安山机壳');

  // 6C. 跨街重型箱形桁架主跨（x∈[-11,14], y∈[114,120], z=10..14；底净空 z=10，顶不超 z=14.5）
  for (let x = -11; x <= 13; x++) {
    // 下弦金属桁架纵梁（z=10）与上弦纵梁（z=13）
    b.model('金属桁架X', x, 114, 10);
    b.model('金属桁架X', x, 119, 10);
    b.model('金属桁架X', x, 114, 13);
    b.model('金属桁架X', x, 119, 13);
    // 检修跑酷桥面（安山脚手架 z=10，顶面 z=11.0 实心稳固）
    b.model('安山脚手架', x, 115, 10);
    b.model('安山脚手架', x, 116, 10);
    b.model('安山脚手架', x, 117, 10);
    b.model('安山脚手架', x, 118, 10);
    // 真实 Create 龙门轴（原生沿 Z，绕 Y 转 90° 沿 X 轴贯通整座跨街龙门！）
    const isEnd = x === -11 || x === 13;
    b.model(isEnd ? '龙门轴端' : '龙门轴中', x, 115, 11, { ry: Math.PI / 2 });
    b.model(isEnd ? '龙门轴端' : '龙门轴中', x, 118, 11, { ry: Math.PI / 2 });
    // 每 4 格立腹杆与顶横撑
    if ((x + 12) % 4 === 0) {
      b.model('金属桁架柱', x, 114, 11);
      b.model('金属桁架柱', x, 114, 12);
      b.model('金属桁架柱', x, 119, 11);
      b.model('金属桁架柱', x, 119, 12);
      for (let y = 115; y <= 118; y++) {
        b.model('金属桁架Z', x, y, 13);
      }
      b.model('吊灯笼', x, 114, 9);
      b.model('吊灯笼', x, 119, 9);
    } else {
      b.model('铁栏杆', x, 119, 11);
    }
  }
  // 桥底实转水平驱动主轴与中跨啮合齿轮
  addShaftRun(b, {
    from: [-10, 116, 9],
    to: [12, 116, 9],
    axis: 'x',
    rpm: 24,
    bracketEvery: 6,
    largeCogIndices: [6, 16],
    network: 'gantry_truss',
  });
  // 中央龙门吊滑车与悬吊绞盘（Create 真 龙门滑车横 + 绳索滑轮 + 锁链吊箱）
  b.model('龙门滑车横', 4, 115, 11);
  b.model('龙门滑车横', 4, 118, 11);
  b.model('黄铜机壳', 4, 116, 12);
  b.model('黄铜机壳', 4, 117, 12);
  b.model('绳索滑轮', -2, 116, 10);
  b.model('锁链', -2, 116, 9);
  b.model('锁链', -2, 116, 8);
  b.model('捆扎纸箱', -2, 116, 7, { scale: 0.88 });
  // 龙门吊南侧悬挑蹬跳台：严密对齐 PARKOUR_LANDMARK_ANCHORS.gantryLaunch = [4.5, 112.5, 11.2]
  // （位置 x∈[3,6], y∈[112,114]，距竖井心 (-0.5,100.5) 最小距离 11.5m > 10m 红线！）
  b.cuboid(3, 112, 10.7, 3, 2, 0.5, '工业铁块');
  b.cuboid(3.2, 112.1, 10.3, 0.4, 2.0, 0.4, '黄铜机壳');
  b.cuboid(5.4, 112.1, 10.3, 0.4, 2.0, 0.4, '黄铜机壳');
  b.model('金属桁架Z', 3, 113, 10);
  b.model('金属桁架Z', 5, 113, 10);
  b.model('立灯笼', 2.65, 112, 11.2);
  b.model('立灯笼', 5.35, 112, 11.2);

  // ---------- 7. Create 6.0 高空 chain_conveyor 四跨连续链式滑索网（悬于运河正上空 x = 16.5，真 OBJ 链轮座 + 双股移动铁链 + 纸箱） ----------
  // 节点换算：ZipLineLayer 将 spec 坐标 [x,y,z] 的链轮与锁链放在中心 [x+0.5, y+0.5, z+0.5]
  const toSpec = (p: V3): V3 => [p[0] - 0.5, p[1] - 0.5, p[2] - 0.5];
  const gateSpec = toSpec(PARKOUR_LANDMARK_ANCHORS.zipGatePulley);
  const northSpec = toSpec(PARKOUR_LANDMARK_ANCHORS.zipNorthPulley);
  const midSpec = toSpec(PARKOUR_LANDMARK_ANCHORS.zipMidCanalPulley);
  const southSpec = toSpec(PARKOUR_LANDMARK_ANCHORS.zipSouthPulley);
  const gantrySpec = toSpec(PARKOUR_LANDMARK_ANCHORS.zipGantryPulley);

  // Span 1（核心可见主跨上段）：北工坊高台 [16.5, 172, 19.0] → 运河横街中继塔 [16.5, 152, 15.5]（含两端真 OBJ 链轮座 + 3 只滑动纸箱）
  addChainConveyorZip(b, {
    from: northSpec,
    to: midSpec,
    rpm: 28,
    phase: 0,
    sag: 0.26,
    packageCount: 3,
    network: 'canal_zip_network',
  });

  // Span 2（核心可见主跨下段）：运河横街中继塔 [16.5, 152, 15.5] → 南中继塔 [16.5, 132, 14.0]（仅新挂南端链轮座防重复）
  b.zipLine({
    from: midSpec,
    to: southSpec,
    rpm: 28,
    phase: 0.25,
    sag: 0.24,
    packages: [
      { part: '捆扎纸箱', offset: 0.18, dropZ: 0.88, scale: 0.72 },
      { part: '纸箱', offset: 0.52, dropZ: 0.88, scale: 0.72 },
      { part: '捆扎纸箱', offset: 0.85, dropZ: 0.88, scale: 0.72 },
    ],
    withPulleys: false,
    network: 'canal_zip_network',
  });
  addTerminalChainPulley(b, southSpec, midSpec, 28, 0.25, 'canal_zip_network');

  // Span 3（终跨直抵龙门）：南中继塔 [16.5, 132, 14.0] → 井北龙门东塔 [13.0, 117, 12.5]（斜向俯冲直抵龙门桁架）
  b.zipLine({
    from: southSpec,
    to: gantrySpec,
    rpm: 28,
    phase: 0.45,
    sag: 0.2,
    packages: [
      { part: '捆扎纸箱', offset: 0.22, dropZ: 0.88, scale: 0.72 },
      { part: '纸箱', offset: 0.72, dropZ: 0.88, scale: 0.72 },
    ],
    withPulleys: false,
    network: 'canal_zip_network',
  });
  addTerminalChainPulley(b, gantrySpec, southSpec, 28, 0.45, 'canal_zip_network');

  // Span 0（北门接入跨）：北门东侧高台 [16.5, 192, 21.0] → 北工坊起点 [16.5, 172, 19.0]（7-回城报告 东窗直望动态滑索）
  b.zipLine({
    from: gateSpec,
    to: northSpec,
    rpm: 28,
    phase: 0.12,
    sag: 0.24,
    packages: [
      { part: '纸箱', offset: 0.25, dropZ: 0.88, scale: 0.72 },
      { part: '捆扎纸箱', offset: 0.75, dropZ: 0.88, scale: 0.72 },
    ],
    withPulleys: false,
    network: 'canal_zip_network',
  });
  addTerminalChainPulley(b, gateSpec, northSpec, 28, 0.12, 'canal_zip_network');

  // 为 4 座运河上空链轮节点建造「东岸立柱 + 悬臂金属桁架托臂 + 实转驱动立轴」（悬于运河上空零遮挡大水车、零悬空、严守 15m 限高）
  const buildCantileverPulleyTower = (
    py: number,
    pulleyBottomZ: number,
    baseZ: number,
    network: string,
  ) => {
    const capZ = pulleyBottomZ - 1; // 黄铜机壳托座底面，顶面精确贴紧链轮座底面 pulleyBottomZ
    const pyAligned = py - 0.5; // 严格对心链轮座 Y = py（渲染器自动 +0.5 居中）
    // 东岸立柱（x = 18）
    for (let z = baseZ; z <= Math.floor(capZ); z++) {
      b.model('金属桁架柱', 18, pyAligned, z);
    }
    // 悬臂横梁伸向运河上空 x = 16.0（中心 [16.5, py] 正对链轮轴心，0 偏心！）
    b.model('金属桁架X', 17, pyAligned, capZ);
    b.model('金属桁架X', 16, pyAligned, capZ - 1);
    b.model('黄铜机壳', 16, pyAligned, capZ);
    // 驱动立轴从 z = 10 主干线爬升驱动链轮座
    if (capZ > TOWN_ELEVATIONS.lowPipeZ) {
      b.model('齿轮箱', 18, pyAligned, TOWN_ELEVATIONS.lowPipeZ);
      addShaftRun(b, {
        from: [18, pyAligned, TOWN_ELEVATIONS.lowPipeZ + 1],
        to: [18, pyAligned, Math.floor(capZ)],
        axis: 'z',
        rpm: 28,
        bracketEvery: 4,
        cogIndices: [2],
        network,
      });
    }
    b.model('吊灯笼', 17, pyAligned, capZ - 1);
  };

  // Hub 0 (y=192, bottom=20.5) / Hub 1 (y=172, bottom=18.5) / Hub 2 (y=152, bottom=15.0，位于 y=150 以北无限高红线！)
  buildCantileverPulleyTower(192, gateSpec[2], 6, 'canal_zip_network');
  buildCantileverPulleyTower(172, northSpec[2], 8, 'canal_zip_network');
  buildCantileverPulleyTower(152, midSpec[2], 4, 'canal_zip_network');
  // Hub 3 (y=132, bottom=13.5 → 托座占 z∈[12.5,13.5]，链轮占 z∈[13.5,14.5]，全部严格 ≤ 15.0 四角限高红线！)
  buildCantileverPulleyTower(132, southSpec[2], 3, 'canal_zip_network');
};

// ---------- 三、B2 工班总装入口 ----------

/**
 * B2 工班总装入口：返回 52m 中央应力钟楼、中央应力广场传动地沟与蒸汽锅炉、
 * 东运河 5 座 5m 大水车阵、沿河铜瓦动力工坊、北门跨街传送带天桥、井北龙门吊桁架
 * 与 Create 6.0 高空 chain_conveyor 链式滑索网。
 */
export const buildMechLandmarks = (): MechScenePart => {
  // 分两块紧凑体素网格分别贪心合并，兼顾 52m 钟楼高度与 150m 运河纵深，内存低且合批快
  const plazaBuilder = new MechBuilder([-plazaHalf - 1, plazaHalf + 1, -plazaHalf - 1, plazaHalf + 1, 0, 54]);
  buildStressPlaza(plazaBuilder);
  buildCentralStressClocktower(plazaBuilder);

  const canalBuilder = new MechBuilder([-13, 27, 40, 197, 0, 24]);
  buildEastCanalAndAerialKinetics(canalBuilder);

  return mergeMechParts([plazaBuilder.finish(true), canalBuilder.finish(true)]);
};
