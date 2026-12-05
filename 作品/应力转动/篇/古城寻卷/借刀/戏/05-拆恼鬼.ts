// 6-拆恼鬼（承 1，9 秒）：黄叛从北墙顶飞扑下来（交接.ts handoffB1，起组拍起跳），李樱提前一侧身，他一脚踢进地里；拧身抡弓扫过来，李樱矮身绕到他背后，
//   连鞘一记横抽，把他抽飞三十多米：贴地仰面铲出一道沟，撞进西边那道矮墙，头顶的横梁塌下来把他埋了。墙头上刘心忠召出五只恼鬼扑他，他跃起一圈旋斩断三只、
//   踩第四只的背再蹿起、上撩劈开第五只、反手不回头斩掉回扑的第四只；刘心忠趁他在半空甩出三发追踪炮，散开再拐回来；他落地就往西疾跑（每一步脚下一块羊毛），
//   踩北墙面四步上墙、后空翻，两发拐不过来扎进墙；第三发兜回来，他半空劈开，两半往东炸在场子北边那只尖啸体旁的感测体边上：第三声（第二声的 10 秒冷却早过了）。
// 剧本.md 写的第三声尖啸体是东边 [−855, −51, 227]，这里改成北边 [−869, −51, 218]（墙跑放在北墙西段，第三发在北墙脚炸开，离北边那只最近；6-迫击炮 开场黄叛从西墙坑里冲出来就在跟前）。
// 场子地面脚底 −51（羊毛上 −50），北墙南面：矮墙 z 213（两格高）、上面空一层廊、y −46 的顶板伸到 z 214、顶上走道脚底 −45；西边 x −909 一道两格高的矮墙、−46 一道横梁。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { softMin } from '@engine/core/机位.ts';
import { easeOutCubic, lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { add3, arcMoveTimed, bump, dist3, lerpV, lineMove, mixJoints, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo, yawTrack, type MoveSeg, type PoseKey } from '../动作/关键帧.ts';
import { blade, full, placePose, sheathed, slashDown, slashHorizontal, slashRising, type BladeAim } from '../动作/姿势库.ts';
import { dollyShot, orbitShot, smoothShot } from '../动作/镜头.ts';
import { storyAt } from '../时钟.ts';
import { handoffB1 } from './交接.ts';
import * as b4 from './04-破墙追击.ts';
import { boundChain, boundPhase, groundBlend, onWool, scriptedHomingPath, segmentVibrations, timedSpline, vibStart, woolAtOf, woolSpans, type VibSource } from './承-走位.ts';
import { craterCells } from './起-振动.ts';
import { cellMid } from '../地点.ts';
import { boundJoints, hpPoses, liftFeet, liPoses, liuPoses, lyingLoc, seamIn, strikeArc, strikeWindow, withFlip } from './承-姿势.ts';
import { cutShell } from '@库/特效/追踪弹道.ts';
import { arcFromPoints, type SlashArc } from '@库/特效/拔刀剑剑技/斩击弧状态.ts';
import { bladePoints } from '@库/特效/拔刀剑剑技/刀位.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import type { KnockbackPath, KnockEvent } from '@库/特效/受击位移.ts';
import type { SpeedDashSpec } from '@库/特效/高速观感计划.ts';
import { actionTime } from './类型.ts';
import type { Beat, BlockPos, BoostRingDef, BreakDef, EnvDef, HitEvent, HitStop, HomingVolleyDef, HuangPanState, KnockbackDef, LiuState, LiYingState, PressedBlockDef, ShotDef, VexState } from './类型.ts';

// 对齐 借刀/画面.tsx 的 MOUNTAIN_DEBRIS_SCREEN_CAP（戏文件为纯模块不反向 import 画面.tsx），防爆墙级 1.4 格大碎块贴镜头爆闪
const BLAST_DEBRIS_CAP = 0.22;

/** 爆发闪冲抛物线：起落贴羊毛不滑步，中段瞬时峰值速度 = power × 均速（80～95 m/s 级） */
const burstArc = (p0: V3, p1: V3, t0: number, t1: number, apex: number, power = 2.5): MoveSeg => ({
  t0,
  t1,
  at: (t) => {
    const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    const s = u < 0.5 ? 0.5 * Math.pow(2 * u, power) : 1 - 0.5 * Math.pow(2 * (1 - u), power);
    const p = lerpV(p0, p1, s) as V3;
    return [p[0], p[1], p[2] + 4 * apex * u * (1 - u)];
  },
});

/** 幂次阻力减速段：初速 v0 单调平滑衰减至末速 v1，精准走完 p0→p1（零中段反转、落点速度连续） */
const powerDragSeg = (p0: V3, p1: V3, t0: number, t1: number, v0: number, v1: number, apex = 0): MoveSeg & { speedAt: (t: number) => number } => {
  const T = t1 - t0;
  const D = dist3(p0, p1);
  const avg = D / T;
  const k = Math.max(0.05, (v0 - v1) / Math.max(1e-6, avg - v1) - 1);
  return {
    t0,
    t1,
    at: (t) => {
      const u = Math.min(1, Math.max(0, (t - t0) / T));
      const s = (v1 * u + ((v0 - v1) * (1 - Math.pow(1 - u, k + 1))) / (k + 1)) / avg;
      const p = lerpV(p0, p1, Math.min(1, Math.max(0, s))) as V3;
      return apex ? [p[0], p[1], p[2] + 4 * apex * u * (1 - u)] : p;
    },
    speedAt: (t) => {
      const u = Math.min(1, Math.max(0, (t - t0) / T));
      return v1 + (v0 - v1) * Math.pow(1 - u, k);
    },
  };
};

const key = '6-拆恼鬼';
// 咬上去那一截快放：动作秒 5.0～5.8 的跑在画面上 0.5 秒放完（1.6 倍），人、炮、机位、事件一起快，段长从 9 秒省到 8.7 秒
//   用户 12-05 定：「这一秒纯跑步而没有其他交互，感觉有点乏味。稍微加快一下节奏」
const RUSH: HitStop = { t: 5.0, hold: 0.5, rate: 1.6 };
const SEC = 8.7;
const fr = (n: number) => n / 60;
const s0 = storyAt(key, 0);
const g = (x: number, y: number, z: number) => G4(x, y, z);
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];

// ---------- 交接 ----------
const T_TAKEOFF = handoffB1.huangPanTakeoff.at;
const tTakeoff = handoffB1.huangPanTakeoff.story - s0; // −0.4
const I = handoffB1.huangPanImpact.at;
const tImpact = handoffB1.huangPanImpact.story - s0; // 0.3（之前没有停顿，动作秒 = 画面秒）
const L0 = handoffB1.liYing;
const W0: BlockPos = [-874, -51, 219]; // 他站的那块羊毛（交接 handoffB1.liYing），一脚踢碎
const LIU0 = handoffB1.liuXinzhong;

// ---------- 时刻（动作秒） ----------
const KICK = tImpact;
const STRIKE = 1.0;
const FLY_END = 1.3; // 108 m/s 爆轰离鞘、单调空气阻力 0.30 秒砸地（42 m/s 连续接铲地，零声音时间戳漂移）
const CRASH = 2.05;
const BEAM = 2.2;
const SUMMON = 2.2;
const LUNGE = 2.7; // 第一只先扑到脸前，他往后一跳
const LEAP = 3.3;
const SPIN = 3.67; // 旋斩转完一圈：停 4 帧，斩击弧正好扫满成环
const STAMP = 3.8;
const RISE = 4.05;
const BACKHAND = 4.3;
const THROW = 3.95;
const LAND1 = 4.8;
const SPRINT0 = 4.86;
const LAUNCH = 6.16; // 后空翻离墙
const LAND2 = 7.1;

// ---------- 李樱的路线 ----------
const D1cell: BlockPos = [-876, -51, 219]; // 侧身闪到的那块：往西让开两格（跳过感测体 [-875, -51, 219]），抡过来的弓梢擦着他的头，得矮身；闪那一镜（东南）里两人左右分开
const D2cell: BlockPos = [-872, -51, 219]; // 绕到黄叛背后那块：离他髋 2.1 格，横抽的刀尖正好扫到背上
const B1cell: BlockPos = [-866, -51, 217];
const B2cell: BlockPos = [-861, -51, 216];
const B3cell: BlockPos = [-859, -51, 218]; // 第一只从东北扑来，往东南一跳让开；从这块起跳迎上去
const L1cell: BlockPos = [-863, -51, 218];
const sprintCells: BlockPos[] = [[-867, -51, 216], [-872, -51, 217], [-877, -51, 216], [-882, -51, 217], [-886, -51, 215]];
const L2cell: BlockPos = [-884, -51, 221]; // 后空翻落得离墙远些：两团火球的烟在墙根 2 格里，劈第三发要在烟外头
const L3cell: BlockPos = [-890, -51, 219]; // 段尾往西一跳迎上去（黄叛要从西墙坑里出来了）
const D1 = onWool(D1cell), D2 = onWool(D2cell), B1 = onWool(B1cell), B2 = onWool(B2cell), B3 = onWool(B3cell), L1 = onWool(L1cell), L2 = onWool(L2cell), L3 = onWool(L3cell);
const P_STAMP = g(-860.8, -45.4, 217.0); // 再往西 0.2 格，脚底那只恼鬼就进了第四声感测体 [-868, -51, 218] 的 8 格（按方块格算）
const dodge = arcMoveTimed(L0, D1, 0.12, 0.27, 0.15);
// 绕到他背后：水平走一道往北鼓的弧（D1、D2 的直线正穿过黄叛；抡完弓在他南边），竖直照抛物线
const aroundHop = arcMoveTimed(D1, D2, 0.64, 0.82, 0.5);
const AROUND_C = g(-873.5, -50.0, 216.3); // 二次贝塞尔的控制点：弧顶离黄叛 1.6 格
const around: MoveSeg = {
  t0: aroundHop.t0,
  t1: aroundHop.t1,
  at: (t) => {
    const k = Math.min(1, Math.max(0, (t - aroundHop.t0) / (aroundHop.t1 - aroundHop.t0)));
    const w0 = (1 - k) * (1 - k), w1 = 2 * (1 - k) * k, w2 = k * k;
    return [w0 * D1[0] + w1 * AROUND_C[0] + w2 * D2[0], w0 * D1[1] + w1 * AROUND_C[1] + w2 * D2[1], aroundHop.at(t)[2]];
  },
};
const hop1 = burstArc(D2, B1, 1.45, 1.65, 0.5, 2.7);
const hop2 = burstArc(B1, B2, 1.69, 1.89, 0.5, 2.7);
const hop3 = arcMoveTimed(B2, B3, LUNGE + 0.02, LUNGE + 0.2, 0.35);
const air1 = arcMoveTimed(B3, P_STAMP, LEAP, STAMP, 0.7);
const air2 = arcMoveTimed(P_STAMP, L1, STAMP, LAND1, 2.1);
const sprint = boundChain(L1, sprintCells, SPRINT0, 0.15, 0.04, 0.45);
// 羊毛高速连跳升级 80～90 m/s 瞬时闪冲峰速（保持每跳起落时刻与垫羊毛帧原封不动）
const sprintSegs: MoveSeg[] = sprint.bounds.map((b) => burstArc(b.from, b.to, b.t0, b.t1, 0.45, 2.6));
// 踩北墙面四步：羊毛 → 矮墙脸（z 214）→ 顶板前脸（z 215）→ 顶板上沿（脚底 −45），蹲住了往后翻
const wallRun = timedSpline([
  { t: sprint.end, p: sprint.endAt },
  { t: 5.81, p: g(-885.6, -50.0, 215.4) },
  { t: 5.88, p: g(-885.8, -49.3, 214.65) },
  { t: 5.97, p: g(-886.0, -47.8, 215.15) },
  { t: 6.05, p: g(-886.2, -46.5, 215.55) },
  { t: 6.12, p: g(-886.4, -45.0, 214.85) },
  { t: LAUNCH, p: g(-886.5, -45.0, 214.8) },
]);
const flip = arcMoveTimed(g(-886.5, -45.0, 214.8), L2, LAUNCH, LAND2, 2.4);
const HOP4 = 8.0;
const SEC_A = SEC - 37 / 60 + (RUSH.rate! - 1) * RUSH.hold; // 段尾的动作秒（停顿一共 37 帧、咬上去快放多走 0.3 秒，见 stops）
const hop4 = burstArc(L2, L3, HOP4, SEC_A, 0.6, 2.7);
const liSegs: MoveSeg[] = [
  dodge, around, hop1, hop2, hop3, air1, air2, ...sprintSegs,
  { t0: sprint.end, t1: LAUNCH, at: wallRun.at },
  flip,
  hop4,
];
const liMove = moveTrack(liSegs);
const liPos = (a: number): V3 => (a < dodge.t0 ? L0 : liMove.at(a));
const liChest = (a: number) => up(liPos(a), 1.2);
const airborne = (a: number) =>
  [dodge, around, hop1, hop2, hop3].some((s) => a > s.t0 && a < s.t1) || (a > LEAP && a < LAND1) || boundPhase(sprint.bounds, a).i >= 0 || (a > sprint.end && a < LAND2) || a > HOP4;

