// 7-交手（合 1，第五轮重构，用户 12-04 第 4 / 5 / 7 / 8 / 9 条 + 拍板次元斩·甲 + 另 5928 去总血量）：
// - 反借刀与东逃：北墙顶刘心忠在监守者脚下 7m 逼仄对峙中瞥见西边 8 格高墙断梁上刚欲撤走的李樱（高墙严遮 #240 箱子 12 格，绝不知古卷），
//   甩出一发 112 m/s 高抛追踪迫击炮调虎离山，爆楼级 R=6.0 轰塌高墙断梁与 #240 半壁残屋 125 格（已变白空箱稳留断壁不浮空）；
//   监守者听声暴怒 23.4 m/s 西冲，北墙顶刘心忠和黄叛绝不西跑看戏，立刻转身沿北墙走道往东逃向竖井（段尾越过拱门废墟 x≈-835）。
// - 被迫自保 + 彻底删五连斩 + 次元斩·甲破局：李樱破烟落入北巷冲至开阔西巷，刚本能摸腰间传送石欲直接脱身，但 23.4 m/s 巨兽贯墙级撞穿南北拱墙 0.8s 扑脸、
//   按不满 1.6s 传送石，被迫拔刀硬架（纯防御、零伤害数字）滑退 5.2m → 103 m/s 爆发西北侧闪避开巨兽爆坑级砸地 →
//   启动拔刀剑原样次元斩·甲（R=3.8m 亮边暗蓝球 + 44 斩线 + 完整四段收刀「咔」顿 10 帧 + 4 道「绝」斩击环），强硬直震退巨兽 3.8m 至 W_END，
//   全段仅飘唯一大伤害数字 3791（无总血量框）→ 退定实测完好整格 LI_WARP，右手扣柄正面低姿戒备、左手腰侧前自然攥紧传送石起按 32 刻（PRESS_A=7.65），对上 8.05s 起蓄音爆。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { liuStaffMuzzle } from './杖头.ts';
import { smoothRigSpline, type Cam, type SplineKey } from '@engine/core/机位.ts';
import { clamp01, lerp, rad, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { sprintPose, sprintSteps, sprintStride } from '@库/角色/疾跑.ts';
import { onGround, pointAt } from '@库/角色/着地.ts';
import { forwardOf, movePoint, READY, rightOf, sumLayers, wardenChain, wardenStand, yawToward, type WardenMove, type WardenMoveFrame } from '@库/生物/监守者动作.ts';
import { wardenSprint } from '@库/生物/监守者疾冲.ts';
import { poseMove, wardenLeap, wardenPunch, wardenSonicBoom, wardenStagger, wardenTurn } from '@库/生物/监守者招式.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import { bladePoints } from '@库/特效/拔刀剑剑技/刀位.ts';
import { arcFromPoints, type SlashArc } from '@库/特效/拔刀剑剑技/斩击弧状态.ts';
import { flyHoming, homingStateAt, pathBlast } from '@库/特效/追踪弹道.ts';
import { sparksGlows, type SparkEmitter } from '@库/特效/火星.ts';
import { dustColors, dustJet, type Puff } from '@库/特效/烟尘计划.ts';
import { Glow } from '@库/特效/光片项.ts';
import { hexRgb, type GlowItem } from '@库/特效/命中火花状态.ts';
import { impaleArrowDir, planImpale } from '@库/特效/交锋.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { mixPose } from '../../古城戏台/古城戏.ts';
import { add3, arcMoveTimed, bump, dist3, holdAt, lerpV, lineMove, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { blade, lobCast, placePose, poses, sheathed, type BladeAim, type Pose } from '../动作/姿势库.ts';
import { buildKatanaSheathePlan } from '../动作/收刀.ts';
import { dollyShot, glideShot, smoothShot } from '../动作/镜头.ts';
import { easeSeams } from '../动作/去跳.ts';
import type { SpeedDashSpec } from '@库/特效/高速观感计划.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { storyAt } from '../时钟.ts';
import { handoffB3 } from './交接.ts';
import * as b9 from './09-借刀.ts';
import {
  BREACH_EAST_X,
  BREACH_WEST_X,
  BREACH_Z,
  breachBreaks,
  buildEastEscape12,
  clashLi,
  clashPoint,
  clashWarden,
  DECK_Z,
  LAND1,
  LI_WALL_START,
  liJcPos,
  liStand,
  slideStop,
  strideCycles,
  wardenEndPos,
  wardenSlamAt,
  wardenSlamPos,
  type ParkourTrack,
} from './合-走位.ts';
import { wardenStateOf } from './监守者帧.ts';
import { actionTime, screenTime, type ArrowState, type Beat, type BlockPos, type BreakDef, type EnvDef, type HitEvent, type HitStop, type HudState, type HuangPanState, type LiuState, type LiYingState, type ScreenFx, type WardenState } from './类型.ts';

const key = '7-交手';
const f = (n: number) => n / 60;
const SEC = 8.8;
const flat = (v: V3): V3 => norm3([v[0], v[1], 0]);
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];
const FLOOR_Z = G4(0, -51, 0)[2];
const ground = (p: V3): V3 => [p[0], p[1], FLOOR_Z];

// ---------- 起点（与交接.ts handoffB3.liYing = G4(-950.5, -42.0, 221.5) 严格对齐） ----------
const W0 = handoffB3.warden;
const hp0 = handoffB3.huangPan;
const liu0 = handoffB3.liuXinzhong;
const L0 = handoffB3.liYing;
const wallTop = lerpV(hp0, liu0, 0.5) as V3;

// ---------- 时刻（动作秒，endA = 8.80 - 39/60 = 8.15s） ----------
/** 镜「警觉」切入点（声音.ts 的头顶破空尖啸从这一刻响起） */
export const LOOK_SHOT = 1.42;
export const T = {
  lob: 0.733, // 刘心忠起杖甩炮（预备 8 帧 + 出手 5 帧 → 0.95s 出膛）
  release: 0.95,
  wTurn: 1.15, // 绿焰炮弹擦过头顶 5.5m 后小跳转身盯西
  liJump: 1.64, // 警觉蹬碎墙砖斜扑东北北巷
  mortarHit: 1.73, // 112 m/s 追踪炮爆楼级 R=6.0 轰塌高墙与 #240 半壁（顿 6 帧）
  wGo: 1.73, // 听见巨爆立刻怒吼压肩 23.4 m/s 西冲
  eastGo: 2.26, // 墙顶两人见怪物被引向西，立刻转身向东撤离（绝不看戏）
  liLand: 2.35, // 破烟翻跃落进北巷 LAND1
  liRun: 2.50, // 冲离坍塌碎石区至开阔西巷 clashLi
  liStop: 3.22, // 滑停到位
  warpReach: 3.25, // 左手本能探腰摸传送石欲直接脱身
  warpAbort: 3.52, // 东侧破墙震响骤逼（<0.8s 扑脸，按不满 1.6s），果断收石扣柄
  clash: 4.22, // 被迫居合硬架巨爪（纯防御、零伤害数字，顿 8 帧）
  slideEnd: 4.72, // 顺巨力向西滑退 5.2m 停脚，铲出两道火星沟
  slamGo: 4.66, // 监守者跨步跃扑爆坑砸地
  dodge0: 4.92, // 李樱提前 103 m/s 瞬身爆发西北侧闪（彻底删五连斩）
  dodge1: 5.035, // 0.115s 急刹落定 LI_JC 站位
  slam: 5.20, // 巨兽双拳爆坑砸塌刚才滑停处（实测精解对齐，顿 6 帧）
  jcDraw: 5.56, // 见巨兽拔爪又欲扑，拔刀一记起手横弧张开次元斩·甲
  jcArcEnd: 5.74,
  jcStart: 5.90, // 次元斩·甲 R=3.8m 空间球 + 44 斩线蓄势（buildSec=0.80s）
  jcPunch: 6.18, // 监守者拉拳欲扑，于 6.38s 被空间球死死锁滞
  jcFreeze: 6.38,
  sheathe0: 6.26, // 第 8 条完整四阶段收刀起点（血振 → 找鞘口 → 推刀入鞘 → 咔）
  click: 6.70, // 合锷「咔」+ 全球亮白巅峰（顿 10 帧）
  retreat0: 7.10, // 收刀后借势退定安全位 LI_WARP
  retreat1: 7.50,
} as const;
/** 镜「欲传受阻」切「贯墙破洞」比钻出拱墙西面早多少秒 */
const BREACH_CUT = 0.09;
/** 镜 14「抢窗按石」收尾机位：7-传送脱身 镜 1 从这里接着推（跨段同构图，机位不能跳） */
export const HOLD_SHOT_END = { pos: G4(-918.8, -47.4, 224.1), tgt: G4(-929.0, -49.7, 220.0), lens: 25 };
/** 次元斩·甲无 0.4s 延迟：停顿结束首帧即亮白炸开 + 4 道「绝」斩击环 + 震退 3.8m */
const T_BLAST = T.click + 0.001;
export const times = T;

// ---------- 112 m/s 高抛追踪迫击炮（高抛掠过监守者头顶 5.5m，命中高墙断梁与残屋东北角） ----------
const mortarAim = G4(-900.0, -35.0, 214.0);
export const mortarAt = G4(-949.5, -45.0, 222.5);
/** 04 交卷实测安全爆楼级炸屋球心：R=6.0 轰塌 125 格高墙+半壁残屋，距 #240 箱底 7.3m > 6.0m 绝不浮空 */
const HOUSE_BLAST_CENTER = G4(-948.5, -46.5, 224.0);

// ---------- 监守者动作链：站 → 小跳转西 → 23.4 m/s 贯墙级撞穿拱墙 → 被迫硬架略顶回 → 跃扑爆坑砸地 → 拉拳被次元斩·甲锁滞 → 震退 3.8m 至 W_END → 起蓄音爆 ----------
const wallEast = G4(BREACH_EAST_X, -51, BREACH_Z);
const wallWest = G4(BREACH_WEST_X, -51, BREACH_Z);
const wBend = G4(-873.5, -51, 217.2);
const startOf = (m: { at: (t: number) => WardenMoveFrame }, t: number) => {
  const fr = m.at(t);
  return { p: ground(fr.p), entityYaw: fr.entityYaw };
};
const whenWestOf = (m: WardenMove, x: number) => {
  let lo = m.t0, hi = m.t1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (m.at(mid).p[0] > x) lo = mid;
    else hi = mid;
  }
  return hi;
};

