// 两个追兵从门框墙顶追到场子东北角（6-风矢借道 后半 → 6-破墙追击 前半）的路线，按故事秒写，两段共用一份，切镜前后位置接得上。纯函数。
// 路线沿 z ≈ 211.5 往西（片场存档逐格量过，剖面见 6-破墙追击 文件头）：广场（脚底 −50）→ 广场西墙 x −746～−744（黄叛一肩撞穿）
//   → 一跃 52 米上 x −811～−793 的高台（脚底 −45，落在一块幽匿块上，旁边 (−797, −45, 211) 的感测体收到）→ 高台西头跳过 x −820～−812 那道没顶的豁口
//   → 落上北墙顶（脚底 −45，墙顶铺羊毛，墙肚子里是一条 −49 的走廊）→ x −840～−834 墙顶上那座深板岩拱门不绕，从拱脚和两根柱子中间撞穿 → 沿墙顶刹在 x −858.5。
// 强者不绕方块（用户 12-01）：挡路的墙、拱门都是撞穿的；刘心忠跟在后面走黄叛撞出来的洞。
// 这里的秒是「追逐的钟」：撞墙以前就是故事秒；撞墙那一下画面停 WALL_HOLD 秒（6-风矢借道 的 stops），之后的故事秒要先减掉它再来查，
//   不然停完人会往前跳一截。6-破墙追击 自己的停顿只冻它的动作秒，不影响这里。
import type { V3 } from '@engine/core/坐标.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { runPoseAt } from '@库/角色/跑步.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { arcMove, bump, dist3, lerpV, mixJoints, moveTrack, yawFromTo, type MoveSeg } from '../动作/关键帧.ts';
import { full, placePose, poses } from '../动作/姿势库.ts';
import { storyAt } from '../时钟.ts';
import { hpOnBeam } from './02-追兵落城.ts';

const S3 = storyAt('6-风矢借道', 0);
/** 黄叛从门框墙顶起跳（故事秒） */
export const hpLeapStart = S3 + 4.35;
export const plazaLand = G4(-726.5, -50, 212.5);
const leap1 = arcMove(hpOnBeam.feet, plazaLand, hpLeapStart, 1.5);

/** 匀加速到 v 再匀速的直线跑：返回段和到点的时刻 */
const runSeg = (p0: V3, p1: V3, t0: number, v0: number, v1: number, accel = 0.3): MoveSeg & { end: number } => {
  const d = dist3(p0, p1);
  const da = ((v0 + v1) / 2) * accel;
  const T = d <= da ? (2 * d) / (v0 + v1) : accel + (d - da) / v1;
  const at = (t: number): V3 => {
    const s = Math.max(0, Math.min(T, t - t0));
    const dist = s < accel ? v0 * s + ((v1 - v0) * s * s) / (2 * accel) : da + v1 * (s - accel);
    return lerpV(p0, p1, Math.min(1, dist / d)) as V3;
  };
  return { t0, t1: t0 + T, at, end: t0 + T };
};

// ---------- 黄叛 ----------
const wallFace = G4(-743.0, -50, 212.5); // 广场西墙东面
const plazaRun = runSeg(plazaLand, wallFace, leap1.land + 0.2, 0, 25);
/** 撞上广场西墙（追逐的钟） */
export const wallImpact = plazaRun.end;
/** 撞墙那一下画面停的秒数 */
export const WALL_HOLD = 0.07;
const throughWall = runSeg(wallFace, G4(-747.6, -50, 212.0), wallImpact, 20, 20, 0.01);
/** 落上高台那一点（落在幽匿块上：西边两格是灯笼、感测体，落在东边会踩进去） */
export const platformLand = G4(-799.5, -45, 211.5);
const leap2 = arcMove(G4(-747.6, -50, 212.0), platformLand, throughWall.end, 5);
const platformEdge = G4(-810.6, -45, 211.5);
const platformRun = runSeg(platformLand, platformEdge, leap2.land, 8, 25);
const roofLand = G4(-823.6, -45, 211.5); // 落在墙顶羊毛上（x −823 那格只有幽匿脉络，是个洞）
const gapLeap = arcMove(platformEdge, roofLand, platformRun.end, 1.8);
const archFace = G4(-833.5, -45, 211.5);
const roofRun = runSeg(roofLand, archFace, gapLeap.land, 16, 24, 0.2);
/** 撞上拱门（追逐的钟） */
export const archImpact = roofRun.end;
const archOut = G4(-841.2, -45, 211.5);
const throughArch = runSeg(archFace, archOut, archImpact, 18, 18, 0.01);
export const hpStopAt = G4(-858.5, -45, 211.8);
// 墙顶走道（脚底 −45）只有 z 208、211～212 两条是空的（z 210 一排隔一格一块磨制、錾制深板岩），沿 z 211.5～211.8 跑；最后 1.5 米刹住
const brakeFrom = G4(-857.0, -45, 211.8);
const topRun = runSeg(archOut, brakeFrom, throughArch.end, 16, 16, 0.01);
const brake = runSeg(brakeFrom, hpStopAt, topRun.end, 16, 0, (2 * 1.5) / 16);
/** 刹住（追逐的钟） */
export const hpStop = brake.end;