// ---------- 黄叛的路线（起组拍起跳，这里从半空接） ----------
const dive = arcMoveTimed(T_TAKEOFF, I, tTakeoff, tImpact, 0.6);
const hpCrater = add3(I, [0, 0, -2.0]); // 一脚踩进坑底（羊毛和地砖都碎了，脚底到 −52）
// 挨抽以后按髋走：腾空的骨架髋在脚底上 0.70 格
const HIP = 0.7;
// 挨抽那一下髋的位置：他从坑底蹿起来抡弓还在半空往下落，背和李樱横抽的刀尖（他脚底往上 0.6 格）一样高
const H0 = g(-873.6, -49.8, 219.5);
// 坑底一拧身蹿起来（12 米/秒往上），最高处脚底比坑沿高 0.9 格，半空抡弓扫他的头（他矮身），转过了头往下落
const HP_APEX = g(-873.6, -50.1, 219.5);
const hpSpring = timedSpline([
  { t: 0.48, p: hpCrater },
  { t: 0.58, p: g(-873.45, -50.75, 219.55) },
  { t: 0.7, p: g(-873.55, -50.2, 219.5) },
  { t: 0.84, p: HP_APEX },
  { t: STRIKE, p: up(H0, -HIP) },
]);
const H1 = g(-889.0, -50.75, 219.0);
const H2 = g(-907.3, -50.75, 219.5); // 脚碰到矮墙面（x −908）
const H3 = g(-908.4, -50.75, 219.5);
// 鞘击轰飞爆发段拉升至 108 m/s 初速（单调阻力衰减至 42 m/s 砸地接铲），保持 FLY_END=1.30 / CRASH=2.05 / BEAM=2.20 及交接零漂移；撞墙后 50ms 瞬穿入洞、多出 100ms 留给西墙爆裂塌落与横梁砸下
const hpFly = powerDragSeg(H0, H1, STRIKE, FLY_END, 108, 42, 0.9);
const hpSlide = powerDragSeg(H1, H2, FLY_END, CRASH, 42, 15);
const hpHip = (a: number): V3 => (a < FLY_END ? hpFly.at(a) : a < CRASH ? hpSlide.at(a) : (lerpV(H2, H3, smoothstep01(win(a, CRASH, CRASH + 0.05))) as V3));
const hpLoc = (a: number): V3 => {
  if (a < tImpact) return dive.at(a);
  if (a < 0.34) return lerpV(I, hpCrater, win(a, tImpact, 0.34)) as V3;
  if (a < 0.48) return hpCrater;
  if (a < STRIKE) return hpSpring.at(a);
  return a < BEAM ? up(hpHip(a), -HIP) : lyingLoc(hpHip(a));
};
const diveYaw = yawFromTo(T_TAKEOFF, I);

// ---------- 刘心忠：北墙顶 ----------
const LIU1 = g(-855.5, -45.0, 212.4);
const LIU2 = g(-857.8, -45.0, 214.5); // 墙顶前沿（z 214 一排都能站）
// 跟着往西跑到 x −862.4 停：脚过了 x −864 就进了第四声那只感测体 [-868,-51,218] 8 格（第三声还没叫，踩那儿就先叫出来了）
const LIU3 = g(-862.4, -45.0, 214.5);
const LIU_A = g(-854.6, -45.0, 214.5);
// 感测体亮了（7.62）才往西冲到墙头尽头那格墙沿上：踩进 8 格的那一步，振动到尖啸体已在第三声（7.97）之后，尖啸体正叫着不收
const LIU4 = g(-864.75, -45.0, 214.5);
// 从墙沿蹬出去，半空里往自己脚下砸一发崩进场子。炸点离那格墙沿 (−865, −46, 214) 2.6 格：爆炸自带的坑半径 1.4（威力 2）、崩碎起伏再 ±0.82，
// 挨着墙沿炸就把它炸掉了，7-碎盾 往后刘心忠站回这一格上（交接 B3）就悬空
const LIU_AIR = g(-866.9, -44.6, 215.8);
const LIU_BLAST = g(-866.8, -45.6, 215.7);
const LIU_LEAP = 7.84;
/** 段尾炸自己脚下、借爆炸从半空崩进场子（6-迫击炮 接着用：动作秒按本段算，那一段 a + 本段 endA） */
export const ROCKET = 8.06;
const liuLeap = arcMoveTimed(LIU4, LIU_AIR, LIU_LEAP, ROCKET, 0.3);
// 落进场子的时刻、地方不动：6-迫击炮 按它接
export const liuRocket = arcMoveTimed(LIU_AIR, g(-873.2, -51.0, 222.2), ROCKET, 9.31, 4.6);
// 墙顶上一直挪：一开场就往后撤一步（交接那个站位身子蹭进 z 213 那排垛子 0.15 格）、召唤时跨到墙沿（场子里仰拍看得见）、甩炮前跨到墙沿、看炮时往东让一步、跟着往西跑、炮撞墙时往后一缩、再上前一步要甩第二发
const liuPts: [number, number, V3][] = [
  [0, 0.3, g(-855.0, -45.0, 212.4)], [1.0, 1.25, LIU1], [1.7, 1.95, g(-855.5, -45.0, 214.5)], [2.6, 2.95, LIU_A], [3.75, 4.0, LIU2],
  [4.45, 4.75, g(-856.2, -45.0, 214.5)], [5.3, 5.85, LIU3], [6.35, 6.6, g(-861.0, -45.0, 214.5)], [7.1, 7.3, g(-861.8, -45.0, 214.5)], [7.65, LIU_LEAP, LIU4],
];
const liuMove = moveTrack([...liuPts.map(([t0, t1, p], i) => lineMove(i ? liuPts[i - 1][2] : LIU0, p, t0, t1, i === 6 || i === 9 ? 'dash' : i === 0 ? 'out' : 'inOut')), liuLeap, liuRocket]);
const liuPos = (a: number): V3 => liuMove.at(a);
const staffTip = (a: number): V3 => {
  const p = liuPos(a);
  const d = norm3([L1[0] - p[0], L1[1] - p[1], 0]);
  return add3(p, [d[0] * 0.6, d[1] * 0.6, 2.1]);
};