const e0 = yawToward(W0, wallTop);
const wStand = wardenStand({ p: W0, entityYaw: e0, t0: 0, t1: T.wTurn });
const wTurn = wardenTurn({ from: { p: W0, entityYaw: e0 }, toYaw: yawToward(W0, wBend), startSec: T.wTurn, sec: 0.26 });
const sprintRoute = [W0, wBend, wallEast, wallWest, clashWarden] as const;
// 按 T.wGo → T.clash 二分解出精确全速（贴近用户 12-04 拍板的 23.4 m/s），并同步定位撞墙东面 RAM_SEC
const RAM_SEC_GUESS = 3.63;
export const W_V = (() => {
  let lo = 21.5, hi = 25.5;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    const sp = wardenSprint({ path: [...sprintRoute], startSec: T.wGo, speed: mid, accelSec: 0.28, windupSec: 0.06, shoulder: { from: RAM_SEC_GUESS - 0.2, to: RAM_SEC_GUESS + 0.35 }, bumps: [{ sec: RAM_SEC_GUESS, slow: 0.25, dur: 0.15 }] });
    if (sp.t1 > T.clash) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
})();
const wSprintRaw = wardenSprint({ path: [...sprintRoute], startSec: T.wGo, speed: W_V, accelSec: 0.28, windupSec: 0.06 });
const RAM_SEC = whenWestOf(wSprintRaw, wallEast[0] + 0.4);
const wSprint = wardenSprint({
  path: [...sprintRoute],
  startSec: T.wGo,
  speed: W_V,
  accelSec: 0.28,
  windupSec: 0.06,
  shoulder: { from: RAM_SEC - 0.2, to: RAM_SEC + 0.38 },
  bumps: [{ sec: RAM_SEC, slow: 0.25, dur: 0.15 }],
});
if (Math.abs(wSprint.t1 - T.clash) > 1 / 60) throw new Error(`7-交手：监守者冲到 clashWarden 在 ${wSprint.t1.toFixed(3)}s，偏离 T.clash ${T.clash}`);
const wallWestA = whenWestOf(wSprint, wallWest[0]);
/** 钻出拱墙西面顿 9 帧的精确时刻（约 4.00s） */
const wallOutA = whenWestOf(wSprint, wallWest[0] + 1.2);
const moveA = wardenChain([wStand, wTurn, wSprint]);

// 被迫硬架略顶回 → 跨步小跃双拳爆坑级砸塌李樱刚才滑停地砖 → 起身拉拳欲再扑（在 T.jcFreeze 被空间球死死锁滞）
const recoil = wardenStagger({ from: { p: clashWarden, entityYaw: wSprint.end.entityYaw }, startSec: T.clash, kind: 'blast', push: [1, 0, 0], strength: 0.65, hitAt: clashPoint });
const slamLeapRaw = wardenLeap({ from: startOf(recoil, T.slamGo), to: wardenSlamAt, startSec: T.slamGo, slam: true, apex: 1.35, gravity: 62, crouchSec: 0.12 });
const slamEvSec = slamLeapRaw.events.find((e) => e.kind === 'slam')?.sec ?? T.slam;
// 把起跳时刻自动对齐让双拳砸地一毫秒不差落在 T.slam = 5.20s
const slamStartActual = T.slamGo + (T.slam - slamEvSec);
const slamLeap = wardenLeap({ from: startOf(recoil, slamStartActual), to: wardenSlamAt, startSec: slamStartActual, slam: true, apex: 1.35, gravity: 62, crouchSec: 0.12 });
const jcPunch = wardenPunch({ from: startOf(slamLeap, T.jcPunch), target: up(liJcPos, 1.25), startSec: T.jcPunch });
const moveB = wardenChain([recoil, slamLeap, jcPunch], 0.08);
const frozen = moveB.at(T.jcFreeze);
const frozenGround = ground(frozen.p);
/** 次元斩·甲球心：监守者被锁滞时的胸口略偏东，确保外扩风月牙与径向模糊不罩住画左收刀的李樱 */
const jcCenter = add3(movePoint(frozen, 'chest'), [0.35, 0, 0]);

// 震退 3.8m：从被锁滞位置精准震滑向东至 wardenEndPos (-921.0, -51, 221.5) 实测完好整格，供下段蓄音爆零悬空
const kbDelta = sub3(wardenEndPos, frozenGround);
const kbYaw = yawToward(wardenEndPos, liStand);
const kbFwdAxis = forwardOf(frozen.entityYaw);
const kbRightAxis = rightOf(frozen.entityYaw);
const kbFwdTotal = kbDelta[0] * kbFwdAxis[0] + kbDelta[1] * kbFwdAxis[1];
const kbSideTotal = kbDelta[0] * kbRightAxis[0] + kbDelta[1] * kbRightAxis[1];
const jcKnockback: WardenMove = poseMove({
  name: '次元斩震退',
  from: { p: frozenGround, entityYaw: frozen.entityYaw },
  startSec: T_BLAST,
  length: 0.96,
  feetFollow: 1,
  // 严格用监守者动作库的 forwardOf / rightOf 投影，确保精准直线向东落回 wardenEndPos
  fwd: (τ) => kbFwdTotal * (1 - Math.exp(-τ / 0.14)) / (1 - Math.exp(-0.96 / 0.14)),
  side: (τ) => kbSideTotal * (1 - Math.exp(-τ / 0.14)) / (1 - Math.exp(-0.96 / 0.14)),
  up: (τ) => 0.16 * Math.sin(Math.PI * clamp01(τ / 0.2)),
  yaw: (τ) => {
    const diff = (((kbYaw - frozen.entityYaw + 540) % 360) - 180);
    return diff * smoothstep01((τ - 0.55) / 0.35);
  },
  pose: (τ) => {
    const hitK = τ < 0.05 ? smoothstep01(τ / 0.05) : Math.exp(-(τ - 0.05) / 0.28) * (1 - smoothstep01((τ - 0.72) / 0.22));
    return sumLayers(READY, {
      body: { rot: [-32 * hitK, 14 * hitK, 12 * hitK] },
      head: { rot: [-42 * hitK, -12 * hitK, 16 * hitK] },
      right_arm: { rot: [-26 * hitK, 0, 56 * hitK] },
      left_arm: { rot: [-26 * hitK, 0, -56 * hitK] },
      right_tendril: { rot: [12 * hitK, 24 * hitK, 22 * hitK] },
      left_tendril: { rot: [12 * hitK, -24 * hitK, -22 * hitK] },
    });
  },
  props: (τ) => ({ hurt: τ < 0.09 ? 0.9 : τ < 0.26 ? 0.25 * (1 - (τ - 0.09) / 0.17) : 0, tendril: τ < 0.65 ? 0.85 : 0 }),
  keys: [{ name: '震退', τ: 0 }, { name: '稳住', τ: 0.96 }],
});
const wReadyBoom = wardenStand({ p: wardenEndPos, entityYaw: kbYaw, t0: jcKnockback.t1, t1: 8.05, lookAt: liStand });
/** 精确对接 7-传送脱身：段尾 endA = 8.15，BOOM_START = 8.05（蓄 0.10s 进下段，下段 fireA = 1.60s） */
const BOOM_START = 8.05;
/** 音爆打到的点：穿过李樱站位 LI_WARP 往西直贯西巷尾废墟 */
export const BOOM_TARGET = add3(add3(liStand, scale3(flat(sub3(liStand, wardenEndPos)), 2.2)), [0, 0, 0.35]);
export const wardenBoom = wardenSonicBoom({ from: { p: wardenEndPos, entityYaw: kbYaw }, target: BOOM_TARGET, startSec: BOOM_START });
const moveC = wardenChain([jcKnockback, wReadyBoom, wardenBoom]);
/** 供 7-传送脱身 续接监守者蓄音爆动作 */
export const wardenTail = moveC;

// ---------- 打击停顿（总计 6 + 9 + 8 + 6 + 10 = 39 帧 = 0.65s → endA = 8.150s 精确锁定！） ----------
const stops: HitStop[] = [
  { t: T.mortarHit, hold: f(6) },
  { t: wallOutA, hold: f(9) },
  { t: T.clash, hold: f(8) },
  { t: T.slam, hold: f(6) },
  { t: T.click, hold: f(10) },
];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);
if (Math.abs(endA - 8.15) > 1e-6) throw new Error(`7-交手：endA = ${endA.toFixed(4)} 不是 8.150`);
/** 李樱正面低姿戒备起按传送石（32 刻 = 1.60s → 进下段 warpA = 1.10s，比 fireA = 1.60s 早精准 0.50s 空巷缓冲！） */
export const PRESS_A = wardenBoom.fireSec - 0.5 - 1.6;
if (Math.abs(PRESS_A - 7.65) > 1e-6) throw new Error(`7-交手：PRESS_A = ${PRESS_A.toFixed(4)} 不是 7.650`);

