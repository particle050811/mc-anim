// 边城里的两间屋（7-4-3 报告、7-4-4 起疑）：
// - 机械城防指挥室（7-4-3，第五轮 B6 扩建；用户 12-04 拍板按方案二）：位于北城门西门楼南侧 B0 预留地块 commandRoomPlot
//   （x∈[-25,-12], y∈[183,196], z∈[0,12]），内空 11×8×6 格，外框 13×10×8 格，深橡木地板与拱梁、切制安山岩与深板岩墙体、
//   黄铜机壳镶边；北墙嵌真实咬合运转的大小齿轮、黄铜飞轮、传动轴、翻牌屏与 Create 6.0 工厂仪表；东侧 5×4 无缝连通观景窗
//   直望日光下的北门机械门楼、5m 大水车与风车；去掉原型前景孤立支架墩，留足书桌、刘心忠、同框黄叛与快使卫兵的干净构图。
// - 城主府书房（7-4-4，乔雷夫读报告）：维持既有 mcai mesh 导出网格与 lordStudy 坐标一字不动，确保 7-起疑 零破坏。
import React, { useMemo } from 'react';
import { BlockMesh, type BlockMeshInfo } from '@engine/voxel/方块网格.tsx';
import type { V3 } from '@engine/model/parts.tsx';
import lordStudyRaw from 'asset:网格/城主府书房/头';
import lordStudyBin from 'asset:网格/城主府书房/顶点';
import lordStudyAtlas from 'asset:网格/城主府书房/图集';
import { MechBuilder } from './机械动力/体素.ts';
import { addGearPair, addShaftRun } from './机械动力/色板与原语.ts';
import type { MechScenePart } from './机械动力/类型.ts';
import { MechTownLayer } from './机械动力/渲染器.tsx';
import { getMechPartGeos } from './机械动力/图集与模型.ts';

const lordStudyInfo = lordStudyRaw as unknown as BlockMeshInfo;

// 机械城防指挥室（11×8×6 内空，外框 x∈[0,13)、y∈[-10,0)、z∈[-1,8)；地板顶面本地 z = 0，对应城局部 z = 1.5 以避免与街道半砖 z = 0.5 叠面）
export const guardRoom = {
  origin: [-25, 195, 1.5] as V3,
  // 屋里的东西（网格本地坐标；格 (x, y) 占 [x, x+1]×[y, y+1]，y 往南是负的）
  deskTopZ: 1, // 书桌顶面（深橡上半砖 + 南北两座黄铜机壳桌墩）
  desk: [8, -6, 9, -2] as [number, number, number, number], // 书桌 [x0, y0, x1, y1]
  chair: [9.5, -4.5, 0.5] as V3, // 深橡楼梯椅坐面中心（坐面高 0.5，靠背在东半格 x 9.5..10）
  窗: [12, -6, 13, -1] as [number, number, number, number], // 东侧 5×4 无缝连通观景窗（y∈[-6,-1], z∈[1,5]）
  门: [12.5, -7.5, 0] as V3, // 东墙门口中心（格 x=12, y=-8, z=0..3）
  doorHinge: [12.5, -8.0, 0] as V3, // 东门南侧门轴（向外推开朝 +X/-Y）
  lantern: [8.5, -4.5, 4.4] as V3, // 书桌上方吊灯笼
  lanterns: [
    [4.5, -4.5, 4.4],
    [8.5, -4.5, 4.4],
    [8.5, -5.5, 1.5],
  ] as V3[],
  candle: [8.5, -5.5, 1.5] as V3, // 书桌南端立灯笼暖光点
  huangPanSpot: [5.05, -2.9, 0] as V3, // 黄叛靠北墙中柱西南侧喘息同框站位（镜 3 完整入画且与应力表留出清晰间距）
  roomBounds: [1, -9, 0, 12, -1, 6] as number[], // 11×8×6 室内净空 [x0, y0, z0, x1, y1, z1]
};

export const lordStudy = {
  origin: [-5, -10, 6.5] as V3,
  deskTopZ: 1,
  desk: [4, -3, 7, -1] as [number, number, number, number],
  chair: [5.5, -3.5, 0.5] as V3,
  窗: [3, -1, 8, 0] as [number, number, number, number], // 北窗（窗高 z 1～5）
  lanterns: [[2.5, -4.5, 4.5], [8.5, -4.5, 4.5]] as V3[],
  candle: [6.5, -1.5, 1.3] as V3,
  roomBounds: [1, -8, 0, 10, -1, 6] as number[],
};