// ---------- 李樱的姿势 ----------
const strike = slashHorizontal(0);
const strikeT0 = STRIKE - strike.contact;
const strikeMove = slashHorizontal(strikeT0, { holdFrames: 12 });
const rise = slashRising(0);
const riseMove = slashRising(RISE - rise.contact, { holdFrames: 5 });
const cut = slashDown(0);
const CUT = 6.93;
const cutMove = slashDown(CUT - cut.contact, { holdFrames: 6 });
// 3.38 往回拧、右手扣住刀柄（蓄），3.47 拔刀出手转一整圈，0.2 秒快起慢收（同斩击弧弧头的 easeOutCubic，月牙跟得上刀尖）
const SPIN0 = 3.38, SPIN_REL = 3.47, SPIN1 = SPIN;
const SPIN_AIM: BladeAim = { drawn: true, angle: 270, side: 90 };
// 段头接 6-破墙追击 末帧画出来的姿势、朝向（接缝核：原来切过来李樱右臂一下扭 74°、黄叛左臂 50°、刘心忠身子转 55°、头转 71°）。
//   李樱、黄叛 0.1 秒缓过来（0.11 秒他就开始闪，黄叛 0.3 秒踢到）；刘心忠不在头一镜里，0.3 秒慢慢转过来
const SEAM_IN = 0.1, SEAM_IN_LIU = 0.3;
const seamLi = b4.beat.liYing(b4.endA).pose, seamHp = b4.beat.huangPan(b4.endA).pose, seamLiu = b4.beat.liuXinzhong(b4.endA).pose;
const liKeys: PoseKey[] = [
  { t: 0, pose: liPoses.iaiLoose },
  { t: 0.11, pose: { ...liPoses.iaiLoose, headPitch: 22, pitch: -14 }, ease: 'out' },
  { t: 0.16, pose: liPoses.dodge, ease: 'snap' },
  { t: 0.27, pose: { ...liPoses.dodge, pitch: -24, kneeR: 50, kneeL: 60 }, ease: 'in' },
  { t: 0.36, pose: { ...liPoses.iaiLoose, pitch: -20, kneeR: 50, kneeL: 40, headPitch: 4 }, ease: 'out' },
  { t: 0.46, pose: { ...liPoses.iaiLoose, pitch: -22 }, ease: 'inOut' },
  { t: 0.53, pose: liPoses.duck, ease: 'snap' },
  { t: 0.62, pose: liPoses.duck },
  { t: 0.66, pose: { ...liPoses.spread, pitch: -20 }, ease: 'snap' },
  { t: 0.8, pose: { ...liPoses.crouch, pitch: -26 }, ease: 'in' },
  ...strikeMove.keys,
  { t: STRIKE + 0.3, pose: { ...liPoses.iaiLoose, armRYaw: 0, armLYaw: 0 }, ease: 'inOut' },
  { t: 1.42, pose: liPoses.crouch, ease: 'in' },
  { t: 1.9, pose: { ...liPoses.land, pitch: -30 }, ease: 'in' },
  { t: 2.08, pose: { ...liPoses.iaiLoose, headPitch: 18 }, ease: 'out' },
  { t: 2.46, pose: { ...liPoses.iaiLoose, headPitch: 24, twist: 30 }, ease: 'inOut' },
  // 第一只扑到脸前：往后一跳让开（落在另一块羊毛上）
  { t: LUNGE, pose: { ...liPoses.iaiLoose, pitch: 16, headPitch: 30, twist: -24, kneeR: 40, kneeL: 30 }, ease: 'snap' },
  { t: LUNGE + 0.12, pose: { ...liPoses.spread, pitch: 10 }, ease: 'out' },
  { t: hop3.t1, pose: { ...liPoses.land, pitch: -30 }, ease: 'in' },
  { t: 2.95, pose: { ...liPoses.iaiLoose, pitch: -12, headPitch: 26 }, ease: 'out' },
  { t: 3.27, pose: liPoses.crouch, ease: 'in' },
  { t: 3.36, pose: { ...liPoses.spread, pitch: 4, legR: -10, legL: -16 }, ease: 'snap' },
  // 拔刀旋身：先拧回去扣住刀柄，出手那两帧右臂甩平、刀平着往外，整个人转一圈（转身在朝向里加）；转的时候胸不再拧，刀尖扫的是一个圈
  { t: SPIN0, pose: { pitch: -6, headPitch: 6, twist: -46, armR: 26, armRRoll: 44, elbowR: 70, armRYaw: 0, armL: 50, armLRoll: -60, elbowL: 30, legR: 70, kneeR: 100, legL: 40, kneeL: 90, ground: 0 }, ease: 'snap' },
  { t: SPIN_REL - 0.03, pose: { armR: 30, armRRoll: 46, elbowR: 74 }, ease: 'out' },
  { t: SPIN_REL, pose: { twist: -40, armR: 92, armRRoll: -80, elbowR: 4 }, ease: 'snap' },
  { t: SPIN1, pose: { twist: -40, legR: 50, kneeR: 80, legL: 60, kneeL: 100 }, ease: 'linear' },
  { t: SPIN1 + 0.05, pose: { twist: 30 }, ease: 'out' },
  { t: STAMP - 0.05, pose: { ...liPoses.tuck, armR: 60, armRRoll: -30 }, ease: 'inOut' },
  { t: STAMP, pose: liPoses.stamp, ease: 'snap' },
  { t: STAMP + 0.05, pose: { ...liPoses.spread, legL: -20 }, ease: 'out' },
  ...riseMove.keys,
  // 反手不回头：刀从左肩往后一抡
  { t: BACKHAND - 0.11, pose: { twist: 60, armR: 84, armRRoll: 20, armRYaw: 70, elbowR: 30, headYaw: 0, headPitch: -6, pitch: -6 }, ease: 'out' },
  { t: BACKHAND, pose: { twist: -64, armR: 92, armRRoll: -40, armRYaw: -110, elbowR: 4, headYaw: 30 }, ease: 'linear' },
  { t: BACKHAND + 0.18, pose: { ...liPoses.tuck, armR: 40, armRYaw: -40 }, ease: 'out' },
  { t: LAND1 - 0.06, pose: { ...liPoses.spread, pitch: -14, legR: 30, legL: 10 }, ease: 'inOut' },
  { t: LAND1, pose: { ...liPoses.land, armRYaw: 0 }, ease: 'in' },
  { t: SPRINT0, pose: { ...liPoses.crouch, pitch: -40 }, ease: 'out' },
  // 墙跑、后空翻、劈炮：见 liJoints 里的覆盖
  { t: 6.68, pose: { ...liPoses.spread, pitch: -4, twist: 0 } },
  ...cutMove.keys,
  { t: LAND2, pose: liPoses.land, ease: 'in' },
  { t: 7.4, pose: { ...liPoses.iaiLoose, pitch: -16, kneeR: 60, kneeL: 50 }, ease: 'out' },
  { t: 7.5, pose: { ...liPoses.iaiLoose, armR: 50, armRRoll: -10, elbowR: 30, headYaw: 40 }, ease: 'inOut' },
  { t: 7.62, pose: { ...liPoses.chiburi, headYaw: 20 }, ease: 'snap' },
  { t: HOP4, pose: { ...liPoses.crouch, headYaw: 0 }, ease: 'in' },
  { t: HOP4 + 0.08, pose: { ...liPoses.spread, pitch: -10 }, ease: 'snap' },
  { t: SEC_A, pose: { ...liPoses.iaiLoose, pitch: -24, kneeR: 60, kneeL: 50 }, ease: 'in' },
];
const liTrack = poseTrack(liKeys);
const liJoints = (a: number) => {
  const j = liTrack(a);
  // 疾跑：每一跳的姿势（左右腿换着在前）
  const b = boundPhase(sprint.bounds, a);
  if (b.i >= 0) return boundJoints(b.u, b.i % 2 ? 1 : -1, -30);
  if (a >= sprint.end && a < LAUNCH) {
    const step = Math.floor((a - sprint.end) / 0.095);
    const k = ((a - sprint.end) % 0.095) / 0.095;
    const s = step % 2 ? 1 : -1;
    return full({ ...liPoses.wallStep, legR: s > 0 ? 96 - 80 * k : -10 + 60 * k, legL: s > 0 ? -10 + 60 * k : 96 - 80 * k, kneeR: s > 0 ? 110 : 40, kneeL: s > 0 ? 40 : 110, armR: -40 * s, armL: 40 * s });
  }
  if (a >= LAUNCH && a < 6.7) return mixJoints(full(liPoses.flipTuck), j, smoothstep01(win(a, 6.58, 6.7)));
  return j;
};
/** 段尾拿刀的样子（6-迫击炮 开头接着拿，切走以后收刀） */
const END_AIM = (a: number): BladeAim => ({ drawn: true, angle: lerp(150, 200, smoothstep01(win(a, 7.52, 7.64))), side: 30 });
export const endBladeAim = END_AIM(99);
const bladeAt = (a: number): BladeAim => {
  if (a < strikeT0) return sheathed;
  if (a < strikeMove.end) return strikeMove.blade!(a); // 接：拔刀剑剑技：连鞘横抽（这几帧刀连鞘整把握在右手，见 liYingAt 的 saya）
  if (a < SPIN_REL - 0.02) return sheathed;
  if (a < SPIN1) return SPIN_AIM;
  if (a < riseMove.keys[0].t) return blade.low;
  if (a < riseMove.end) return riseMove.blade!(a);
  if (a < BACKHAND - 0.11) return blade.low;
  if (a < BACKHAND + 0.1) return { drawn: true, angle: 270, side: lerp(-60, 100, smoothstep01(win(a, BACKHAND - 0.11, BACKHAND))) };
  if (a < cutMove.keys[0].t) return blade.low;
  if (a < cutMove.end) return cutMove.blade!(a);
  if (a < 7.52) return blade.low;
  // 甩完血刀一直拔着，收刀挪到 6-迫击炮「第三声」切走以后（画外）：看片乙 12-05，原来 7.86 一帧入鞘，第三声那一镜中景看得见他
  return END_AIM(a);
};
const hpChest = (a: number) => (a < STRIKE ? up(hpLoc(a), 1.0) : hpHip(a));
const liYawTrack = yawTrack([
  { t: 0, yaw: yawFromTo(L0, dive.at(0)) },
  { t: 0.14, yaw: yawFromTo(L0, I) },
  { t: 0.3, yaw: yawFromTo(D1, I) },
  { t: 0.66, yaw: yawFromTo(D1, I) },
  { t: 0.82, yaw: yawFromTo(D2, HP_APEX), ease: 'out' },
  { t: STRIKE + 0.18, yaw: yawFromTo(D2, HP_APEX) },
  { t: 1.4, yaw: yawFromTo(D2, B1) },
  { t: 1.9, yaw: yawFromTo(B2, LIU1) },
  { t: LUNGE, yaw: yawFromTo(B2, LIU1) + 20 },
  { t: 3.0, yaw: yawFromTo(B3, LIU1) },
  { t: 3.3, yaw: yawFromTo(B3, LIU1) },
]);
const liYaw = (a: number) => {
  if (a < LEAP) return liYawTrack(a);
  const base = yawFromTo(B3, LIU1);
  if (a < SPIN_REL) return base - 30 * smoothstep01(win(a, SPIN0, SPIN_REL));
  if (a < SPIN1) return base - 30 + 360 * easeOutCubic(win(a, SPIN_REL, SPIN1));
  if (a < LAND1) return base + 330;
  const b = boundPhase(sprint.bounds, a);
  if (b.i >= 0) return nearAngle(base, yawFromTo(sprint.bounds[b.i].from, sprint.bounds[b.i].to));
  if (a < LAUNCH) return nearAngle(base, 0); // 脸朝北墙
  if (a < 6.62) return nearAngle(base, 0);
  return nearAngle(base, lerp(0, 90, smoothstep01(win(a, 6.62, 6.86)))); // 翻下来转身朝西（第三发从西边兜回来）；落地以后一直朝西
};
export const liYingAt = (a: number): LiYingState => {
  const p = liPos(a);
  const j = liJoints(a);
  const air = airborne(a);
  const flipDeg = a >= LAUNCH && a < 6.62 ? 360 * smoothstep01(win(a, LAUNCH, 6.62)) : 0;
  const pose = seamIn(seamLi, liftFeet(withFlip({ ...placePose(j, p, liYaw(a)), ground: groundBlend(a, airborne) }, flipDeg)), a, SEAM_IN);
  return {
    pose,
    blade: bladeAt(a),
    // 连鞘横抽：刀不出鞘，带鞘整把从腰上抄起来抡（看片乙 20：原来画成出鞘的刀）
    saya: a >= strikeT0 && a < strikeMove.end,
    handL: [dodge, around, hop1, hop2, hop3, hop4].some((s) => a > s.t1 - 0.14 && a < s.t1 - 0.04) || (a > LAND1 - 0.16 && a < LAND1 - 0.05) || (a > LAND2 - 0.16 && a < LAND2 - 0.05) ? 'wool' : undefined,
    // 闪避、空中旋斩五恼鬼与墙跑后空翻升级为 5 槽高速残影（低速自动隐形不糊画面）
    afterimage:
      (a > dodge.t0 && a < dodge.t1 + 0.04) ||
      (a > around.t0 && a < around.t1) ||
      (a > hop1.t0 && a < hop3.t1) ||
      (a > LEAP && a < LAND1) ||
      (a > SPRINT0 && a < LAND2) ||
      a > HOP4
        ? 'highSpeed'
        : false,
    trail: [
      { start: STRIKE - 0.05, end: strikeMove.end },
      { start: SPIN_REL - 0.02, end: SPIN1 + 0.04 },
      { start: RISE - 0.06, end: riseMove.end },
      { start: BACKHAND - 0.1, end: BACKHAND + 0.08 },
      { start: CUT - 0.05, end: cutMove.end },
    ],
  };
};