const wardenMoveAt = (a: number): WardenMoveFrame => (a <= T.clash ? moveA.at(a) : a < T.jcFreeze ? moveB.at(a) : a < T_BLAST ? frozen : moveC.at(a));
const wGround = (a: number) => ground(wardenMoveAt(a).p);
const armsIn = (layer: WardenMoveFrame['props']['layer']) => {
  if (!layer) return layer;
  const roll = (d: (typeof layer)['right_arm'], lim: (z: number) => number) => (d?.rot ? { ...d, rot: [d.rot[0], d.rot[1], lim(d.rot[2])] as const } : d);
  return { ...layer, right_arm: roll(layer.right_arm, (z) => Math.min(z, 2)), left_arm: roll(layer.left_arm, (z) => Math.max(z, -2)) };
};
/** 仅次元斩·甲炸开变红受创（被迫硬架纯防御不变红、不出受伤哼声） */
const hurtAt = (a: number) => {
  const u = a - T_BLAST;
  if (u < 0) return 0;
  return u < 0.08 ? 0.9 : 0.25 * Math.max(0, 1 - (u - 0.08) / 0.14);
};
export const wardenAt = (a: number): WardenState => {
  const fr = wardenMoveAt(a);
  const claw = a >= T.clash - 0.13 && a <= T.clash + 1e-9 ? { 攻击: a - (T.clash - 0.13) } : {};
  // 次元斩·甲蓄势期触须狂闪、试图挣脱空间锁滞
  const jcLock = bump(a, T.jcStart, T.click);
  const props = {
    ...fr.props,
    ...claw,
    layer: a < T.wGo + 0.1 ? armsIn(fr.props.layer) : fr.props.layer,
    tendril: Math.max(fr.props.tendril ?? 0, 0.85 * bump(a, T.mortarHit, T.mortarHit + 0.55), 0.7 * jcLock),
  };
  return { ...wardenStateOf({ ...fr, props }, { hurt: hurtAt(a), heartbeatTicks: 10 }), sec: storyAt(key, a) };
};

// 承接 7-借刀 / 7-碎盾 钉在监守者胸口的白羽箭，直至次元斩·甲炸开震退时崩落消散
const chestImpale = planImpale({ sec: -10, at: [0, 0, 0], dir: b9.chestPin.dir, strength: 0 });
const arrowsAt = (a: number): ArrowState[] => (a < T_BLAST ? [b9.pinnedArrow(wardenMoveAt(a), b9.chestPin, (x) => impaleArrowDir(chestImpale, x), a)] : []);

// ---------- 李樱走位与动作（零五连斩 · 第 8 条完整四段收刀 · 正面低姿戒备握传送石） ----------
/** 侧闪落定发动次元斩·甲站位（较 liJcPos 略偏西 1.2m，距球心 6.8m > 5.8m 外扩风月牙半径，确保收刀身影清晰不糊） */
const liJcStand = G4(-931.0, -51.0, 219.6);
const LEAP1 = arcMoveTimed(L0, LAND1, T.liJump, T.liLand, 3.6);
const roll1 = G4(-942.8, -51.0, 216.2);
const rampRun = (from: V3, to: V3, t0: number, t1: number, ramp: number) => {
  const len = dist3(from, to);
  const v = len / (t1 - t0 - ramp / 2);
  const at = (t: number): V3 => {
    const u = Math.max(0, t - t0);
    const d = u < ramp ? (v * u * u) / (2 * ramp) : (v * ramp) / 2 + v * (u - ramp);
    return lerpV(from, to, Math.min(1, d / len)) as V3;
  };
  return { v, t0, t1, at, from };
};
const run1 = rampRun(roll1, clashLi, T.liRun, T.liStop, 0.1);
/** 提前 103 m/s 爆发西北侧闪避开巨兽爆坑砸地（指数爆发衰减曲线：起闪峰值瞬时速度 103 m/s，0.115s 内跨越贴地低弧急刹落定 liJcStand） */
const DODGE_K = 3.8;
const DODGE_DENOM = 1 - Math.exp(-DODGE_K);
const dodgeArc = {
  t0: T.dodge0,
  t1: T.dodge1,
  at: (t: number): V3 => {
    const u = clamp01((t - T.dodge0) / (T.dodge1 - T.dodge0));
    const s = (1 - Math.exp(-DODGE_K * u)) / DODGE_DENOM;
    const base = lerpV(slideStop, liJcStand, s) as V3;
    return [base[0], base[1], base[2] + 0.62 * 4 * u * (1 - u)];
  },
};
const liMove = moveTrack([
  holdAt(L0, 0, T.liJump),
  LEAP1,
  lineMove(LAND1, roll1, T.liLand, T.liRun, 'out'),
  run1,
  holdAt(clashLi, T.liStop, T.clash),
  lineMove(clashLi, slideStop, T.clash, T.slideEnd, 'out'),
  holdAt(slideStop, T.slideEnd, T.dodge0),
  dodgeArc,
  holdAt(liJcStand, T.dodge1, T.retreat0),
  lineMove(liJcStand, liStand, T.retreat0, T.retreat1, 'inOut'),
  holdAt(liStand, T.retreat1, endA),
]);
export const liPosAt = liMove.at;

// 右手扣刀柄 + 左手腰侧前自然攥紧传送石（第 5 / 9 条：正面低姿戒备，彻底废除旧版背手藏掖！）
// 右手只往里收 20°：收 54° 上臂插进身子 2.8 像素（姿势体检），同 姿势库 poses.iaiReady 的说明
export const HILT_GRIP: Pose = { pitch: -11, headPitch: 12, armR: 28, armRRoll: 20, armRYaw: 8, elbowR: 68, twist: 14, legR: 22, kneeR: 32, legL: -16, kneeL: 24 };
// 传送石握在胸前（原 elbowL 78 把晶石举到嘴边，看片丁 12-05 必改 7）
export const HAND_FRONT_WARP: Pose = { armL: 28, armLRoll: 22, elbowL: 58, armLYaw: 8 };

// 接入第 8 条共用完整四阶段收刀（血振 → 回引找鞘口 → 两段式推刀入鞘 → 合锷「咔」精确落在 T.click = 6.70s）
const sheathePlan = buildKatanaSheathePlan({
  chiburiStart: T.sheathe0,
  click: T.click,
  headYaw: -8,
  headPitch: 6,
  holdSec: 0.14,
  releaseSec: 0.24,
  endPose: { ...poses.tense, ...HILT_GRIP, armL: 16, armLRoll: 20, elbowL: 58 },
});

const yawEast = yawFromTo(clashLi, clashWarden);
const yawJump = yawFromTo(L0, LAND1);
const yawRun1 = yawFromTo(roll1, clashLi);
const yawFaceWFromJc = yawFromTo(liJcStand, wardenSlamPos);
const yawFaceWEnd = yawFromTo(liStand, wardenEndPos);

const liYawAt = (a: number) => {
  if (a < LOOK_SHOT) return yawFromTo(L0, W0);
  if (a < T.liJump) return lerp(yawFromTo(L0, W0), nearAngle(yawFromTo(L0, W0), yawJump), smoothstep01(win(a, LOOK_SHOT, T.liJump)));
  if (a < T.liLand) return yawJump;
  if (a < T.liRun) return lerp(yawJump, nearAngle(yawJump, yawRun1), smoothstep01(win(a, T.liLand, T.liRun)));
  const yr = nearAngle(yawJump, yawRun1);
  if (a < T.liStop) return yr;
  const ye = nearAngle(yr, yawEast);
  if (a < T.dodge0) return lerp(yr, ye, smoothstep01(win(a, T.liStop, T.liStop + 0.12)));
  const yDodge = nearAngle(ye, yawFromTo(slideStop, liJcStand));
  if (a < T.dodge1) return lerp(ye, yDodge, smoothstep01(win(a, T.dodge0, T.dodge0 + 0.06)));
  const yJc = nearAngle(yDodge, yawFaceWFromJc);
  if (a < T.retreat0) return lerp(yDodge, yJc, smoothstep01(win(a, T.dodge1 - 0.04, T.dodge1 + 0.1)));
  return lerp(yJc, nearAngle(yJc, yawFaceWEnd), smoothstep01(win(a, T.retreat0, T.retreat1)));
};

const iaiDraw: Pose = { pitch: -30, headPitch: 22, twist: -46, legR: 64, kneeR: 88, legL: -36, kneeL: 40, legRRoll: -8, legLRoll: -12, armR: 86, armRYaw: -64, armRRoll: 10, elbowR: 30, armL: 30, armLRoll: 30, elbowL: 60, headYaw: 30 };
// 高位横架：右手举到额前、刀身朝左前横在头和巨拳之间（原来平端在胸口，拳越过刀砸进头里，看片丁 12-05 必改 1）
const iaiHit: Pose = { pitch: -24, headPitch: 18, twist: 30, legR: 70, kneeR: 96, legL: -40, kneeL: 46, armR: 130, armRYaw: -10, armRRoll: 0, elbowR: 35, armL: -10, armLRoll: -30, elbowL: 30, headYaw: -18 };
const slideLow: Pose = { pitch: -30, headPitch: 26, squash: 0.94, legR: 44, kneeR: 110, legL: -10, kneeL: 70, legRRoll: -24, legLRoll: -24, armR: 70, armRYaw: 10, armRRoll: 16, elbowR: 30, armL: 52, armLRoll: 14, elbowL: 70, twist: 10 };
const ARM_R = ['armR', 'armRRoll', 'armRYaw', 'elbowR'];
const ARM_L = ['armL', 'armLRoll', 'armLYaw', 'elbowL'];
/** 去掉几个关节：这几个关节另用自己的关键帧排，不跟这一帧走 */
const without = (p: Pose, names: readonly string[]): Pose => Object.fromEntries(Object.entries(p).filter(([k]) => !names.includes(k))) as Pose;

