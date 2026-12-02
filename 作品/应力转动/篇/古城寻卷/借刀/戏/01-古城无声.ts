// 6-古城无声（起 1）：城西兵营 #210，李樱踩着羊毛来开箱，开到的古卷是效率，不是她要的保护（6-战利品古卷出发 说过：保护 4 突破到 5）。纯函数。
// 机制：羊毛在原版 DAMPENS_VIBRATIONS / OCCLUDES_VIBRATION_SIGNALS 里：踩在羊毛上落地不出振动；她站的那块羊毛 (−1088, −47, 195)
//   正好在箱子 #210 到感测体 (−1092, −47, 191) 的连线上（逐格量过：箱子 → 这一格 → 蜡烛 → … → 尖啸体 → 感测体），开箱的 container_open 振动被它挡住，
//   别的感测体都在 8 格外。所以整段一声不响。屋子是没顶的废墟：地面方块 y −48（脚底 −47），东墙只有一格高，墙外地面低 4 格（y −52，脚底 −51）。
import type { V3 } from '@engine/core/坐标.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { flightPose, landPoseSec, lootPose, mixPose } from '../../古城戏台/古城戏.ts';
import type { Leap } from '../../古城戏台/古城戏.ts';
import { arcMove, nearAngle, win, yawToward } from '../动作/关键帧.ts';
import { placePose, poses, sheathed } from '../动作/姿势库.ts';
import { smoothstep01, lerp } from '@engine/core/数学.ts';
import { spots } from '../地点.ts';
import type { Beat, LiYingState } from './类型.ts';

const { chest, chestId } = spots.barracks;
/** 她站的羊毛（羊毛条目：[x, 站立面 y, z]） */
export const standWool: [number, number, number] = [-1088, -47, 195];
const standFeet = feetOnWool(standWool);
/** 墙外起跳的脚底（低 4 格的街面） */
const takeoffFeet = G4(-1078.5, -51, 196.4);
const runFrom = G4(-1062, -51, 197.2);

export const times = {
  runStart: 0.9,
  takeoff: 1.9,
  // 落地、垫羊毛由弹道算
  open: 4.0,
  uiIn: 4.15,
  hoverTome: 4.75,
  line: 5.35, // 「……不是保护。」开口
  uiOut: 6.25,
  close: 6.45,
  standUp: 6.6,
  lookEast: 7.3,
};
const leap = arcMove(takeoffFeet, standFeet, times.takeoff, 1.6);
const landT = leap.land;
const placeT = landT - 0.22;
const faceWest = yawToward(-1, 0); // 跳过来时朝西（场景 −x）
const faceChest = nearAngle(faceWest, yawToward(1, 0)); // 转过身朝东对着箱子（顺时针转半圈）

// 空中姿势：照 古城戏.ts 的 flightPose（蹬直 → 收腿 → 顶点舒展 → 伸腿找落点、快落地时右手往下垫羊毛）
const asLeap: Leap = { p0: takeoffFeet, p1: standFeet, top: Math.max(takeoffFeet[2], standFeet[2]) + 1.6, f0: times.takeoff, T: leap.t1 - leap.t0, tUp: leap.tUp, f1: landT, yaw: faceWest };

export const liYingAt = (t: number): LiYingState => {
  if (t < times.runStart) return { pose: placePose(poses.rest, runFrom), blade: sheathed, hidden: true };
  if (t < times.takeoff) {
    // 墙外街面上跑过来（画外为主）：20 米/秒
    const k = win(t, times.runStart, times.takeoff);
    const p: V3 = [lerp(runFrom[0], takeoffFeet[0], k), lerp(runFrom[1], takeoffFeet[1], k), runFrom[2]];
    return { pose: { ...placePose(poses.dash, p, faceWest), ground: 1, pitch: -24 }, blade: sheathed };
  }
  if (t < landT) return { pose: flightPose(asLeap, t, { place: true }), blade: sheathed };
  const since = t - landT;
  if (since < 0.32) return { pose: landPoseSec(standFeet, faceWest, since, 0.32, 0.25), blade: sheathed };
  // 转身对着箱子（0.32～0.62 秒）
  const turn = smoothstep01(win(t, landT + 0.32, landT + 0.62));
  const yaw = lerp(faceWest, faceChest, turn);
  const crouch = landPoseSec(standFeet, yaw, 0.32, 0.32, 0.25);
  if (t < times.open - 0.2) return { pose: { ...crouch, yaw, headYaw: -18 * (1 - turn) }, blade: sheathed };
  // 蹲下开箱、伸手翻（lootPose 的进度），关箱以后站起来往东北望（城心那边有动静：下一段追兵砸下来）
  if (t < times.standUp) {
    const k = win(t, times.open - 0.2, times.standUp);
    const loot = lootPose(standFeet, yaw, Math.min(0.62, k * 1.4), 1);
    const p = mixPose(crouch, loot, smoothstep01(win(t, times.open - 0.2, times.open + 0.1)));
    // 说「……不是保护。」那一下从箱子里抬起眼来（脸给镜头），说完又低回去合箱
    const lift = smoothstep01(win(t, times.line - 0.25, times.line + 0.05)) * (1 - smoothstep01(win(t, times.uiOut - 0.1, times.close)));
    return { pose: { ...p, headPitch: (p.headPitch ?? 0) + 34 * lift, pitch: (p.pitch ?? 0) + 6 * lift }, blade: sheathed };
  }
  const stand = smoothstep01(win(t, times.standUp, times.standUp + 0.35));
  const look = smoothstep01(win(t, times.lookEast, times.lookEast + 0.3));
  const loot = lootPose(standFeet, yaw, 0.62, 1);
  const p = mixPose(loot, placePose(poses.tense, standFeet, yaw), stand);
  // 城心在正东偏南一点、竖井口在头顶上：头往右偏一点、抬起来
  return { pose: { ...p, headYaw: -8 * look, headPitch: (p.headPitch ?? 0) + 14 * look }, blade: sheathed };
};