// ---------- 拔刀剑剑技：旋斩那一圈大月牙，接着上撩、反手两道一道比一道淡；劈炮那一刀一道（刀尖三点用 刀位.ts 的 bladePoints） ----------
const spinTip = (u: number) => {
  const st = liYingAt(lerp(SPIN_REL, SPIN1, u));
  return bladePoints(st.pose, st.blade).tip;
};
// 一整圈三点取 0、1/3、2/3 圈（转身照 easeOutCubic，走到 1/3、2/3 在 u 0.126、0.307）；扫 350° 成环，转完停的 4 帧里还亮着
const spinArc: SlashArc = { ...arcFromPoints(SPIN_REL, spinTip(0), spinTip(0.1264), spinTip(0.3066), { radiusScale: 1.2, minRadius: 1.4, sweepSec: SPIN1 - SPIN_REL, lifeSec: 0.42, intensity: 1, seed: 51 }), sweepDeg: 350 };
const swordArts: SwordArt[] = [
  { kind: 'arc', arc: spinArc },
  { kind: 'arc', arc: strikeArc(liYingAt, ...strikeWindow(riseMove), { intensity: 0.75, seed: 52 }) },
  { kind: 'arc', arc: strikeArc(liYingAt, BACKHAND - 0.1, BACKHAND, { intensity: 0.55, seed: 53 }) },
  { kind: 'arc', arc: strikeArc(liYingAt, ...strikeWindow(cutMove), { intensity: 1, seed: 54 }) },
];

// ---------- 黄叛的姿势 ----------
const swingYaw0 = diveYaw;
const swingYaw1 = nearAngle(swingYaw0, yawFromTo(HP_APEX, D1) + 40); // 拧过头
const hpTrack = poseTrack([
  { t: -1, pose: hpPoses.flyingKick },
  { t: KICK, pose: { ...hpPoses.flyingKick, legR: 70 }, ease: 'in' },
  { t: KICK + 0.04, pose: hpPoses.craterCrouch, ease: 'snap' },
  { t: 0.48, pose: { ...hpPoses.craterCrouch, twist: 40, armL: 60, armLYaw: 50 }, ease: 'inOut' },
  { t: 0.6, pose: hpPoses.bowSwing, ease: 'snap' },
  { t: 0.78, pose: { ...hpPoses.bowSwing, twist: -60, armLYaw: -90 }, ease: 'out' },
  { t: STRIKE - 0.02, pose: { ...hpPoses.craterCrouch, pitch: -14, kneeR: 50, kneeL: 40, armL: 40, armLYaw: 0, twist: -10 }, ease: 'inOut' },
  { t: STRIKE, pose: hpPoses.hitBack, ease: 'snap' },
  { t: STRIKE + 0.12, pose: hpPoses.tumble, ease: 'out' },
  { t: FLY_END, pose: hpPoses.slideBack, ease: 'in' },
  { t: CRASH, pose: { ...hpPoses.slideBack, legR: 40, legL: 60 } },
  { t: CRASH + 0.05, pose: hpPoses.crashCurl, ease: 'snap' },
  { t: BEAM + 0.1, pose: hpPoses.buried, ease: 'out' },
]);
const hpJoints = (a: number) => {
  const j = hpTrack(a);
  if (a <= 3.0) return j;
  // 埋着也在挣：一只手往外推碎块、腿蹬
  const s = Math.sin((a - 3.0) * 5.5) * smoothstep01(win(a, 3.0, 3.4));
  const hard = smoothstep01(win(a, 7.6, 8.3));
  return { ...j, armR: (j.armR ?? 0) + 18 * s + 30 * hard, elbowR: (j.elbowR ?? 0) - 14 * s, legL: (j.legL ?? 0) + 10 * Math.sin((a - 3.0) * 3.7), headPitch: (j.headPitch ?? 0) + 8 * s };
};
/** 段尾黄叛埋着挣的关节（6-迫击炮 头一帧接着用） */
export const hpEndJoints = hpJoints(SEC_A);
export const huangPanAt = (a: number): HuangPanState => {
  const j = hpJoints(a);
  const yaw = a < KICK + 0.04 ? diveYaw : a < STRIKE ? lerp(swingYaw0, swingYaw1, smoothstep01(win(a, 0.48, 0.74))) : 90; // 挨抽以后脸朝西（背朝他），往前翻、仰面脚朝前往西铲
  // 往前翻整一圈，落地正好是仰面铲地的姿势
  const flipDeg = a >= STRIKE && a < FLY_END ? lerp(0, -360, smoothstep01(win(a, STRIKE, FLY_END))) : 0;
  const pose = seamIn(seamHp, liftFeet(withFlip({ ...placePose(j, hpLoc(a), yaw), ground: groundBlend(a, (t) => t < KICK || t > 0.49) }, flipDeg)), a, SEAM_IN);
  return { pose, bowPull: 0, hurt: a >= STRIKE && a < STRIKE + 0.25, afterimage: (a > -0.1 && a < KICK) || (a > STRIKE && a < CRASH) ? 'highSpeed' : false };
};

// ---------- 刘心忠的姿势 ----------
const liuTrack = poseTrack([
  { t: 0, pose: liuPoses.watch },
  { t: KICK, pose: liuPoses.watch },
  { t: KICK + 0.08, pose: { ...liuPoses.watch, pitch: 4, headPitch: 8 }, ease: 'snap' },
  { t: 1.05, pose: { ...liuPoses.watch, headYaw: 20 }, ease: 'inOut' },
  { t: 1.4, pose: liuPoses.summonRaise, ease: 'out' },
  { t: 1.7, pose: { ...liuPoses.summonRaise, armR: 160, twist: -12 }, ease: 'inOut' },
  { t: 1.95, pose: { ...liuPoses.summonRaise, armR: 178, twist: 12 }, ease: 'inOut' },
  { t: 2.14, pose: { ...liuPoses.summonRaise, armR: 168, twist: -6, pitch: 10 }, ease: 'inOut' },
  { t: SUMMON, pose: liuPoses.summonThrust, ease: 'snap' },
  { t: 3.4, pose: { ...liuPoses.watch, armR: 90 }, ease: 'inOut' },
  { t: SPIN_REL + 0.13, pose: liuPoses.flinch, ease: 'snap' }, // 三只刚被一圈斩断
  { t: THROW - 0.22, pose: liuPoses.lobWind, ease: 'out' },
  { t: THROW, pose: liuPoses.lobRelease, ease: 'linear' },
  { t: THROW + 0.3, pose: { ...liuPoses.lobRelease, armR: 70 }, ease: 'out' },
  { t: 5.4, pose: { ...liuPoses.tense, headPitch: -20 }, ease: 'inOut' },
  { t: 6.32, pose: { ...liuPoses.tense, headPitch: -20 } },
  { t: 6.42, pose: { ...liuPoses.flinch, headPitch: -12 }, ease: 'snap' },
  { t: 6.9, pose: { ...liuPoses.watch, armR: 80 }, ease: 'inOut' },
  { t: 7.3, pose: liuPoses.lobWind, ease: 'inOut' },
  { t: 7.6, pose: liuPoses.lobWind },
  { t: 7.7, pose: { ...liuPoses.flinch, headPitch: -10 }, ease: 'snap' },
  { t: ROCKET - 0.12, pose: liuPoses.castDown, ease: 'inOut' },
  { t: ROCKET + 0.08, pose: { ...liuPoses.flinch, ground: 0 }, ease: 'snap' },
  { t: SEC_A, pose: { ...liPoses.tuck, armR: 70 }, ease: 'inOut' }, // 段尾正好缩成团
]);
/** 段尾刘心忠的关节：6-迫击炮 第一帧照这个接（只给 tuck 不够：没写的关节两段各接各的前后帧，头、扭身、腿的转角差出 20°） */
export const liuEndJoints = liuTrack(SEC_A);
/** 段尾李樱的关节（落在羊毛上那一下；6-迫击炮 头一帧接着用） */
export const liEndJoints = liTrack(SEC_A);
const SHRIEKER_N = g(-868.5, -50.5, 218.5);
export const liuAt = (a: number): LiuState => {
  const p = liuPos(a);
  let j = liuTrack(a);
  // 墙顶上走那几步：腿交替
  const walking = liuPts.some(([t0, t1]) => a > t0 && a < t1);
  if (walking) {
    const s = Math.sin(a * 22) * 34;
    j = { ...j, legR: s, legL: -s, kneeR: Math.max(0, -s) * 0.8 + 8, kneeL: Math.max(0, s) * 0.8 + 8 };
  }
  const lift = walking ? 0.09 : 0;
  const look = a < STRIKE + 0.1 ? hpLoc(a) : a < 7.62 ? liPos(a) : SHRIEKER_N;
  const air = a > LIU_LEAP;
  // 半空里的朝向同 6-迫击炮（炸点那一下到落点）
  return { pose: seamIn(seamLiu, liftFeet({ ...placePose(j, up(p, lift), air ? yawFromTo(liuRocket.at(liuRocket.t0), liuRocket.at(liuRocket.t1)) : yawFromTo(p, look)), ground: groundBlend(a, (t) => t > LIU_LEAP) }, 1.95), a, SEAM_IN_LIU), hurt: a > ROCKET && a < ROCKET + 0.2, afterimage: a > ROCKET ? 'highSpeed' : false };
};