/** 收石：左手从中止那一刻起这么久按到腰间，传送石跟着手到腰间才收掉 */
const STONE_STOW = 0.06;
const liTrack = poseTrack([
  // 0.00–1.42：高墙断梁半蹲收势冷眼瞥东
  { t: 0, pose: { ...poses.tense, pitch: -16, headPitch: 10, kneeR: 48, kneeL: 38, legR: 32, legL: -14 } },
  { t: LOOK_SHOT, pose: { ...poses.tense, pitch: -14, headPitch: 12, kneeR: 44, kneeL: 34, legR: 30, legL: -14 }, ease: 'linear' },
  // 1.42–1.64：耳畔尖啸，猛转头仰望东北上空绿焰并压低蹬砖
  { t: LOOK_SHOT + 0.1, pose: { ...poses.tense, pitch: -4, headPitch: 36, headYaw: -20, armR: 26, elbowR: 44, armL: 24, elbowL: 48 }, ease: 'out' },
  // 两手另排、不跟腿一起 snap：下蹲时往后摆，蹬地时 0.15 秒一路甩过头顶（近景，跟腿一起 snap 就是两拳一帧从垂着蹿到脸前，每帧 75°，看片 12-05）。
  //   右臂这一段 armRYaw 一直是 −64（轨上头一个写它的是交锋的 iaiDraw），armR 往后摆会斜着扫进后腰，所以右臂靠外展（roll 负）往后带
  { t: T.liJump - 0.075, pose: { armR: -4, armRRoll: -20, elbowR: 24, armL: -22, armLRoll: -10, elbowL: 26 } },
  { t: T.liJump - 0.03, pose: { ...without(poses.iaiReady, [...ARM_R, ...ARM_L]), pitch: -30, headPitch: 26, kneeR: 104, kneeL: 92, legR: 68, legL: 36 }, ease: 'in' },
  { t: T.liJump + 0.06, pose: { ...without(poses.airSpread, [...ARM_R, ...ARM_L]), pitch: -20, legR: 12, legL: -28, kneeR: 12, kneeL: 22 }, ease: 'snap' },
  { t: T.liJump + 0.075, pose: { armR: 146, armRRoll: 30, elbowR: 20, armL: 146, armLRoll: 30, elbowL: 20 } },
  { t: T.liJump + 0.28, pose: { ...poses.tuck }, ease: 'inOut' },
  { t: T.liLand - 0.14, pose: { ...poses.airSpread, pitch: -14, legR: 50, kneeR: 50, legL: 20, kneeL: 60 }, ease: 'inOut' },
  { t: T.liLand, pose: { ...poses.heroLand }, ease: 'in' },
  { t: T.liRun - 0.03, pose: { ...poses.iaiReady, pitch: -34 }, ease: 'inOut' },
  { t: T.liRun + 0.1, pose: { ...poses.dash }, ease: 'out' },
  // 3.22–3.52：站稳左手前探亮出传送石欲脱身（右臂自然垂放不挡视线） → 东侧破墙轰鸣逼近，果断收石按柄！
  { t: T.liStop, pose: { ...poses.tense, pitch: -12, headPitch: 8, legR: 24, kneeR: 36, legL: -14, kneeL: 26, armR: 12, armRRoll: 10, elbowR: 24 }, ease: 'out' },
  { t: T.warpReach + 0.08, pose: { ...poses.tense, pitch: -12, headPitch: 10, legR: 24, kneeR: 34, legL: -14, kneeL: 24, armR: 10, armRRoll: 12, elbowR: 22, armL: 30, armLRoll: 12, armLYaw: -6, elbowL: 46, headYaw: 6 }, ease: 'inOut' },
  { t: T.warpAbort - 0.02, pose: { ...poses.tense, pitch: -14, headPitch: 10, legR: 24, kneeR: 36, legL: -16, kneeL: 26, armR: 12, armRRoll: 12, elbowR: 24, armL: 32, armLRoll: 12, armLYaw: -6, elbowL: 44, headYaw: -8 }, ease: 'inOut' },
  // 左手攥着传送石按回腰间、石头到腰间才收掉（见 handL），再去扣鞘：不在胸前一帧没了（看片 12-05）
  { t: T.warpAbort + STONE_STOW, pose: { armL: 10, armLRoll: 0, elbowL: 40 }, ease: 'out' },
  { t: T.warpAbort + 0.12, pose: { ...without(poses.iaiReady, ARM_L), pitch: -22, headPitch: 18, kneeR: 66, kneeL: 48 }, ease: 'snap' },
  { t: T.warpAbort + 0.16, pose: { armL: poses.iaiReady.armL, armLRoll: poses.iaiReady.armLRoll, elbowL: poses.iaiReady.elbowL } },
  // 4.22：仓促居合横架巨爪 → 滑退 5.2m
  { t: T.clash - f(5), pose: iaiDraw, ease: 'inOut' },
  { t: T.clash, pose: iaiHit, ease: 'linear' },
  { t: T.clash + 0.08, pose: slideLow, ease: 'out' },
  { t: T.slideEnd, pose: { ...slideLow, pitch: -22 }, ease: 'out' },
  // 4.90–5.14：西北 30+ m/s 贴地侧闪避砸地
  { t: T.dodge0, pose: { ...poses.iaiReady, pitch: -32, kneeR: 96, kneeL: 72 }, ease: 'in' },
  { t: T.dodge0 + 0.06, pose: { ...poses.dash, pitch: -38, armR: 64, armRYaw: 24, elbowR: 16, ground: 0 }, ease: 'snap' },
  { t: T.dodge1, pose: { ...poses.heroLand, armR: 72, armRYaw: 36, elbowR: 14, twist: 20 }, ease: 'in' },
  // 5.56–5.74：起手凌厉一记拔刀横弧，张开次元斩·甲空间球
  { t: T.jcDraw, pose: { ...poses.iaiReady, pitch: -22, twist: -48, armR: 90, armRYaw: -72, elbowR: 32, headYaw: 28 }, ease: 'inOut' },
  // 横弧收尾少往对侧带（扭身 30、上臂转 44、略抬）：带到 44／72，右上臂、前臂插进身子 2.7～3.1 像素、肩水平内收 161°（姿势体检）
  { t: T.jcArcEnd, pose: { pitch: -16, twist: 30, armR: 94, armRRoll: 0, armRYaw: 44, elbowR: 4, armL: -20, armLRoll: -20, elbowL: 30, headYaw: -26, legR: 38, kneeR: 46, legL: -22, kneeL: 24 }, ease: 'linear' },
  { t: T.jcStart + 0.18, pose: { pitch: -12, twist: 30, armR: 76, armRYaw: 34, elbowR: 18, legR: 28, kneeR: 34, legL: -18, kneeL: 22 }, ease: 'out' },
  // 6.26–7.08：第 8 条完整四阶段收刀（sheathePlan.keys 内部无缝衔接两骨解析 IK）
  ...sheathePlan.keys,
  // 7.10–8.15：借势退定 LI_WARP，右手扣刀柄、正面低姿戒备，左手腰侧前自然攥紧传送石起按 32 刻
  { t: T.retreat1, pose: { ...poses.tense, ...HILT_GRIP, armL: 24, armLRoll: 18, elbowL: 64 }, ease: 'inOut' },
  { t: PRESS_A, pose: { ...poses.tense, ...HILT_GRIP, ...HAND_FRONT_WARP }, ease: 'inOut' },
  { t: endA, pose: { ...poses.tense, ...HILT_GRIP, ...HAND_FRONT_WARP, pitch: -13, kneeR: 36, kneeL: 28 }, ease: 'inOut' },
]);

// 撑地不到 3 帧就不屈膝缓冲、不蹬直（疾跑.ts 的 shortStanceSec，同 起-姿势.ts）：原来每一落步膝一帧 112 → 141 → 115、另一条 75 → 12 → 67 一闪（姿势体检）
const LI_SPRINT = { crouch: 0.6, burst: 1, shortStanceSec: 3 / 60 };
// 摆动腿的膝只压 45° 以上那截，峰值 143 → 110：方块腿折过 110～115 小腿就埋进大腿（.agents/memory/画面/方块人姿势.md），膝每步甩过 140 再落回来就是一步抽一下
//   （姿势体检超出活动度、一闪而过，用户 12-05 要像真人）。45° 以下不动（撑地的腿在 16～32），落脚、脚步声照旧
const SWING_KNEE_FROM = 45;
const swingKnee = (knee = 0) => (knee <= SWING_KNEE_FROM ? knee : SWING_KNEE_FROM + (knee - SWING_KNEE_FROM) * ((110 - SWING_KNEE_FROM) / (143 - SWING_KNEE_FROM)));
const leap1Flip = (a: number) => (a > T.liJump && a < T.liLand ? 360 * smoothstep01(win(a, T.liJump + 0.1, T.liLand - 0.16)) : 0);

const bladeAt = (a: number): BladeAim => {
  if (a < T.clash - f(5)) return sheathed;
  if (a < T.clash) return { drawn: true, angle: lerp(270, 290, (a - (T.clash - f(5))) / f(5)), side: lerp(-100, -60, (a - (T.clash - f(5))) / f(5)) };
  if (a < T.clash + 0.12) return { drawn: true, angle: lerp(290, blade.guard.angle, win(a, T.clash, T.clash + 0.12)), side: lerp(-60, blade.guard.side, win(a, T.clash, T.clash + 0.12)) };
  if (a < T.jcDraw) return blade.guard;
  if (a < T.jcArcEnd) return { drawn: true, angle: 270, side: lerp(102, -104, (a - T.jcDraw) / (T.jcArcEnd - T.jcDraw)) };
  if (a < T.sheathe0) return { drawn: true, angle: lerp(270, 162, smoothstep01(win(a, T.jcArcEnd, T.sheathe0))), side: lerp(-104, 12, smoothstep01(win(a, T.jcArcEnd, T.sheathe0))) };
  return sheathePlan.bladeAt(a);
};

export const liYingAt = (a: number): LiYingState => {
  const p = liMove.at(a);
  const yaw = liYawAt(a);
  const keyed = placePose(liTrack(a), p, yaw);
  let pose = keyed;
  if (a >= T.liRun && a < T.liStop) {
    const k = smoothstep01(win(a, T.liRun, T.liRun + 0.06)) * (1 - smoothstep01(win(a, T.liStop - 0.08, T.liStop)));
    if (k > 0) {
      const sprint = sprintPose(p, yaw, dist3(run1.from, p) / sprintStride(run1.v), run1.v, LI_SPRINT);
      const legs = { ...sprint, kneeR: swingKnee(sprint.kneeR), kneeL: swingKnee(sprint.kneeL) };
      const mixed = mixPose(keyed, legs, k);
      pose = { ...mixed, loc: lerpV(keyed.loc, legs.loc, k) as V3, armR: lerp(keyed.armR ?? 0, legs.armR ?? 0, k * 0.5), armL: lerp(keyed.armL ?? 0, legs.armL ?? 0, k * 0.4) };
    }
  }
  const air = (a > T.liJump && a < T.liLand) || (a > T.dodge0 && a < T.dodge1);
  const inSheathe = a >= T.sheathe0 - 0.02 && a <= sheathePlan.marks.releaseEnd + 0.04;
  return {
    pose: { ...pose, yaw, pitch: (pose.pitch ?? 0) + leap1Flip(a), ...(air ? { ground: 0 } : {}) },
    blade: bladeAt(a),
    sheathing: inSheathe ? sheathePlan.timing : undefined,
    trail: [{ start: sheathePlan.trail.start, end: sheathePlan.trail.end }],
    afterimage: (a > T.liJump + 0.04 && a < T.liStop - 0.04) || (a >= T.dodge0 && a <= T.dodge1 + 0.04) ? 'highSpeed' : false,
    // 3.25–3.52s 探手摸出传送石一瞬 + 7.65s 起正面低姿戒备握紧传送石读条
    handL: (a >= T.warpReach && a <= T.warpAbort + STONE_STOW) || a >= PRESS_A - 0.05 ? 'warp' : undefined,
  };
};