// 网格本地坐标 → 城的局部坐标
export const toTownPoint = (room: { origin: V3 }, p: number[]): V3 => [room.origin[0] + p[0], room.origin[1] + p[1], room.origin[2] + p[2]];

// 构建 11×8×6 机械城防指挥室（纯数据，首次渲染缓存一次；严格落在 commandRoomPlot x∈[-25,-12], y∈[183,196], z∈[0,12] 内）
export const buildCommandRoomPart = (): MechScenePart => {
  const b = new MechBuilder([0, 13, -10, 0, -1, 8]);

  // 1. 地板与基座（z = -1，顶面 z = 0）：外圈切制深板岩基座，室内深橡木板 + 一圈切制安山岩砖镶边 + 四角黄铜机壳
  b.fill(0, -10, -1, 13, 0, 0, '切制深板岩砖');
  b.fill(1, -9, -1, 12, -1, 0, '深橡木板');
  for (let x = 1; x <= 11; x++) {
    b.set(x, -9, -1, '切制安山岩砖');
    b.set(x, -2, -1, '切制安山岩砖');
  }
  for (let y = -9; y <= -2; y++) {
    b.set(1, y, -1, '切制安山岩砖');
    b.set(11, y, -1, '切制安山岩砖');
  }
  for (const [cx, cy] of [[1, -9], [11, -9], [1, -2], [11, -2]] as const) {
    b.set(cx, cy, -1, '黄铜机壳');
  }

  // 2. 四面外墙（z = 0..6）：深板岩踢脚 + 黄铜腰线 + 切制安山岩主墙 + 黄铜顶檐
  // 北墙 y = -1、南墙 y = -10、西墙 x = 0、东墙 x = 12
  b.fill(0, -1, 0, 13, 0, 1, '切制深板岩砖');
  b.fill(0, -1, 1, 13, 0, 5, '切制安山岩砖');
  b.fill(0, -1, 5, 13, 0, 6, '黄铜机壳');

  b.fill(0, -10, 0, 13, -9, 1, '切制深板岩砖');
  b.fill(0, -10, 1, 13, -9, 5, '切制安山岩砖');
  b.fill(0, -10, 5, 13, -9, 6, '黄铜机壳');

  b.fill(0, -9, 0, 1, -1, 1, '切制深板岩砖');
  b.fill(0, -9, 1, 1, -1, 5, '切制安山岩砖');
  b.fill(0, -9, 5, 1, -1, 6, '黄铜机壳');

  b.fill(12, -9, 0, 13, -1, 1, '切制深板岩砖');
  b.fill(12, -9, 1, 13, -1, 5, '切制安山岩砖');
  b.fill(12, -9, 5, 13, -1, 6, '黄铜机壳');

  // 四角与墙面结构立柱（去皮深橡立柱 + 黄铜机壳柱础/柱头）
  const wallPillars: readonly [number, number][] = [
    [0, -1], [12, -1], [0, -10], [12, -10],
    [4, -10], [8, -10], [0, -5], [12, -7],
  ];
  for (const [px, py] of wallPillars) {
    b.set(px, py, 0, '黄铜机壳');
    b.fill(px, py, 1, px + 1, py + 1, 5, '去皮深橡立柱');
    b.set(px, py, 5, '黄铜机壳');
  }
  // 东墙窗台黄铜包边（y = -6..-2, z = 0）
  for (let y = -6; y <= -2; y++) b.set(12, y, 0, '黄铜机壳');

  // 3. 东侧 5×4 大观景窗（y∈[-6,-1], z∈[1,5]）使用 B0 无缝连通装饰铁窗（修正原型单格杂乱窗框瑕疵）
  b.clearBox(12, -6, 1, 13, -1, 5);
  b.window({ x: 12, y: -6, z: 1, facing: 'east', width: 5, height: 4, style: 'ornate' });

  // 南墙 3×3 无缝连通侧采光窗（x∈[5,8], z∈[2,5]）与门口（东墙 x=12, y=-8, z=0..3）
  b.clearBox(5, -10, 2, 8, -9, 5);
  b.window({ x: 5, y: -10, z: 2, facing: 'south', width: 3, height: 3, style: 'ornate' });
  b.clearBox(12, -8, 0, 13, -7, 3);
  b.set(12, -8, 3, '去皮深橡横梁Y');

  // 4. 顶棚与深橡拱梁（z = 6 顶板 + z = 5 横梁与托座 + z = 7 室外氧化铜瓦压顶）
  b.fill(0, -10, 6, 13, 0, 7, '深橡木板');
  for (const bx of [4, 8]) {
    b.fill(bx, -9, 5, bx + 1, -1, 6, '去皮深橡横梁Y');
    // 南北两端倒梯托座，形成拱梁结构感
    b.set(bx, -9, 4, '深橡木板', 'invStairSouth');
    b.set(bx, -2, 4, '深橡木板', 'invStairNorth');
  }
  // 室外铜瓦边缘收口（不超 commandRoomPlot z≤12）
  b.fill(0, -10, 7, 13, 0, 8, '氧化铜瓦', 'slabBottom');
  b.fill(1, -9, 7, 12, -1, 8, '锈蚀铜瓦', 'slabBottom');

  // 5. 北墙机械城防焦点墙（y = -1 墙体嵌翻牌屏 + y = -2 裸露啮合齿轮、黄铜飞轮、传动轴、铜管与工厂仪表）
  // 4×2 真翻牌屏（x = 6..9, z = 3..4）嵌在北墙内
  b.clearBox(6, -1, 3, 10, 0, 5);
  for (let x = 6; x <= 9; x++) {
    for (const z of [3, 4]) b.model('翻牌屏', x, -1, z);
  }
  // 北墙中柱（x = 5, y = -2）：去皮深橡立柱 + 黄铜底座/顶帽，供黄叛靠柱喘息同框
  b.set(5, -2, 0, '黄铜机壳');
  b.fill(5, -2, 1, 6, -1, 5, '去皮深橡立柱');
  b.set(5, -2, 5, '黄铜机壳');

  // 北西区（x = 1..4, y = -2）：低矮书架柜 + 横向传动轴 + 大齿轮 + 黄铜飞轮
  b.fill(1, -2, 0, 4, -1, 1, '书架');
  b.set(4, -2, 0, '黄铜机壳');
  b.model('齿轮箱', 4, -2, 2);
  addShaftRun(b, { from: [1, -2, 2], to: [3, -2, 2], axis: 'x', rpm: 14, bracketEvery: 0, largeCogIndices: [0] });
  b.wheel({ kind: 'flywheel', x: 2.6, y: -2, z: 2, axis: 'x', rpm: 14, scale: 0.72 });

  // 北东区（x = 6..11, y = -2）：黄铜仪表底座 + 正面咬合大小齿轮组 + 立式黄铜飞轮 + 铜管 + 应力表 + Create 6.0 工厂仪表
  b.set(6, -2, 0, '黄铜机壳');
  b.set(7, -2, 0, '安山机壳');
  b.set(8, -2, 0, '齿轮箱');
  b.set(9, -2, 0, '安山机壳');
  b.set(10, -2, 0, '黄铜机壳');
  // 物理咬合齿轮组（大齿轮 16 齿与小齿轮 8 齿斜对角 1:2 反向啮合，小齿轮间正交 1:1 反向啮合；黄铜飞轮错位偏下独立轴驱动，零齿缘穿插且完全让出上方工厂仪表）
  const { drivenRpm, drivenPhase } = addGearPair(b, {
    x: 7,
    y: -2,
    z: 1.35,
    axis: 'y',
    offset: [1, 0, 1],
    driverSize: 'large',
    drivenSize: 'small',
    rpm: 12,
    phase: 0,
  });
  b.spinner({ part: '齿轮', x: 9, y: -2, z: 2.35, axis: 'y', rpm: -drivenRpm, phase: -drivenPhase + Math.PI / 8 });
  b.wheel({ kind: 'flywheel', x: 10.2, y: -2, z: 1.5, axis: 'y', rpm: -18, scale: 0.56 });

  // 北墙顶部贯通传动主轴（y = -2, z = 5）
  addShaftRun(b, { from: [1, -2, 5], to: [10, -2, 5], axis: 'x', rpm: 16, bracketEvery: 5, bracketPart: '齿轮箱' });

  // 应力表（压力表座 + 应力表头 + 表盘，朝南面向室内）
  b.model('压力表座', 6, -2, 1, { rz: -Math.PI / 2 });
  b.model('应力表头', 6, -2, 1, { rz: -Math.PI / 2 });
  b.model('表盘', 6, -2, 1, { rz: -Math.PI / 2 });

  // Create 6.0 工厂仪表阵列（贴北墙朝南，rx = +π/2，全部位于飞轮与齿轮净空区完整可见）
  b.model('工厂仪表亮', 6.0, -2, 2.0, { rx: Math.PI / 2 });
  b.model('工厂仪表', 6.5, -2, 2.0, { rx: Math.PI / 2 });
  b.model('工厂仪表亮', 10.0, -2, 2.9, { rx: Math.PI / 2 });
  b.model('工厂仪表补货', 10.5, -2, 2.9, { rx: Math.PI / 2 });
  b.model('工厂仪表亮', 10.0, -2, 3.5, { rx: Math.PI / 2 });
  b.model('工厂仪表', 10.5, -2, 3.5, { rx: Math.PI / 2 });

  // 东北角竖直动力立轴（上下齿轮箱夹四节真实旋转传动杆，接通顶棚主轴，零黑面穿帮）
  b.set(11, -2, 0, '齿轮箱');
  addShaftRun(b, { from: [11, -2, 1], to: [11, -2, 4], axis: 'z', rpm: 16, bracketEvery: 0 });
  b.set(11, -2, 5, '齿轮箱');

  // 6. 西墙军械与卷宗陈设（远离前景构图，丰富纵深）
  b.fill(1, -8, 0, 2, -5, 2, '书架');
  b.set(1, -9, 0, '木桶');
  b.model('捆扎纸箱', 1, -9, 1, { rz: 0.18, scale: 0.88 });
  b.set(1, -4, 0, '木桶');

  // 7. 指挥官书桌与座椅（彻底去除原型书桌旁孤立突兀的金属支架墩与高耸台块，构图干净大气！）
  // 书桌 x = 8, y = -6..-3（4 格长）：南北两端黄铜机壳桌墩，中间两格深橡上半砖留出桌下膝部空间
  b.set(8, -6, 0, '黄铜机壳');
  b.set(8, -5, 0, '深橡木板', 'slabTop');
  b.set(8, -4, 0, '深橡木板', 'slabTop');
  b.set(8, -3, 0, '黄铜机壳');
  // 桌南端立灯笼（北端留平桌面，完全不遮刘心忠与东窗视野）
  b.model('立灯笼', 8, -6, 1);

  // 刘心忠座椅（x = 9, y = -5，坐面高 0.5，靠背在东侧 x 9.5..10，面朝西）
  b.set(9, -5, 0, '深橡木板', 'stairEast');

  // 8. 吊顶钢桁架与垂吊暖光灯笼（高挂 z = 4..5，绝不挡任何镜头）
  for (let x = 2; x <= 10; x++) b.model('金属桁架X', x, -5, 5);
  b.model('吊灯笼', 4, -5, 4);
  b.model('吊灯笼', 8, -5, 4);

  return b.finish();
};