// ---------- 恼鬼：墙头召出来，五个方向扑 ----------
const liRight = (a: number): V3 => {
  const y = (liYaw(a) * Math.PI) / 180;
  return [Math.cos(y), Math.sin(y), 0]; // 骨架面朝 +Y、yaw 正往左转：右手方向
};
const liFwd = (a: number): V3 => {
  const y = (liYaw(a) * Math.PI) / 180;
  return [-Math.sin(y), Math.cos(y), 0];
};
const bladePt = (a: number, dir: V3, r = 1.5, h = 1.15) => add3(up(liPos(a), h), scale3(dir, r));
type VexPlan = { kill: number; path: ReturnType<typeof timedSpline>; knock: V3 };
const vexSpawn: V3[] = [g(-855.5, -42.5, 213.2), g(-853.0, -42.0, 212.6), g(-852.6, -43.0, 210.6), g(-855.6, -41.0, 210.4), g(-854.0, -41.5, 213.6)];
const killSpin = [3.5, 3.52, 3.545];
// 旋斩那三只往三个方向斩飞（西、北、东北上），离镜头 4.6～6.3 格、彼此隔一两格：死后 1 秒那三团白烟原来叠成一大团，
//   就在镜头跟前两格多，占右下四分之一屏（看片乙 7）
const vexPlans: VexPlan[] = [
  // 0：先扑到他脸前、被他一让扑空，兜回来撞上旋斩
  { kill: killSpin[0], knock: [-12, 1, 3], path: timedSpline([{ t: SUMMON, p: vexSpawn[0] }, { t: 2.45, p: g(-857.6, -44.2, 215.6) }, { t: LUNGE, p: up(B2, 1.6) }, { t: 2.86, p: g(-863.8, -48.4, 218.6) }, { t: 3.08, p: g(-866.4, -46.6, 219.6) }, { t: 3.32, p: g(-864.2, -45.4, 218.6) }, { t: killSpin[0], p: bladePt(killSpin[0], liRight(killSpin[0])) }]) },
  { kill: killSpin[1], knock: [1, 12, 0], path: timedSpline([{ t: SUMMON, p: vexSpawn[1] }, { t: 2.7, p: g(-857.8, -40.4, 213.0) }, { t: 3.22, p: g(-860.2, -42.6, 214.4) }, { t: killSpin[1], p: bladePt(killSpin[1], liRight(killSpin[1])) }]) },
  { kill: killSpin[2], knock: [8, 12, 7], path: timedSpline([{ t: SUMMON, p: vexSpawn[2] }, { t: 2.7, p: g(-855.0, -45.0, 218.6) }, { t: 3.22, p: g(-857.6, -44.6, 218.2) }, { t: killSpin[2], p: bladePt(killSpin[2], liRight(killSpin[2])) }]) },
  // 3：从上面扑，被他踩着背蹬下去，兜回来从背后扑，被反手一刀
  { kill: BACKHAND, knock: [3, -5, -2], path: timedSpline([{ t: SUMMON, p: vexSpawn[3] }, { t: 2.75, p: g(-857.6, -39.6, 216.4) }, { t: 3.42, p: g(-860.2, -43.6, 217.4) }, { t: STAMP, p: up(P_STAMP, -0.55) }, { t: 4.0, p: g(-861.8, -47.4, 217.6) }, { t: 4.16, p: g(-862.6, -46.0, 216.6) }, { t: BACKHAND, p: bladePt(BACKHAND, scale3(liFwd(BACKHAND), -1), 1.4, 1.0) }]) },
  // 4：最高那只，从上往下扑，被上撩劈开
  { kill: RISE, knock: [0, 2, 6], path: timedSpline([{ t: SUMMON, p: vexSpawn[4] }, { t: 2.8, p: g(-862.0, -38.6, 213.6) }, { t: 3.62, p: g(-862.4, -40.2, 216.0) }, { t: RISE, p: add3(up(liPos(RISE), 2.3), scale3(liFwd(RISE), 0.8)) }]) },
];
const vexAt = (i: number, a: number): { p: V3; dead: number | null } => {
  const plan = vexPlans[i];
  if (a < plan.kill) return { p: plan.path.at(a), dead: null };
  const s = a - plan.kill;
  return { p: add3(plan.path.at(plan.kill), scale3(plan.knock, (1 - Math.exp(-s / 0.16)) * 0.16)), dead: s };
};
const vexesAt = (a: number): VexState[] => {
  if (a < SUMMON) return [];
  return vexPlans.flatMap((plan, i) => {
    const { p, dead } = vexAt(i, a);
    if (dead !== null && dead >= 1) return [];
    const v = plan.path.vel(Math.min(a, plan.kill - 0.01));
    const face = dead === null ? yawFromTo(p, add3(p, v)) : yawFromTo(p, liPos(a));
    const pitch = dead === null ? (Math.atan2(v[2], Math.hypot(v[0], v[1])) * 180) / Math.PI : 0;
    return [{ p: up(p, -0.4), yaw: face + 180, charging: dead === null, headPitch: pitch, ...(dead !== null ? { secSinceDeath: dead } : {}) }];
  });
};

// ---------- 追踪炮：三发散开再拐回来追他，两发拐不过来扎进北墙，第三发兜回来被他半空劈开（cutShell，两半往东各炸一团）。
// 弹道是按时刻编排的样条（卡着墙跑四步、后空翻、劈的那一刻和第三声的落点），按 HomingPath 格式采样交给追踪迫击炮那一路画；不是 flyHoming 积出来的 ----------
const tip = staffTip(THROW);
const m2Hit = { t: 6.03, at: g(-885.9, -49.35, 214.15) }; // 矮墙脸（他第二步踩过的地方）
const m1Hit = { t: 6.2, at: g(-886.3, -46.3, 215.1) }; // 顶板前脸（他刚离墙）
const C = add3(up(liPos(CUT), 1.05), scale3(liFwd(CUT), 0.95)); // 劈中那一点
const m1 = timedSpline([
  { t: THROW, p: tip }, { t: 4.14, p: g(-858.8, -35.6, 207.6) }, { t: 4.36, p: g(-868.4, -34.0, 207.8) }, { t: 4.6, p: g(-872.0, -42.0, 213.6) },
  { t: 4.9, p: g(-863.0, -49.0, 218.3) }, { t: 5.05, p: g(-856.6, -48.6, 221.8) }, { t: 5.22, p: g(-856.0, -47.8, 228.2) }, { t: 5.4, p: g(-862.2, -47.6, 225.0) },
  { t: 5.62, p: g(-872.4, -48.2, 219.4) }, { t: 5.84, p: g(-881.8, -48.4, 216.6) }, { t: m1Hit.t, p: m1Hit.at },
]);
const m2 = timedSpline([
  { t: THROW + 0.03, p: tip }, { t: 4.18, p: g(-852.4, -37.6, 216.4) }, { t: 4.42, p: g(-855.4, -35.4, 225.4) }, { t: 4.66, p: g(-861.4, -41.6, 226.6) },
  { t: 4.92, p: g(-862.4, -48.6, 219.4) }, { t: 5.08, p: g(-864.6, -48.8, 216.2) }, { t: 5.3, p: g(-871.6, -49.2, 216.8) }, { t: 5.55, p: g(-879.4, -49.4, 216.6) },
  { t: 5.82, p: g(-884.6, -49.4, 215.4) }, { t: m2Hit.t, p: m2Hit.at },
]);
// 第三发在外圈，追到墙根从他脚下钻过去、往西冲过头，掉头从西边兜回来
const m3Pts = [
  { t: THROW + 0.06, p: tip }, { t: 4.2, p: g(-850.6, -44.0, 220.6) }, { t: 4.48, p: g(-851.6, -46.0, 230.6) }, { t: 4.72, p: g(-858.2, -48.0, 224.0) },
  { t: 4.94, p: g(-862.0, -49.2, 218.0) }, { t: 5.12, p: g(-866.8, -49.6, 221.6) }, { t: 5.38, p: g(-875.6, -49.4, 221.0) }, { t: 5.66, p: g(-883.2, -49.0, 219.6) },
  { t: 5.92, p: g(-889.6, -49.2, 218.0) }, { t: 6.14, p: g(-895.6, -48.4, 219.0) }, { t: 6.36, p: g(-898.4, -47.4, 223.0) }, { t: 6.58, p: g(-894.8, -46.8, 223.8) },
  { t: 6.78, p: g(-889.6, -46.4, 221.2) }, { t: CUT, p: C },
];
// 劈中以后接着往前飞一截：cutShell 要它在 CUT 那一刻还在飞
const m3 = timedSpline([...m3Pts, { t: CUT + 0.3, p: add3(C, scale3(timedSpline(m3Pts).vel(CUT - 0.004), 0.3)) }]);
const GROUND = g(0, -51, 0)[2];
const m1Path = scriptedHomingPath(m1, THROW, m1Hit.t, 'wall', 31);
const m2Path = scriptedHomingPath(m2, THROW + 0.03, m2Hit.t, 'wall', 32);
const m3Path = scriptedHomingPath(m3, THROW + 0.06, CUT + 0.3, 'timeout', 33);
// 刀从上往下劈：两半往南北两边分，保留八成往东的势头，半空各炸一团（炸点得在北边尖啸体那几只感测体 8 格里）
const cutBlade = norm3(add3([0, 0, -1], scale3(liFwd(CUT), 0.3)));
const m3Cut = cutShell({ path: m3Path, sec: CUT, bladeDir: cutBlade, splitSpeed: 6, keep: 0.8, fates: [{ kind: 'explode', afterSec: 0.2, size: 2.2 }, { kind: 'explode', afterSec: 0.34, size: 2.2 }], groundZ: GROUND, seed: 9 });
const halfBlasts = m3Cut.blasts;
const homingMortars: HomingVolleyDef[] = [{ paths: [m1Path, m2Path, m3Path], cuts: [undefined, undefined, m3Cut] }];