// ---------- 北墙顶追兵：逼仄屏息 → 甩炮调虎离山 → 立刻转身沿北墙向东撤离（绝不西跑看戏！） ----------
export const hpEastEscape = buildEastEscape12(hp0, T.eastGo, 0.05);
export const liuEastEscape = buildEastEscape12(liu0, T.eastGo + 0.08, -0.05);

const runnerPose = (track: ParkourTrack, a: number, vRef: number, height: number) => {
  const p = track.at(a);
  const yaw = track.yaw(a);
  const air = track.air(a);
  if (air >= 0) {
    const j = poseTrack([
      { t: 0, pose: { ...poses.dash, pitch: -20 } },
      { t: 0.35, pose: { ...poses.leap, pitch: -10 }, ease: 'out' },
      { t: 0.8, pose: { ...poses.airSpread, pitch: -16, legR: 46, kneeR: 50 }, ease: 'inOut' },
      { t: 1, pose: { ...poses.dash, pitch: -26 }, ease: 'inOut' },
    ])(air);
    return { ...placePose(j, p, yaw), ground: air < 0.04 || air > 0.96 ? 1 : 0 };
  }
  return sprintPose(p, yaw, strideCycles(track, a, vRef), Math.max(4.5, track.speed(a)), { height });
};

const huangPanRaw = (a: number): HuangPanState => {
  if (a < T.eastGo) {
    // 墙头压低屏息，炮出膛后目光随绿焰掠西，随后听刘心忠招呼起身转身往东
    const yaw = lerp(yawFromTo(hp0, W0), nearAngle(yawFromTo(hp0, W0), yawFromTo(hp0, mortarAt)), smoothstep01(win(a, T.release, T.release + 0.35)));
    const crouchK = 1 - smoothstep01(win(a, T.eastGo - 0.2, T.eastGo));
    const pose = drawBowPose(hp0, yaw, 0, lerp(-26, -6, 1 - crouchK), 0.12);
    return { pose: onGround({ ...pose, pitch: lerp(-10, -24, crouchK), legR: lerp(14, 46, crouchK), kneeR: lerp(16, 62, crouchK), legL: lerp(-2, 18, crouchK), kneeL: lerp(12, 42, crouchK) }, DECK_Z), bowPull: 0 };
  }
  return { pose: runnerPose(hpEastEscape, a, 10, 1.875), bowPull: 0, afterimage: false };
};
// 转身东撤那一下从墙头压低缓进跑步，朝向也跟着 0.12 秒转过去（原来一帧换：左膝一帧折 92°、两肘甩 85°，人一帧转 170°、脚在地上拧着滑，姿势体检）
export const huangPanAt = easeSeams(huangPanRaw, [{ t: T.eastGo, yaw: true, dur: 0.12 }]);

const lob = lobCast(T.lob);
const liuLobTrack = poseTrack([
  // 墙头压低：两腿比原来各往前 8°（屁股往后坐），原来上身前压 22°、重心落在脚尖前 0.15 格（姿势体检：重心出脚，用户 12-05 要像真人）
  { t: 0, pose: { ...poses.tense, pitch: -22, legR: 44, kneeR: 48, legL: 18, kneeL: 34, armR: 46, elbowR: 36 } },
  { t: T.lob - 0.1, pose: { ...poses.castForward, pitch: -14 }, ease: 'inOut' },
  ...lob.keys,
  // 2.18s 见监守者向西狂冲，抬左手急召黄叛立刻往东撤
  { t: 2.18, pose: { ...poses.tense, pitch: -10, armR: 48, armL: 84, armLRoll: -18, elbowL: 24, twist: -22 }, ease: 'out' },
  { t: T.eastGo + 0.08, pose: { ...poses.tense, pitch: -16, armR: 36, armL: 26 }, ease: 'inOut' },
]);
const liuRaw = (a: number): LiuState => {
  if (a < T.eastGo + 0.08) {
    const yaw = lerp(yawFromTo(liu0, mortarAim), nearAngle(yawFromTo(liu0, mortarAim), yawFromTo(liu0, hp0)), smoothstep01(win(a, 2.05, T.eastGo)));
    return { pose: onGround(placePose(liuLobTrack(a), liu0, yaw), DECK_Z, 1.95) };
  }
  return { pose: runnerPose(liuEastEscape, a, 10, 1.95), afterimage: false };
};
// 同黄叛（原来左膝一帧折 86°）
export const liuAt = easeSeams(liuRaw, [{ t: T.eastGo + 0.08 }]);
// 追踪炮从杖头出（戏/杖头.ts，出手那一刻的姿势；用户 12-05：法术该从杖头发，原来是估的定点）：要 liuAt，所以挪到它后面
const mortarFrom = liuStaffMuzzle(liuAt(T.release));
const MORTAR_V = (() => {
  const dir = norm3(sub3(mortarAim, mortarFrom));
  let lo = 95, hi = 135;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const p = flyHoming({ from: mortarFrom, dir, launchSec: T.release, target: () => mortarAt, speed: mid, maxTurnDegPerSec: 220, seed: 1210 });
    if (p.end.sec > T.mortarHit) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
})();
const mortarPath = flyHoming({ from: mortarFrom, dir: norm3(sub3(mortarAim, mortarFrom)), launchSec: T.release, target: () => mortarAt, speed: MORTAR_V, maxTurnDegPerSec: 220, seed: 1210 });
if (Math.abs(mortarPath.end.sec - T.mortarHit) > 0.012) throw new Error(`7-交手：追踪炮 ${mortarPath.end.sec.toFixed(3)}s 打中，偏离 T.mortarHit ${T.mortarHit}`);
const mortarBlast = pathBlast(mortarPath) ?? { at: mortarAt, sec: T.mortarHit, size: 5.0, seed: 1210, cause: 'hit' as const };
const blastAt = mortarBlast.at;

// ---------- 事件：爆楼炸屋 125 格 · 贯墙破拱墙 · 被迫硬架 · 爆坑砸地 · 次元斩·甲爆发 ----------
const west = flat(sub3(wallWest, wallEast));
const hits: HitEvent[] = [
  // 反借刀追踪炮爆楼炸屋：crater 压小交由下方精确球心 HOUSE_BLAST_CENTER R=6.0 执行 125 格崩塌（严保 #240 箱底不浮空）
  { t: mortarBlast.sec, at: blastAt, kind: 'explosion', strength: 2.4, look: { tier: 'mountain', size: 5.0, crater: 0.1, trails: 0.55 } },
  { t: T.liLand, at: LAND1, kind: 'land', strength: 0.9 },
  { t: RAM_SEC, at: G4(-908, -48.6, BREACH_Z), kind: 'wall', strength: 2.5, dir: west },
  // 钻出西面破口：扭曲压 0.5 避免透镜球糊住钻墙黑影，由 breachLight 暖光照亮满屏深板岩碎块
  { t: wallOutA, at: up(wallWest, 1.6), kind: 'wall', strength: 2.2, dir: west, look: { shock: 0.5 } },
  // 被迫居合硬架巨爪（纯防御，零伤害数字，大扇火花 + 推开感）
  { t: T.clash, at: clashPoint, kind: 'clash', strength: 2.3, push: [-1, 0, 0.1], dir: [-1, 0, 0.1] },
  // 监守者爆坑砸塌滑停地砖
  { t: T.slam, at: wardenSlamAt, kind: 'hammer', strength: 2.2, dir: [0, 0, -1] },
];