const hpSegs: MoveSeg[] = [leap1, plazaRun, throughWall, leap2, platformRun, gapLeap, roofRun, throughArch, topRun, brake];
const hpTrack = moveTrack(hpSegs);
/** 腾空的几段（姿势用） */
const hpAir = [leap1, leap2, gapLeap];
/** 一个人在追逐路线上：位置、空中进度（不在空中 = −1）、速度、朝向，都按追逐的钟 */
export type ChaseTrack = { at: (s: number) => V3; air: (s: number) => number; speed: (s: number) => number; yaw: (s: number) => number };
export const hpChase = {
  at: (s: number): V3 => hpTrack.at(s),
  /** 在不在空中、空中进度（0～1） */
  air: (s: number) => {
    const a = hpAir.find((l) => s >= l.t0 && s < l.t1);
    return a ? (s - a.t0) / (a.t1 - a.t0) : -1;
  },
  speed: (s: number) => dist3(hpTrack.at(s + 0.02), hpTrack.at(s - 0.02)) / 0.04,
  yaw: (s: number) => yawFromTo(hpTrack.at(s - 0.03), hpTrack.at(s + 0.03)),
  landT: leap1.land,
  runStart: plazaRun.t0,
  leaps: hpAir.map((l) => ({ t0: l.t0, land: l.t1 })),
};

// ---------- 刘心忠 ----------
// 他从通道北口出来，沿广场跟在黄叛后面，到墙洞以后走同一条路、晚 LAG 秒，偏南 1.1 格（并排看得见两个人）；
//   最后停在黄叛身后 3 米左右（停在同一个 x 就踩进墙顶 x −859、z 212 那一格空缺；太近会挡住从黄叛肩后看她的那一镜）
const LAG = 0.85;
const liuStopS = hpStop - 0.36;
export const liuChase = {
  at: (s: number): V3 => {
    const p = hpTrack.at(Math.min(s - LAG, liuStopS));
    return [p[0], p[1] - 1.1, p[2]];
  },
  air: (s: number) => hpChase.air(s - LAG),
  speed: (s: number) => (s - LAG >= liuStopS ? 0 : hpChase.speed(s - LAG)),
  yaw: (s: number) => hpChase.yaw(Math.min(s - LAG, liuStopS - 0.05)),
  /** 停住（追逐的钟） */
  stop: liuStopS + LAG,
  /** 从这一刻起走黄叛那条路（之前是 6-风矢借道 里从通道出来的那一截） */
  joinT: wallImpact + LAG,
};

/** 追逐路线上的姿势：空中收腿再舒展，地上按速度跑，impacts 那几刻肩膀顶出去（撞墙、撞拱门） */
export const chasePose = (track: ChaseTrack, s: number, impacts: readonly number[], phase0: number): FigurePose => {
  const p = track.at(s);
  const yaw = track.yaw(s);
  const air = track.air(s);
  if (air >= 0) {
    const j = mixJoints(full(poses.airSpread), full(poses.tuck), bump(air, 0.4, 1.15));
    return { ...placePose(j, p, yaw), ground: 0, pitch: -14 };
  }
  const v = Math.max(3, track.speed(s));
  const run = runPoseAt(p, yaw, (s - phase0) * 3.2, v);
  const charge = Math.max(0, ...impacts.map((i) => bump(s, i - 0.28, i + 0.3)));
  return { ...mixJoints(run, full(poses.shoulderCharge), charge), loc: p, yaw: yaw + 18 * charge };
};
