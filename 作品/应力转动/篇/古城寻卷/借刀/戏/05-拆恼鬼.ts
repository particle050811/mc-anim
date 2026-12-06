// 6-拆恼鬼（承 1，9.45 秒）：黄叛从北墙顶飞扑下来（交接.ts handoffB1，起组拍起跳），李樱提前一侧身，他一脚踢进地里；拧身抡弓扫过来，李樱矮身绕到他背后，
//   连鞘一记横抽，把他抽飞三十多米：贴地仰面铲出一道沟，撞进西边那道矮墙，头顶的横梁塌下来把他埋了。墙头上刘心忠召出五只恼鬼扑他，他跃起一圈旋斩断三只、
//   踩第四只的背再蹿起、上撩劈开第五只、反手不回头斩掉回扑的第四只；刘心忠趁他在半空甩出三发追踪炮，散开再拐回来。他矮身落地，一发擦着头顶过去；
//   往西疾跑（每一步脚下一块羊毛），一发扎进他刚离开的那块羊毛、撕碎了拉起来咬在身后，另两发在他背后交叉着追；咬到背上那一下他一个旋子让开，
//   炮从背上擦过去、冲过头掉头；刘心忠杖一指，三发一齐拐回来。他踩北墙面四步上墙、后空翻，一发擦着脚后跟过去，两发扎进墙；
//   第三发兜回来，他半空劈开，两半往东炸在场子北边那只尖啸体旁的感测体边上：第三声（第二声的 10 秒冷却早过了）。
// 剧本.md 写的第三声尖啸体是东边 [−855, −51, 227]，这里改成北边 [−869, −51, 218]（墙跑放在北墙西段，第三发在北墙脚炸开，离北边那只最近；6-迫击炮 开场黄叛从西墙坑里冲出来就在跟前）。
// 场子地面脚底 −51（羊毛上 −50），北墙南面：矮墙 z 213（两格高）、上面空一层廊、y −46 的顶板伸到 z 214、顶上走道脚底 −45；西边 x −909 一道两格高的矮墙、−46 一道横梁。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { softMin } from '@engine/core/机位.ts';
import { easeOutCubic, lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { add3, arcMoveTimed, bump, dist3, lerpV, lineMove, mixJoints, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo, yawTrack, type Joints, type MoveSeg, type PoseKey } from '../动作/关键帧.ts';
import { blade, full, placePose, sheathed, slashDown, slashHorizontal, slashRising, type BladeAim } from '../动作/姿势库.ts';
import { dollyShot, glideShot, orbitShot, smoothShot } from '../动作/镜头.ts';
import { storyAt } from '../时钟.ts';
import { handoffB1 } from './交接.ts';
import * as b4 from './04-破墙追击.ts';
import { boundPhase, groundBlend, onWool, scriptedHomingPath, segmentVibrations, timedSpline, vibStart, woolAtOf, woolSpans, type Bound, type VibSource } from './承-走位.ts';
import { craterCells } from './起-振动.ts';
import { cellMid } from '../地点.ts';
import { boundJoints, hopJoints, hpPoses, liftFeet, liPoses, liuPoses, lyingLoc, seamIn, strikeArc, strikeWindow, withFlip, type Hop } from './承-姿势.ts';
import { cutShell, homingStateAt } from '@库/特效/追踪弹道.ts';
import { hexRgb, type GlowItem } from '@库/特效/命中火花状态.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { arcFromPoints, type SlashArc } from '@库/特效/拔刀剑剑技/斩击弧状态.ts';
import { bladePoints } from '@库/特效/拔刀剑剑技/刀位.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import type { KnockbackPath, KnockEvent } from '@库/特效/受击位移.ts';
import type { SpeedDashSpec } from '@库/特效/高速观感计划.ts';
import { actionTime } from './类型.ts';
import { liuStaffHead, liuStaffMuzzle } from './杖头.ts';
import type { Beat, BlockPos, BoostRingDef, BreakDef, EnvDef, HitEvent, HitStop, HomingVolleyDef, HuangPanState, KnockbackDef, LiuState, LiYingState, PressedBlockDef, ScreenFx, ShotDef, VexState } from './类型.ts';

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
// 甩炮那一截（动作秒 4.42～6.22）全程正常速度：三发炮真追、真咬到、他真躲，镜头 0.25～0.45 秒一切（用户 12-05 不要「简单粗暴时间缩放」，要编排分镜）。
//   这一截给 1.8 秒，第三声到段尾、交给 6-迫击炮 的站位照旧
const SEC = 9.45;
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
const LAUNCH = 6.61; // 后空翻离墙
const LAND2 = 7.55;

// ---------- 李樱的路线 ----------
const D1cell: BlockPos = [-876, -51, 219]; // 侧身闪到的那块：往西让开两格（跳过感测体 [-875, -51, 219]），抡过来的弓梢擦着他的头，得矮身；闪那一镜（东南）里两人左右分开
const D2cell: BlockPos = [-872, -51, 219]; // 绕到黄叛背后那块：离他髋 2.1 格，横抽的刀尖正好扫到背上
const B1cell: BlockPos = [-866, -51, 217];
const B2cell: BlockPos = [-861, -51, 216];
const B3cell: BlockPos = [-859, -51, 218]; // 第一只从东北扑来，往东南一跳让开；从这块起跳迎上去
const L1cell: BlockPos = [-863, -51, 218]; // 落地这块：他一走，炮扎进来把它撕了
// 疾跑踩的四块（6-迫击炮 黄叛冲回来撞碎 [-877, 216]、[-867, 216] 两块，格子不能挪）和墙根那块（北墙面从这里踩上去）
const sprintCells: BlockPos[] = [[-867, -51, 216], [-872, -51, 217], [-877, -51, 216], [-882, -51, 217], [-886, -51, 215]];
const L2cell: BlockPos = [-884, -51, 221]; // 旋子落在这块，后空翻又落回来：两团火球的烟在墙根 2 格里，劈第三发要在烟外头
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
// 甩炮：L1 起跑往西四跳（每跳 80～90 m/s 瞬时闪冲峰速），第四跳一落地扭头看见那发扑上来，一个旋子往西南让开、落在 L2，再一跳到墙根上墙
const XUANZI = { t0: 5.65, t1: 5.87 };
const TO_WALL = { t0: 5.93, t1: 6.22 };
// 甩炮中间三镜（切点见 shots）：「炮追」从他正后头、「正面」从他正前头、「擦身」贴着他的旋子拍，沿视线拖的破风锥、缎带糊在他身上，三镜里都关；
//   残影「炮追」里一串叠在他背上，「擦身」里那发正从他前一刻的残影里穿过去、像打穿了他，这两镜关（开关都落在切点上）
const TAIL_CAM = { t0: 5.06, t1: 5.4 }, FRONT_CAM = { t0: TAIL_CAM.t1, t1: XUANZI.t0 }, GRAZE_CAM = { t0: XUANZI.t0, t1: 5.94 };
const inShot = (a: number, s: { t0: number; t1: number }) => a >= s.t0 && a < s.t1;
const runPlan: { cell: BlockPos; t0: number; t1: number; apex: number; power?: number }[] = [
  { cell: sprintCells[0], t0: SPRINT0, t1: 5.04, apex: 0.45 },
  { cell: sprintCells[1], t0: 5.08, t1: 5.23, apex: 0.35 },
  { cell: sprintCells[2], t0: 5.27, t1: 5.42, apex: 0.4 },
  { cell: sprintCells[3], t0: 5.46, t1: 5.61, apex: 0.35 },
  // 旋子贴着地皮转（弧高 0.3）：身子放平在离地一格上下，扑过来那发从背上过；让开的那一下均速 20、峰速 30 米/秒
  { cell: L2cell, ...XUANZI, apex: 0.3, power: 1.5 },
  { cell: sprintCells[4], ...TO_WALL, apex: 0.8, power: 2.2 },
];
const runBounds: Bound[] = [];
for (const r of runPlan) {
  const from = runBounds.length ? runBounds[runBounds.length - 1].to : L1, to = onWool(r.cell);
  runBounds.push({ t0: r.t0, t1: r.t1, from, to, cell: r.cell, seg: burstArc(from, to, r.t0, r.t1, r.apex, r.power ?? 2.6) });
}
const XZ = 4; // runBounds 里旋子那一跳
const runEnd = TO_WALL.t1;
// 踩北墙面四步：羊毛 → 矮墙脸（z 214）→ 顶板前脸（z 215）→ 顶板上沿（脚底 −45），蹲住了往后翻
const wallRun = timedSpline([
  { t: runEnd, p: runBounds[runBounds.length - 1].to },
  { t: 6.26, p: g(-885.6, -50.0, 215.4) },
  { t: 6.33, p: g(-885.8, -49.3, 214.65) },
  { t: 6.42, p: g(-886.0, -47.8, 215.15) },
  { t: 6.5, p: g(-886.2, -46.5, 215.55) },
  { t: 6.57, p: g(-886.4, -45.0, 214.85) },
  { t: LAUNCH, p: g(-886.5, -45.0, 214.8) },
]);
const flip = arcMoveTimed(g(-886.5, -45.0, 214.8), L2, LAUNCH, LAND2, 2.4);
const HOP4 = 8.45;
const SEC_A = SEC - 37 / 60; // 段尾的动作秒（停顿一共 37 帧，见 stops）
const hop4 = burstArc(L2, L3, HOP4, SEC_A, 0.6, 2.7);
const liSegs: MoveSeg[] = [
  dodge, around, hop1, hop2, hop3, air1, air2, ...runBounds.map((b) => b.seg),
  { t0: runEnd, t1: LAUNCH, at: wallRun.at },
  flip,
  hop4,
];
const liMove = moveTrack(liSegs);
const liPos = (a: number): V3 => (a < dodge.t0 ? L0 : liMove.at(a));
const liChest = (a: number) => up(liPos(a), 1.2);
const airborne = (a: number) =>
  [dodge, around, hop1, hop2, hop3].some((s) => a > s.t0 && a < s.t1) || (a > LEAP && a < LAND1) || boundPhase(runBounds, a).i >= 0 || (a > runEnd && a < LAND2) || a > HOP4;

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
// 感测体亮了（8.07）才往西冲到墙头尽头那格墙沿上：踩进 8 格的那一步，振动到尖啸体已在第三声（8.42）之后，尖啸体正叫着不收
const LIU4 = g(-864.75, -45.0, 214.5);
// 从墙沿蹬出去，半空里往自己脚下砸一发崩进场子。炸点离那格墙沿 (−865, −46, 214) 2.6 格：爆炸自带的坑半径 1.4（威力 2）、崩碎起伏再 ±0.82，
// 挨着墙沿炸就把它炸掉了，7-碎盾 往后刘心忠站回这一格上（交接 B3）就悬空
const LIU_AIR = g(-866.9, -44.6, 215.8);
const LIU_BLAST = g(-866.8, -45.6, 215.7);
const LIU_LEAP = 8.29;
/** 段尾炸自己脚下、借爆炸从半空崩进场子（6-迫击炮 接着用：动作秒按本段算，那一段 a + 本段 endA） */
export const ROCKET = 8.51;
const liuLeap = arcMoveTimed(LIU4, LIU_AIR, LIU_LEAP, ROCKET, 0.3);
// 落进场子的时刻、地方不动：6-迫击炮 按它接
export const liuRocket = arcMoveTimed(LIU_AIR, g(-873.2, -51.0, 222.2), ROCKET, 9.76, 4.6);
// 墙顶上一直挪：一开场就往后撤一步（交接那个站位身子蹭进 z 213 那排垛子 0.15 格）、召唤时跨到墙沿（场子里仰拍看得见）、甩炮前跨到墙沿、看炮时往东让一步、跟着往西跑（站定了拿杖指炮）、炮撞墙时往后一缩、再上前一步要甩第二发
const liuPts: [number, number, V3][] = [
  [0, 0.3, g(-855.0, -45.0, 212.4)], [1.0, 1.25, LIU1], [1.7, 1.95, g(-855.5, -45.0, 214.5)], [2.6, 2.95, LIU_A], [3.75, 4.0, LIU2],
  [4.45, 4.75, g(-856.2, -45.0, 214.5)], [5.3, 5.85, LIU3], [6.8, 7.05, g(-861.0, -45.0, 214.5)], [7.55, 7.75, g(-861.8, -45.0, 214.5)], [8.1, LIU_LEAP, LIU4],
];
const liuMove = moveTrack([...liuPts.map(([t0, t1, p], i) => lineMove(i ? liuPts[i - 1][2] : LIU0, p, t0, t1, i === 6 || i === 9 ? 'dash' : i === 0 ? 'out' : 'inOut')), liuLeap, liuRocket]);
const liuPos = (a: number): V3 => liuMove.at(a);

// ---------- 李樱的姿势 ----------
const strike = slashHorizontal(0);
const strikeT0 = STRIKE - strike.contact;
const strikeMove = slashHorizontal(strikeT0, { holdFrames: 12 });
const rise = slashRising(0);
// 撩完只定 2 帧：原来定 5 帧到 4.167，下一帧就是反手起手那一键，右臂一帧从头顶甩回 90°、胸拧 90°（姿势体检）；撩那一刀、斩击弧不动
const riseMove = slashRising(RISE - rise.contact, { holdFrames: 2 });
const cut = slashDown(0);
const CUT = 7.38;
const cutMove = slashDown(CUT - cut.contact, { holdFrames: 6 });
// 3.38 往回拧、右手扣住刀柄（蓄），3.47 拔刀出手转一整圈，0.2 秒快起慢收（同斩击弧弧头的 easeOutCubic，月牙跟得上刀尖）
const SPIN0 = 3.38, SPIN_REL = 3.47, SPIN1 = SPIN;
const SPIN_AIM: BladeAim = { drawn: true, angle: 270, side: 90 };
// 段头接 6-破墙追击 末帧画出来的姿势、朝向（接缝核：原来切过来李樱右臂一下扭 74°、黄叛左臂 50°、刘心忠身子转 55°、头转 71°）。
//   李樱、黄叛 0.1 秒缓过来（0.11 秒他就开始闪，黄叛 0.3 秒踢到）；刘心忠不在头一镜里，0.3 秒慢慢转过来
const SEAM_IN = 0.1, SEAM_IN_LIU = 0.3;
// L1 落脚（见 liKeys）：着地接地的架势（手照 liPoses.land）、蹬直的架势（两腿一齐伸、身子前探，接第一跳）；蹬地几秒；落地前几秒开始往第一跳的方向转
const L1_TOUCH = { ...liPoses.land, armRYaw: 0, pitch: -24, headPitch: 26, legR: 44, kneeR: 56, legL: 24, kneeL: 60 };
const L1_PUSH = { pitch: -32, headPitch: 22, legR: 16, kneeR: 38, legL: 26, kneeL: 42, legRRoll: 0, legLRoll: -6, armR: 24, armRRoll: 12, elbowR: 40, armL: -24, armLRoll: 10, elbowL: 30, twist: 12 };
const PUSH = 0.06, TURN0 = LAND1 - 0.14;
const pick = (pose: PoseKey['pose'], keep: (j: string) => boolean) => Object.fromEntries(Object.entries(pose).filter(([j]) => keep(j))) as PoseKey['pose'];
const isArm = (j: string) => /^(arm|elbow|twist)/.test(j);
const seamLi = b4.beat.liYing(b4.endA).pose, seamHp = b4.beat.huangPan(b4.endA).pose, seamLiu = b4.beat.liuXinzhong(b4.endA).pose;
const liKeys: PoseKey[] = [
  { t: 0, pose: liPoses.iaiLoose },
  { t: 0.11, pose: { ...liPoses.iaiLoose, headPitch: 22, pitch: -14 }, ease: 'out' },
  { t: 0.16, pose: liPoses.dodge, ease: 'snap' },
  { t: 0.27, pose: { ...liPoses.dodge, pitch: -24, kneeR: 50, kneeL: 60 }, ease: 'in' },
  { t: 0.36, pose: { ...liPoses.iaiLoose, pitch: -20, kneeR: 50, kneeL: 40, headPitch: 4 }, ease: 'out' },
  { t: 0.46, pose: { ...liPoses.iaiLoose, pitch: -22 }, ease: 'inOut' },
  { t: 0.53, pose: liPoses.duck, ease: 'snap' },
  // 矮身蹿起来用 0.06 秒、out（原来 0.04 秒 snap，深蹲一帧蹬直）；落下那一键只管身子和腿，手直接接横抽的起手（原来 0.021 秒后又甩一下）
  { t: 0.62, pose: liPoses.duck },
  { t: 0.68, pose: { ...liPoses.spread, pitch: -20 }, ease: 'out' },
  { t: 0.8, pose: pick({ ...liPoses.crouch, pitch: -26 }, (j) => !isArm(j)), ease: 'in' },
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
  // 蹲下直接起跳进旋身（原来 3.36 再舒展一键，0.02 秒后又收腿进旋身，腿一帧甩 75°）
  { t: 3.27, pose: liPoses.crouch, ease: 'in' },
  // 拔刀旋身：先拧回去扣住刀柄，出手那两帧右臂甩平、刀平着往外，整个人转一圈（转身在朝向里加）；转的时候胸不再拧，刀尖扫的是一个圈。
  //   转的时候右膝收着、左腿往下伸。照真人腾空旋踢：CMU 90_05（540 旋踢，离地 0.5 秒）收的那条腿髋屈 70～97°、膝只弯 58～72°，另一条腿髋 −14～52°、膝 16～46°。
  //   两腿一起抬平、膝折过 90°、上身直着，像坐在看不见的椅子上（用户 12-05 说像伪人）；转的途中两腿别对换：线性插值会经过两腿一样高的坐姿
  //   蹲到起跳架势用 inOut（原来 snap：右手 3.3 秒就扣到刀柄，右上臂贴着身子插进去多挂 5 帧）
  { t: SPIN0, pose: { pitch: -6, headPitch: 6, twist: -46, armR: 26, armRRoll: 44, elbowR: 70, armRYaw: 0, armL: 50, armLRoll: -60, elbowL: 30, legR: 84, kneeR: 70, legL: 10, kneeL: 30, ground: 0 }, ease: 'inOut' },
  // 拔刀出手 0.06 秒甩平（原来 0.03 秒 snap，右臂一帧外翻 100°）
  { t: SPIN_REL - 0.06, pose: { armR: 30, armRRoll: 46, elbowR: 74 }, ease: 'out' },
  // 旋斩这一圈右臂水平转、转头钉成原来的值（原来没给，是从起跳一路插值到反手起手那一键插出来的；上撩那几键给了水平转以后不钉，这一圈的刀位、斩击弧就跟着变）
  { t: SPIN_REL, pose: { twist: -40, armR: 92, armRRoll: -80, elbowR: 4, armRYaw: 14.7, headYaw: -4.7 }, ease: 'inOut' },
  { t: SPIN1, pose: { twist: -40, legR: 74, kneeR: 64, legL: 18, kneeL: 38, armRYaw: 41.2, headYaw: -2.5 }, ease: 'linear' },
  { t: SPIN1 + 0.05, pose: { twist: 30 }, ease: 'out' },
  // 踩之前右膝提起来蓄（左腿垂着），踩那一下右腿蹬直、左腿收：两腿剪着换，不是两腿一起团起来。前倾照原来的 tuck（0）：牵着旋斩那几刀的刀位
  { t: STAMP - 0.05, pose: { ...liPoses.tuck, pitch: 0, legR: 104, kneeR: 120, legL: 50, kneeL: 80, armR: 60, armRRoll: -30, elbowR: 110 }, ease: 'inOut' },
  // 踩那一下 3 帧匀速蹬直（原来 snap 一帧走八成，腿一帧甩 88°）；踩完那一键只管身子和腿，手直接接上撩的起手（原来 0.033 秒后又甩一下）
  { t: STAMP, pose: liPoses.stamp, ease: 'linear' },
  { t: STAMP + 0.05, pose: pick({ ...liPoses.spread, legL: -20 }, (j) => !isArm(j)), ease: 'out' },
  // 上撩给右臂水平转：起手 60（刀在左下，胳膊横在身前）、撩到顶 0，顶上右臂少往头顶上斜（外展 −34 → −10）。
  //   原来不给，反手起手那一键的 70° 一路插值过来，撩过胸前那几帧（连打中定格 5 帧）胳膊横着插进身子、前臂插进头 5.5 像素（姿势体检）
  ...riseMove.keys.map((k, i) => ({ ...k, pose: { ...k.pose, ...[{}, { armRYaw: 60 }, { armRYaw: 0, armRRoll: -10 }, { armRYaw: 0, armRRoll: -14 }][i] } })),
  // 反手不回头：刀从左肩往后一抡
  { t: BACKHAND - 0.11, pose: { twist: 60, armR: 84, armRRoll: 20, armRYaw: 70, elbowR: 30, headYaw: 0, headPitch: -6, pitch: -6 }, ease: 'inOut' },
  // 封面那一帧（第 278 帧）的腿和左臂：收远腿（持刀侧右腿）、垂近腿，左臂往左后下拖（方法调研方案 A′，人体姿势调研-20261205.md：封面机位里两条大腿投影 5.4、5.8 像素，
  //   满长 6，不再缩成短桩）。只给腿和左臂，前倾、扭身、持刀臂照原来（刀位、斩击弧不动）
  { t: BACKHAND - 0.033, pose: { legR: 70, kneeR: 95, legRRoll: -4, legRYaw: 22, legL: 12, kneeL: 26, legLRoll: -6, armL: -40, armLRoll: -25, elbowL: 10 }, ease: 'out' },
  { t: BACKHAND, pose: { twist: -64, armR: 92, armRRoll: -40, armRYaw: -110, elbowR: 4, headYaw: 30 }, ease: 'linear' },
  // 抡完右膝收、左腿往下探着找地（腿的角度同上面旋身，照 CMU 90_05）。前倾、抬头照原来的 tuck（0、−6）：这一键的前倾牵着反手那一刀的刀位
  { t: BACKHAND + 0.18, pose: { ...liPoses.tuck, pitch: 0, headPitch: -6, legR: 88, kneeR: 72, legRYaw: 0, legL: 24, kneeL: 40, armR: 40, armRYaw: -40 }, ease: 'out' },
  { t: LAND1 - 0.06, pose: { ...liPoses.spread, pitch: -14, legR: 30, legL: 10 }, ease: 'inOut' },
  // 落在 L1（撕羊毛）：着地那一刻两腿还伸着接地，0.05 秒压成蹲（m1 擦头顶在 4.842，那时已蹲低），手跟着收到 SPRINT0，
  //   再两腿一齐蹬直 PUSH 秒（脚贴着羊毛、髋往上走）才腾空换成跑的步子。原来腾空里就蹲到底、落脚 0.06 秒人浮在羊毛上，
  //   起跳一帧离地还蹲着、腾空里才伸腿，像弹起来（看片 12-05）
  { t: LAND1, pose: L1_TOUCH, ease: 'in' },
  { t: LAND1 + 0.05, pose: pick({ ...liPoses.crouch, pitch: -40 }, (j) => !isArm(j)), ease: 'inOut' },
  { t: SPRINT0, pose: { ...liPoses.crouch, pitch: -40 }, ease: 'inOut' },
  { t: SPRINT0 + PUSH, pose: L1_PUSH, ease: 'inOut' },
  // 甩炮那几跳、旋子、墙跑、后空翻、劈炮：见 liJoints 里的覆盖
  { t: 7.13, pose: { ...liPoses.spread, pitch: -4, twist: 0 } },
  ...cutMove.keys,
  { t: LAND2, pose: liPoses.land, ease: 'in' },
  { t: 7.85, pose: { ...liPoses.iaiLoose, pitch: -16, kneeR: 60, kneeL: 50 }, ease: 'out' },
  { t: 7.95, pose: { ...liPoses.iaiLoose, armR: 50, armRRoll: -10, elbowR: 30, headYaw: 40 }, ease: 'inOut' },
  { t: 8.07, pose: { ...liPoses.chiburi, headYaw: 20 }, ease: 'snap' },
  { t: HOP4, pose: { ...liPoses.crouch, headYaw: 0 }, ease: 'in' },
  { t: HOP4 + 0.08, pose: { ...liPoses.spread, pitch: -10 }, ease: 'snap' },
  { t: SEC_A, pose: { ...liPoses.iaiLoose, pitch: -24, kneeR: 60, kneeL: 50 }, ease: 'in' },
];
const liTrack = poseTrack(liKeys);
/** 旋子：身子往前放平（趴 80°）、两臂平张、两腿剪开，整个人绕竖轴转（转在朝向里加） */
const XUANZI_POSE = full({ pitch: -80, headPitch: 62, twist: 0, armR: 4, armRRoll: -86, elbowR: 8, armL: 4, armLRoll: -86, elbowL: 8, legR: -12, kneeR: 18, legL: 16, kneeL: 40, ground: 0 });
/** 旋子起跳前一压：身子前探、胸口拧向身后那发。前探 38°、膝 104°、胸口拧 34°、头抬 20°（原来前探 46°、膝 116°、拧 30° 再扭头 85°：
 *  「正面」那一镜第四跳落地几帧里一下扑下去，迎着镜头只剩头顶，颈也转到真人上限，看片 12-05） */
const XUANZI_WINDUP = full({ ...liPoses.crouch, pitch: -38, kneeR: 104, twist: 34, headPitch: 20 });
// 回头瞟：第二、三跳落脚往左后方瞟一眼（脸朝南边）。身子前探 30～40° 时光扭头，「正面」那一镜里看见的是他头顶，
//   所以胸口跟着拧三成半、身子抬到前探 12°、头微抬（那几发在他身后上头）
const peek = (a: number) => 70 * bump(a, 5.19, 5.31) + 80 * bump(a, 5.38, 5.5);
// 第四跳落地一直盯着扑上来的那发（起跳架势里胸口已经拧过去 34°，头再转 40°；再多方盒头的角就插进右上臂），
//   第四跳后半就开始转、0.1 秒转过去，转起来才松
const stare = (a: number) => 40 * smoothstep01(win(a, 5.5, 5.6)) * (1 - smoothstep01(win(a, XUANZI.t0, XUANZI.t0 + 0.05)));
const withGlance = (a: number, j: Joints): Joints => {
  const p = peek(a), k = p / 80;
  return { ...j, pitch: lerp(j.pitch, Math.max(j.pitch, -12), k), headPitch: lerp(j.headPitch, 8, k), twist: (j.twist ?? 0) + 0.35 * p, headYaw: 0.65 * p + stare(a) };
};
const runSide = (i: number) => (i % 2 ? 1 : -1) as 1 | -1;
// 疾跑那四跳：换腿缓在两跳之间（原来落脚那一两帧两腿一下对换，髋一帧甩 50～100°、膝一压一弹），头一跳从落地的蹲缓过去，
//   第四跳最后几帧就收成旋子的起跳架势（原来落脚 0.04 秒里蹲下去、紧接着蹬直，膝一闪 36 → 116 → 25）
//   第一跳从 L1 蹬直以后才算腾空（蹬地那 PUSH 秒照 liKeys）
const sprintHops: Hop[] = runBounds.slice(0, XZ).map((b, i) => ({ t0: i ? b.t0 : b.t0 + PUSH, t1: b.t1, side: runSide(i) }));
const sprintBase = (t: number) => (t >= runBounds[XZ - 1].t1 ? XUANZI_WINDUP : liTrack(t));
const liJoints = (a: number) => {
  const j = liTrack(a);
  const b = boundPhase(runBounds, a);
  if (b.i === XZ) {
    // 起跳 0.04 秒里放平，落地前 0.06 秒收成落地的架势
    const lay = smoothstep01(win(a, XUANZI.t0, XUANZI.t0 + 0.04)) * (1 - smoothstep01(win(a, XUANZI.t1 - 0.06, XUANZI.t1)));
    return withGlance(a, mixJoints(a < (XUANZI.t0 + XUANZI.t1) / 2 ? XUANZI_WINDUP : full(liPoses.land), XUANZI_POSE, lay));
  }
  if (a >= SPRINT0 && a <= SPRINT0 + PUSH) return withGlance(a, j);
  const sprint = hopJoints(sprintHops, sprintBase, a);
  if (sprint) return withGlance(a, sprint);
  // 扑墙根那一跳（左右腿换着在前），回头瞟叠在头上
  if (b.i >= 0) return withGlance(a, boundJoints(b.u, runSide(b.i), -24));
  // 第四跳落地到旋子：定在起跳架势；旋子落地接扑墙根那一跳（落地的架势已经蹲着，不再往下压）
  const next = runBounds.findIndex((r) => r.t0 > a);
  if (a > SPRINT0 && a < runEnd && next > 0) {
    if (next === XZ) return withGlance(a, XUANZI_WINDUP);
    const k = win(a, runBounds[next - 1].t1, runBounds[next].t0);
    return withGlance(a, mixJoints(full(liPoses.land), boundJoints(0, runSide(next), -24), smoothstep01(k)));
  }
  // 墙跑：一步 0.095 秒，两腿、两臂照余弦连续换（按步硬切的话膝一帧折 70°）
  const wallRunJoints = (t: number) => {
    const c = Math.cos((Math.PI * (t - runEnd)) / 0.095);
    return full({ ...liPoses.wallStep, legR: 43 - 53 * c, legL: 43 + 53 * c, kneeR: 75 - 35 * c, kneeL: 75 + 35 * c, armR: 40 * c, armL: -40 * c });
  };
  if (a >= runEnd && a < LAUNCH) {
    // 扑墙根那一跳 0.06 秒接进墙跑的步子
    const k = smoothstep01(win(a, runEnd, runEnd + 0.06));
    return k < 1 ? mixJoints(withGlance(runEnd, boundJoints(1, runSide(runBounds.length - 1), -24)), wallRunJoints(a), k) : wallRunJoints(a);
  }
  // 离墙那 0.06 秒从墙跑的步子收成团（不一帧换过去）
  if (a >= LAUNCH && a < 7.15) return mixJoints(mixJoints(wallRunJoints(LAUNCH), full(liPoses.flipTuck), smoothstep01(win(a, LAUNCH, LAUNCH + 0.06))), j, smoothstep01(win(a, 7.03, 7.15)));
  return j;
};
/** 段尾拿刀的样子（6-迫击炮 开头接着拿，切走以后收刀） */
const END_AIM = (a: number): BladeAim => ({ drawn: true, angle: lerp(150, 200, smoothstep01(win(a, 7.97, 8.09))), side: 30 });
export const endBladeAim = END_AIM(99);
const bladeAt = (a: number): BladeAim => {
  if (a < strikeT0) return sheathed;
  if (a < strikeMove.end) return strikeMove.blade!(a); // 接：拔刀剑剑技：连鞘横抽（这几帧刀连鞘整把握在右手，见 liYingAt 的 saya）
  if (a < SPIN_REL - 0.02) return sheathed;
  if (a < SPIN1) return SPIN_AIM;
  if (a < riseMove.keys[0].t) return blade.low;
  if (a < BACKHAND - 0.11) return riseMove.blade!(a);
  if (a < BACKHAND + 0.1) return { drawn: true, angle: 270, side: lerp(-60, 100, smoothstep01(win(a, BACKHAND - 0.11, BACKHAND))) };
  if (a < cutMove.keys[0].t) return blade.low;
  if (a < cutMove.end) return cutMove.blade!(a);
  if (a < 7.97) return blade.low;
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
const yawBase = yawFromTo(B3, LIU1);
const dirOf = (b: Bound) => yawFromTo(b.from, b.to);
// 甩炮：每一跳脸朝跳的方向，落脚那几帧转过去。落 L1 那一下要转 120°：落地前 0.14 秒在半空里转过去，着地就朝着第一跳
//   （原来落脚 0.06 秒里转完，一帧转 48°；脚踩实了再转，脚在羊毛上拧着滑）
const runYaw = yawTrack([
  { t: TURN0, yaw: yawBase + 330 },
  ...runBounds.slice(0, XZ).flatMap((b, i) => [{ t: i ? b.t0 : LAND1, yaw: dirOf(b), ease: 'inOut' as const }, { t: b.t1, yaw: dirOf(b) }]),
]);
// 旋子往左转大半圈：从第四跳朝西转到正对墙根，落地就扑过去
const spin0 = runYaw(XUANZI.t0);
const spin1 = spin0 + ((((dirOf(runBounds[XZ + 1]) - spin0) % 360) + 360) % 360);
const liYaw = (a: number) => {
  if (a < LEAP) return liYawTrack(a);
  const base = yawBase;
  if (a < SPIN_REL) return base - 30 * smoothstep01(win(a, SPIN0, SPIN_REL));
  if (a < SPIN1) return base - 30 + 360 * easeOutCubic(win(a, SPIN_REL, SPIN1));
  if (a < TURN0) return base + 330;
  if (a < XUANZI.t0) return runYaw(a);
  if (a < XUANZI.t1) return lerp(spin0, spin1, smootherstep01(win(a, XUANZI.t0, XUANZI.t1)));
  // 扑墙根那一跳后半转正，脸朝北墙
  if (a < runEnd) return lerp(spin1, nearAngle(spin1, 0), smoothstep01(win(a, TO_WALL.t0 + 0.12, runEnd)));
  if (a < LAUNCH) return nearAngle(base, 0); // 脸朝北墙
  if (a < 7.07) return nearAngle(base, 0);
  return nearAngle(base, lerp(0, 90, smoothstep01(win(a, 7.07, 7.31)))); // 翻下来转身朝西（第三发从西边兜回来）；落地以后一直朝西
};
/** 着地程度：L1 那 0.06 秒落脚照 groundBlend 的 0.06 秒坡最多踩实一半（人浮在羊毛上），这里着地 0.02 秒踩实、蹬地那 PUSH 秒里慢慢离地 */
const liGround = (a: number) => {
  if (a <= LAND1 || a >= SPRINT0 + PUSH) return groundBlend(a, airborne);
  return a < SPRINT0 ? smoothstep01((a - LAND1) / 0.02) : 1 - smoothstep01((a - SPRINT0) / PUSH);
};
export const liYingAt = (a: number): LiYingState => {
  const p = liPos(a);
  const j = liJoints(a);
  const air = airborne(a);
  const flipDeg = a >= LAUNCH && a < 7.07 ? 360 * smoothstep01(win(a, LAUNCH, 7.07)) : 0;
  const pose = seamIn(seamLi, liftFeet(withFlip({ ...placePose(j, p, liYaw(a)), ground: liGround(a) }, flipDeg)), a, SEAM_IN);
  return {
    pose,
    blade: bladeAt(a),
    // 连鞘横抽：刀不出鞘，带鞘整把从腰上抄起来抡（看片乙 20：原来画成出鞘的刀）
    saya: a >= strikeT0 && a < strikeMove.end,
    // 后空翻落回旋子垫过的 L2，不再拿羊毛
    handL: [dodge, around, hop1, hop2, hop3, hop4].some((s) => a > s.t1 - 0.14 && a < s.t1 - 0.04) || (a > LAND1 - 0.16 && a < LAND1 - 0.05) ? 'wool' : undefined,
    // 闪避、空中旋斩五恼鬼、甩炮、墙跑后空翻升级为 5 槽高速残影（低速自动隐形不糊画面）
    afterimage:
      (a > dodge.t0 && a < dodge.t1 + 0.04) ||
      (a > around.t0 && a < around.t1) ||
      (a > hop1.t0 && a < hop3.t1) ||
      (a > LEAP && a < LAND1) ||
      (a > SPRINT0 && a < LAND2 && !inShot(a, TAIL_CAM) && !inShot(a, GRAZE_CAM)) ||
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
  // 抡过头收在左臂横转 −60、腰拧 50（原来 −90、60：左臂横过整个胸口，肩水平内收 180°、前臂插进身子 4.2 像素，腰也拧过真人的 45°）
  { t: 0.78, pose: { ...hpPoses.bowSwing, twist: -50, armLYaw: -60 }, ease: 'out' },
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
  // 埋着也在挣：一只手往外推碎块、腿蹬。甩炮那一截（4.42～6.22）挣得慢一点，段尾正好挣到 6-迫击炮 接的那一下
  const ph = a - 3.0 - 0.45 * smoothstep01(win(a, 4.42, 6.22));
  const s = Math.sin(ph * 5.5) * smoothstep01(win(a, 3.0, 3.4));
  const hard = smoothstep01(win(a, 8.05, 8.75));
  return { ...j, armR: (j.armR ?? 0) + 18 * s + 30 * hard, elbowR: (j.elbowR ?? 0) - 14 * s, legL: (j.legL ?? 0) + 10 * Math.sin(ph * 3.7), headPitch: (j.headPitch ?? 0) + 8 * s };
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
/** 他旋子让开、扑空的那发往西冲过头的那会儿，刘心忠拿杖一指（「刘心忠」那一镜） */
const GUIDE = 6.02;
// 杖照持杖的规矩只能竖着拿（追兵姿势.ts 的 liuStaffLean，平端会戳回胳膊），一指靠整个人往前一压、杖头往前探
// 往前一压多少，两腿就往前送多少（屁股往后坐）：原来腿照站姿不动、上身压 26°，戳到以后定住那 0.3 秒重心落在脚尖前 0.21 格（姿势体检：重心出脚）
const LIU_GUIDE = { ...liuPoses.summonThrust, pitch: -26, armR: 46, twist: 26, headPitch: -10, legR: 34, legL: 2 };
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
  // 杖往他那边一戳：三发跟着一齐拐回来（杖头那一亮见 fxAt）
  // 往回一拧蓄 0.13 秒（在上一镜，他在画外）、戳出去 0.11 秒：切进「刘心忠」这一镜时杖已经在往前走，镜里 5 帧戳到、缓缓停住。
  //   原来蓄完紧接着 0.06 秒 out 戳出去，镜里头两帧还竖着、两帧就到位，越肩近景里杖一下从身子右边甩到左边（看片 12-05）；戳到的时刻 GUIDE 不动
  { t: GUIDE - 0.24, pose: { ...liuPoses.tense, headPitch: -20 } },
  { t: GUIDE - 0.11, pose: { ...liuPoses.tense, pitch: 2, armR: 30, twist: -16, headPitch: -18 }, ease: 'inOut' },
  { t: GUIDE, pose: LIU_GUIDE, ease: 'inOut' },
  { t: GUIDE + 0.18, pose: LIU_GUIDE },
  { t: 6.4, pose: { ...liuPoses.tense, headPitch: -20 }, ease: 'inOut' },
  { t: 6.77, pose: { ...liuPoses.tense, headPitch: -20 } },
  { t: 6.87, pose: { ...liuPoses.flinch, headPitch: -12 }, ease: 'snap' },
  { t: 7.35, pose: { ...liuPoses.watch, armR: 80 }, ease: 'inOut' },
  { t: 7.75, pose: liuPoses.lobWind, ease: 'inOut' },
  { t: 8.05, pose: liuPoses.lobWind },
  { t: 8.15, pose: { ...liuPoses.flinch, headPitch: -10 }, ease: 'snap' },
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
  // 墙顶上走那几步：腿交替，起步、站住各 0.06 秒缓进缓出（原来一帧换，髋一帧甩 40°、身子一帧抬 0.09 格）
  const walk = Math.max(0, ...liuPts.map(([t0, t1]) => smoothstep01(win(a, t0, t0 + 0.06)) * (1 - smoothstep01(win(a, t1 - 0.06, t1)))));
  if (walk > 0) {
    const s = Math.sin(a * 22) * 34;
    j = mixJoints(j, { ...j, legR: s, legL: -s, kneeR: Math.max(0, -s) * 0.8 + 8, kneeL: Math.max(0, s) * 0.8 + 8 }, walk);
  }
  const lift = 0.09 * walk;
  const look = a < STRIKE + 0.1 ? hpLoc(a) : a < 8.07 ? liPos(a) : SHRIEKER_N;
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
  // 4：最高那只，从上往下扑，被上撩劈开。扑到的地方跟着上撩的刀：上撩右臂不再横在胸前（见 liKeys），刀往右前挪了，它也往右挪 0.32、往前 0.26 格，还是撞在刀身中段
  { kill: RISE, knock: [0, 2, 6], path: timedSpline([{ t: SUMMON, p: vexSpawn[4] }, { t: 2.8, p: g(-862.0, -38.6, 213.6) }, { t: 3.62, p: g(-862.4, -40.2, 216.0) }, { t: RISE, p: add3(add3(up(liPos(RISE), 2.26), scale3(liFwd(RISE), 1.06)), scale3(liRight(RISE), 0.32)) }]) },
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
// 从杖头出（画面上那根杖的真位置，戏/杖头.ts；用户 12-05：原来按往前 0.6、往上 2.1 估）
const tip = liuStaffMuzzle(liuAt(THROW));
// 两发扎进北墙：一发扎矮墙脸（他第二步踩过的地方，人已经在上面了），一发扎顶板前脸（他刚离墙）
const lowHit = { t: 6.48, at: g(-885.9, -49.35, 214.15) };
const slabHit = { t: 6.65, at: g(-886.3, -46.3, 215.1) };
const C = add3(up(liPos(CUT), 1.05), scale3(liFwd(CUT), 0.95)); // 劈中那一点
/** 游戏坐标的方向（东、上、南）× 速度 → 场景速度 */
const gameVel = (dx: number, dy: number, dz: number, speed: number): V3 => scale3(norm3([dx, -dz, dy]), speed);
/** 夹紧三次样条：过各点，头尾速度给定（尾不给 = 自然端）。追人那一截节点密，timedSpline 只到一阶连续，过节点速度一顿一顿；这个连弯度都不跳 */
const c2Spline = (pts: readonly { t: number; p: V3 }[], v0: V3, v1?: V3) => {
  const n = pts.length - 1;
  const h = pts.slice(1).map((q, i) => q.t - pts[i].t);
  const M = [0, 1, 2].map((k) => {
    const y = pts.map((q) => q.p[k]);
    const zero = () => new Array<number>(n + 1).fill(0);
    const a = zero(), b = zero(), c = zero(), d = zero(), m = zero();
    b[0] = 2 * h[0];
    c[0] = h[0];
    d[0] = 6 * ((y[1] - y[0]) / h[0] - v0[k]);
    for (let i = 1; i < n; i++) [a[i], b[i], c[i], d[i]] = [h[i - 1], 2 * (h[i - 1] + h[i]), h[i], 6 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1])];
    if (v1) [a[n], b[n], d[n]] = [h[n - 1], 2 * h[n - 1], 6 * (v1[k] - (y[n] - y[n - 1]) / h[n - 1])];
    else b[n] = 1;
    for (let i = 1; i <= n; i++) {
      const w = a[i] / b[i - 1];
      b[i] -= w * c[i - 1];
      d[i] -= w * d[i - 1];
    }
    m[n] = d[n] / b[n];
    for (let i = n - 1; i >= 0; i--) m[i] = (d[i] - c[i] * m[i + 1]) / b[i];
    return m;
  });
  const eval3 = (t: number, deriv: boolean): V3 => {
    const tt = Math.min(pts[n].t, Math.max(pts[0].t, t));
    let i = 0;
    while (i < n - 1 && tt > pts[i + 1].t) i++;
    const hi = h[i], A = pts[i + 1].t - tt, B = tt - pts[i].t;
    return [0, 1, 2].map((k) => {
      const [m0, m1, y0, y1] = [M[k][i], M[k][i + 1], pts[i].p[k], pts[i + 1].p[k]];
      const c0 = y0 / hi - (m0 * hi) / 6, c1 = y1 / hi - (m1 * hi) / 6;
      return deriv ? (-m0 * A * A) / (2 * hi) + (m1 * B * B) / (2 * hi) - c0 + c1 : (m0 * A ** 3) / (6 * hi) + (m1 * B ** 3) / (6 * hi) + c0 * A + c1 * B;
    }) as V3;
  };
  return { at: (t: number) => eval3(t, false), vel: (t: number) => eval3(t, true) };
};
/** 一段弯（兜圈、交叉、拐弯）只摆几何点，时刻按弧长给：过各点的均匀 Catmull-Rom，速度从 a 线性变到 b（相对值），t0 到 t1 走完；每 0.06 秒出一个节点（不含起点） */
const paced = (pts: readonly V3[], t0: number, t1: number, a = 1, b = 1) => {
  const n = pts.length;
  const cr = (i: number, u: number) => {
    const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(n - 1, i + 2)]];
    return [0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * u ** 3)) as V3;
  };
  const dense: V3[] = [...Array.from({ length: (n - 1) * 40 }, (_, j) => cr(Math.floor(j / 40), (j % 40) / 40)), pts[n - 1]];
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + dist3(dense[i], dense[i - 1]));
  const L = cum[cum.length - 1];
  const at = (sl: number): V3 => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < sl) i++;
    return lerpV(dense[i - 1], dense[i], (sl - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)) as V3;
  };
  const m = Math.max(1, Math.round((t1 - t0) / 0.06));
  return Array.from({ length: m }, (_, j) => {
    const u = (j + 1) / m;
    return { t: t0 + (t1 - t0) * u, p: at(((a * u + ((b - a) * u * u) / 2) / ((a + b) / 2)) * L) };
  });
};
// 甩出去到 4.42（旋斩那一镜里）照原来的路，之后一发一发接着追他（从 4.42 那一刻的位置、速度接）
const SPLIT = 4.42;
const m1Sky = timedSpline([{ t: THROW, p: tip }, { t: 4.14, p: g(-858.8, -35.6, 207.6) }, { t: 4.36, p: g(-868.4, -34.0, 207.8) }, { t: 4.6, p: g(-872.0, -42.0, 213.6) }, { t: 4.9, p: g(-863.0, -49.0, 218.3) }]);
const m2Sky = timedSpline([{ t: THROW + 0.03, p: tip }, { t: 4.18, p: g(-852.4, -37.6, 216.4) }, { t: 4.42, p: g(-855.4, -35.4, 225.4) }, { t: 4.66, p: g(-861.4, -41.6, 226.6) }]);
const m3Sky = timedSpline([{ t: THROW + 0.06, p: tip }, { t: 4.2, p: g(-850.6, -44.0, 220.6) }, { t: 4.48, p: g(-851.6, -46.0, 230.6) }, { t: 4.72, p: g(-858.2, -48.0, 224.0) }]);
const chase = (sky: { at: (t: number) => V3; vel: (t: number) => V3 }, knots: readonly { t: number; p: V3 }[], v1?: V3) => {
  const mid = c2Spline([{ t: SPLIT, p: sky.at(SPLIT) }, ...knots], sky.vel(SPLIT), v1);
  return { at: (t: number) => (t <= SPLIT ? sky.at(t) : mid.at(t)), vel: (t: number) => (t <= SPLIT ? sky.vel(t) : mid.vel(t)) };
};
const K = (t: number, x: number, y: number, z: number) => ({ t, p: g(x, y, z) });
// m1：他一落地从头顶擦过去（他蹲着，离头 0.5 格），冲过头一勾拐回来；在他身后高处跟 m3 交叉着追；拐到亭子西边兜个弯，扎矮墙脸
const m1 = chase(m1Sky, [
  K(4.62, -869.2, -43.0, 214.6), K(4.74, -866.0, -46.4, 217.0), K(4.84, -862.5, -47.9, 218.6),
  ...paced([g(-862.5, -47.9, 218.6), g(-860.0, -46.9, 219.8), g(-859.4, -45.7, 221.1), g(-860.6, -44.7, 221.8), g(-863.0, -44.2, 221.0)], 4.84, 5.12, 1.5, 0.9),
  ...paced([g(-863.0, -44.2, 221.0), g(-866.6, -44.0, 218.4), g(-869.6, -44.3, 216.3), g(-873.0, -44.8, 217.2), g(-876.0, -44.6, 219.6), g(-879.4, -44.2, 220.7), g(-882.8, -44.0, 220.9)], 5.12, 5.92),
  ...paced([g(-882.8, -44.0, 220.9), g(-886.2, -44.0, 222.8), g(-888.2, -44.6, 221.8), g(-887.8, -45.6, 219.4), g(-886.8, -47.2, 216.6), lowHit.at], 5.92, lowHit.t, 0.8, 1.6),
], gameVel(0.35, -0.3, -1.0, 34));
// m2：扎进他刚离开的 L1（晚他 0.12 秒），撕碎那块羊毛、贴地拉起来；咬在他身后一格多、胸口高（他每落一脚就近一截）；
//   第四跳落地那一下扑上来，他旋子让开，从他背上半格擦过去，一过就往西斜着拉起来兜一个大圈，从南往北扎进顶板前脸
//   （「擦身」那一镜顺着它往西看：过了他要是平着往西冲，就在画面上停在他身上好几帧、像穿过去了；斜着拉起来是往画面上方走、跟他分开）
const m2 = chase(m2Sky, [
  K(4.66, -861.4, -41.6, 226.6), K(4.84, -862.4, -45.6, 221.6), K(4.95, -862.5, -48.6, 219.8), K(5.02, -862.6, -50.3, 218.5),
  K(5.08, -864.0, -49.85, 217.9), K(5.18, -866.6, -49.0, 217.2), K(5.28, -869.4, -48.6, 217.0), K(5.38, -872.2, -48.5, 216.9),
  K(5.48, -875.0, -48.4, 217.0), K(5.58, -877.8, -48.3, 217.2), K(5.66, -880.0, -48.1, 217.4), K(5.72, -882.2, -48.0, 217.5),
  ...paced([g(-882.2, -48.0, 217.5), g(-884.8, -46.9, 217.7), g(-887.2, -45.2, 218.1), g(-889.4, -43.2, 218.7), g(-890.9, -41.4, 219.6), g(-891.0, -40.3, 220.8), g(-889.6, -40.2, 221.6), g(-887.9, -41.6, 221.0), g(-886.9, -43.9, 219.0), slabHit.at], 5.72, slabHit.t, 1.25, 1.0),
], gameVel(0.2, -0.55, -1.0, 25));
// m3：从 L1 南边低低地掠过去，在他身后跟 m1 交叉着追；他旋子那会儿往上一拔、停在半空掉头（刘心忠那一指），俯冲下来擦着他脚后跟过墙根，
//   往西冲过头，掉头从西边兜回来被劈开。劈之前那一截照原来（时刻晚 0.45）：劈中的那一刻、两半往哪炸、第三声都不变
const m3TailPts = [
  K(6.37, -889.6, -49.2, 218.0), K(6.59, -895.6, -48.4, 219.0), K(6.81, -898.4, -47.4, 223.0), K(7.03, -894.8, -46.8, 223.8), K(7.23, -889.6, -46.4, 221.2), { t: CUT, p: C },
];
// 劈中以后接着往前飞一截：cutShell 要它在 CUT 那一刻还在飞
const m3Tail = timedSpline([...m3TailPts, { t: CUT + 0.3, p: add3(C, scale3(timedSpline(m3TailPts).vel(CUT - 0.004), 0.3)) }]);
const M3_JOIN = 6.81;
const m3Chase = chase(m3Sky, [
  K(4.48, -851.6, -46.0, 230.6), K(4.72, -858.4, -46.6, 225.2), K(4.94, -863.2, -47.0, 223.6),
  ...paced([g(-863.2, -47.0, 223.6), g(-866.4, -46.9, 222.4), g(-869.4, -46.6, 221.2), g(-872.6, -46.2, 220.0), g(-875.6, -46.0, 217.4), g(-878.4, -46.4, 215.4)], 4.94, 5.68),
  ...paced([g(-878.4, -46.4, 215.4), g(-880.6, -44.0, 215.0), g(-881.8, -41.8, 215.8), g(-882.2, -41.4, 216.8)], 5.68, 6.0, 1, 0.5),
  ...paced([g(-882.2, -41.4, 216.8), g(-882.3, -43.2, 217.4), g(-882.9, -46.6, 217.3), g(-884.0, -49.0, 216.8), g(-885.6, -49.5, 216.4), g(-887.2, -49.4, 216.6)], 6.0, 6.28, 0.5, 1.6),
  ...paced([g(-887.2, -49.4, 216.6), g(-889.8, -49.1, 217.4), g(-893.0, -48.6, 218.6)], 6.28, 6.54),
  { t: M3_JOIN, p: m3Tail.at(M3_JOIN) },
], m3Tail.vel(M3_JOIN));
const m3 = { at: (t: number) => (t < M3_JOIN ? m3Chase.at(t) : m3Tail.at(t)), vel: (t: number) => (t < M3_JOIN ? m3Chase.vel(t) : m3Tail.vel(t)) };
/** m2 擦到 L1 那块羊毛顶面的那一刻（炮按半径 0.3 的球） */
const TEAR = 4.98;
const GROUND = g(0, -51, 0)[2];
const m1Path = scriptedHomingPath(m1, THROW, lowHit.t, 'wall', 31);
const m2Path = scriptedHomingPath(m2, THROW + 0.03, slabHit.t, 'wall', 32);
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
  { t: lowHit.t, hold: fr(3) },
  { t: slabHit.t, hold: fr(3) },
  { t: CUT, hold: fr(6) },
];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);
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
  { t: lowHit.t, at: lowHit.at, kind: 'explosion', strength: 1.8, look: { tier: 'mountain', size: 1.7, crater: 0, trails: 0.15, embers: 0.25, light: { scale: 0.35 } } },
  { t: slabHit.t, at: slabHit.at, kind: 'explosion', strength: 1.8, look: { tier: 'mountain', size: 1.8, crater: 0, trails: 0.15, embers: 0.25, light: { scale: 0.35 } } },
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
const LIU_BRUSH = 3.8667, HEAD_BRUSH = 6.4333; // 刘心忠蹭过墙顶、他上墙头擦过顶板的那一刻
// 北墙那两坑的碎块崩得慢、堆在他脚下：速度封顶 13 格/秒（最高冒 2.6 格），大碎块回到预设上下，尘减半。原来 380、420 块照预设 15 格/秒往上崩，
//   跟着后空翻的他一起往上冒，「上墙」末到「劈开」头 0.6 秒满屏碎块和烟，他混在被火光照成褐色的碎块里找不着（看片 12-05）
const WALL_BLAST = { preset: 'mortarBig', fling: { push: 11, lift: 5 }, maxSpeed: 13, dust: 0.5 } as const;
const breaks: BreakDef[] = [
  // 撞了没碎（12-05 自查）：旋斩时刘心忠蹭过墙顶那一格（19 米/秒）、上墙时他头擦过矮墙顶板那一格，各崩掉那一格
  { t: LIU_BRUSH, kind: 'sphere', center: g(-856.5, -44.5, 213.5), radius: 0.55, push: norm3(sub3(liuPos(LIU_BRUSH + fr(1)), liuPos(LIU_BRUSH - fr(1)))), maxDebris: 6, chips: 60, seed: 541 },
  { t: HEAD_BRUSH, kind: 'sphere', center: g(-886.5, -45.5, 214.5), radius: 0.55, push: norm3(sub3(liPos(HEAD_BRUSH + fr(1)), liPos(HEAD_BRUSH - fr(1)))), maxDebris: 6, chips: 60, seed: 542 },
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
  { t: lowHit.t, kind: 'sphere', center: g(-885.8, -49.0, 211.8), radius: 4.6, verticalScale: 0.72, ...WALL_BLAST, maxDebris: 140, chips: 380, seed: 505 },
  { t: slabHit.t, kind: 'sphere', center: g(-886.6, -46.0, 211.4), radius: 5.0, verticalScale: 0.68, ...WALL_BLAST, maxDebris: 150, chips: 400, seed: 506 },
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
  // 「炮追」「正面」「擦身」三镜里破风锥是罩住人的一个玻璃泡、缎带糊在身上，只留流线（见 TAIL_CAM）
  ...([[SPRINT0, TAIL_CAM.t0, true], [TAIL_CAM.t0, GRAZE_CAM.t1, false], [GRAZE_CAM.t1, LAND2, true]] as const).map(([t0, t1, full]): SpeedDashSpec => ({
    t0,
    t1,
    posAt: liChest,
    style: 'wind',
    minSpeed: 16,
    fullSpeed: 76,
    cone: full && { radius: 1.35, length: 4.6, rings: 2, opacity: 0.88 },
    streaks: { count: 36, radiusRange: [1.0, 3.5], alpha: 0.92 },
    ribbon: full && { lengthSec: 0.14, width: 0.4 },
    seed: 554,
  })),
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
  ...runBounds.map((b) => ({ t: b.t1 - 0.07, cell: b.cell })),
  { t: SEC_A - 0.07, cell: L3cell },
];
const woolGoneList = [
  { t: KICK - fr(0.5), cell: W0 }, // 错开半帧：KICK 正落整帧，那一帧 PlacedWool 不画了、碎块还没出来，空一帧（同 7-监守者钻出）
  // 炮擦着地扎进 L1：那块羊毛撕碎，碎块顺着炮往西、往上崩
  { t: TEAR, cell: L1cell, look: { from: m2.at(TEAR - 0.02), push: 8, spread: 3, lift: 3.5, dust: 0.2 } },
  // 炮炸在墙根，把他最后踩的那块掀了；崩得矮（白羊毛块原来跟着他往上飞、挡在他身前，看片 12-05）
  { t: lowHit.t, cell: sprintCells[4], look: { push: 6, spread: 3, lift: 3 } },
];
/** 到本段为止放着的羊毛（故事秒）：W0 是起组 6-破墙追击 里放的 */
export const woolSpans05 = woolSpans(key, stops, woolPlaced, woolGoneList, [{ cell: W0, from: -Infinity, until: Infinity }]);