const slideFoot = (side: number) => ({ from: add3(clashLi, [0, side, -0.5]), to: add3(slideStop, [1.1, side, -0.5]) });
const breaks: BreakDef[] = [
  // 1. 04 交卷实测安全球心 (-948.5, -46.5, 224.0) R=6.0 爆楼级轰塌 125 格高墙断梁与 #240 残屋半壁（距箱底 7.3m > 6.0m 零浮空）
  {
    t: mortarBlast.sec,
    kind: 'sphere',
    center: HOUSE_BLAST_CENTER,
    radius: 6.0,
    preset: 'mortarBig',
    verticalScale: 0.85,
    maxDebris: 240,
    chips: 620,
    particles: 650,
    fling: { push: 16, spread: 10, lift: 9 },
    trails: { count: 48, includeDebris: true, color: [1, 0.84, 0.42] },
    seed: 1201,
  },
  // 2. 监守者 23.4 m/s 贯墙级撞穿南北拱墙（连拱顶走道 y=-46..-45 与悬挂灵魂灯笼一并轰塌清净，避免后续远望烟海残留半空浮空拱石桥）
  ...breachBreaks({ from: wGround(RAM_SEC), to: wallWest, t0: RAM_SEC, t1: wallWestA }, G4(BREACH_WEST_X + 0.2, -51, BREACH_Z), { seed: 1202, push: [-1, 0, 0.18], maxDebris: 280, tier: 'mountain', breachRadius: 3.1, breachHeight: 7.6 }, [-1.0]),
  {
    t: RAM_SEC,
    kind: 'capsule',
    from: G4(BREACH_EAST_X + 0.5, -45.6, BREACH_Z),
    to: G4(BREACH_WEST_X - 0.5, -45.6, BREACH_Z),
    t1: wallWestA,
    radius: 4.1,
    height: 3.8,
    rimTilt: false,
    maxDebris: 55,
    chips: 120,
    dust: 0,
    push: [-1, 0, 0.15],
    seed: 1209,
  },
  // 2b. 撞墙那两下打中处撞出大洞（第五轮打中冒在拱洞半空，离最近的实心 2.1～2.2 格、那几格没碎；撞了没碎清单 12-05）：
  //     东面压肩撞上的柱脚、西面钻出时脚下的地砖跟着崩，拱顶走道已由上面的胶囊清掉，不留浮空柱头
  { t: RAM_SEC, kind: 'sphere', center: G4(-908.3, -49.2, BREACH_Z), radius: 2.8, push: [-1, 0, 0.2], scaleMode: 'mountain', maxDebris: 70, chips: 160, dust: 0.6, seed: 1231 },
  { t: wallOutA, kind: 'sphere', center: add3(up(wallWest, 1.0), [-0.4, 0, 0]), radius: 2.4, verticalScale: 0.75, push: [-1, 0, 0.25], scaleMode: 'mountain', maxDebris: 50, chips: 140, dust: 0.5, seed: 1232 },
  // 3. 被迫硬架滑退 5.2m 双脚铲出火星沟（收在停脚东 1.1m 处，绝不碰 LI_WARP）
  ...[-0.6, 0.6].map((side, i): BreakDef => ({ t: T.clash + 0.02, kind: 'capsule', ...slideFoot(side), t1: T.slideEnd - 0.16, radius: 0.42, height: 0.7, seed: 1203 + i, maxDebris: 24 })),
  // 4. 监守者爆坑级砸地坑（坑半径严控 ≤ 2.1m + 宽 1.5m 坑沿压斜翘块，距 LI_WARP 3.71m / W_END 5.25m 绝不挖空后段脚底）
  {
    t: T.slam,
    kind: 'sphere',
    center: add3(wardenSlamAt, [0, 0, -0.3]),
    radius: 2.1,
    verticalScale: 0.58,
    preset: 'wardenSlam',
    maxDebris: 150,
    chips: 420,
    rimTilt: { width: 1.5, maxDeg: 28 },
    seed: 1205,
  },
  // 5. 次元斩·甲「咔」后爆坑级碎块飞溅（不冒灰尘盖 4 道「绝」斩击环；距 W_END 4.0m / LI_WARP 4.6m 绝不挖空脚底）
  {
    t: T_BLAST + 0.015,
    kind: 'sphere',
    center: G4(-925.0, -51.2, 221.5),
    radius: 2.15,
    verticalScale: 0.55,
    scaleMode: 'mountain',
    maxDebris: 150,
    chips: 420,
    dust: 0,
    // 第六轮只加拖尾：碎块飞得更远更高试过，一块落不下来挡在段尾李樱身前（静帧 527）
    fling: { push: 15, spread: 10, lift: 11 },
    rimTilt: { width: 1.2, maxDeg: 24 },
    trails: { count: 56, includeDebris: true, color: [0.58, 0.88, 1.0] },
    seed: 1208,
  },
];

// 脚步与环境交互
const wSteps = wSprint.events.flatMap((e) => (e.kind === 'footfall' && !(e.p[0] < wallEast[0] && e.p[0] > wallWest[0] - 0.5) ? [{ t: e.sec, at: e.p, dir: e.dir }] : []));
const wHops = wTurn.events.flatMap((e) => (e.kind === 'land' ? [{ t: e.sec, at: e.p, force: e.force }] : []));
const liSteps = sprintSteps((t) => ({ loc: run1.at(t), yaw: liYawAt(t), cycles: dist3(run1.from, run1.at(t)) / sprintStride(run1.v), v: run1.v, opts: LI_SPRINT }), run1.t0, run1.t1 - 0.04);
const deckSteps = (track: ParkourTrack, vRef: number, height: number) =>
  sprintSteps((t) => ({ loc: track.at(t), yaw: track.yaw(t), cycles: strideCycles(track, t, vRef), v: Math.max(4.5, track.speed(t)), opts: { height } }), track.t0, Math.min(track.t1, endA)).filter((st) => track.air(st.t) < 0);
const pursuerSteps = [...deckSteps(hpEastEscape, 10, 1.875), ...deckSteps(liuEastEscape, 10, 1.95)].sort((x, y) => x.t - y.t);
const env: EnvDef[] = [
  { kind: 'landing', t: T.liLand, at: LAND1, strength: 1.4, cracks: false, seed: 1213 },
  { kind: 'smash', t: T.slam, at: wardenSlamAt, radius: 1.6, strength: 1.4, cracks: false, seed: 1225 },
  ...wHops.map((h, i): EnvDef => ({ kind: 'landing', t: h.t, at: h.at, strength: h.force, cracks: false, seed: 1217 + i })),
  ...(wSteps.length ? [{ kind: 'steps' as const, t: wSteps[0]!.t, steps: wSteps, strong: true, by: '监守者' as const, seed: 1215 }] : []),
  ...(liSteps.length ? [{ kind: 'steps' as const, t: liSteps[0]!.t, steps: liSteps, strong: true, by: '人' as const, seed: 1216 }] : []),
  ...(pursuerSteps.length ? [{ kind: 'steps' as const, t: pursuerSteps[0]!.t, steps: pursuerSteps, by: '人' as const, seed: 1221 }] : []),
];

// 全段唯一大伤害数字 3791（无任何总血量框，界面.ts 也已强制隐藏 7-交手 Jade；锚点略偏东确保在镜 13 正中清晰弹出、切镜 14 越肩后不残留在右上角边缘）
export const dimensionDamage = 3791;
const damage = [{ t: T_BLAST + 0.04, amount: dimensionDamage, at: add3(up(wardenEndPos, 2.75), [0.8, 0.2, 0]), crit: true }];
const hud = (): HudState => ({});

// ---------- 拔刀剑剑技：被迫硬架弧 + 起手横弧 + 拔刀剑原样次元斩·甲（R=3.8m + 高对比度菲涅尔外轮廓壳） ----------
const tipAt = (t: number) => bladePoints(liYingAt(t).pose, bladeAt(t)).tip;
// 硬架那一刀的刀光：绕架住那一刻的刀根画、外半径取刀长的 1.2 倍（弧带落在刀身外半截、刀尖再出去一点，只有刀长太细看不见），从 5 帧前的刀身方向扫到架住那一刻的刀身方向，弧的收尾就是刀这一刻的位置、拳砸上来的地方，
//   扫的方向就是刀真走的方向（从下往上迎拳）。原来用刀尖三点的外接圆放大 1.3 倍、最小 1.4 格，弧被推到刀下面一截，看着像刀砍到下面、白光却冒在上面（用户 12-05 发布版 4379）
const guardArc = (): SlashArc => {
  const [t0, t1] = [T.clash - f(5), T.clash];
  const b0 = bladePoints(liYingAt(t0).pose, bladeAt(t0));
  const b1 = bladePoints(liYingAt(t1).pose, bladeAt(t1));
  const d0 = norm3(sub3(b0.tip, b0.root));
  const d1 = norm3(sub3(b1.tip, b1.root));
  const n = norm3([d0[1] * d1[2] - d0[2] * d1[1], d0[2] * d1[0] - d0[0] * d1[2], d0[0] * d1[1] - d0[1] * d1[0]]);
  const cos = Math.max(-1, Math.min(1, d0[0] * d1[0] + d0[1] * d1[1] + d0[2] * d1[2]));
  return { sec: t0, center: b1.root, normal: n, from: d0, sweepDeg: (Math.acos(cos) * 180) / Math.PI, radius: 1.2 * dist3(b1.tip, b1.root), sweepSec: f(5), intensity: 1.0, seed: 1220 };
};
const swordArts: SwordArt[] = [
  { kind: 'arc', arc: guardArc() },
  { kind: 'arc', arc: arcFromPoints(T.jcDraw, tipAt(T.jcDraw), tipAt((T.jcDraw + T.jcArcEnd) / 2), tipAt(T.jcArcEnd), { radiusScale: 1.35, minRadius: 1.5, sweepSec: T.jcArcEnd - T.jcDraw, intensity: 0.95, seed: 1225 }) },
  // 球半径收敛至 3.2m（仍完整罩住 2.9m 监守者，同时压小外扩风月牙与径向模糊半径，避免糊住画左收刀李樱）
  { kind: 'jc', jc: { sec: T.click, center: jcCenter, radius: 3.2, buildSec: 0.8, variant: 'A', rimContrast: true, seed: 1230 } },
];

// ---------- 超高速观感：监守者 23.4 m/s 西冲破风 + 李樱 103 m/s 爆发西北侧闪破风 ----------
const speedDashes: SpeedDashSpec[] = [
  {
    t0: T.wGo + 0.1,
    t1: T.clash - 0.04,
    posAt: (t) => up(wGround(t), 1.6),
    minSpeed: 18,
    fullSpeed: 30,
    style: 'warden',
    cone: { radius: 2.1, length: 5.2, rings: 2, opacity: 0.52 },
    streaks: { count: 28, radiusRange: [1.6, 4.2], length: 1.0, alpha: 0.65 },
    ribbon: false,
    seed: 1261,
  },
  {
    t0: T.dodge0,
    t1: T.dodge1,
    posAt: (t) => up(liMove.at(t), 1.0),
    minSpeed: 24,
    fullSpeed: 105,
    style: 'wind',
    cone: { radius: 1.35, length: 4.2, rings: 3, opacity: 0.85 },
    streaks: { count: 32, radiusRange: [0.8, 3.0], length: 1.05, alpha: 0.9 },
    ribbon: { lengthSec: 0.11, width: 0.38, opacity: 0.85 },
    seed: 1262,
  },
];

// ---------- 戏自配光、火星与烟尘（故事秒） ----------
const storyOfA = (a: number) => storyAt(key, screenTime(a, stops));
// 承组留在场子地面的旧羊毛（监守者西冲撞碎，彻底删除旧版炸 #240 羊毛罩的 woolHit！）
const smashedWool = ([[48, [-873, -51, 216]], [47, [-872, -51, 217]], [63, [-878, -51, 217]], [68, [-882, -51, 217]], [68, [-879, -51, 219]], [78, [-884, -51, 218]], [94, [-890, -51, 219]]] as const).map(([fr, cell]) => ({
  t: T.wGo + (fr / 60 - 0.5),
  cell: [...cell] as BlockPos,
}));