// ---------- 停顿、打中、碎方块 ----------
const stops: HitStop[] = [
  { t: KICK, hold: fr(4) },
  { t: STRIKE, hold: fr(5) },
  { t: CRASH, hold: fr(3) },
  { t: SPIN, hold: fr(4) },
  { t: STAMP, hold: fr(2) },
  { t: RISE, hold: fr(4) },
  { t: BACKHAND, hold: fr(3) },
  RUSH,
  { t: m2Hit.t, hold: fr(3) },
  { t: m1Hit.t, hold: fr(3) },
  { t: CUT, hold: fr(6) },
];
export const endA = SEC - stops.reduce((s, x) => s + (1 - (x.rate ?? 0)) * x.hold, 0);
/** 第五轮段内帧 → 动作秒（那时还没有咬上去快放；撞了没碎清单按五轮帧号报的） */
const round5A = (frame: number) => actionTime(frame / 60, stops.filter((x) => x !== RUSH));
const contactBack = hpChest(STRIKE);
const hits: HitEvent[] = [
  // 踢地、鞘击不出暗红碎块（复看乙 M6：喷出来像血肉）
  { t: KICK, at: I, kind: 'kick', strength: 2.0, dir: [0, 0, -1], look: { debris: false } }, // 接：打击反馈：一脚踢进地里（坑、裂纹、碎块）
  // 接：打击反馈：连鞘抽在背上（闪光、火花、扭曲）；闪光 0.6（三看乙 Y6：白球盖住他的背三四帧）
  { t: STRIKE, at: contactBack, kind: 'kick', strength: 2.2, dir: [-1, 0, 0.2], look: { debris: false, flash: 0.6 } },
  { t: FLY_END, at: up(H1, -0.5), kind: 'land', strength: 1.2, dir: [0, 0, -1] },
  // 西矮墙贯墙重击：实心大洞由 breaks 的 wallBreach 负责，env 仅配 gust 不偏移 envImpacts 声音下标
  { t: CRASH, at: g(-909.0, -49.5, 219.5), kind: 'wall', strength: 2.2, dir: [-1, 0, 0] },
  { t: BEAM, at: g(-908.6, -46.0, 219.5), kind: 'land', strength: 1.2, dir: [0, 0, -1] },
  // 恼鬼那几刀不出打中计划的暗红碎块（原版恼鬼死只有白烟；看片乙 7、19：一大把红方块像碎肉、落在地上）
  ...killSpin.map((t, i): HitEvent => ({ t, at: vexAt(i, t).p, kind: 'slash', strength: i === 1 ? 1.5 : 1.1, dir: liRight(t), look: { debris: false } })),
  { t: STAMP, at: up(P_STAMP, -0.3), kind: 'kick', strength: 1.3, dir: [0, 0, -1], look: { debris: false } }, // 踩恼鬼的背
  { t: RISE, at: vexAt(4, RISE).p, kind: 'slash', strength: 1.7, dir: [0, 0, 1], look: { debris: false } },
  { t: BACKHAND, at: vexAt(3, BACKHAND).p, kind: 'slash', strength: 1.3, dir: scale3(liFwd(BACKHAND), -1), look: { debris: false } },
  // 两发追踪炮扎进北墙：控制火球尺寸与金线密度防近景「上墙」镜过曝遮挡李樱；真实贯墙大洞与成片连体飞石由 breaks 的爆墙级双大坑担纲主角
  //   看片乙 12-05：原来火球 3.2/3.4、灯 0.62，火球、冲击环、金线糊满「上墙」0.9 秒，李樱看不见、墙洞也看不出：火球收到画面三分之一以内、金线减半
  { t: m2Hit.t, at: m2Hit.at, kind: 'explosion', strength: 1.8, look: { tier: 'mountain', size: 1.7, crater: 0, trails: 0.15, embers: 0.25, light: { scale: 0.35 } } },
  { t: m1Hit.t, at: m1Hit.at, kind: 'explosion', strength: 1.8, look: { tier: 'mountain', size: 1.8, crater: 0, trails: 0.15, embers: 0.25, light: { scale: 0.35 } } },
  { t: CUT, at: m3Cut.at, kind: 'cleave', strength: 2.0, dir: liFwd(CUT), sweep: cutBlade, cutNormal: m3Cut.normal },
  // 劈开第三发半空双爆升级爆墙级火浪与双层冲击扭曲（不炸坑护感测体，光压 0.65 确保在第三声切镜前褪净）
  ...halfBlasts.map((b): HitEvent => ({ t: b.sec, at: b.at, kind: 'explosion', strength: 1.8, look: { tier: 'mountain', size: 3.0, crater: 0, trails: 0.45, embers: 0.45, light: { scale: 0.65 } } })),
  // 接：投射物：刘心忠往自己脚下砸一发（火箭跳）；在半空，坑里没有方块。这时镜头在「第三声」，他在画外，灯压到三成（三看乙 Z5：炮光照进来把右墙、羊毛洗成暖白，抢了尖啸）
  { t: ROCKET, at: LIU_BLAST, kind: 'explosion', strength: 1.2, look: { light: { scale: 0.3 } } },
];
// 环境交互：刘心忠在墙顶上挪步、跑，每一步一声深板岩砖脚步、一噗尘；另加黄叛飞踢落空贴地气浪与撞进西矮墙的爆墙级贯穿塌墙尘浪
const env: EnvDef[] = [
  ...liuPts.flatMap(([t0, t1, p], i): EnvDef[] => {
    const from = i ? liuPts[i - 1][2] : LIU0;
    const len = Math.hypot(p[0] - from[0], p[1] - from[1]);
    if (len < 0.3) return [];
    const n = Math.max(2, Math.round((t1 - t0) / 0.13));
    const dir: V3 = [(p[0] - from[0]) / len, (p[1] - from[1]) / len, 0];
    const steps = Array.from({ length: n }, (_, k) => {
      const t = t0 + ((k + 0.5) * (t1 - t0)) / n;
      return { t, at: liuPos(t), dir };
    });
    return [{ kind: 'steps', t: t0, steps, by: '人', seed: 531 + i }];
  }),
  // 飞踢落空砸进高台：贴地冲击气浪与碎渣飞溅（gust 不进 envImpacts，零声音下标偏移）
  { kind: 'gust', t: KICK, at: I, dir: [-1, 0, 0], strength: 2.2, seed: 541 },
  // 鞘击抽飞撞进西矮墙：喷涌冲击尘浪与碎渣（实体塌墙大洞由下方 breaks 的 wallBreach 胶囊负责，保持 envImpacts 长度不变以防下游声音变体偏移）
  { kind: 'gust', t: CRASH, at: g(-908.8, -49.3, 219.5), dir: [-1, 0, 0.2], strength: 2.8, seed: 543 },
];
// 黄叛 30 m/s 飞踢砸进高台：MC 风格受压倾斜方块 + 原版挖掘裂纹外扩，护住李樱闪避落脚格、感测体与下段刘心忠落点
const pressedBlocks: PressedBlockDef[] = [
  {
    t: KICK,
    at: g(-873.2, -51.0, 219.6),
    radius: 3.1,
    crackRadius: 4.8,
    strength: 2.0,
    keepCenterStandable: false,
    popSec: 0.12,
    tiltRangeDeg: [14, 34],
    reliefScale: 1.05,
    crackStageRange: [4, 8],
    wedgeCount: 8,
    excludeCells: [
      [-875, -52, 219],
      [-876, -52, 219],
      [-872, -52, 219],
      [-874, -52, 222],
      [-873, -52, 222],
    ],
    seed: 542,
  },
];
// 仰面铲地那一路的火星、地上一道发黑的擦痕：交给 受击位移.ts 的 slideFx 出（画面.tsx 的 Knockbacks 画），人怎么滑还是 hpSlide 摆。
//   分 8 截给：slideFx 每一截按匀减速撒出生点，他这一路是 43 → 15 米/秒，一整截撒火星会跑到人前头（看片乙 22：火星、碎渣少，沟很淡）
const SLIDE_PARTS = 8;
const slideEvents: KnockEvent[] = Array.from({ length: SLIDE_PARTS }, (_, i) => {
  const t0 = lerp(FLY_END, CRASH, i / SLIDE_PARTS), t1 = lerp(FLY_END, CRASH, (i + 1) / SLIDE_PARTS);
  const p0 = hpSlide.at(t0), p1 = hpSlide.at(t1);
  const speed = hpSlide.speedAt(t0);
  return { kind: 'slide', sec: t0, at: p0, speed, vel: scale3(norm3(sub3(p1, p0)), speed), to: p1, endSec: t1 };
});
const hpSlidePath: KnockbackPath = {
  opts: { sec: FLY_END, start: H1, dir: [-1, 0, 0], ground: GROUND },
  segs: [],
  events: slideEvents,
  axis: [0, 0, 1],
  endSec: CRASH,
  at: (sec) => ({ pos: hpSlide.at(sec), vel: [0, 0, 0], angle: 0, axis: [0, 0, 1], phase: 'slide' }),
};
// 火星比默认密两倍多、粗一倍半、亮一些：贴地仰面铲三十米，原片那种一路喷金火
const knockbacks: KnockbackDef[] = [{ path: hpSlidePath, seed: 22, sparksPerMeter: 70, sparkWidth: 0.018, sparkIntensity: 1.6 }];
const breaks: BreakDef[] = [
  // 撞了没碎（12-05 自查，帧是第五轮段内帧）：旋斩时刘心忠蹭过墙顶那一格（250 帧，19 米/秒）、上墙时他头擦过矮墙顶板那一格（384 帧），各崩掉那一格
  { t: round5A(250), kind: 'sphere', center: g(-856.5, -44.5, 213.5), radius: 0.55, push: norm3(sub3(liuPos(round5A(251)), liuPos(round5A(249)))), maxDebris: 6, chips: 60, seed: 541 },
  { t: round5A(384), kind: 'sphere', center: g(-886.5, -45.5, 214.5), radius: 0.55, push: norm3(sub3(liPos(round5A(385)), liPos(round5A(383)))), maxDebris: 6, chips: 60, seed: 542 },
  // 飞踢落空砸进高台：受控爆坑级多尺度飞石 + 坑沿压斜 + 金色亮线；竖直压扁至 0.45 保证坑底落在 y=-52 托住黄叛不悬空，且不挖塌 D1/D2 与下段刘心忠落点
  {
    t: KICK,
    kind: 'sphere',
    center: up(I, -1.2),
    radius: 2.0,
    verticalScale: 0.45,
    scaleMode: 'mountain',
    jitter: 0.35,
    ragged: 0.55,
    maxDebris: 85,
    chips: 360,
    particles: 900,
    rimTilt: { width: 1.7, maxDeg: 28, maxLift: 0.42, density: 0.65, maxCount: 36 },
    trails: { count: 14, dur: 0.36, color: [1, 0.82, 0.38], width: 0.018, fall: 1.05, includeDebris: true },
    seed: 638,
  },
  // 仰面铲出去的沟：贴着地皮一格深；边缘只抖 0.15 格（复看乙 L7：照胶囊默认抖 0.5 格，沟中间也漏格，一截一截的）。
  //   x −892、−891 两格不挖，沟分成两截（同一条线、同一个种子，各格几时挖照原来一整条的推进）：6-迫击炮 黄叛冲回来就站在这两格上抡弓、回旋踢，
  //   挖了脚底悬空一格（anim verify collide）；挪他到沟北边，「踢」那一镜他正好躲在李樱身后
  { t: FLY_END, kind: 'capsule', from: g(-889.0, -51.35, 219.3), to: g(-889.8, -51.35, 219.328), t1: FLY_END + (0.8 / 18.0) * (CRASH - FLY_END), radius: 0.55, height: 0.8, push: [-1, 0, 0.5], seed: 502, jitter: 0.15 },
  { t: FLY_END + (3.4 / 18.0) * (CRASH - FLY_END), kind: 'capsule', from: g(-892.4, -51.35, 219.355), to: g(-907.0, -51.35, 219.5), t1: CRASH, radius: 0.55, height: 0.8, push: [-1, 0, 0.5], seed: 502, jitter: 0.15 },
  // 鞘击抽飞撞进西边矮墙：爆墙级 wallBreach 整片塌墙贯穿大洞（宽 6.2 × 高 5.0 格）+ 洞口 rimTilt 压斜翘块 + 重击金色亮线；中心抬至 y=-49.1 轰穿矮墙与柱列，保住 y=-52 地板托住下段黄叛冲出
  {
    t: CRASH,
    kind: 'capsule',
    from: g(-908.0, -49.1, 219.5),
    to: g(-914.5, -49.1, 219.5),
    t1: CRASH + 0.14,
    radius: 3.1,
    height: 5.0,
    preset: 'wallBreach',
    push: [-1, 0, 0.25],
    seed: 503,
  },
  // 头顶横梁二次塌落升级为爆墙级塌顶（仅轰顶板横梁不伤地板）
  {
    t: BEAM,
    kind: 'sphere',
    center: g(-909.8, -45.6, 219.5),
    radius: 3.4,
    verticalScale: 0.55,
    preset: 'mortarBig',
    maxDebris: 180,
    chips: 600,
    rimTilt: { width: 1.8, maxDeg: 26, maxLift: 0.4, maxCount: 45 },
    seed: 504,
  },
  // 两发追踪炮扎进北墙西段：定向贯墙级 mortarBig 双大坑轰炸（坑心落在北墙内部 z=211.4..211.8，轰塌十余格宽墙体与顶板并永久跨段留痕，同时保住 6-迫击炮 黄叛滑停地面）
  {
    t: m2Hit.t,
    kind: 'sphere',
    center: g(-885.8, -49.0, 211.8),
    radius: 4.6,
    verticalScale: 0.72,
    preset: 'mortarBig',
    maxDebris: 380,
    chips: 1100,
    seed: 505,
  },
  {
    t: m1Hit.t,
    kind: 'sphere',
    center: g(-886.6, -46.0, 211.4),
    radius: 5.0,
    verticalScale: 0.68,
    preset: 'mortarBig',
    maxDebris: 420,
    chips: 1200,
    seed: 506,
  },
];
// 超高速破风锥、3D 速度流线与动能缎带：黄叛 30 m/s 飞踢、106 m/s 鞘击爆轰抽飞铲地、李樱空中旋斩五恼鬼与 80～90 m/s 羊毛闪冲墙跑
const speedDashes: SpeedDashSpec[] = [
  {
    t0: -0.25,
    t1: KICK,
    posAt: (a) => up(hpLoc(a), 0.9),
    style: 'knockback',
    minSpeed: 16,
    fullSpeed: 32,
    cone: { radius: 1.25, length: 4.0, rings: 2, opacity: 0.85 },
    streaks: { count: 28, radiusRange: [0.9, 3.0], alpha: 0.85 },
    ribbon: { lengthSec: 0.14, width: 0.38 },
    seed: 551,
  },
  {
    t0: STRIKE + 0.01,
    t1: CRASH,
    posAt: (a) => up(hpHip(a), 0.15),
    style: 'knockback',
    minSpeed: 18,
    fullSpeed: 96,
    cone: { radius: 1.45, length: 5.2, rings: 3, opacity: 0.92 },
    streaks: { count: 40, radiusRange: [1.0, 3.8], length: 1.3, alpha: 0.95 },
    ribbon: { lengthSec: 0.16, width: 0.46 },
    seed: 552,
  },
  {
    t0: LEAP,
    t1: LAND1,
    posAt: liChest,
    style: 'wind',
    minSpeed: 12,
    fullSpeed: 30,
    // 旋斩镜离人约 3.6～4 格，破风锥克制透明度防遮脸与恼鬼
    cone: { radius: 1.05, length: 3.2, rings: 2, opacity: 0.62 },
    streaks: { count: 24, radiusRange: [0.9, 2.8], alpha: 0.8 },
    ribbon: { lengthSec: 0.12, width: 0.32, opacity: 0.85 },
    seed: 553,
  },
  {
    t0: SPRINT0,
    t1: LAND2,
    posAt: liChest,
    style: 'wind',
    minSpeed: 16,
    fullSpeed: 76,
    cone: { radius: 1.35, length: 4.6, rings: 2, opacity: 0.88 },
    streaks: { count: 36, radiusRange: [1.0, 3.5], alpha: 0.92 },
    ribbon: { lengthSec: 0.14, width: 0.4 },
    seed: 554,
  },
];
// 鞘击瞬间把黄叛轰飞三十米的定向推冲气浪环（克制强度不洗白黄叛背）
const boostRings: BoostRingDef[] = [
  { t: STRIKE, at: contactBack, dir: [-1, 0, 0.12], radius: 4.4, rings: 2, style: 'knockback', intensity: 0.68, seed: 561 },
];