let commandRoomPartCache: MechScenePart | null = null;
const getCommandRoomPart = (): MechScenePart => (commandRoomPartCache ??= buildCommandRoomPart());

/** 东墙可推开深橡木黄铜镶边指挥室门（满高 3.00m 严密贴合 z=3 门楣，原生 16×16 深橡木像素木纹，doorOpen ∈ [0, 1]，0 关门、1 向东外推 92° 供快使卫兵冲出） */
const CommandRoomDoor: React.FC<{ open: number }> = ({ open }) => {
  const angle = -(open * (92 * Math.PI)) / 180;
  // 复用边城机械动力底座「深橡木板」原生 16×16 像素木纹材质，分三段 1m 满高无缝拼接，确保每格木纹 1:1 体素比例零拉伸且零 4cm 顶缝
  const oakMat = useMemo(() => getMechPartGeos('深橡木板')[0]!.mat, []);
  return (
    <group position={guardRoom.doorHinge} rotation={[0, 0, angle]}>
      {[0.5, 1.5, 2.5].map((z, idx) => (
        <mesh key={idx} position={[0, 0.5, z]} material={oakMat} castShadow receiveShadow>
          <boxGeometry args={[0.12, 1.0, 1.0]} />
        </mesh>
      ))}
      {/* 上中下三道黄铜加强包边与门环拉手 */}
      {[0.34, 1.5, 2.66].map((z, i) => (
        <mesh key={i} position={[0, 0.5, z]} castShadow>
          <boxGeometry args={[0.145, 0.98, 0.12]} />
          <meshStandardMaterial color="#c49a3a" roughness={0.42} metalness={0.55} />
        </mesh>
      ))}
      <mesh position={[-0.09, 0.82, 1.18]}>
        <boxGeometry args={[0.06, 0.14, 0.06]} />
        <meshStandardMaterial color="#e0b84e" roughness={0.35} metalness={0.65} />
      </mesh>
    </group>
  );
};

export const GuardRoomMesh: React.FC<{ doorOpen?: number }> = ({ doorOpen = 0 }) => (
  <group>
    <MechTownLayer part={getCommandRoomPart()} />
    <CommandRoomDoor open={doorOpen} />
  </group>
);

export const LordStudyMesh: React.FC = () => <BlockMesh info={lordStudyInfo} bin={lordStudyBin} atlas={lordStudyAtlas} />;