// ---------- 振动：照原版（承-走位.ts）。李樱落脚都在羊毛上不出声；他墙跑踩的是北墙面，出声。恼鬼死了只亮感测体（不是玩家），他砍恼鬼、踩恼鬼背算他弄的。
// 第二声的警告冷却（10 秒）一过到劈开第三发，连着北边尖啸体的四只感测体 [-876,-51,215]、[-875,-51,214]、[-875,-51,219]、[-868,-51,218] 一只都不能被玩家的动静震亮
// （核对脚本拿方块数据按原版推过）：踩恼鬼背那一下挪到它们 8 格外；甩炮那一截三发只碰羊毛、不在跑道上炸，扎墙的两发在它们 8 格外；
// 劈开的北边那半往东多飞 0.1 秒，炸在 [-875,-51,214] 8 格内（[-876,-51,215] 到尖啸体那条线被 [-872,-51,217] 的羊毛挡着）。
// 炮撕 L1 那块羊毛不记：原版 VibrationSystem.User#isValidVibration 里，振动带的方块（GameEvent.Context#affectedState）在 #minecraft:dampens_vibrations（羊毛、地毯）里就不收，
// 方块被毁（Level#destroyBlock 发 BLOCK_DESTROY）带的正是这块羊毛 ----------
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
  ...[6.26, 6.33, 6.42, 6.5, 6.57].map((t) => ({ t, at: liPos(t), byPlayer: true, what: '李樱墙跑' })),
  { t: lowHit.t, at: lowHit.at, byPlayer: true, what: '炮撞矮墙' },
  ...craterCells(lowHit.at).map((at) => ({ t: lowHit.t, at, byPlayer: true, what: '炮撞矮墙的坑' })),
  { t: slabHit.t, at: slabHit.at, byPlayer: true, what: '炮撞顶板' },
  ...craterCells(slabHit.at).map((at) => ({ t: slabHit.t, at, byPlayer: true, what: '炮撞顶板的坑' })),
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
const wallCam = dollyShot(6.25, 6.95, { pos: g(-881.0, -48.7, 222.7), tgt: g(-886.0, -47.4, 215.2), lens: 18 }, { pos: g(-881.4, -48.5, 222.9), tgt: g(-885.8, -45.6, 216.4), lens: 18 });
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
  // 甩炮（用户 12-05：时间缩放敷衍，要编排分镜）：一镜一下来回，0.25～0.45 秒一切；南边的机位里他往画左跑
  // 追踪炮：他落地那块西南边贴地往上看（机位照原来，只摇到一半），他从半空落向 L1，三发从天上拐下来追他
  { name: '追踪炮', t0: 4.42, t1: 4.74, debrisCap: BLAST_DEBRIS_CAP, cam: dollyShot(4.42, 4.74, { pos: g(-866.0, -49.5, 221.6), tgt: g(-862.4, -45.0, 216.6), lens: 16 }, { pos: g(-866.1, -49.55, 221.7), tgt: g(-863.0, -47.0, 217.3), lens: 16 }) },
  // 撕羊毛：同一边推近到 L1（跟「追踪炮」拆成两镜，合 0.25～0.45 秒一切）：他落地一蹲、一发从画左擦着他头顶过去，
  //   他往画左一蹿，另一发从画右上扎进他刚离开的羊毛、撕碎了贴着地往画左追
  { name: '撕羊毛', t0: 4.74, t1: TAIL_CAM.t0, debrisCap: BLAST_DEBRIS_CAP, cam: glideShot(4.74, TAIL_CAM.t0, { pos: g(-866.3, -49.6, 221.8), tgt: g(-863.4, -48.9, 218.2), lens: 22 }, { pos: g(-866.5, -49.65, 221.9), tgt: g(-864.0, -49.0, 218.0), lens: 22 }) },
  // 炮追：跟在那发身后偏北一点半（正后头炮跟他叠成一团），苦力怕头在画左半、烟带往镜头左下拖，他在画中间一跳一跳，一落脚就被咬近一截、扭头瞟一眼
  { name: '炮追', ...TAIL_CAM, debrisCap: BLAST_DEBRIS_CAP, cam: smoothShot(TAIL_CAM.t0, TAIL_CAM.t1, (a) => {
    const p = m2.at(a), v = norm3(m2.vel(a));
    const north = norm3([v[1], -v[0], 0]);
    return { pos: add3(add3(add3(p, scale3(v, -2.0)), scale3(north, 1.6)), [0, 0, 0.5]), tgt: liChest(a), lens: 18 };
  }, { posSigmaSec: 0.06, posZSigmaSec: 0.08, dirSigmaSec: 0.1 }) },
  // 正面：他前头贴地往后拉，他冲着镜头跑、扭头往后瞟；身后贴着一发，上头两发交叉着追
  { name: '正面', ...FRONT_CAM, debrisCap: BLAST_DEBRIS_CAP, cam: glideShot(FRONT_CAM.t0, FRONT_CAM.t1, { pos: g(-883.6, -49.35, 217.0), tgt: g(-876.0, -47.7, 217.2), lens: 18 }, { pos: g(-886.0, -49.4, 217.3), tgt: g(-879.6, -47.9, 217.6), lens: 18 }) },
  // 擦身：东南边贴地近景，扑上来那发从他背上擦过去、冲过头斜着往上拉；他一个旋子往镜头左前方让开、落地
  { name: '擦身', ...GRAZE_CAM, debrisCap: BLAST_DEBRIS_CAP, cam: glideShot(GRAZE_CAM.t0, GRAZE_CAM.t1, { pos: g(-879.6, -49.55, 221.0), tgt: g(-881.8, -48.8, 217.9), lens: 17 }, { pos: g(-880.0, -49.5, 221.4), tgt: g(-883.0, -49.1, 219.8), lens: 17 }) },
  // 刘心忠：墙头他身后过肩（偏北、长焦：旋斩那几只恼鬼死后的白烟在他东南边，别进画），杖往前一戳、杖头一亮，远处三发一齐拐回来
  { name: '刘心忠', t0: GRAZE_CAM.t1, t1: 6.2, cam: glideShot(GRAZE_CAM.t1, 6.2, { pos: g(-859.2, -42.6, 212.2), tgt: g(-879.5, -47.4, 218.0), lens: 28 }, { pos: g(-859.4, -42.65, 212.3), tgt: g(-880.6, -47.6, 217.6), lens: 28 }) },
  // 上墙：东南边，他落到墙根、一发从画右俯冲下来擦着他脚后跟过去，他踩墙四步上去、后空翻，两发扎进墙在他脚下炸开（机位照原来，切进来早 0.05 秒看那一发进画）
  // 机位顺着视线往后退 2.5 格、镜头放宽：两发炮扎墙时同框看得见他离墙、墙开洞（看片乙 12-05）
  // 他踩墙往上起，看点七成五跟到他腰上、焦距 18 推到 26（原来看点只抬 2 格、焦距不动，后空翻那几帧他贴着画上沿、只占画高一成上下，
  //   混在往上崩的碎块里找不着，看片 12-05）
  { name: '上墙', t0: 6.2, t1: 6.95, debrisCap: BLAST_DEBRIS_CAP, cam: smoothShot(6.2, 6.95, (a) => {
    const c = wallCam(a), k = smoothstep01(win(a, 6.3, 6.6));
    return { ...c, tgt: lerpV(c.tgt, up(liPos(a), 0.9), 0.75 * k) as V3, lens: lerp(18, 26, k) };
  }, { dirSigmaSec: 0.12 }) },
  // 劈开：南边，他从最高点往镜头这边翻下来，第三发从西边兜回来，半空一刀劈开，两半从他两边往东飞，他落在镜头前的羊毛上、站稳甩刀
  //   （复看乙 M1：原来落地就切去「第三声」，那一镜前 0.8 秒空等尖啸）
  //   看点跟着他往下落（原来往 L2 上方推，落下来那 0.3 秒他掉出画下沿只露头顶，三看乙 Y5）；平滑视线消除落地瞬停角加速度尖峰
  { name: '劈开', t0: 6.95, t1: 8.2, debrisCap: BLAST_DEBRIS_CAP, cam: smoothShot(6.95, 8.2, (a) => {
    const k = smootherstep01(win(a, 6.95, 8.2));
    return { pos: lerpV(g(-882.4, -46.8, 224.6), g(-882.2, -47.9, 225.2), k) as V3, tgt: lerpV(C, up(liPos(a), 0.8), 0.4 + 0.4 * k) as V3, lens: 20 };
  }, { posSigmaSec: 0.08, dirSigmaSec: 0.16 }) },
  // 第三声（剧本收在这一镜，6-迫击炮 开头接着看 0.3 秒）：北边那只尖啸体东南边贴地，切进来时西边炸开那两半旁的感测体亮着，0.2 秒后尖啸体叫，
  //   一圈冲击环、声波环往上走；远处西边是他。
  //   慢慢推近尖啸体、不往上摇：尖啸体顶一直在画面下三分之一（看片乙 11：原来往上摇到天上那两团爆炸，尖啸体压到画底）
  { name: '第三声', t0: 8.2, t1: 99, debrisCap: BLAST_DEBRIS_CAP, cam: dollyShot(8.2, endA, { pos: g(-866.0, -50.0, 221.6), tgt: g(-869.4, -49.4, 218.2), lens: 18 }, { pos: g(-866.4, -49.95, 221.4), tgt: g(-869.3, -49.45, 218.0), lens: 18 }) },
];