// ---------- 羊毛（李樱落脚垫的；踢碎、炸飞的那几块） ----------
const woolPlaced = [
  { t: dodge.t1 - 0.07, cell: D1cell },
  { t: around.t1 - 0.07, cell: D2cell },
  { t: hop1.t1 - 0.07, cell: B1cell },
  { t: hop2.t1 - 0.07, cell: B2cell },
  { t: hop3.t1 - 0.07, cell: B3cell },
  { t: LAND1 - 0.07, cell: L1cell },
  ...sprint.wool,
  { t: LAND2 - 0.07, cell: L2cell },
  { t: SEC_A - 0.07, cell: L3cell },
];
const woolGoneList = [
  { t: KICK - fr(0.5), cell: W0 }, // 错开半帧：KICK 正落整帧，那一帧 PlacedWool 不画了、碎块还没出来，空一帧（同 7-监守者钻出）
  { t: m2Hit.t, cell: sprintCells[4] }, // 炮炸在墙根，把他最后踩的那块掀了
];
/** 到本段为止放着的羊毛（故事秒）：W0 是起组 6-破墙追击 里放的 */
export const woolSpans05 = woolSpans(key, stops, woolPlaced, woolGoneList, [{ cell: W0, from: -Infinity, until: Infinity }]);

// ---------- 振动：照原版（承-走位.ts）。李樱落脚都在羊毛上不出声；他墙跑踩的是北墙面，出声。恼鬼死了只亮感测体（不是玩家），他砍恼鬼、踩恼鬼背算他弄的。
// 第二声的警告冷却到故事 33.6；从那到第三声，连着北边尖啸体的四只感测体 [-876,-51,215]、[-875,-51,214]、[-875,-51,219]、[-868,-51,218] 一只都不能被玩家的动静震亮
// （核对脚本拿方块数据按原版推过）：踩恼鬼背那一下挪到它们 8 格外；劈开的北边那半往东多飞 0.1 秒，炸在 [-875,-51,214] 8 格内（[-876,-51,215] 到尖啸体那条线被 [-872,-51,217] 的羊毛挡着）----------
const vibSources: (Omit<VibSource, 'story'> & { t: number })[] = [
  { t: KICK, at: I, byPlayer: true, what: '黄叛踢进地里' },
  { t: STRIKE, at: contactBack, byPlayer: true, what: '黄叛挨抽' },
  { t: FLY_END, at: up(H1, -0.6), byPlayer: true, what: '黄叛砸地', onBlock: true },
  ...Array.from({ length: 7 }, (_, i) => FLY_END + 0.1 * (i + 1)).map((t) => ({ t, at: up(hpSlide.at(t), -0.6), byPlayer: true, what: '黄叛铲地', onBlock: true })),
  // 撞墙、横梁塌：他自己、墙面到西边那两只感测体的线都被墙里的灰羊毛挡着，够得着的是碎掉的那几格（核对脚本拿方块数据推的）；埋在碎墙里挣也一样挡着，不记
  { t: CRASH, at: cellMid([-908, -52, 219]), byPlayer: true, what: '黄叛撞碎墙脚' },
  { t: BEAM, at: cellMid([-909, -46, 218]), byPlayer: true, what: '横梁塌' },
  { t: KICK, at: cellMid([-874, -52, 220]), byPlayer: true, what: '踢碎的地砖' },
  ...env.flatMap((e) => (e.kind === 'steps' ? e.steps.map((st) => ({ t: st.t, at: st.at, byPlayer: true, what: '刘心忠走', onBlock: true })) : [])),
  { t: SUMMON, at: liuPos(SUMMON), byPlayer: true, what: '刘心忠召恼鬼' },
  ...vexSpawn.map((at) => ({ t: SUMMON, at, byPlayer: true, what: '恼鬼冒出来' })),
  { t: ROCKET, at: LIU_BLAST, byPlayer: true, what: '刘心忠炸自己' },
  { t: THROW, at: liuPos(THROW), byPlayer: true, what: '刘心忠甩炮' },
  ...vexPlans.map((p, i) => ({ t: p.kill, at: vexAt(i, p.kill).p, byPlayer: true, what: `李樱砍恼鬼${i}` })),
  ...vexPlans.map((p, i) => ({ t: p.kill, at: vexAt(i, p.kill).p, byPlayer: false, what: `恼鬼${i}死` })),
  { t: STAMP, at: vexAt(3, STAMP).p, byPlayer: true, what: '李樱踩恼鬼背' },
  ...[5.81, 5.88, 5.97, 6.05, 6.12].map((t) => ({ t, at: liPos(t), byPlayer: true, what: '李樱墙跑' })),
  { t: m2Hit.t, at: m2Hit.at, byPlayer: true, what: '炮撞矮墙' },
  ...craterCells(m2Hit.at).map((at) => ({ t: m2Hit.t, at, byPlayer: true, what: '炮撞矮墙的坑' })),
  { t: m1Hit.t, at: m1Hit.at, byPlayer: true, what: '炮撞顶板' },
  ...craterCells(m1Hit.at).map((at) => ({ t: m1Hit.t, at, byPlayer: true, what: '炮撞顶板的坑' })),
  ...halfBlasts.map((b, i) => ({ t: b.sec, at: b.at, byPlayer: true, what: `半个炮${i}炸` })),
];
/** 这一段的动静（动作秒），核对脚本拿去照原版另推 */
export const vibrationSources = vibSources;
const vib = segmentVibrations(key, stops, vibSources, vibStart, woolAtOf(woolSpans05));
/** 往下两段接着算振动 */
export const vibState = vib.state;
/** 第三声（故事秒）：6-第四声 那一声得在它 10 秒以后 */
export const thirdShriekStory = vib.shriekStories.find((s) => s.warning === 3)?.story;
if (vib.shriekStories.length !== 1 || vib.shriekStories[0].warning !== 3) throw new Error(`6-拆恼鬼：应只叫第三声，算出来 ${JSON.stringify(vib.shriekStories)}`);
if (vib.shriekStories[0].shrieker.join() !== '-869,-51,218') throw new Error(`6-拆恼鬼：第三声应是北边那只尖啸体，算出来 ${vib.shriekStories[0].shrieker}`);

// ---------- 段尾交给 6-迫击炮 ----------
export const handoff = {
  /** 李樱：L3 那块羊毛上刚落地，脸朝西（黄叛埋着的地方） */
  li: { cell: L3cell, feet: L3 },
  /** 黄叛：埋在西边矮墙的豁口里（髋） */
  hpHip: H3,
  /** 刘心忠：段尾在半空（liuRocket，本段动作秒） */
  liuRocket,
  endA,
};
if (Math.abs(endA - SEC_A) > 1e-9) throw new Error('6-拆恼鬼：SEC_A 和停顿总长对不上');

// ---------- 镜头 ----------
// 铲出去那一路的跟拍：贴着他南边 3 米同速走，快到墙时机位刹住（软刹，不一下停）
const SLIDE_CAM_STOP = g(-904.6, -50, 222)[0];
const slideCamX = (x: number) => SLIDE_CAM_STOP + 0.9 * Math.log1p(Math.exp((x - SLIDE_CAM_STOP) / 0.9));
/** 跟拍：机位在他身后 0.9 格（x）、场景 y（南北）camY、高 camZ；看他的髋（光滑刹停 + 宽窗高斯低通，避免急刹折角） */
const slideCam = (t0: number, t1: number, camY: number, camZ: number, lens: number) =>
  smoothShot(
    t0,
    t1,
    (a) => {
      const p = hpHip(softMin(a, BEAM, 0.14));
      const lag = hpHip(Math.max(STRIKE, softMin(a, CRASH, 0.14) - 0.02));
      const beamLook = bump(a, CRASH, 2.32) * 1.2;
      return { pos: [slideCamX(lag[0] + 0.9), camY, camZ] as V3, tgt: [p[0] - 0.5, p[1], p[2] + 0.1 + beamLook] as V3, lens };
    },
    { posSigmaSec: 0.22, posZSigmaSec: 0, dirSigmaSec: 0.26 },
  );