export const beat: Beat = {
  key: '6-古城无声',
  liYing: liYingAt,
  huangPan: () => ({ pose: placePose(poses.rest, G4(-720.5, -50, 240.5)), hidden: true }),
  liuXinzhong: () => ({ pose: placePose(poses.rest, G4(-720.5, -50, 240.5)), hidden: true }),
  shots: [
    // 空城：屋子西南角高处俯看，尖啸体、感测体、箱子都在画里，慢慢往下推，再往右摇到墙外街上跑来的她
    { name: '空城', t0: 0, t1: 1.6, cam: (t) => {
      const k = smoothstep01(t / 1.6);
      const pan = smoothstep01(win(t, 0.5, 1.6));
      return { pos: G4(lerp(-1097.2, -1096.4, k), lerp(-37.2, -38.4, k), lerp(197.6, 197.2, k)), tgt: G4(lerp(-1091.2, -1082.5, pan), lerp(-47, -48.2, pan), lerp(191.8, 195.6, pan)), lens: 18 };
    } },
    // 跃入：屋子南边街上空侧跟，她从东墙外跳上来、半空垫羊毛（机位压在东南角柱子东边，免得她过墙时被柱子挡住）
    { name: '跃入', t0: 1.6, t1: landT - 0.1, cam: (t) => {
      const ly = liYingAt(t).pose.loc;
      const k = smoothstep01((t - 1.6) / (landT - 1.7));
      return { pos: G4(lerp(-1079.6, -1083.4, k), lerp(-45.4, -44.4, k), lerp(203.4, 202.4, k)), tgt: [ly[0], ly[1], ly[2] + 0.9], lens: 20 };
    } },
    // 落羊毛：感测体后面贴地，尖啸体在前景，她无声落在羊毛上（长一点的焦距把她拉近）
    { name: '落羊毛', t0: landT - 0.1, t1: times.open - 0.15, cam: (t) => {
      const k = smoothstep01((t - landT) / 1.0);
      return { pos: G4(-1094.7, -45.9, 189.3), tgt: G4(lerp(-1088.4, -1088.0, k), lerp(-45.1, -45.4, k), 195.3), lens: 35 };
    } },
    // 开箱：东墙外（这一截墙只有一格高）正面看她蹲在箱子前，箱子界面弹在箱盖上，「……不是保护。」看得见她的脸
    { name: '开箱', t0: times.open - 0.15, t1: times.uiOut + 0.05, cam: (t) => {
      const k = smoothstep01((t - times.open) / 2.3);
      return { pos: G4(lerp(-1084.6, -1084.8, k), lerp(-44.3, -44.45, k), lerp(196.75, 196.55, k)), tgt: G4(-1087.3, lerp(-45.15, -45.0, k), 195.45), lens: 28 };
    } },
    // 东望：正面推近，她关箱、站起来，听见城心那头的动静，抬头往东看（从开箱的中景沿同一条轴推到特写）
    { name: '东望', t0: times.uiOut + 0.05, t1: 99, cam: (t) => {
      const k = smoothstep01(win(t, times.uiOut, times.standUp + 0.4));
      const push = smoothstep01(win(t, times.lookEast - 0.1, times.lookEast + 1.1));
      return { pos: G4(lerp(-1084.95, -1085.55, push), lerp(-44.55, -44.35, k), lerp(196.25, 195.85, push)), tgt: G4(-1087.5, lerp(-45.2, -44.6, k), 195.5), lens: lerp(30, 40, push) };
    } },
  ],
  wool: [{ t: placeT, cell: standWool }],
  chests: [{ chestId, open: times.open, close: times.close }],
  lines: [{ id: '6-李樱-不是保护', t: times.line, who: '李樱' }],
};