// 滑退 5.2m 两脚各拖一溜火星与橙火光
const dragS0 = storyOfA(T.clash + 1e-6);
const dragS1 = storyOfA(T.slideEnd);
const dragN = norm3([slideStop[1] - clashLi[1], -(slideStop[0] - clashLi[0]), 0]);
const dragFeet = [1, -1].map((k) => ({ from: add3(clashLi, [dragN[0] * 0.55 * k, dragN[1] * 0.55 * k, 0.02]), to: add3(slideStop, [dragN[0] * 0.55 * k, dragN[1] * 0.55 * k, 0.02]) }));
const dragV0 = (2 * dist3(clashLi, slideStop)) / (T.slideEnd - T.clash);
const dragSparks: SparkEmitter[] = dragFeet.map((ft, i) => ({
  sec: dragS0,
  at: ft.from,
  to: ft.to,
  emitSec: dragS1 - dragS0,
  emitPath: 'decel',
  count: 200,
  dir: norm3(add3(norm3(sub3(ft.from, ft.to)), [0, 0, 0.75])),
  spread: 34,
  speed: [2.5, 4 + 0.45 * dragV0],
  drag: 4,
  gravity: 16,
  ground: FLOOR_Z,
  bounce: 0.3,
  life: [0.16, 0.42],
  ember: [0.25, 0.55],
  width: 0.013,
  heat: 0.95,
  seed: 1240 + i,
}));
const dragDust: Puff[] = dragFeet.flatMap((ft, i) => {
  const len = dist3(ft.from, ft.to);
  const back = norm3(sub3(ft.from, ft.to));
  const out: Puff[] = [];
  for (let x = 0.2, k = 0; x < len; x += 0.45, k++) {
    const sec = dragS0 + (1 - Math.sqrt(Math.max(0, 1 - x / len))) * (dragS1 - dragS0);
    out.push(...dustJet({ sec, at: add3(lerpV(ft.from, ft.to, x / len) as V3, [0, 0, 0.12]), dir: add3(back, [0, 0, 0.9]), speed: 1.6 + 2.2 * (1 - x / len), count: 2, cone: 0.7, size: 0.24, life: 0.7, alpha: 0.3, color: dustColors.deepslate, floor: FLOOR_Z, seed: 1245 + i * 101 + k }));
  }
  return out;
});
const dragLights = (t: number): FxLight[] => {
  if (t < dragS0 || t > dragS1 + 0.2) return [];
  const u = Math.min(1, (t - dragS0) / (dragS1 - dragS0));
  const k = 1 - (1 - u) ** 2;
  const at = lerpV(clashLi, slideStop, k) as V3;
  const flicker = 0.85 + 0.15 * Math.sin(t * 61) * Math.sin(t * 37 + 0.7);
  const fade = t > dragS1 ? 1 - (t - dragS1) / 0.2 : 1;
  return [{ at: add3(at, [0, 0, 0.25]), color: '#ffb468', intensity: (2.5 + 14 * (1 - u) ** 1.4) * flicker * fade, distance: 6, decay: 1.6 }];
};
/** 破口暖光照亮 280+ 喷涌深板岩碎块 + 巨兽冷青逆光，使破墙身影在碎石雨中立体跳脱 */
const breachLight = (t: number): FxLight[] => {
  const u = t - storyOfA(wallOutA);
  if (u < -0.05 || u > 0.55) return [];
  const k = u < 0 ? smoothstep01((u + 0.05) / 0.05) : (1 - u / 0.55) ** 1.5;
  return [
    { at: G4(BREACH_WEST_X - 1, -49.5, BREACH_Z + 0.5), color: '#ffb468', intensity: 24 * k, distance: 12, decay: 1.45 },
    { at: G4(BREACH_WEST_X - 2.6, -49.2, BREACH_Z + 0.6), color: '#6be8ff', intensity: 7.5 * k, distance: 8, decay: 1.5 },
  ];
};
/** #240 炸屋余烬暖光反衬（照亮次元斩·甲蓄势期西巷远景与背景层次） */
const emberBackLight = (t: number): FxLight[] => {
  const s0 = storyOfA(T.jcDraw), s1 = storyOfA(endA);
  if (t < s0 || t > s1) return [];
  const flick = 0.85 + 0.15 * Math.sin(t * 17) * Math.cos(t * 11);
  return [{ at: G4(-942.0, -47.5, 222.0), color: '#ff8a3d', intensity: 7 * flick, distance: 20, decay: 1.6 }];
};
/** 欲传受阻（3.25–3.52s）+ 抢窗按石（7.65–8.15s）左手传送石紫光：精确绑定骨架 handL + HeldWarpStone 宝石中心偏移 [-1, 6, -0.5] 像素，随抬手与呼吸走不漂移 */
const PURPLE_CORE = hexRgb('#e9c8ff');
const PURPLE = hexRgb('#b45cff');
export const warpGemAt = (pose: LiYingState['pose']): V3 => {
  const grip = pointAt(pose, 'handL') as V3;
  const k = 1.875 / 32;
  let [x, y, z]: V3 = [-1, 6, -0.5];
  const turnX = (deg: number) => {
    const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
    [y, z] = [y * c - z * s, y * s + z * c];
  };
  const turnY = (deg: number) => {
    const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
    [x, z] = [x * c + z * s, -x * s + z * c];
  };
  const turnZ = (deg: number) => {
    const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
    [x, y] = [x * c - y * s, x * s + y * c];
  };
  turnX(pose.elbowL ?? 0);
  turnX(pose.armL);
  turnY(-pose.armLRoll);
  turnZ(pose.armLYaw ?? 0);
  turnZ(pose.twist ?? 0);
  z *= pose.squash;
  turnX(pose.pitch);
  turnZ(pose.yaw ?? 0);
  return [grip[0] + x * k, grip[1] + y * k, grip[2] + z * k];
};
const handLAtStory = (t: number): V3 => warpGemAt(liYingAt(actionTime(t - storyAt(key, 0), stops)).pose);
const warpStoneGlow = (t: number): { glows: GlowItem[]; bloom: GlowItem[]; lights: FxLight[] } => {
  const glows: GlowItem[] = [];
  const bloom: GlowItem[] = [];
  const lights: FxLight[] = [];
  const sReach0 = storyOfA(T.warpReach), sReach1 = storyOfA(T.warpAbort);
  if (t >= sReach0 && t <= sReach1) {
    const k = Math.sin(Math.PI * clamp01((t - sReach0) / (sReach1 - sReach0)));
    const p = handLAtStory(t);
    glows.push(new Glow(p, undefined, 0.055 * k, PURPLE_CORE, 0.75 * k, 0.5, 0.15));
    bloom.push(new Glow(p, undefined, 0.14 * k, PURPLE, 0.32 * k, 0.3));
    lights.push({ at: p, color: '#a855f7', intensity: 2.2 * k, distance: 2.8, decay: 1.8 });
  }
  const sPress0 = storyOfA(PRESS_A);
  if (t >= sPress0) {
    const u = clamp01((t - sPress0) / 1.6);
    const k = 0.25 + 0.75 * u ** 1.4;
    const p = handLAtStory(t);
    const flick = 0.88 + 0.12 * Math.sin(t * 43);
    glows.push(new Glow(p, undefined, 0.035 + 0.03 * k, PURPLE_CORE, 0.55 * k * flick, 0.45, 0.15));
    bloom.push(new Glow(p, undefined, 0.1 + 0.08 * k, PURPLE, 0.22 * k * flick, 0.25));
    lights.push({ at: p, color: '#a855f7', intensity: 1.4 * k * flick, distance: 2.5, decay: 1.8 });
  }
  return { glows, bloom, lights };
};
const fx = (t: number): ScreenFx => {
  const live = dragSparks.filter((e) => t >= e.sec - 1e-6 && t < e.sec + (e.emitSec ?? 0) + 1.2);
  const w = warpStoneGlow(t);
  return {
    glows: [...sparksGlows(live, t), ...w.glows],
    bloom: w.bloom,
    lights: [...dragLights(t), ...breachLight(t), ...emberBackLight(t), ...w.lights],
    puffs: dragDust.filter((p) => t >= p.sec - 1e-6 && t < p.sec + p.life),
  };
};