const SLIDE_CUT = 1.32, SLIDE_BACK = 1.58;
const shots: ShotDef[] = [
  // 闪：他东南边低机位，黄叛从右上扑进来，他一侧身，一脚踢进他刚站的地方
  { name: '闪', t0: -1, t1: 0.74, debrisCap: BLAST_DEBRIS_CAP, cam: dollyShot(0, 0.74, { pos: g(-870.6, -48.6, 223.2), tgt: g(-874.3, -49.1, 219.4), lens: 18 }, { pos: g(-870.8, -48.5, 223.4), tgt: g(-874.5, -49.4, 219.2), lens: 18 }) },
  // 鞘击：南边，两个人都在画里：他从右边黄叛背后抽下去（停 5 帧），黄叛以 108 m/s 爆轰往左飞出画
  { name: '鞘击', t0: 0.74, t1: 1.15, debrisCap: BLAST_DEBRIS_CAP, cam: dollyShot(0.74, 1.15, { pos: g(-871.4, -48.4, 224.0), tgt: lerpV(contactBack, up(D2, 1.1), 0.5) as V3, lens: 20 }, { pos: g(-871.7, -48.45, 224.1), tgt: lerpV(contactBack, up(D2, 1.1), 0.4) as V3, lens: 20 }) },
  // 飞出去：南边 3.5 米贴着跟拍，他翻着飞出去、仰面铲着地皮往西滑，撞进矮墙、横梁塌下来盖住（机位在墙前刹住）。
  //   跟拍机位要从 [−893, −51..−50, 221] 那截两格高的矮墙南边擦过去（墙占画面六成、黄叛被挡三帧，三看乙 Z6）：他落地铲起来那一刻（SLIDE_CUT）
  //   切近一档，同一侧贴着他南边 1.1 米跟，矮墙从画左边沿擦过去；过了墙再切回原来那条跟拍拍撞墙（近机位撞墙那一下碎块糊满画面）。抬高、南移都试过：墙还是夹在机位和他中间
  { name: '飞出去', t0: 1.15, t1: SLIDE_CUT, debrisCap: BLAST_DEBRIS_CAP, cam: slideCam(1.15, SLIDE_CUT, 240 - 223.0, -49.4 + 50, 18) },
  { name: '铲', t0: SLIDE_CUT, t1: SLIDE_BACK, debrisCap: BLAST_DEBRIS_CAP, cam: slideCam(SLIDE_CUT, SLIDE_BACK, 240 - 220.5, -49.6 + 50, 16) },
  { name: '撞墙', t0: SLIDE_BACK, t1: 2.3, debrisCap: BLAST_DEBRIS_CAP, cam: slideCam(SLIDE_BACK, 2.3, 240 - 223.0, -49.4 + 50, 18) },
  // 召唤：场子里仰拍墙头，刘心忠杖一举，五只恼鬼带着光从墙头扑下来
  { name: '召唤', t0: 2.3, t1: 2.5, cam: dollyShot(2.3, 2.62, { pos: g(-859.4, -48.9, 219.4), tgt: g(-855.8, -43.9, 214.6), lens: 24 }, { pos: g(-859.6, -49.0, 219.6), tgt: g(-856.4, -44.5, 214.8), lens: 24 }) },
  // 扑：贴在第一只恼鬼身后两格（向南移 1.65m、微偏西 0.35m 彻底远离北墙顶板沿，消除右侧 35% 灰墙挡景）跟着它从墙头扑下来，他的脸越来越大；扑到他脸前那一刻机位光滑刹停，他往东南一弹让开，它扑空冲过去
  //   （复看乙 M9：原来东边侧面拍，五只恼鬼只是天上小白点。机位跟过 LUNGE 就撞上他往回弹的头）
  { name: '扑', t0: 2.5, t1: 2.8, cam: smoothShot(2.5, 2.8, (a) => {
    const v = vexPlans[0].path;
    const p = v.at(softMin(a, LUNGE, 0.1) - 0.09);
    return { pos: [p[0] - 0.35, p[1] - 1.35, p[2] + 0.55] as V3, tgt: lerpV(v.at(a + 0.1), liChest(softMin(a, LUNGE, 0.1)), 0.4) as V3, lens: 16 };
  }, { posSigmaSec: 0.18, posZSigmaSec: 0.18, dirSigmaSec: 0.2 }) },
  // 让：东边侧面，他往镜头这边一跳让开，蹲下、蹿起来迎上去
  { name: '让', t0: 2.8, t1: LEAP + 0.04, cam: dollyShot(2.8, LEAP, { pos: g(-855.2, -49.2, 218.8), tgt: g(-859.2, -48.0, 217.2), lens: 16 }, { pos: g(-855.4, -49.25, 219.0), tgt: g(-858.8, -47.2, 217.6), lens: 16 }) },
  // 旋斩：半空绕着他转，斩三只、踩、上撩、反手；极宽窗平滑圆心 + 外层平滑消除半空踩怪尾段折角
  { name: '旋斩', t0: LEAP + 0.04, t1: 4.42, cam: smoothShot(LEAP + 0.04, 4.42, orbitShot(LEAP, 4.42, (a) => liChest(a), [4.0, 3.6], [0.3, -0.4], [205, 290], 16, 0.2, { sigmaSec: 0.36, zSigmaSec: 0.45 }), { posSigmaSec: 0.18, posZSigmaSec: 0.22, dirSigmaSec: 0.18 }) },
  // 追踪炮：他落地那块西南边贴地往上看，三发从天上拐下来扎向他，他一落地就蹿出画
  { name: '追踪炮', t0: 4.42, t1: 5.0, cam: dollyShot(4.42, 5.0, { pos: g(-866.0, -49.5, 221.6), tgt: g(-862.4, -45.0, 216.6), lens: 16 }, { pos: g(-866.2, -49.6, 221.8), tgt: g(-863.6, -49.0, 218.0), lens: 16 }) },
  // 咬上去：南边侧面跟拍，他一块羊毛一块羊毛往西蹿，三发拐着弯咬在后面（平滑跟拍滤除每跳一步的瞬时加速度尖峰）
  { name: '咬上去', t0: 5.0, t1: 5.8, debrisCap: BLAST_DEBRIS_CAP, cam: smoothShot(5.0, 5.8, (a) => {
    const p = liPos(a);
    return { pos: [p[0] + 1.8, 240 - 220.4, -48.5 + 50] as V3, tgt: [p[0] - 1.0, 240 - 217.0, -49.0 + 50] as V3, lens: 16 };
  }, { posSigmaSec: 0.13, posZSigmaSec: 0, dirSigmaSec: 0.12 }) },
  // 上墙：东南边，他踩墙四步上去、后空翻，两发扎进墙在他脚下炸开
  // 机位顺着视线往后退 2.5 格、镜头放宽：两发炮扎墙时同框看得见他离墙、墙开洞（看片乙 12-05）
  { name: '上墙', t0: 5.8, t1: 6.5, debrisCap: BLAST_DEBRIS_CAP, cam: dollyShot(5.8, 6.5, { pos: g(-881.0, -48.7, 222.7), tgt: g(-886.0, -47.4, 215.2), lens: 18 }, { pos: g(-881.4, -48.5, 222.9), tgt: g(-885.8, -45.6, 216.4), lens: 18 }) },
  // 劈开：南边，他从最高点往镜头这边翻下来，第三发从西边兜回来，半空一刀劈开，两半从他两边往东飞，他落在镜头前的羊毛上、站稳甩刀
  //   （复看乙 M1：原来落地就切去「第三声」，那一镜前 0.8 秒空等尖啸）
  //   看点跟着他往下落（原来往 L2 上方推，落下来那 0.3 秒他掉出画下沿只露头顶，三看乙 Y5）；平滑视线消除落地瞬停角加速度尖峰
  { name: '劈开', t0: 6.5, t1: 7.75, debrisCap: BLAST_DEBRIS_CAP, cam: smoothShot(6.5, 7.75, (a) => {
    const k = smootherstep01(win(a, 6.5, 7.75));
    return { pos: lerpV(g(-882.4, -46.8, 224.6), g(-882.2, -47.9, 225.2), k) as V3, tgt: lerpV(C, up(liPos(a), 0.8), 0.4 + 0.4 * k) as V3, lens: 20 };
  }, { posSigmaSec: 0.08, dirSigmaSec: 0.16 }) },
  // 第三声（剧本收在这一镜，6-迫击炮 开头接着看 0.3 秒）：北边那只尖啸体东南边贴地，切进来时西边炸开那两半旁的感测体亮着，0.2 秒后尖啸体叫，
  //   一圈冲击环、声波环往上走；远处西边是他。
  //   慢慢推近尖啸体、不往上摇：尖啸体顶一直在画面下三分之一（看片乙 11：原来往上摇到天上那两团爆炸，尖啸体压到画底）
  { name: '第三声', t0: 7.75, t1: 99, debrisCap: BLAST_DEBRIS_CAP, cam: dollyShot(7.75, endA, { pos: g(-866.0, -50.0, 221.6), tgt: g(-869.4, -49.4, 218.2), lens: 18 }, { pos: g(-866.4, -49.95, 221.4), tgt: g(-869.3, -49.45, 218.0), lens: 18 }) },
];

export const times = { KICK, STRIKE, CRASH, SUMMON, LEAP, SPIN, STAMP, RISE, BACKHAND, THROW, LAND1, SPRINT0, LAUNCH, CUT, LAND2, endA };

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  vexes: vexesAt,
  homingMortars,
  swordArts,
  env,
  pressedBlocks,
  speedDashes,
  boostRings,
  shots,
  stops,
  // 第三声：尖啸体上一圈扭曲、震屏（比第四声小一档；看片乙 11：环只有原版一格大、注意力被天上两团爆炸抢走）
  // 第三声：尖啸体脚下一圈薄空气冲击波环（不从顶上起、缩短 ringSec 并压低 sphereFrac/rim，彻底消除 f=516 大透明玻璃泡，由 3.5x 发光声波环担纲主角）
  hits: [...hits, ...vib.shrieks.map((x): HitEvent => ({ t: x.t, at: [SHRIEKER_N[0], SHRIEKER_N[1], GROUND], kind: 'boom', strength: 1.4, look: { ring: { radius: 6.5, rim: 0.12, sphereSec: 0, sphereFrac: 0.04, ringSec: 0.11 } } }))],
  breaks,
  knockbacks,
  pulses: vib.pulses,
  // 声波环放大 3.5 倍、发光 1.2（比第四声的 4 倍、1.8 弱一档；三看乙 Z5：2.5 倍到 6-迫击炮 开头还只有画宽一成半）
  shrieks: vib.shrieks.map((x) => ({ ...x, ringScale: 3.5, ringRise: 1.2, ringGlow: 1.2 })),
  wool: woolPlaced,
  woolGone: woolGoneList,
  deaths: vexPlans.map((p, i) => ({ t: p.kill, at: up(vexAt(i, p.kill + 1).p, -0.4), width: 0.4, height: 0.8 })),
};