// ---------- 戏自己配的光：刘心忠那一指杖头一亮、三发身上各一圈绿光往外扩（收到了、拐回来）；炮撕 L1 那一下地上一舔绿火 ----------
const FIRE_GREEN = hexRgb('#46ff3c'), FIRE_CORE = hexRgb('#d9ff9a');
const fxAt = (story: number): ScreenFx => {
  const a = actionTime(story - s0, stops);
  const glows: GlowItem[] = [], lights: FxLight[] = [];
  const g0 = a - GUIDE;
  if (g0 > -0.03 && g0 < 0.3) {
    const k = g0 < 0 ? (g0 + 0.03) / 0.03 : Math.exp(-g0 / 0.08);
    const head = liuStaffHead(liuAt(a));
    glows.push({ a: head, w: 0.25 + 0.45 * k, color: FIRE_CORE, alpha: 0.9 * k, hot: 0.6 }, { a: head, w: 0.5 + 0.9 * k, color: FIRE_GREEN, alpha: 0.45 * k });
    lights.push({ at: head, color: '#7dff5a', intensity: 28 * k, distance: 8 });
  }
  const r = a - (GUIDE + 0.05);
  if (r > 0 && r < 0.22)
    for (const path of [m1Path, m2Path, m3Path]) {
      const st = homingStateAt(path, a);
      if (st) glows.push({ a: st.p, w: 0.35 + 1.3 * (r / 0.22), color: FIRE_GREEN, alpha: 0.65 * (1 - r / 0.22) ** 2, shape: 'ring' });
    }
  const l0 = a - TEAR;
  if (l0 > -0.01 && l0 < 0.2) {
    const k = Math.exp(-Math.max(0, l0) / 0.07);
    glows.push({ a: up(L1, -0.85), w: 0.4 + 0.9 * k, color: FIRE_GREEN, alpha: 0.5 * k, bias: 0.6 });
    lights.push({ at: up(L1, -0.4), color: '#7dff5a', intensity: 16 * k, distance: 6 });
  }
  return { glows, lights };
};

export const times = { KICK, STRIKE, CRASH, SUMMON, LEAP, SPIN, STAMP, RISE, BACKHAND, THROW, LAND1, SPRINT0, LAUNCH, CUT, LAND2, endA };
/** 甩炮那一截配声（声音.ts）：炮擦身而过的几下（近的放重破空）、炮撕 L1、旋子、刘心忠那一指；动作秒 */
export const chaseSounds = {
  passes: [
    { t: 4.842, at: m1.at(4.842), near: true }, // m1 擦头顶（离头 0.3 格）
    { t: 5.496, at: m2.at(5.496), near: false }, // m2 咬到腿后头（0.7 格）
    { t: 5.696, at: m2.at(5.696), near: true }, // m2 从旋子背上擦过（0.5 格）
    { t: 6.254, at: m3.at(6.254), near: true }, // m3 擦着他过墙根（0.6 格）
    { t: 6.421, at: m1.at(6.421), near: false }, // m1 擦脚底扎矮墙（0.3 格，紧跟着炸）
  ],
  tear: { t: TEAR, at: L1 },
  xuanzi: { t: XUANZI.t0, at: runBounds[XZ].from },
  guide: { t: GUIDE, at: liuPos(GUIDE) },
};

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
  fx: fxAt,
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