// ---------- 13 镜平滑分镜（全程守第 1 条平滑运镜，单轴南侧零越轴） ----------
const rawShellCam = (a: number): Cam => {
  const at = (t: number) => homingStateAt(mortarPath, Math.min(Math.max(t, T.release + 0.002), mortarPath.end.sec - 0.002))!;
  const s0 = at(a - 0.03);
  const s1 = at(a);
  const fwd = flat(s0.v);
  const left: V3 = [-fwd[1], fwd[0], 0];
  return { pos: add3(add3(s0.p, scale3(fwd, -3.2)), add3(scale3(left, 2.6), [0, 0, 1.0])), tgt: add3(s1.p, add3(scale3(flat(s1.v), 6), [0, 0, -0.8])), lens: 20 };
};
const liChest = (a: number) => up(liMove.at(a), 1.15);
const wChest = (a: number) => up(wGround(a), 1.9);

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  arrows: arrowsAt,
  homingMortars: [{ paths: [mortarPath] }],
  stops,
  hits,
  breaks,
  env,
  swordArts,
  speedDashes,
  woolGone: smashedWool,
  damage,
  hud,
  fx,
  shots: [
    // 1. 墙头·逼仄：北墙东段南沿侧中景，画左下带出 7m 外墙根监守者，刘心忠急扫西边目光一凝
    { name: '墙头·逼仄', t0: 0, t1: 0.42, cam: glideShot(0, 0.42, { pos: G4(-861.5, -42.4, 215.2), tgt: G4(-865.6, -45.5, 215.0), lens: 24 }, { pos: G4(-861.8, -42.4, 215.3), tgt: G4(-867.5, -44.2, 214.0), lens: 25 }, 0.25) },
    // 2. 瞥见：西边同轴视线匹配中长焦（距高墙 14.7m 避 48m 雾限，#240 箱子被高墙严遮 12 格绝不可见）
    { name: '瞥见', t0: 0.42, t1: 0.72, cam: dollyShot(0.42, 0.72, { pos: G4(-936.0, -41.8, 219.5), tgt: G4(-950.5, -40.8, 221.5), lens: 32 }, { pos: G4(-936.4, -41.8, 219.6), tgt: G4(-950.5, -40.8, 221.5), lens: 33 }) },
    // 3. 甩炮：刘心忠起杖朝西上方全力甩出 112 m/s 追踪迫击炮调虎离山
    { name: '甩炮', t0: 0.72, t1: 1.05, cam: dollyShot(0.72, 1.05, { pos: G4(-861.6, -42.1, 215.3), tgt: G4(-871.1, -42.6, 209.9), lens: 26 }, { pos: G4(-861.8, -42.1, 215.35), tgt: G4(-874.0, -41.8, 210.5), lens: 26.5 }) },
    // 4. 跟炮：二阶低通平滑跟拍（彻底消灭旧版 f=21 硬跳），绿焰擦监守者头顶 5.5m 呼啸越墙俯冲
    { name: '跟炮', t0: 1.05, t1: LOOK_SHOT, cam: smoothShot(1.05, LOOK_SHOT, rawShellCam, { posSigmaSec: 0.08, posZSigmaSec: 0.1, dirSigmaSec: 0.09 }) },
    // 5. 警觉：高墙断梁干净近景，耳畔破空尖啸，转头瞳孔映出绿焰蹬碎墙砖扑避
    { name: '警觉', t0: LOOK_SHOT, t1: 1.68, cam: dollyShot(LOOK_SHOT, 1.68, { pos: G4(-948.4, -41.4, 220.4), tgt: G4(-950.5, -40.6, 221.5), lens: 24 }, { pos: G4(-948.6, -41.2, 220.5), tgt: G4(-950.2, -40.4, 221.2), lens: 24.5 }) },
    // 6. 爆楼炸屋：北巷东北高广角带势全景，R=6.0 轰塌 125 格高墙与 #240 半壁（空箱不浮空），李樱破烟翻跃落北巷
    { name: '爆楼炸屋', t0: 1.68, t1: 2.18, debrisCap: 0.22, cam: glideShot(1.68, 2.18, { pos: G4(-946.8, -42.5, 215.2), tgt: G4(-949.5, -45.2, 223.2), lens: 17 }, { pos: G4(-946.2, -42.2, 215.0), tgt: G4(-946.5, -48.0, 218.5), lens: 17.5 }, 0.25) },
    // 7. 引走·东逃：北墙东段带势大圆摇镜一镜交代双向结果——监守者 23.4 m/s 西扑，前景墙顶二人立刻转身往东逃命！
    //    收尾看点抬到两人胸口、往他们那边挪（第五轮看点落在墙顶地砖上，两人被摇到左上角、头出画，看片丁 12-05）
    { name: '引走·东逃', t0: 2.18, t1: 2.60, cam: glideShot(2.18, 2.60, { pos: G4(-861.2, -41.8, 216.0), tgt: G4(-874.0, -47.0, 216.2), lens: 19 }, { pos: G4(-859.2, -41.8, 216.6), tgt: G4(-861.2, -43.4, 214.6), lens: 19 }, 0.2) },
    // 8. 欲传受阻：西巷南侧四点单调保形样条顺滑切至斜前中近景，中段相机略滞后并前瞻看点、收敛 dirSigma，消除疾停段李樱切出右缘
    {
      name: '欲传受阻',
      t0: 2.60,
      // 早 3 帧切：拱墙贯穿飞来的一大块碎石最后两三帧正好叠在李樱头上（看片丁 12-05 必改 4）
      t1: wallOutA - BREACH_CUT,
      cam: (() => {
        // 样条照第五轮到 wallOutA − 0.04 为止（只是镜头早 3 帧切走）：样条终点一挪，跟拍会从 (-935, -49, 221) 那根石柱里多穿一帧
        const tEnd = wallOutA - 0.04;
        const keys: readonly SplineKey[] = [
          [2.60, { pos: G4(-942.7, -48.8, 218.8), tgt: add3(liMove.at(2.60), [0.35, 0, 1.05]), lens: 20 }],
          [2.98, { pos: G4(-931.2, -48.8, 222.2), tgt: add3(liMove.at(2.98), [0.45, 0, 1.05]), lens: 20.5 }],
          [3.34, { pos: G4(-922.8, -49.3, 223.8), tgt: add3(liMove.at(3.34), [0.25, 0, 1.05]), lens: 22.0 }],
          [tEnd, { pos: G4(-921.2, -49.4, 223.7), tgt: add3(liMove.at(tEnd), [0.15, 0, 1.05]), lens: 23.5 }],
        ];
        return smoothShot(
          2.60,
          tEnd,
          (a) => smoothRigSpline(keys, a, { startMode: 'moving', endMode: 'stop', tangentMode: 'monotone' }),
          { posSigmaSec: 0.13, posZSigmaSec: 0.14, dirSigmaSec: 0.09, lensSigmaSec: 0.14 },
        );
      })(),
    },
    // 9. 贯墙破洞：钻出拱墙西面前 2～3 帧切入，280+ 深板岩整块朝镜头炸涌，巨兽 0.8s 扑脸！
    { name: '贯墙破洞', t0: wallOutA - BREACH_CUT, t1: 4.16, debrisCap: 0.22, cam: smoothShot(wallOutA - BREACH_CUT, 4.16, (a) => {
      const k = smootherstep01(win(a, wallOutA, 4.16));
      return { pos: lerpV(G4(-920.8, -49.3, 224.0), G4(-921.6, -49.2, 224.1), k) as V3, tgt: lerpV(G4(-916.0, -49.2, 221.5), wChest(a), 0.58 * k) as V3, lens: 17 };
    }, { posSigmaSec: 0.09, dirSigmaSec: 0.11 }) },
    // 10. 被迫硬架：动作线南侧带势同步横移（z<=224.1 远离 z=225 南墙），紧随滑退 5.2m 的李樱（0 出画）并抹平起步尖峰
    {
      name: '被迫硬架',
      t0: 4.16,
      t1: 4.75,
      cam: glideShot(
        4.16,
        4.75,
        { pos: G4(-922.0, -49.1, 224.1), tgt: lerpV(clashPoint, liChest(4.16), 0.35) as V3, lens: 17 },
        // 收尾看点更靠李樱（0.28 → 0.12）：滑退到头时半个头出画左（看片丁 12-05）
        { pos: G4(-929.4, -49.3, 224.0), tgt: lerpV(liChest(4.75), wChest(4.75), 0.12) as V3, lens: 17 },
        0.2,
      ),
    },
    // 11. 避爆坑砸地：动作线南侧带势宽广角稳跟（z<=224.1 不入墙），画左 103 m/s 爆发西北侧闪李樱与画右巨兽爆坑砸地金光坑同框（零五连斩！）
    //     第六轮看点往西挪到李樱和砸坑中间（原来李樱侧闪后挤在画左边缘只剩半个头、侧闪那几帧整个出画，看片丁 12-05）
    { name: '避爆坑砸地', t0: 4.75, t1: 5.55, debrisCap: 0.22, cam: glideShot(4.75, 5.55, { pos: G4(-927.5, -49.0, 224.1), tgt: G4(-927.4, -49.4, 221.0), lens: 15.5 }, { pos: G4(-929.2, -49.0, 224.1), tgt: G4(-928.4, -49.6, 220.6), lens: 16 }, 0.35) },
    // 12. 次元斩·甲 蓄势与收刀：西巷南偏西低仰角双主体构图——画左完整四段收刀李樱清晰不糊不切边，画右整颗 R=3.2m 亮银蓝菲涅尔暗蓝空间球 + 44 斩线
    { name: '次元斩·甲蓄势', t0: 5.55, t1: T_BLAST, debrisCap: 0.22, cam: dollyShot(5.55, T.click, { pos: G4(-933.2, -49.3, 224.0), tgt: G4(-927.3, -49.6, 220.6), lens: 17.0 }, { pos: G4(-932.8, -49.35, 224.0), tgt: G4(-927.1, -49.5, 220.7), lens: 18.0 }) },
    // 13. 斩开·震退：接着蓄势那一镜的机位往前顶、焦距收紧，看点跟着被震飞的监守者走（第五轮这里切到更广的 15.5，斩击环、3791 缩成画面中间一小块，看片丁 12-05 特效 1）
    {
      name: '斩开·震退',
      t0: T_BLAST,
      t1: 7.55,
      debrisCap: 0.22,
      cam: smoothShot(
        T_BLAST,
        7.55,
        (a) => {
          const k = 1 - Math.exp(-Math.max(0, a - T_BLAST) / 0.12);
          const drift = smoothstep01(win(a, T_BLAST + 0.3, 7.55));
          return {
            pos: add3(lerpV(G4(-932.8, -49.35, 224.0), G4(-931.9, -49.25, 223.75), k) as V3, [0.35 * drift, 0, 0]),
            tgt: lerpV(G4(-927.1, -49.5, 220.7), wChest(a), 0.3 * k) as V3,
            lens: lerp(18.0, 20.0, k) - 0.6 * drift,
          };
        },
        { posSigmaSec: 0.03, dirSigmaSec: 0.05, lensSigmaSec: 0.03 },
      ),
    },
    // 14. 抢窗按石·蓄音爆：监守者左肩后方东南越肩对峙双人镜（无缝顺接 7-传送脱身 镜 1），画左中李樱正面低姿戒备左手攥紧亮紫传送石，画右前景监守者胸口爆发冷青光起蓄音爆
    { name: '抢窗按石', t0: 7.55, t1: 99, cam: dollyShot(7.55, endA, { pos: G4(-919.3, -47.7, 224.0), tgt: G4(-929.0, -49.7, 220.2), lens: 23 }, HOLD_SHOT_END) },
  ],
};
