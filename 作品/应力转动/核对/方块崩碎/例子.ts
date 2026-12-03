// 核对-方块崩碎 的三个例子（场景坐标、段内秒，同 库/特效/方块崩碎计划.ts 的约定）：
// ① 人形大小的胶囊（宽 1.8、高 2.8，脚底贴着廊道地面 y −49）从南边场子往北冲过大道的中墙（游戏 z 210，廊里墙高 y −49～−47、顶上 y −46 是廊顶），1.0 秒冲到墙；
// ② 场子里台子（y −51 一层深板岩瓦）上一发迫击炮，炸点在台面 (−879.5, −50, 228.5)、半径 2.5，5.0 秒炸；
// ③ 音爆隧道从场子往西 30 格、起点半径 1.5、终点 3，穿过场子西边的廊（中墙在 x −912，两边廊道 x −915～−909），10.5 秒波头到中墙。
// 时刻各落在 视图.ts 自己那个镜头里（例子.test.ts 守着）；③ 比 ② 晚 5.5 秒，迫击炮飞得远的碎块那时已经缩没，不混进隧道的镜头。
import type { V3 } from '@engine/core/坐标.ts';
import { G4 } from '../../地点/古城4x/古城4x坐标.ts';
import { actionAreaBlocks, actionAreaOrigin } from '../../地点/古城4x/动作区方块.ts';
import { planBreaks, type BreakEvent, type BreakWorld } from '@库/特效/方块崩碎计划.ts';

/** 三个例子的关键时刻（段内秒）：身体中心到墙、炸、波头到中墙 */
export const keySec = { charge: 1.0, mortar: 5.0, boom: 10.5 };

const runZ0 = 217.5, runZ1 = 202.5, runSpeed = 40; // 冲撞：格/秒，往北（游戏 z 变小）
const wallZ = 210.5;
const runStart = keySec.charge - (runZ0 - wallZ) / runSpeed;
export const runner = {
  from: G4(-903.5, -47.6, runZ0),
  to: G4(-903.5, -47.6, runZ1),
  start: runStart,
  end: runStart + (runZ0 - runZ1) / runSpeed,
};
export const mortarCenter: V3 = G4(-879.5, -50, 228.5);
const boomFrom = G4(-895, -48.5, 228.5), boomTo = G4(-925, -48.5, 228.5), boomSpeed = 80;
const boomStart = keySec.boom - (-895 - -911.5) / boomSpeed; // 波头到中墙（x −912 那格的心 −911.5）
export const boom = { from: boomFrom, to: boomTo, start: boomStart, speed: boomSpeed };

export const exampleEvents: readonly BreakEvent[] = [
  // 碎块停住后只留 1.6 秒（默认 2.5）：4.9 秒的炸坑镜头里没有它的碎块
  { kind: 'capsule', path: [{ sec: runner.start, p: runner.from }, { sec: runner.end, p: runner.to }], width: 1.8, height: 2.8, seed: 11, linger: 1.6 },
  // 碎块飞得远、落地还弹：停住后只留 1.2 秒（默认 2.5），5.5 秒后的隧道镜头里没有它的碎块
  { kind: 'sphere', sec: keySec.mortar, center: mortarCenter, radius: 2.5, seed: 23, linger: 1.2 },
  { kind: 'cone', sec: boom.start, from: boom.from, to: boom.to, r0: 1.5, r1: 3, speed: boom.speed, seed: 37 },
];

let world: BreakWorld | null = null;
export const exampleWorld = (): BreakWorld => (world ??= { grid: actionAreaBlocks(), origin: actionAreaOrigin });
export const examplePlan = () => planBreaks(exampleWorld(), exampleEvents);
