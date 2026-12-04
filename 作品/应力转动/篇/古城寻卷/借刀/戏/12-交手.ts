// 7-交手（合 1，第三版，分镜见 剧本.md）：追兵反借刀——墙头上刘心忠甩一发追踪炮扎进 #240 的羊毛罩；监守者小跳着掉头，冲过场子、压肩一头撞穿拱墙；
//   李樱从火光里跃过小屋那道高墙，落进巷子迎上去：爪对刀硬接（他贴地滑退六米、铲出两道沟，它被顶回去一格）→ 他蹬地冲回去，从横扫两连上头翻过去、沿它身子五连斩 →
//   落在它身后收刀；它转身抡拳的那一下「咔」：次元斩（夜幕乙：反色、那一团画面裂开、0.4 秒后炸），它被掀出去，吼半声就扑回来一爪；
//   他贴着它的右肋蹿过去（它扑了个空、两爪砸进地里），落到它西边、转身对着它：它够不着他了（下一段蓄音爆）。两个追兵沿北墙走道往西赶到交汇处，蹲在南沿往下看。
//   李樱只用拔刀剑，一句话不说。监守者的动作是 库/生物/监守者疾冲.ts、监守者招式.ts 的动作接起来（wardenChain），剑技走 swordArts。纯函数。
// 走位、地形见 合-走位.ts。监守者疾冲 23.4 米/秒（剧本写 18）：它离拱墙 40 米，18 米/秒要 3.6 秒才到，李樱落地后得原地等一秒多。
// 看片丁（12-03）：吼 2.75 秒 + 蓄 1.75 秒这 4.9 秒没有一下交手，像回合制——吼砍到半声（从举手往后放）、接一扑一闪；他闪到西边，音爆往西打进空巷子（下一段），沟和尘墙都在开阔地上。
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { sprintPose, sprintSteps, sprintStride } from '@库/角色/疾跑.ts';
import { onGround } from '@库/角色/着地.ts';
import { movePoint, READY, sumLayers, wardenChain, wardenStand, yawToward, type WardenMove, type WardenMoveFrame } from '@库/生物/监守者动作.ts';
import { wardenSprint } from '@库/生物/监守者疾冲.ts';
import { arm, poseMove, wardenPunch, wardenRoar, wardenSonicBoom, wardenStagger, wardenSweeps, wardenTurn } from '@库/生物/监守者招式.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import { bladePoints } from '@库/特效/拔刀剑剑技/刀位.ts';
import { jcBlastSec } from '@库/特效/拔刀剑剑技/次元斩状态.ts';
import { arcFromPoints } from '@库/特效/拔刀剑剑技/斩击弧状态.ts';
import { flyHoming, homingStateAt, pathBlast } from '@库/特效/追踪弹道.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { mixPose } from '../../古城戏台/古城戏.ts';
import { add3, arcMoveTimed, bump, dist3, holdAt, lerpV, lineMove, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo, type PoseKey } from '../动作/关键帧.ts';
import { blade, lobCast, placePose, poses, sheathed, type BladeAim, type Pose } from '../动作/姿势库.ts';
import { sheathe } from '../动作/招式-李樱.ts';
import { dollyShot, orbitShot, trackShot } from '../动作/镜头.ts';
import { G4, toGame4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { storyAt } from '../时钟.ts';
import { handoffB3 } from './交接.ts';
import * as b11 from './11-趁乱取卷.ts';
import { behindLand, BREACH_EAST_X, BREACH_WEST_X, BREACH_Z, clashLi, clashPoint, clashWarden, DECK_FEET, dodgeFlank, EAST_DECK_WEST_EDGE, breachBreaks, hpWatch, JUNCTION_APEX, JUNCTION_EAST, JUNCTION_WEST, liStand, liuWatch, parkour, SENSOR_HOP, slideStop, strideCycles, WALK_Z, WEST_DECK_EAST_EDGE } from './合-走位.ts';
import { wardenHpAfter, wardenMaxHp } from './09-借刀.ts';
import { wardenStateOf } from './监守者帧.ts';
import { actionTime, screenTime, type Beat, type BlockPos, type BreakDef, type EnvDef, type HitEvent, type HitStop, type HudState, type HuangPanState, type LiuState, type LiYingState, type ScreenFx, type WardenState } from './类型.ts';
import { sparksGlows, type SparkEmitter } from '@库/特效/火星.ts';
import { dustColors, dustJet, type Puff } from '@库/特效/烟尘计划.ts';
import type { FxLight } from '@库/特效/动态光.tsx';

const key = '7-交手';
/** 开头多出来的 0.25 秒：甩炮以后先跟着炮飞一镜、再切他在羊毛罩里抬头（三轮问题单「结构（因果）」：原来 7-趁乱取卷 段尾他先听见破空、抬头，炮到这一段才出膛） */
const OPEN = 0.25;
/** 它钻出拱墙西面那一下顿几帧（三看丁：「破墙」整镜 0.18 秒、暗，炸开读不出；原来 3 帧）：多顿的帧数段长跟着加，后面的动作秒不变 */
const BREACH_HOLD = 9 / 60;
const SEC = Math.round((9 + OPEN + BREACH_HOLD - 3 / 60) * 60) / 60;
const f = (n: number) => n / 60;
const d = (x: number) => x + OPEN;

// ---------- 时刻（动作秒） ----------
export const T = {
  lob: 0.083, // 刘心忠抡杖（lobCast：预备 8 帧、出手 5 帧）
  release: 0.3,
  // 炮从它头顶上飞过去（0.325），它小跳着掉头（头落后再甩过头）；他在小屋里听见破空声抬头（「抬头」那一镜），炮扎进羊毛罩
  mortarHit: d(1.05),
  wTurn: 0.3,
  wGo: d(0.5), // 疾冲起步（压身 0.06 秒再蹬出去）
  hpGo: d(0.55),
  liuGo: d(0.63),
  liCrouch: d(0.72),
  liJump: d(1.0), // 听见破空声抬头、蹲下，炮落下前 0.05 秒蹬地：人在半空被火光吞进去
  liLand: d(1.95),
  liRun: d(2.22),
  clash: d(2.97),
  slideEnd: d(3.45), // 滑停，蹬地冲回去
  sweep: d(3.7), // 横扫两连起手：第一扫 3.9、第二扫 4.03
  vault: d(3.75), // 离它 3 米起跳，从第一扫上头翻过去
  cuts: [d(3.92), d(4.07), d(4.24), d(4.41), d(4.62)],
  land2: d(4.76),
  wTurn2: d(5.0), // 它转过身对着他
  punch: d(5.92), // 拉拳 0.18 秒，「咔」的时候拳头正拉满
  click: d(6.1),
  jade: d(6.6),
  // 吼：从举手那一下往后放（ROAR_FROM），吼到最响（原版第 1.5 秒）在 7.2；吼完半声就扑
  roar: d(6.55),
  // 它吼的时候他回身（不背对着站过一秒），压低扣刀
  liTurn0: d(6.42),
  liTurn1: d(6.82),
  // 扑：蹲 0.06 秒、冲 2.6 米、最后 0.13 秒叠原版攻击（两爪往前下抓），冲到头两爪砸地（clawA）；他在它蹲下那一刻（比爪子早 10 帧）就蹿出去，贴着它右肋过去
  lunge: d(7.3),
  dodge: d(7.32),
  // 拔爪、站直（0.4 秒），小跳着掉头对着他；掉过头来就蓄音爆（下一段出手）
  wTurnBack: d(7.98),
} as const;
/** 扑的冲刺在它蹲 0.06 秒以后才走（同 疾冲.ts 的 windupSec） */
const LUNGE_WINDUP = 0.06;
/** 「咔」顿 12 帧（这一段最重的一下）；次元斩乙「咔」以后碎片停 0.4 秒（故事秒）才散开后炸，扣掉顿的那 12 帧，炸在动作秒 咔 + 0.2 */
const CLICK_HOLD = f(12);
const T_BLAST = T.click + jcBlastSec({ sec: 0, center: [0, 0, 0], variant: 'B' }) - CLICK_HOLD;
export const times = T;

const flat = (v: V3): V3 => norm3([v[0], v[1], 0]);
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];
const FLOOR_Z = G4(0, -51, 0)[2];
const ground = (p: V3): V3 => [p[0], p[1], FLOOR_Z];

// ---------- 起点（交接.ts） ----------
const W0 = handoffB3.warden;
const hp0 = handoffB3.huangPan;
const liu0 = handoffB3.liuXinzhong;
/** 交接点落在 7-趁乱取卷 码的羊毛里（他垫脚那块 [−953, −50, 229]，第二版就站在它顶上）就站到羊毛顶上；转组不垫了就照交接点 */
const liftOntoWool = (p: V3): V3 => {
  const [x, y, z] = toGame4([...p]);
  const cell = [Math.floor(x), Math.floor(y + 0.01), Math.floor(z)];
  return (b11.beat.wool ?? []).some((w) => w.cell.every((v, i) => v === cell[i])) ? G4(x, cell[1] + 1, z) : p;
};
const L0 = liftOntoWool(handoffB3.liYing);
const wallTop = lerpV(hp0, liu0, 0.5) as V3;

// ---------- 追踪炮：杖头甩出去往西上方蹿，在巷子上空一路拐下来，扎进小屋里的羊毛罩（库/特效/追踪弹道.ts） ----------
// 速度 MORTAR_V 格/秒（用户 12-02「速度非常快」；第一版 120，三轮为了插「跟炮」「抬头」两镜放慢到 0.3 秒出膛、1.3 秒打中）、转向率 200 度/秒，
//   一路离方块至少 0.25 格（最后在巷子北边那栋房子的檐上擦过去；scratch 里拿动作区方块格逐点查过）。出膛 0.025 秒从它头顶上飞过去（水平离它 1.8 格）
const MORTAR_V = 89.6;
const mortarFrom = G4(-865.3, -43.25, 214.45);
const mortarAim = G4(-893.0, -37.0, 214.2);
export const mortarAt = G4(-952.55, -49.3, 229.35);
const mortarPath = flyHoming({ from: mortarFrom, dir: norm3(sub3(mortarAim, mortarFrom)), launchSec: T.release, target: () => mortarAt, speed: MORTAR_V, maxTurnDegPerSec: 200, seed: 1210 });
if (Math.abs(mortarPath.end.sec - T.mortarHit) > 0.012) throw new Error(`7-交手：追踪炮 ${mortarPath.end.sec.toFixed(3)} 秒打中，不是 T.mortarHit ${T.mortarHit}：改了速度、出手方向就重调 MORTAR_V`);
const mortarBlast = pathBlast(mortarPath) ?? { at: mortarAt, sec: T.mortarHit, size: 3, seed: 1210, cause: 'hit' as const };
const blastAt = mortarBlast.at;
// 炸开的羊毛：7-趁乱取卷 放下的整个罩（转组码的墙怎么摆都跟着走），从炸点往外崩，整块翻滚着飞出去（崩碎.ts 的 woolBreakPlans）。
//   三看丁：原来只拆离炸点 3.6 格以内的 13 块、照默认初速 22 一下就飞出画，罩后那面墙剩下一整块白板立着不动，看不出炸开。
//   初速压到 10（往外）、散 4、往上抬 5，飞起来那几帧留在「炸罩」画里；尘三成（一成是一大团白，盖住炸开的火）。
//   给 from（炸点）：整个罩同一刻碎（不给时离炸点近的那格 1.4/60 秒以后才碎，这之前 PlacedWool 已经不画、碎块还没出，罩整个空一帧）；
//   拆早四分之一帧：炸开那一帧正落在拆的时刻上，两边按浮点谁先谁后会空一帧
const WOOL_BLAST = { from: blastAt, push: 10, spread: 4, lift: 5, dust: 0.3 };
const woolHit = (b11.beat.wool ?? []).map((w) => ({ t: mortarBlast.sec - 1 / 240, cell: w.cell, look: WOOL_BLAST }));

// ---------- 李樱的走位 ----------
// 小屋里蹲 → 蹬地跃过 z 221 那道 8 格高的墙（最高点脚底 −41.8）→ 落进巷子、滚一下 → 冲 → 碰刀滑退六米 → 蹬地冲回去 → 翻过它 → 落在它身后 → 退一步
// 落点在巷子北半边：巷子里 (−942, −51, 217) 是一只感测体（半格高），冲刺那条线得从它北边过去
const LAND1 = G4(-944.2, -51, 215.5);
const roll1 = G4(-943.4, -51, 215.75);
// 最高点比两头高 7.2（过高墙墙头还有 0.7），0.95 秒落地：落地那一下合起来 37 米/秒，不超过他的 40
const LEAP1 = arcMoveTimed(L0, LAND1, T.liJump, T.liLand, 7.2);
/** 从站定加速 ramp 秒到全速、匀速冲到 to（t1 正好到） */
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
const run1 = rampRun(roll1, clashLi, T.liRun, T.clash, 0.12);
/** 滑停就蹬地冲回去（4 帧加到全速 21 米/秒），离它 3 米起跳 */
const VAULT0 = G4(-923.0, -51, BREACH_Z);
const run2 = rampRun(slideStop, VAULT0, T.slideEnd, T.vault, f(4));
// 高高地慢慢翻过它（最高点 4.4、水平 4.6 米/秒）：五刀都在它身上够得着的地方（出刀时离它 0.3～2.4 米、刀尖够得着），倒着过它头顶时头离它头顶还有 1 格
const vaultArc = arcMoveTimed(VAULT0, behindLand, T.vault, T.land2, 4.4);
const landSlide = add3(behindLand, [0.55, 0.0, 0]);
/** 它扑回来那一爪，他贴着它右肋蹿到它西边：二次贝塞尔过 dodgeFlank（中点），0.04 秒加到 32 米/秒，最后 0.22 秒刹住（刹的时候转身对着它） */
const DODGE_V = 32;
const DODGE_ACCEL = 0.04;
const DODGE_BRAKE = 0.22;
const dodge = (() => {
  const [p0, p1, p2] = [landSlide, dodgeFlank, liStand];
  const c: V3 = [2 * p1[0] - (p0[0] + p2[0]) / 2, 2 * p1[1] - (p0[1] + p2[1]) / 2, p0[2]];
  const bez = (u: number): V3 => [0, 1, 2].map((i) => (1 - u) ** 2 * p0[i]! + 2 * u * (1 - u) * c[i]! + u * u * p2[i]!) as V3;
  const N = 96;
  const pts = Array.from({ length: N + 1 }, (_, i) => bez(i / N));
  const cum = [0];
  for (let i = 1; i <= N; i++) cum.push(cum[i - 1]! + dist3(pts[i - 1]!, pts[i]!));
  const len = cum[N]!;
  const cruise = (len - (DODGE_V * (DODGE_ACCEL + DODGE_BRAKE)) / 2) / DODGE_V;
  const t0 = T.dodge;
  const t1 = t0 + DODGE_ACCEL + cruise + DODGE_BRAKE;
  const sAt = (t: number) => {
    const u = t - t0;
    if (u <= 0) return 0;
    if (u < DODGE_ACCEL) return (0.5 * DODGE_V * u * u) / DODGE_ACCEL;
    if (u < DODGE_ACCEL + cruise) return (DODGE_V * DODGE_ACCEL) / 2 + DODGE_V * (u - DODGE_ACCEL);
    const r = Math.max(0, t1 - t);
    return len - (0.5 * DODGE_V * r * r) / DODGE_BRAKE;
  };
  const pointAtS = (s: number): V3 => {
    let i = 1;
    while (i < N && cum[i]! < s) i++;
    const k = (s - cum[i - 1]!) / Math.max(1e-9, cum[i]! - cum[i - 1]!);
    return lerpV(pts[i - 1]!, pts[i]!, Math.min(1, Math.max(0, k))) as V3;
  };
  const at = (t: number) => pointAtS(Math.min(len, sAt(t)));
  // 跑的方向（脚底的切线，水平）
  const heading = (t: number) => yawFromTo(at(t - 0.004), at(t + 0.004));
  return { t0, t1, at, len, heading, from: p0, v: DODGE_V, seg: { t0, t1, at } as const };
})();
export const dodgeEndA = dodge.t1;
const liMove = moveTrack([
  holdAt(L0, 0, T.liJump),
  LEAP1,
  lineMove(LAND1, roll1, T.liLand, T.liRun - 0.04, 'out'),
  run1,
  lineMove(clashLi, slideStop, T.clash, T.slideEnd, 'out'),
  run2,
  vaultArc,
  lineMove(behindLand, landSlide, T.land2, T.land2 + 0.22, 'out'),
  dodge.seg,
]);
export const liPosAt = liMove.at;

// ---------- 监守者：站 → 掉头 → 疾冲肩撞穿墙 → 爪对刀被顶回去 → 横扫两连 → 挨刀晃 → 转身拉拳 → 「咔」定住 → 被掀出去 → 吼 ----------
const wallEast = G4(BREACH_EAST_X, -51, BREACH_Z);
const wallWest = G4(BREACH_WEST_X, -51, BREACH_Z);
/** 先往西南斜出去一步（直线会擦着场子北沿 x −877～−875 那几只感测体（z 214、215）和 −872 的台阶），再直奔拱墙东面 */
const wBend = G4(-873.5, -51, 217.2);
/** 这一刻脚底（地面上）、朝向：下一个动作从这里接 */
const startOf = (m: { at: (t: number) => WardenMoveFrame }, t: number) => {
  const fr = m.at(t);
  return { p: ground(fr.p), entityYaw: fr.entityYaw };
};
/** 根第一次走到场景 x 以西的时刻（往西冲那一路，二分） */
const whenWestOf = (m: WardenMove, x: number) => {
  let lo = m.t0;
  let hi = m.t1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (m.at(mid).p[0] > x) lo = mid;
    else hi = mid;
  }
  return hi;
};
const away = (from: V3, t: number) => flat(sub3(from, liMove.at(t)));

const e0 = yawToward(W0, wallTop);
const wStand = wardenStand({ p: W0, entityYaw: e0, t0: 0, t1: T.wTurn });
const wTurn = wardenTurn({ from: { p: W0, entityYaw: e0 }, toYaw: yawToward(W0, wBend), startSec: T.wTurn, sec: 0.26 });
/** 全速、撞墙那一下（身子最前那一点碰上拱墙东面 x −908，含姿势层量的）：scratch 里二分解的，冲到 clashWarden 正好 T.clash（下面自检） */
export const W_V = 23.365;
const RAM_SEC = d(2.35);
/** 「冲」切「破墙」：它身子前沿钻出西面前 3 帧（复看丁：原来早切 10 帧，头 10 帧一面黑墙）；「破墙」切「爪对刀」 */
const BREACH_SHOT_START = RAM_SEC + 0.35;
const BREACH_SHOT_END = d(2.88);
const wSprint = wardenSprint({
  path: [W0, wBend, wallEast, wallWest, clashWarden],
  startSec: T.wGo,
  speed: W_V,
  accelSec: 0.3,
  windupSec: 0.06,
  shoulder: { from: RAM_SEC - 0.2, to: RAM_SEC + 0.35 },
  bumps: [{ sec: RAM_SEC, slow: 0.25, dur: 0.15 }],
});
if (Math.abs(wSprint.t1 - T.clash) > 1 / 120) throw new Error(`7-交手：监守者冲到 clashWarden 在 ${wSprint.t1.toFixed(3)} 秒，不是 T.clash ${T.clash}：路、速度改了，重解 W_V、RAM_SEC`);
const moveA = wardenChain([wStand, wTurn, wSprint]);
/** 根出拱墙西面的时刻（碎格的胶囊收到这里）；钻出来那一下（身子前沿出西面）顿 BREACH_HOLD */
const wallWestA = whenWestOf(wSprint, wallWest[0]);
const wallOutA = whenWestOf(wSprint, wallWest[0] + 1.2);
// 爪对刀：冲到跟前那 0.13 秒叠原版攻击（两臂往前下抓）；碰上以后被顶回去（被炸那种：后仰、两脚贴地往东滑一格）
const recoil = wardenStagger({ from: { p: clashWarden, entityYaw: wSprint.end.entityYaw }, startSec: T.clash, kind: 'blast', push: [1, 0, 0], strength: 1.0, hitAt: clashPoint });
// 第二爪：横扫两连，对着冲回来的他；第一扫从他脚下扫过去、碰上他上撩的第一刀，第二扫碰上第二刀
const sweeps = wardenSweeps({ from: startOf(recoil, T.sweep), target: ground(liMove.at(T.sweep + 0.2)), startSec: T.sweep });
const slash1 = wardenStagger({ from: startOf(sweeps, T.cuts[1]), startSec: T.cuts[1], kind: 'slash', push: away(sweeps.at(T.cuts[1]).p, T.cuts[1]), strength: 0.6 });
const slash2 = wardenStagger({ from: startOf(slash1, T.cuts[4]), startSec: T.cuts[4], kind: 'slash', push: away(slash1.at(T.cuts[4]).p, T.cuts[4]), strength: 0.9 });
const turnBack = wardenTurn({ from: startOf(slash2, T.wTurn2), lookAt: landSlide, startSec: T.wTurn2 });
const punch = wardenPunch({ from: startOf(turnBack, T.punch), target: up(landSlide, 1.25), startSec: T.punch });
const moveB = wardenChain([recoil, sweeps, slash1, slash2, turnBack, punch]);
// 次元斩：「咔」那一刻它定在拉满的拳上（那一团空间斩开、画面裂成碎片），碎片散开那一下被掀出去（往西滑一格多），站稳了冲他吼
const frozen = moveB.at(T.click);
const jcCenter = movePoint(frozen, 'chest');
const blastHit = wardenStagger({ from: startOf({ at: () => frozen }, T.click), startSec: T_BLAST, kind: 'blast', push: away(frozen.p, T_BLAST), strength: 1.5, hitAt: jcCenter });
/** 吼从哪起 */
export const roarStart = startOf(blastHit, T.roar);
// 吼砍到半声：原版吼叫从举手（第 0.85 秒）往后放（开始时刻往前挪、接动作的 t0 留在 T.roar），吼到最响在 7.2、吼完半声就扑
const ROAR_FROM = 0.85;
const roarFull = wardenRoar({ from: roarStart, startSec: T.roar - ROAR_FROM, lookAt: landSlide });
// 头的修正，叠在原版吼叫上（原版 × 1.4：身子第 1.24 秒后仰 35°、1.6 秒往前弓 45.5°，头从 1.24 秒起一直往后仰 45.5°，脸跟着身子走）。
//   脸要冲着他和他身后「血条」的镜头（离地 3 格）：后仰那一下头往回扳 50°（脸冲前上方 30°；不扳时头整个藏在胸口后头、只见头顶，三看丁），
//   往前吼那一下再往上抬 15°（脸冲前、略朝上；原来抬 60° 是给贴地仰拍的机位，抬到 3 格高以后脸冲天了），扑出去那一刻换成扑的姿势（切镜盖住）
const roarHeadFix = (τ: number) => 50 * smoothstep01((τ - 0.95) / 0.2) - 65 * smoothstep01((τ - 1.32) / 0.18);
const roarPush = roarFull.events.find((e) => e.kind === 'roar')!;
const roar: WardenMove = {
  ...roarFull,
  t0: T.roar,
  at: (t) => {
    const f = roarFull.at(t);
    const fix = roarHeadFix(t - (T.roar - ROAR_FROM));
    return fix === 0 ? f : { ...f, props: { ...f.props, layer: sumLayers(f.props.layer, { head: { rot: [fix, 0, 0] } }) } };
  },
};
// 扑回来一爪：照他站的地方冲（爪子往前够 1.65 格），冲到跟前叠原版攻击，两爪砸进他刚才站的地方跟前
const lungeFrom = startOf(roar, T.lunge);
const lungeDir = flat(sub3(landSlide, lungeFrom.p));
/** 冲到他站的地方往回 2.4 格：脚落在 (−921, −52, 221) 那一格整格上（往东那一格会被这一爪砸的坑啃掉，站在坑沿上 anim verify collide 报悬空，下一段它就站在这里蓄音爆） */
const lungeEnd = add3(landSlide, scale3(lungeDir, -2.4));
/** 两爪砸地的那一点（够出去 1.65 格，比他蹿走前站的地方短 0.75 格：他早一步蹿走了） */
const clawPoint = up(add3(lungeEnd, scale3(lungeDir, 1.65)), 0.05);
const lunge = wardenSprint({ path: [lungeFrom.p, lungeEnd], startSec: T.lunge, speed: 20, accelSec: 0.08, windupSec: LUNGE_WINDUP });
/** 两爪砸地 */
export const clawA = lunge.t1;
// 扑空：两爪插在地里定 0.16 秒（身子压到 50°、两臂往前下伸到地面），0.6 秒拔出来站直
const clawBody = 50;
const clawHold = poseMove({
  name: '扑空',
  from: lunge.end,
  startSec: lunge.t1,
  length: T.wTurnBack - lunge.t1,
  pose: (τ) => {
    const k = 1 - smoothstep01((τ - 0.16) / 0.3);
    return sumLayers(READY, {
      body: { rot: [(clawBody - 10) * k, 0, 0] },
      head: { rot: [-34 * k, 0, 0] },
      right_arm: { rot: [(arm(-40, clawBody) + 8) * k, 0, 4 * k] },
      left_arm: { rot: [(arm(-40, clawBody) + 8) * k, 0, -4 * k] },
    });
  },
  crouch: (τ) => -0.12 * (1 - smoothstep01((τ - 0.16) / 0.3)),
  props: (τ) => ({ tendril: τ < 0.5 ? 0.6 : 0 }),
  keys: [{ name: '砸地', τ: 0 }, { name: '拔爪', τ: 0.16 }],
});
// 掉头对着蹿到它西边的他，一掉过头来就蓄音爆（复看丁：原来瞪着他站 0.8 秒、下一段才蓄）：原版第 34 刻出手，出手在下一段
const TURN_BACK_SEC = 0.3;
const wTurnBack = wardenTurn({ from: clawHold.end, lookAt: liStand, startSec: T.wTurnBack, sec: TURN_BACK_SEC });
const boomSpot = ground(wTurnBack.end.p);
/** 转过来（小跳落地，后面 0.5 秒的站稳不等）就起蓄 */
const BOOM_START = T.wTurnBack + TURN_BACK_SEC;
/** 音爆打到的点：他脚后 2 格的地上（看片丁：对着他腰往后打，在他站的地方还齐腰高、打不到地，打中点和沟都在画外） */
export const BOOM_TARGET = add3(add3(liStand, scale3(flat(sub3(liStand, boomSpot)), 2.0)), [0, 0, 0.2]);
export const wardenBoom = wardenSonicBoom({ from: { p: boomSpot, entityYaw: wTurnBack.end.entityYaw }, target: BOOM_TARGET, startSec: BOOM_START });
const moveC = wardenChain([blastHit, roar, lunge, clawHold, wTurnBack, wardenBoom]);
/** 这一段尾的监守者动作（7-传送脱身 照段尾往后接着放：它的 0 秒 = 这里的 endA） */
export const wardenTail = moveC;
// 扑空砸地那一下顿 4 帧：他正好蹿过它身侧，两个人一起定在擦身而过的那一刻
const stops: HitStop[] = [
  { t: wallOutA, hold: BREACH_HOLD },
  { t: T.clash, hold: f(8) },
  { t: T.cuts[4], hold: f(4) },
  { t: T.click, hold: CLICK_HOLD },
  { t: clawA, hold: f(4) },
];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);
/** 爪对刀、「咔」、炸开这三下都有顿帧或定格盖着，直接换动作，不淡入淡出 */
const wardenMoveAt = (a: number): WardenMoveFrame => (a <= T.clash ? moveA.at(a) : a < T.click ? moveB.at(a) : a < T_BLAST ? frozen : moveC.at(a));
const wGround = (a: number) => ground(wardenMoveAt(a).p);
/** 交接点北边 1.2 格是一格高的墙基 (−868, −51, 214)：站着、小跳转身那半秒两臂别往外张（架势外张 9°、转身甩开 26°，手会蹭进墙基） */
const armsIn = (layer: WardenMoveFrame['props']['layer']) => {
  if (!layer) return layer;
  const roll = (d: (typeof layer)['right_arm'], lim: (z: number) => number) => (d?.rot ? { ...d, rot: [d.rot[0], d.rot[1], lim(d.rot[2])] as const } : d);
  return { ...layer, right_arm: roll(layer.right_arm, (z) => Math.min(z, 2)), left_arm: roll(layer.left_arm, (z) => Math.max(z, -2)) };
};
// 受伤变红：挨打那一下八成半红 3 帧，之后只留两成、0.08 秒退完（只在本段改，库的默认不动）。
//   复看丁：五刀刀刀都红，一刀一跳 7～8 帧、隔 2～3 帧，0.9 秒红影子一闪一闪：只给第 1、3、5 刀和次元斩炸开变红（隔 0.3 秒以上，一下是一下），2、4 刀照样打中、出伤害数字。
//   顶上那三帧要过 0.8：声音.ts 照「hurt 过 0.8、上一帧不到 0.5」放受伤的哼声。
//   爪对刀是招架，不掉血，不红也不放受伤声
const HURT_FULL = 0.05;
const hurtAt = (a: number) =>
  Math.max(0, ...[T.cuts[0], T.cuts[2], T.cuts[4], T_BLAST].map((c) => {
    const u = a - c;
    return u < 0 ? 0 : u < HURT_FULL ? 0.85 : 0.2 * Math.max(0, 1 - (u - HURT_FULL) / 0.08);
  }));
// 五刀刀刀打晃（三看丁：动作链里只有第 2、5 刀接了 wardenStagger，第 1、3 刀只红不晃，红和晃错开）：每刀一下冲量叠在姿势层上，不动根的走位
//   （后面的转身、拉拳、次元斩、扑照旧接）。变红的 1、3、5 刀晃得最狠，2、4 刀小一号。方向照砍在哪（它面朝西，右手是北）：
//   第 1 刀上撩右爪 → 右臂被挑起、往后仰；第 2 刀下劈左肩 → 左肩一沉、往左歪、往前栽；后三刀从背后往北砍 → 往前栽、往右拧，头甩得比身子狠、晚 0.02 秒
const JOLTS: readonly { fwd: number; right: number; k: number; armR?: number; armL?: number }[] = [
  { fwd: -1, right: 0.2, k: 1, armR: -55 },
  { fwd: 0.5, right: -0.9, k: 0.7, armL: 30 },
  { fwd: 0.6, right: 0.8, k: 1 },
  { fwd: 0.6, right: 0.8, k: 0.7 },
  { fwd: 0.8, right: 1, k: 1.25 },
];
const joltEnv = (u: number) => (u <= 0 ? 0 : u < 0.03 ? smoothstep01(u / 0.03) : u < 0.05 ? 1 : Math.exp(-(u - 0.05) / 0.13) * (1 + 0.15 * Math.sin((u - 0.05) * 30) * Math.exp(-(u - 0.05) / 0.1)));
const joltLayer = (a: number) =>
  JOLTS.reduce<NonNullable<WardenMoveFrame['props']['layer']>>((acc, j, i) => {
    const u = a - T.cuts[i]!;
    if (u <= 0 || u > 0.7) return acc;
    const b = joltEnv(u) * j.k;
    const h = joltEnv(u - 0.02) * j.k * 1.5;
    return sumLayers(acc, {
      body: { rot: [20 * j.fwd * b, -24 * j.right * b, -18 * j.right * b] },
      head: { rot: [20 * j.fwd * h, -20 * j.right * h, -18 * j.right * h] },
      right_arm: { rot: [(j.armR ?? -10) * b, 0, 24 * b] },
      left_arm: { rot: [(j.armL ?? -10) * b, 0, -24 * b] },
    });
  }, {});
export const wardenAt = (a: number): WardenState => {
  const fr = wardenMoveAt(a);
  const claw = a >= T.clash - 0.13 && a <= T.clash + 1e-9 ? { 攻击: a - (T.clash - 0.13) } : a >= clawA - 0.13 && a <= clawA + 0.06 ? { 攻击: a - (clawA - 0.13) } : {};
  // 他从头顶翻过去那几刀，仰着头跟他；炮在小屋里炸开，触须一抖
  const look = bump(a, T.vault, T.cuts[3] + 0.1);
  const jolted = a > T.cuts[0] && a < T.cuts[4] + 0.7 ? sumLayers(fr.props.layer, joltLayer(a)) : fr.props.layer;
  const props = { ...fr.props, ...claw, layer: a < T.wGo + 0.1 ? armsIn(fr.props.layer) : jolted, headPitch: (fr.props.headPitch ?? 0) - 30 * look, tendril: Math.max(fr.props.tendril ?? 0, 0.7 * bump(a, T.mortarHit, T.mortarHit + 0.6)) };
  // sec 用故事秒：心跳、触须的抖跨段接着走（动作帧里的 sec 是动作秒）
  return { ...wardenStateOf({ ...fr, props }, { hurt: hurtAt(a), heartbeatTicks: 10 }), sec: storyAt(key, a) };
};

// ---------- 李樱的姿势 ----------
const yawJump = yawFromTo(L0, LAND1);
// 段头照 7-趁乱取卷 末帧接（停在长出一口气、脸松下来：站松、头低 5°、朝北对着箱子），「跟炮」那一镜他不在画里也不动，
//   「抬头」切进来还是那个样子（机位和 7-趁乱取卷 末一镜差不多），听见破空声才猛地抬头、往炮来的东边一扭身
const li11 = b11.liYingAt(b11.endA - f(1)).pose;
const { loc: _l11, yaw: yaw11 = yawJump, ground: _g11, ...li11Joints } = li11;
/** 「抬头」那一镜：LOOK_SHOT 切进来，LOOK_UP 起抬头（0.12 秒抬到看着东边上空），T.liCrouch 起往下蹲 */
// 声音.ts 的头顶破空从这一刻响起
export const LOOK_SHOT = 0.8;
const LOOK_UP = 0.85;
const yawRun = yawFromTo(roll1, clashLi);
const yawEast = yawFromTo(slideStop, behindLand);
const yawBack = nearAngle(yawEast, yawEast + 180);
const liYawAt = (a: number) => {
  if (a < T.liLand) return lerp(nearAngle(yawJump, yaw11), yawJump, smoothstep01(win(a, LOOK_UP, LOOK_UP + 0.12)));
  if (a < T.liRun) return lerp(yawJump, nearAngle(yawJump, yawRun), smoothstep01(win(a, T.liLand, T.liRun)));
  const yr = nearAngle(yawJump, yawRun);
  if (a < T.clash) return yr;
  const ye = nearAngle(yr, yawEast);
  if (a < T.liTurn0) return lerp(yr, ye, smoothstep01(win(a, T.clash, T.clash + 0.25)));
  // 背对着它站了一会儿，回身面向它（往右转，从南边转过去）
  const yb = nearAngle(ye, yawBack);
  if (a < T.dodge) return lerp(ye, yb, smoothstep01(win(a, T.liTurn0, T.liTurn1)));
  // 蹿：脸朝跑的方向；刹的那 0.22 秒转过来对着它，从南边（脸朝镜头那边）转 200° 过去
  const brake0 = dodge.t1 - DODGE_BRAKE;
  const head = nearAngle(yb, dodge.heading(Math.min(a, brake0)));
  const face = head + ((((yawFromTo(liStand, lungeEnd) - head) % 360) + 360) % 360);
  return lerp(head, face, smoothstep01(win(a, brake0 - 0.03, dodge.t1 + 0.05)));
};
// 接：人物动作：蹲身蹬地、空翻、落地滚、居合冲刺、拔刀硬接、贴地滑退、空翻连斩（招式-李樱.ts 的居合、空中旋身斩是站着、单招的，这里连着翻，照旧关键帧）
const iaiDraw: Pose = { pitch: -30, headPitch: 22, twist: -46, legR: 64, kneeR: 88, legL: -36, kneeL: 40, legRRoll: -8, legLRoll: -12, armR: 86, armRYaw: -64, armRRoll: 10, elbowR: 30, armL: 30, armLRoll: 30, elbowL: 60, headYaw: 30 };
const iaiHit: Pose = { pitch: -24, headPitch: 18, twist: 30, legR: 70, kneeR: 96, legL: -40, kneeL: 46, armR: 92, armRYaw: 34, armRRoll: 0, elbowR: 6, armL: -10, armLRoll: -30, elbowL: 30, headYaw: -18 };
/** 贴地滑退：两脚叉开 1.2 米、身子压低，刀横在身前 */
const slideLow: Pose = { pitch: -30, headPitch: 26, squash: 0.94, legR: 44, kneeR: 110, legL: -10, kneeL: 70, legRRoll: -24, legLRoll: -24, armR: 70, armRYaw: 10, armRRoll: 16, elbowR: 30, armL: 52, armLRoll: 40, elbowL: 70, twist: 10 };
const guardLow: Pose = { ...poses.guard, pitch: -14, armR: 60, armRYaw: 40, elbowR: 10, twist: 20, kneeR: 50, kneeL: 40 };
const flipKeys: PoseKey[] = [
  { t: T.vault - 0.08, pose: { ...poses.iaiReady, pitch: -30, kneeR: 100, kneeL: 90 }, ease: 'in' },
  { t: T.vault + 0.06, pose: { ...poses.airSpread, pitch: -10, armR: 150, armRRoll: -10, elbowR: 10 }, ease: 'snap' },
  // 五刀：上撩（爪子）、下劈（肩）、倒着横斩（头背）、横斩（背）、落地旋斩（腰腿）；每刀出手 5 帧，之间 9～12 帧
  { t: T.cuts[0] - f(5), pose: { twist: 30, armR: 10, armRRoll: 46, elbowR: 20, legR: 60, kneeR: 90, legL: 20, kneeL: 60 }, ease: 'inOut' },
  { t: T.cuts[0], pose: { twist: -30, armR: 170, armRRoll: -30, elbowR: 6 }, ease: 'linear' },
  { t: T.cuts[1] - f(5), pose: { armR: 176, elbowR: 60, armL: 150, elbowL: 50, legR: 100, kneeR: 130, legL: 90, kneeL: 130 }, ease: 'inOut' },
  { t: T.cuts[1], pose: { armR: 40, elbowR: 4, armL: 30, elbowL: 10 }, ease: 'linear' },
  { t: T.cuts[2] - f(5), pose: { twist: -50, armR: 92, armRYaw: -80, elbowR: 40, legR: 110, kneeR: 140, legL: 104, kneeL: 145 }, ease: 'inOut' },
  { t: T.cuts[2], pose: { twist: 46, armR: 88, armRYaw: 76, elbowR: 4 }, ease: 'linear' },
  { t: T.cuts[3] - f(5), pose: { twist: -52, armR: 94, armRYaw: -82, elbowR: 40, legR: 50, kneeR: 70, legL: 30, kneeL: 60 }, ease: 'inOut' },
  { t: T.cuts[3], pose: { twist: 48, armR: 88, armRYaw: 80, elbowR: 4 }, ease: 'linear' },
  { t: T.cuts[4] - f(6), pose: { twist: -56, armR: 96, armRYaw: -84, elbowR: 40, legR: 70, kneeR: 100, legL: 40, kneeL: 90, pitch: -20 }, ease: 'inOut' },
  { t: T.cuts[4], pose: { twist: 54, armR: 88, armRYaw: 84, elbowR: 4, pitch: -24 }, ease: 'linear' },
  { t: T.land2, pose: { ...poses.heroLand, armR: 70, armRYaw: 60, armRRoll: -10, elbowR: 6, twist: 30 }, ease: 'in' },
  { t: T.land2 + 0.25, pose: guardLow, ease: 'out' },
];
/** 站着扣住刀柄（7-传送脱身 他按传送石时也这么站）：身子微压、右手在收刀「咔」那一刻握刀柄的那一点（身前 0.44、正中、高 1.16） */
export const HILT_GRIP: Pose = { pitch: -8, headPitch: 12, armR: 30, armRRoll: 68, armRYaw: 15, elbowR: 68, twist: 16, legR: 14, kneeR: 20, legL: -12, kneeL: 16 };
/** 段尾左手背到身后：手在后腰正中（脚底往后 0.22、高 0.94，拿 着地.ts 的 pointAt 逐个角度试出来的），下一段攥着传送石按 */
export const HAND_BEHIND: Pose = { armL: -50, armLRoll: 30, elbowL: 30, armLYaw: 10 };
/** 他刹住就按住传送石（复看丁：pressA 挪到他刹住那刻）：32 刻按满传走、比音爆出手早半秒，倒推回来是它蓄之前 0.4 秒；左手刹的时候往后撑，按之前背到后腰 */
export const PRESS_A = wardenBoom.fireSec - 0.5 - 1.6;
// 收刀（招式-李樱.ts 的 sheathe：血振一甩、刀横到左腰、往里送，第 22 帧「咔」入鞘）：「咔」正好落在 T.click
const noto = sheathe(T.click - f(22));
const liTrack = poseTrack([
  { t: 0, pose: li11Joints as Pose },
  { t: LOOK_UP, pose: li11Joints as Pose, ease: 'linear' },
  // 头顶一声破空：猛地抬头看东边上空（炮来的那边），肩一紧
  { t: LOOK_UP + 0.12, pose: { ...poses.tense, pitch: 5, headPitch: 46, headYaw: -14, armR: 26, elbowR: 40, armL: 22, elbowL: 44 }, ease: 'out' },
  { t: T.liCrouch, pose: { ...poses.tense, headPitch: 40, headYaw: -10, pitch: 2 }, ease: 'inOut' },
  { t: T.liJump - 0.03, pose: { ...poses.iaiReady, pitch: -26, headPitch: 30, kneeR: 110, kneeL: 100, legR: 70, legL: 40, armR: -30, armL: -40 }, ease: 'in' },
  { t: T.liJump + 0.06, pose: { ...poses.airSpread, pitch: -20, armR: 150, armL: 150, legR: 10, legL: -30, kneeR: 10, kneeL: 20 }, ease: 'snap' },
  { t: T.liJump + 0.25, pose: { ...poses.tuck }, ease: 'inOut' },
  { t: T.liLand - 0.18, pose: { ...poses.airSpread, pitch: -14, legR: 50, kneeR: 50, legL: 20, kneeL: 60 }, ease: 'inOut' },
  { t: T.liLand, pose: { ...poses.heroLand }, ease: 'in' },
  { t: T.liRun - 0.05, pose: { ...poses.iaiReady, pitch: -34 }, ease: 'inOut' },
  { t: T.liRun + 0.1, pose: { ...poses.dash }, ease: 'out' },
  { t: T.clash - f(14), pose: { ...poses.dash, armR: 22, armRRoll: 48, elbowR: 72, armL: 8, armLRoll: 22, elbowL: 58, twist: 22 }, ease: 'inOut' },
  { t: T.clash - f(5), pose: iaiDraw, ease: 'inOut' },
  { t: T.clash, pose: iaiHit, ease: 'linear' },
  { t: T.clash + 0.1, pose: slideLow, ease: 'out' },
  { t: T.slideEnd, pose: { ...slideLow, pitch: -24 }, ease: 'out' },
  // 冲回去：刀在右手、刀尖朝前下，腿照疾跑走
  { t: T.slideEnd + 0.1, pose: { ...poses.dash, armR: 64, armRYaw: 40, elbowR: 12, twist: 16 }, ease: 'out' },
  ...flipKeys,
  // 落地以后背对着它握刀站着，0.7 秒后收刀
  { t: noto.t0, pose: { ...guardLow, pitch: -10, kneeR: 40, kneeL: 32 }, ease: 'inOut' },
  ...noto.keys,
  // 背对着它站着；它被掀出去、吼的时候回身，压低扣着刀柄（居合的架势）
  { t: T.liTurn0, pose: { ...poses.rest, armR: 24, armRRoll: 48, elbowR: 74, armL: 14, armLRoll: 30, elbowL: 60, headPitch: -6, twist: 20 }, ease: 'inOut' },
  { t: T.liTurn1, pose: { ...poses.iaiReady, pitch: -16, headPitch: 14, kneeR: 56, kneeL: 34 }, ease: 'inOut' },
  // 它一蹲他就蹿：先往下一沉，压着身子贴它右肋蹿过去（腿照疾跑，见 runOf）
  { t: T.dodge, pose: { ...poses.iaiReady, pitch: -30, headPitch: 22, kneeR: 92, kneeL: 64 }, ease: 'in' },
  { t: T.dodge + 0.07, pose: { ...poses.dash, pitch: -42, armR: 22, armRRoll: 48, elbowR: 72, armL: -40, armLRoll: -14, elbowL: 26, twist: 18 }, ease: 'out' },
  // 刹：两脚叉开往前滑、身子压低转过来对着它，左手往后撑
  { t: dodge.t1 - DODGE_BRAKE + 0.03, pose: { ...slideLow, pitch: -26, armR: 26, armRRoll: 48, elbowR: 74, armRYaw: 0, armL: 64, armLRoll: 24, elbowL: 12 }, ease: 'inOut' },
  { t: dodge.t1, pose: { ...slideLow, pitch: -20, headPitch: 20, armR: 26, armRRoll: 48, elbowR: 74, armRYaw: 0 }, ease: 'out' },
  // 刹住那一下左手背到后腰、按住传送石；站起来扣着刀柄盯着它（右手照 招式-李樱.ts 收刀「咔」那一刻握刀柄的那一点，拿 pointAt 对过）
  { t: PRESS_A, pose: { ...HAND_BEHIND }, ease: 'inOut' },
  { t: dodge.t1 + 0.32, pose: { ...poses.tense, ...HILT_GRIP, ...HAND_BEHIND }, ease: 'inOut' },
  { t: endA, pose: { ...HAND_BEHIND, pitch: -6 }, ease: 'inOut' },
]);
/** 两段冲刺：腿照疾跑（库/角色/疾跑.ts，拿刀压低、burst 动漫冲刺的劲），上身留关键帧里扣刀柄、握刀的手；出招前 8 帧换回关键帧 */
const LI_SPRINT = { crouch: 0.6, burst: 1 };
const runOf = (a: number): { run: { from: V3; v: number }; k: number } | undefined => {
  if (a >= T.liRun && a < T.clash) return { run: run1, k: 1 - smoothstep01(win(a, T.clash - f(16), T.clash - f(8))) };
  if (a >= T.slideEnd && a < T.vault) return { run: run2, k: smoothstep01(win(a, T.slideEnd, T.slideEnd + f(4))) * (1 - smoothstep01(win(a, T.vault - f(8), T.vault - f(3)))) };
  const brake0 = dodge.t1 - DODGE_BRAKE;
  if (a >= T.dodge && a < brake0 + 0.05) return { run: dodge, k: smoothstep01(win(a, T.dodge + 0.02, T.dodge + 0.06)) * (1 - smoothstep01(win(a, brake0 - 0.04, brake0 + 0.05))) };
  return undefined;
};
const flipPitch = (a: number) => (a > T.vault && a < T.land2 ? 360 * smoothstep01(win(a, T.vault + 0.12, T.cuts[3] + 0.05)) : 0);
const leap1Flip = (a: number) => (a > T.liJump && a < T.liLand ? 360 * smoothstep01(win(a, T.liJump + 0.12, T.liLand - 0.22)) : 0);
const bladeAt = (a: number): BladeAim => {
  if (a < T.clash - f(5)) return sheathed;
  if (a < T.clash) return { drawn: true, angle: 270, side: lerp(-100, 26, (a - (T.clash - f(5))) / f(5)) };
  if (a < T.clash + 0.1) return { drawn: true, angle: 272, side: lerp(26, 8, win(a, T.clash, T.clash + 0.1)) };
  if (a < T.vault + 0.06) return blade.guard;
  const c = T.cuts;
  if (a < c[0] - f(5)) return { drawn: true, angle: 200, side: -30 };
  if (a < c[0]) return { drawn: true, angle: lerp(200, 20, (a - c[0] + f(5)) / f(5)), side: -30 };
  if (a < c[1] - f(5)) return { drawn: true, angle: 40, side: 0 };
  if (a < c[1]) return { drawn: true, angle: lerp(60, 210, (a - c[1] + f(5)) / f(5)), side: 0 };
  if (a < c[2] - f(5)) return { drawn: true, angle: 270, side: 104 };
  if (a < c[2]) return { drawn: true, angle: 270, side: lerp(104, -104, (a - c[2] + f(5)) / f(5)) };
  if (a < c[3] - f(5)) return { drawn: true, angle: 270, side: 104 };
  if (a < c[3]) return { drawn: true, angle: 270, side: lerp(104, -104, (a - c[3] + f(5)) / f(5)) };
  if (a < c[4] - f(6)) return { drawn: true, angle: 270, side: 104 };
  if (a < c[4]) return { drawn: true, angle: 272, side: lerp(104, -110, (a - c[4] + f(6)) / f(6)) };
  // 落地以后刀尖慢慢转回右前方（收刀从那里起手）
  if (a < noto.t0) return { drawn: true, angle: 272, side: lerp(-110, 100, smoothstep01(win(a, T.land2, T.land2 + 0.3))) };
  return noto.blade?.(a) ?? sheathed;
};
export const liYingAt = (a: number): LiYingState => {
  const p = liMove.at(a);
  const yaw = liYawAt(a);
  const keyed = placePose(liTrack(a), p, yaw);
  const r = runOf(a);
  let pose = keyed;
  if (r && r.k > 0) {
    const legs = sprintPose(p, yaw, dist3(r.run.from, p) / sprintStride(r.run.v), r.run.v, LI_SPRINT);
    const mixed = mixPose(keyed, legs, r.k);
    // 疾跑的 loc 含髋的起伏（ground 0），mixPose 只留前一个的 loc：跟着权重插
    pose = { ...mixed, loc: lerpV(keyed.loc, legs.loc, r.k) as V3, armR: lerp(keyed.armR ?? 0, legs.armR ?? 0, r.k * 0.5), armL: lerp(keyed.armL ?? 0, legs.armL ?? 0, r.k * 0.4) };
  }
  const air = (a > T.liJump && a < T.liLand) || (a > T.vault && a < T.land2);
  return {
    pose: { ...pose, yaw, pitch: (pose.pitch ?? 0) + flipPitch(a) + leap1Flip(a), ...(air ? { ground: 0 } : {}) },
    blade: bladeAt(a),
    // 「破墙」那一镜镜头跟在他身后，残影全落在镜头和他中间、糊成一片白：那一镜不出残影
    afterimage: (a > BREACH_SHOT_END && a < T.clash) || (a > T.slideEnd && a < T.land2) || (a > T.dodge + 0.03 && a < dodge.t1 - 0.12),
    // 刹住以后左手背到身后，攥着传送石按住（32 刻按满，下一段传走）
    handL: a > PRESS_A - 0.06 ? 'warp' : undefined,
  };
};

// ---------- 两个追兵：刘心忠甩炮；两人沿北墙走道往西赶，跳过塌掉的那一截、跃过交汇处的砖垛，蹲在南沿往下看 ----------
const hpRun = parkour(hp0, T.hpGo, [
  { kind: 'run', to: G4(-863.4, DECK_FEET, WALK_Z), v: 12, accel: 0.12 },
  { kind: 'run', to: G4(EAST_DECK_WEST_EDGE + 0.4, DECK_FEET, WALK_Z), v: 30, accel: 0.15 },
  { kind: 'leap', to: G4(WEST_DECK_EAST_EDGE - 1.4, DECK_FEET, WALK_Z), v: 30, apex: 1.9 },
  { kind: 'run', to: G4(SENSOR_HOP.east, DECK_FEET, WALK_Z), v: 30 },
  { kind: 'leap', to: G4(SENSOR_HOP.west, DECK_FEET, WALK_Z), v: 30, apex: SENSOR_HOP.apex },
  { kind: 'run', to: G4(JUNCTION_EAST, DECK_FEET, WALK_Z), v: 30 },
  { kind: 'leap', to: G4(JUNCTION_WEST, DECK_FEET, WALK_Z), v: 29, apex: JUNCTION_APEX },
  { kind: 'brake', to: hpWatch },
]);
const liuRun = parkour(liu0, T.liuGo, [
  { kind: 'run', to: G4(-864.6, DECK_FEET, WALK_Z - 0.1), v: 10, accel: 0.12 },
  { kind: 'run', to: G4(EAST_DECK_WEST_EDGE + 0.4, DECK_FEET, WALK_Z - 0.1), v: 27, accel: 0.1 },
  { kind: 'leap', to: G4(WEST_DECK_EAST_EDGE - 1.0, DECK_FEET, WALK_Z - 0.1), v: 27, apex: 2.0 },
  { kind: 'run', to: G4(SENSOR_HOP.east, DECK_FEET, WALK_Z - 0.1), v: 27 },
  { kind: 'leap', to: G4(SENSOR_HOP.west, DECK_FEET, WALK_Z - 0.1), v: 27, apex: SENSOR_HOP.apex },
  { kind: 'run', to: G4(JUNCTION_EAST, DECK_FEET, WALK_Z - 0.1), v: 27 },
  { kind: 'leap', to: G4(JUNCTION_WEST, DECK_FEET, WALK_Z - 0.1), v: 26, apex: JUNCTION_APEX + 0.1 },
  { kind: 'brake', to: liuWatch },
]);
export const pursuerArrive = { hp: hpRun.t1, liu: liuRun.t1 };
/** 跑跳轨上的姿势：空中收腿再舒展，地上照疾跑（库/角色/疾跑.ts） */
const runnerPose = (track: ReturnType<typeof parkour>, a: number, vRef: number, height: number) => {
  const p = track.at(a);
  const yaw = track.yaw(a);
  const air = track.air(a);
  if (air >= 0) {
    const j = poseTrack([
      { t: 0, pose: { ...poses.dash, pitch: -20 } },
      { t: 0.35, pose: { ...poses.tuck, pitch: -10 }, ease: 'out' },
      { t: 0.8, pose: { ...poses.airSpread, pitch: -16, legR: 46, kneeR: 50 }, ease: 'inOut' },
      { t: 1, pose: { ...poses.dash, pitch: -26 }, ease: 'inOut' },
    ])(air);
    return { ...placePose(j, p, yaw), ground: air < 0.04 || air > 0.96 ? 1 : 0 };
  }
  return sprintPose(p, yaw, strideCycles(track, a, vRef), Math.max(6, track.speed(a)), { height });
};
/** 刹住以后探着身子往下看（眼睛跟着下面的监守者、李樱）：黄叛蹲在南沿上往前压，刘心忠站着微微前倾；深蹲时小腿那个角会插进地，过一道 onGround 贴准 */
const DECK_Z = G4(0, DECK_FEET, 0)[2];
const watchPose = (feet: V3, a: number, t0: number, kneel: boolean) => {
  const look = lerpV(wGround(a), liMove.at(a), 0.5) as V3;
  const yaw = yawFromTo(feet, look);
  const down = (Math.atan2(look[2] + 1.6 - (feet[2] + 1.4), Math.hypot(look[0] - feet[0], look[1] - feet[1])) * 180) / Math.PI;
  const k = smoothstep01(win(a, t0, t0 + 0.25));
  const crouch: Pose = kneel ? { pitch: -28, legR: 62, kneeR: 96, legL: 30, kneeL: 70, legRRoll: -6, legLRoll: -8 } : { pitch: -14, legR: 22, kneeR: 18, legL: 6, kneeL: 10 };
  // 下面每响一下都有反应：碰刀、「咔」那一下往后一缩，五连斩时往前探，炸开、它吼的时候一僵
  const flinch = Math.max(bump(a, T.clash, T.clash + 0.35), bump(a, T.click, T.click + 0.45), 0.8 * bump(a, T_BLAST, T_BLAST + 0.4), 0.6 * bump(a, T.roar + 1.4, T.roar + 1.9));
  const lean = bump(a, T.cuts[0] - 0.1, T.cuts[4] + 0.2);
  const base = placePose({ ...poses.tense, ...crouch }, feet, yaw);
  return { ...base, pitch: base.pitch + 14 * flinch - 8 * lean, armR: (base.armR ?? 0) + 30 * flinch, armL: (base.armL ?? 0) + 24 * flinch, headPitch: lerp(4, Math.max(-50, down + 18), k) - 8 * flinch };
};
export const huangPanAt = (a: number): HuangPanState => {
  if (a < T.hpGo) {
    // 墙沿上蹲着，起身、眼睛跟着那发炮往西
    const yaw = yawFromTo(hp0, mortarAt);
    const pose = drawBowPose(hp0, yaw, 0, lerp(-20, 6, smoothstep01(win(a, T.release, T.hpGo))), 0.1);
    return { pose: { ...pose, pitch: lerp(-16, -6, smoothstep01(win(a, 0, 0.4))), legR: 14, legL: -2 }, bowPull: 0 };
  }
  if (a < hpRun.t1) return { pose: runnerPose(hpRun, a, 30, 1.875), bowPull: 0, afterimage: hpRun.speed(a) > 12 };
  return { pose: onGround(watchPose(hpWatch, a, hpRun.t1, true), DECK_Z), bowPull: 0 };
};
const lob = lobCast(T.lob);
const liuLobTrack = poseTrack([{ t: 0, pose: { ...poses.castForward, pitch: -10 } }, ...lob.keys, { t: T.liuGo, pose: { ...poses.lobRelease, armR: 60 }, ease: 'out' }]);
export const liuAt = (a: number): LiuState => {
  if (a < T.liuGo) return { pose: placePose(liuLobTrack(a), liu0, yawFromTo(liu0, mortarAim)) };
  if (a < liuRun.t1) return { pose: runnerPose(liuRun, a, 27, 1.95), afterimage: liuRun.speed(a) > 12 };
  return { pose: onGround(watchPose(liuWatch, a, liuRun.t1, false), DECK_Z, 1.95) };
};

// ---------- 事件 ----------
const hpLand = hpRun.leaps.map((l) => l.t1);
const liuLand = liuRun.leaps.map((l) => l.t1);
// 五刀碰上的地方（它面朝西，他从它左肩上翻过去）：右爪（第一扫扫到正前方）、左肩、头背、背、腰
const cutOffsets: V3[] = [
  [-1.5, 0.1, 1.8],
  [-0.4, -0.6, 2.5],
  [0.0, -0.3, 2.9],
  [0.45, -0.3, 2.1],
  [0.6, -0.15, 1.2],
];
const cutAt = (i: number): V3 => add3(wGround(T.cuts[i]!), cutOffsets[i]!);
const cutDirs: V3[] = [
  [0.3, 0, 1],
  [0.2, 0, -1],
  [0, 1, 0],
  [0, 1, 0],
  [0, 1, 0],
];
const west = flat(sub3(wallWest, wallEast));
const hits: HitEvent[] = [
  // 炸罩：炸碎的格拖金色亮线的只留四成（复看丁：跃起那一镜机位跟着他从炸心里蹿出来，一百多根亮线从画底往上扫、占下半画面）
  { t: mortarBlast.sec, at: blastAt, kind: 'explosion', strength: 2.0, look: { trails: 0.4 } },
  ...hpLand.map((t) => ({ t, at: hpRun.at(t), kind: 'land' as const, strength: 0.6 })),
  ...liuLand.map((t) => ({ t, at: liuRun.at(t), kind: 'land' as const, strength: 0.6 })),
  { t: T.liLand, at: LAND1, kind: 'land', strength: 0.8 },
  { t: RAM_SEC, at: G4(-908, -48.6, BREACH_Z), kind: 'wall', strength: 2.4, dir: west },
  // 钻出西面：扭曲压一半（三看丁：它从破口冲出来那几帧整个罩在扭曲球里），亮靠下面 breachLight 那盏火光
  { t: wallOutA, at: up(wallWest, 1.6), kind: 'wall', strength: 2.0, dir: west, look: { shock: 0.5 } },
  // 爪对刀：刀对爪硬碰（交锋.ts 的 planClash：两人中间那个面里一大扇火花），他往西、它往东推开（位移在走位里：他滑退六米、它被顶回去一格）
  { t: T.clash, at: clashPoint, kind: 'clash', strength: 2.3, push: [-1, 0, 0.1], dir: [-1, 0, 0.1] },
  // 第一刀砍在它伸出来的右爪上，离它脚底水平 1.5 格，打击.ts 认不出是砍在它身上、照砍人出暗红碎块（复看丁：地上一堆暗红小方块像碎肉）：这一刀不出
  ...T.cuts.map((c, i) => ({ t: c, at: cutAt(i), kind: 'slash' as const, strength: i === 4 ? 1.8 : 1.2, dir: cutDirs[i], ...(i === 0 ? { look: { debris: false } } : {}) })),
  { t: T.land2, at: behindLand, kind: 'land', strength: 0.5 },
  // 吼往前一顶那一下（原版第 1.5 秒）：照 7-借刀 吼的那一圈扭曲推出去（复看丁：吼看不清；吼砍到半声，比那边小一号、不吹羊毛），
  //   「血条」末 5 帧看见它冲他推出来，切「扑」以后圈还在散。boom 不出声、不闪，只有扭曲和震屏。
  //   圈从嘴前 0.8 格起（三看丁：从嘴上起，起头那个透镜球正罩在它脸上）
  { t: roarPush.sec, at: add3(roarPush.origin, scale3(roarPush.dir, 0.8)), kind: 'boom', strength: 1.2, dir: roarPush.dir, look: { ring: { radius: 3.5, rim: 0.3 } } },
  // 扑空：两爪砸进他刚站的地上（重砸地那一档：闪光、火星、碎渣、扭曲环）
  { t: clawA, at: clawPoint, kind: 'hammer', strength: 1.6, dir: [0, 0, -1] },
];
// 碎方块：撞穿拱墙（基座、柱子，碎砖往西朝镜头喷）、滑退两只脚铲出的两道沟（z 220、222 两排地砖）。炸罩那一下的坑由爆炸自带
// 沟收在停脚处往东 1.1 格（胶囊边缘按格抖半格）：他滑停、蹬地冲回去那一下两只脚还踩在实地上
const slideFoot = (side: number) => ({ from: add3(clashLi, [0, side, -0.5]), to: add3(slideStop, [1.1, side, -0.5]) });
const breaks: BreakDef[] = [
  // 往北再多碎一条（中线北边一格）：疾冲甩到身侧的那只胳膊离中线 2.5 格
  // 整块碎块 70 → 240（看片丁：「破墙」那一镜砖没飞起来；现在镜头贴着西面破口，碎块朝镜头喷满屏）
  ...breachBreaks({ from: wGround(RAM_SEC), to: wallWest, t0: RAM_SEC, t1: wallWestA }, G4(BREACH_WEST_X + 0.2, -51, BREACH_Z), { seed: 1202, push: [-1, 0, 0.15], maxDebris: 240 }, [-1.0]),
  // 滑沟翻起来的整块 8 → 24（三看丁：两道沟在暗地上看不出）：翻起来的碎块给脚边那盏橙光照着，沟才读得出
  ...[-0.6, 0.6].map((side, i): BreakDef => ({ t: T.clash + 0.02, kind: 'capsule', ...slideFoot(side), t1: T.slideEnd - 0.16, radius: 0.42, height: 0.7, seed: 1203 + i, maxDebris: 24 })),
];
// 环境（声音也按它配）：他跳下高墙、翻过它两次重落地；它疾冲每一步压个带裂纹的浅坑（拱墙里那几步不压）、两次小跳转身落地；三个人跑的每一步。
// 撞墙不记 wall：它的尘往前喷，正好糊在「破墙」那一镜的镜头上
const wSteps = [...wSprint.events, ...lunge.events].flatMap((e) => (e.kind === 'footfall' && !(e.p[0] < wallEast[0] && e.p[0] > wallWest[0] - 0.5) ? [{ t: e.sec, at: e.p, dir: e.dir }] : []));
const wHops = [...wTurn.events, ...turnBack.events, ...wTurnBack.events].flatMap((e) => (e.kind === 'land' ? [{ t: e.sec, at: e.p, force: e.force }] : []));
// 人的落脚照 库/角色/疾跑.ts 的 sprintSteps（喂和姿势同样的 loc、yaw、周期数、速度），腾空那几段不算
const runSteps = (r: { at: (t: number) => V3; from: V3; v: number; t0: number }, t1: number) => sprintSteps((t) => ({ loc: r.at(t), yaw: liYawAt(t), cycles: dist3(r.from, r.at(t)) / sprintStride(r.v), v: r.v, opts: LI_SPRINT }), r.t0, t1);
const deckSteps = (track: ReturnType<typeof parkour>, vRef: number, height: number) =>
  sprintSteps((t) => ({ loc: track.at(t), yaw: track.yaw(t), cycles: strideCycles(track, t, vRef), v: Math.max(6, track.speed(t)), opts: { height } }), track.t0, track.t1).filter((st) => track.air(st.t) < 0);
const liSteps = [...runSteps(run1, T.clash - f(8)), ...runSteps(run2, T.vault - f(3)), ...runSteps(dodge, dodge.t1 - DODGE_BRAKE)];
const pursuerSteps = [...deckSteps(hpRun, 30, 1.875), ...deckSteps(liuRun, 27, 1.95)].sort((x, y) => x.t - y.t);
const env: EnvDef[] = [
  { kind: 'landing', t: T.liLand, at: LAND1, strength: 1.5, seed: 1213 },
  { kind: 'landing', t: T.land2, at: behindLand, strength: 0.8, seed: 1214 },
  // 力度 0.5：坑的球半径是 1.1 + 0.4×力度、边上再抖到 +0.54，1.4 时啃到它脚下那一格（它和下一段蓄音爆都站在坑沿上，悬空）；砸的声势有同一刻的 hammer 打中扛
  { kind: 'smash', t: clawA, at: clawPoint, radius: 0.9, strength: 0.5, seed: 1225 },
  ...wHops.map((h, i): EnvDef => ({ kind: 'landing', t: h.t, at: h.at, strength: h.force, seed: 1217 + i })),
  { kind: 'steps', t: wSteps[0]!.t, steps: wSteps, strong: true, by: '监守者', seed: 1215 },
  { kind: 'steps', t: liSteps[0]!.t, steps: liSteps, strong: true, by: '人', seed: 1216 },
  { kind: 'steps', t: pursuerSteps[0]!.t, steps: pursuerSteps, by: '人', seed: 1221 },
];
// 伤害数字：五刀一刀一个、次元斩炸开那一下一个大的；血条从 7-借刀 那一箭以后接着掉（7-碎盾 不打监守者）
const HP_MAX = wardenMaxHp;
const HP_START = wardenHpAfter;
const cutDamage = [584, 612, 647, 703, 921];
const dimensionDamage = 3791;
export const hpAfter = HP_START - cutDamage.reduce((s, x) => s + x, 0) - dimensionDamage;
const damage = [
  // 五个数字顺着他翻过去的方向（往东）一个挨一个往上排，不叠成一团（数字的寿命 30 刻是画面那边定的）
  ...T.cuts.map((c, i) => ({ t: c + 0.03, amount: cutDamage[i]!, at: add3(cutAt(i), [-0.9 + 0.55 * i, 0, 0.7 + 0.3 * i]), crit: i === 4 })),
  // 次元斩那个大数字：它站的地方往东 0.5、往北 2.5、高 2.5（字是世界里的定大小，离「血条」机位近了就铺满半屏）。
  //   看片丁：离它头顶 3.2 格时「血条」仰拍正压在屏幕顶上的 Jade 框上；复看丁：挪到它腰高、往东南挪以后离机位太近，压在它上半身上。
  //   现在：「次元斩」在两人中间偏上，「血条」在它头右边、Jade 框右下、他头上，「扑」在框右边（三镜都不压人、不压框）
  { t: T_BLAST + 0.03, amount: dimensionDamage, at: add3(up(wGround(T_BLAST), 2.5), [0.5, 2.5, 0]), crit: true },
];
const chest = (a: number) => up(wGround(a), 2.0);
const hud = (a: number): HudState => {
  if (a < T.jade) return {};
  const vis = smoothstep01(win(a, T.jade, T.jade + 0.12));
  return { jade: { hp: hpAfter, maxHp: HP_MAX, visibility: vis, anchor: chest(a), line: win(a, T.jade, T.jade + 0.3) } };
};

// ---------- 剑技（库/特效/拔刀剑剑技）：居合和五刀的月牙（刀尖出手、中间、收刀三刻定一道弧，一道比一道淡、前一道没淡完下一道叠上）、次元斩乙 ----------
const tipAt = (t: number) => bladePoints(liYingAt(t).pose, bladeAt(t)).tip;
const CUT_GLOW = [1, 0.85, 0.72, 0.62, 0.55];
const strikes = [{ s: T.clash - f(5), e: T.clash, k: 1 }, ...T.cuts.map((c, i) => ({ s: c - f(i === 4 ? 6 : 5), e: c, k: CUT_GLOW[i]! }))];
// 次元斩的球半径 2（默认 3.2 会把站在 2.5 米外的他也罩进去：乙的碎裂是屏幕空间的，球前后的人一起裂）
const swordArts: SwordArt[] = [
  ...strikes.map((x, i): SwordArt => ({ kind: 'arc', arc: arcFromPoints(x.s, tipAt(x.s), tipAt((x.s + x.e) / 2), tipAt(x.e), { radiusScale: 1.3, minRadius: 1.4, sweepSec: x.e - x.s, intensity: x.k, seed: 1220 + i * 17 }) })),
  { kind: 'jc', jc: { sec: T.click, center: jcCenter, radius: 2.0, variant: 'B', seed: 1230 } },
];

// ---------- 镜头 ----------
/** 「抬头」切「炸罩」：炮扎进去前 0.12 秒；「炸罩」切「跃起」 */
const LOOK_SHOT_END = T.mortarHit - 0.12;
const BLAST_SHOT_END = d(1.23);
/** 跟炮：机位在炮后头 3.2 格、往左（飞的方向的左手，大致是南边）2.6 格、高 1 格，慢 0.03 秒跟（有惯性）；看炮前头 6 格、低 0.8 格。
 *  炮擦过它头顶时它在机位正下方，这一镜拍不到它（三看丁试过头 0.1 秒看点压低 1.2 格：只多拍进场子里那一地白羊毛，还是没有它） */
const shellCam = (a: number): Cam => {
  const at = (t: number) => homingStateAt(mortarPath, Math.min(Math.max(t, T.release + 0.001), mortarPath.end.sec - 0.001))!;
  const s0 = at(a - 0.03);
  const s1 = at(a);
  const fwd = flat(s0.v);
  const left: V3 = [-fwd[1], fwd[0], 0];
  return { pos: add3(add3(s0.p, scale3(fwd, -3.2)), add3(scale3(left, 2.6), [0, 0, 1.0])), tgt: add3(s1.p, add3(scale3(flat(s1.v), 6), [0, 0, -0.8])), lens: 20 };
};
// 同一场机位都在动作线南边（交手那条线 z 221.5，追兵在北边墙上）：监守者往西冲是画面里从右往左，李樱往东是从左往右
const liChest = (a: number) => up(liMove.at(a), 1.2);
// 承组在 6-拆恼鬼、6-迫击炮 铺的羊毛挡在它后来走的路上：强者不绕方块、直接撞碎（用户 12-01），身子第一次碰上那一帧（anim verify collide 报的头一帧，往前半帧）拆掉，
// 羊毛整块飞出去（崩碎.ts 的 woolBreakPlans）
const smashedWool = ([[48, [-873, -51, 216]], [47, [-872, -51, 217]], [63, [-878, -51, 217]], [68, [-882, -51, 217]], [68, [-879, -51, 219]], [78, [-884, -51, 218]], [94, [-890, -51, 219]]] as const).map(([f, cell]) => ({ t: actionTime((f - 0.5) / 60, stops) + OPEN, cell: [...cell] as BlockPos })); // 掉头往西冲，两腿、左臂一路撞上 6-迫击炮、6-拆恼鬼 铺的七块（帧号是开头加 OPEN 以前量的，疾冲整个往后挪了 OPEN）

// ---------- 戏自己配的光和尘（故事秒）：滑退两脚各拖一溜火星、跟着脚走的一盏火光、脚后扬受光的尘；蹿到它西边刹住那一下也拖一小段 ----------
// （看片丁：滑退平均亮度 19/255，沟里的碎块落在暗幽匿地上分不出；打中、击退自带的原版 poof 尘在借刀画布里关了，尘要自己配受光的）
const storyOfA = (a: number) => storyAt(key, screenTime(a, stops));
type Drag = { s0: number; s1: number; feet: readonly { from: V3; to: V3 }[]; v0: number; seed: number; sparks: number; light: number };
/** 一段拖脚：动作秒 a0 → a1 按 'out' 缓动（匀减速）从 from 滑到 to；side 是两只脚离中线多远（场景 y） */
const dragOf = (from: V3, to: V3, a0: number, a1: number, side: number, seed: number, sparks: number, light: number): Drag => {
  const n = norm3([to[1] - from[1], -(to[0] - from[0]), 0]);
  const foot = (k: number) => ({ from: add3(from, [n[0] * side * k, n[1] * side * k, 0.02]), to: add3(to, [n[0] * side * k, n[1] * side * k, 0.02]) });
  return { s0: storyOfA(a0 + 1e-6), s1: storyOfA(a1), feet: [foot(1), foot(-1)], v0: (2 * dist3(from, to)) / (a1 - a0), seed, sparks, light };
};
const drags: Drag[] = [
  dragOf(clashLi, slideStop, T.clash, T.slideEnd, 0.6, 1240, 190, 1),
  dragOf(dodge.at(dodge.t1 - DODGE_BRAKE), liStand, dodge.t1 - DODGE_BRAKE, dodge.t1, 0.45, 1250, 70, 0.55),
];
const dragSparks: SparkEmitter[] = drags.flatMap((d) =>
  d.feet.map((ft, i): SparkEmitter => {
    const back = norm3(sub3(ft.from, ft.to));
    return { sec: d.s0, at: ft.from, to: ft.to, emitSec: d.s1 - d.s0, emitPath: 'decel', count: d.sparks, dir: norm3(add3(back, [0, 0, 0.75])), spread: 34, speed: [2.5, 4 + 0.45 * d.v0], drag: 4, gravity: 16, ground: FLOOR_Z, bounce: 0.3, life: [0.16, 0.42], ember: [0.25, 0.55], width: 0.013, heat: 0.95, seed: d.seed + i };
  }),
);
// 尘：每只脚每走 0.45 格扬一小团（脚走到那里的那一刻，匀减速：走过 x 用时 (1 − √(1 − x/L)) × 时长）。
//   三看丁：滑停蹬回去那 10 帧他穿过自己扬的尘、罩成一个灰影，沟也被尘盖住：尘小一号、淡一半、0.7 秒散完（他蹬回去时散得差不多了）
const dragDust: Puff[] = drags.flatMap((d, j) =>
  d.feet.flatMap((ft, i) => {
    const len = dist3(ft.from, ft.to);
    const back = norm3(sub3(ft.from, ft.to));
    const out: Puff[] = [];
    for (let x = 0.2, k = 0; x < len; x += 0.45, k++) {
      const sec = d.s0 + (1 - Math.sqrt(Math.max(0, 1 - x / len))) * (d.s1 - d.s0);
      const at = add3(lerpV(ft.from, ft.to, x / len) as V3, [0, 0, 0.12]);
      out.push(...dustJet({ sec, at, dir: add3(back, [0, 0, 0.9]), speed: 1.6 + 2.2 * (1 - x / len), count: 2, cone: 0.7, size: 0.22, life: 0.7, alpha: 0.3, color: dustColors.deepslate, floor: FLOOR_Z, seed: d.seed * 13 + i * 101 + k + j }));
    }
    return out;
  }),
);
/** 火光跟着两只脚走（匀减速的位置），越慢越暗，停了 0.2 秒灭 */
const dragLights = (t: number): FxLight[] =>
  drags.flatMap((d) => {
    if (t < d.s0 || t > d.s1 + 0.2) return [];
    const u = Math.min(1, (t - d.s0) / (d.s1 - d.s0));
    const k = 1 - (1 - u) ** 2;
    const at = lerpV(lerpV(d.feet[0]!.from, d.feet[1]!.from, 0.5) as V3, lerpV(d.feet[0]!.to, d.feet[1]!.to, 0.5) as V3, k) as V3;
    const flicker = 0.85 + 0.15 * Math.sin(t * 61) * Math.sin(t * 37 + 0.7);
    const fade = t > d.s1 ? 1 - (t - d.s1) / 0.2 : 1;
    return [{ at: add3(at, [0, 0, 0.25]), color: '#ffb468', intensity: d.light * (2.5 + 14 * (1 - u) ** 1.4) * flicker * fade, distance: 6, decay: 1.6 }];
  });
/** 「血条」那一镜它脸前补一盏冷光（复看丁：亮度 24，它冲他吼，脸是暗的、读不出吼）：它胸口那种幽匿青，从它脸前偏他那边打过来 */
const faceLight = (t: number): FxLight[] => {
  const s0 = storyOfA(T.jade), s1 = storyOfA(T.lunge);
  if (t < s0 - 0.05 || t > s1 + 0.1) return [];
  const a = actionTime(t - storyAt(key, 0), stops);
  const k = smoothstep01((t - s0 + 0.05) / 0.15) * (1 - smoothstep01((t - s1) / 0.1));
  // 亮度 3.4→5。三看丁：机位抬到它头顶高度以后，灯挂到离地 2.9 格、往他那边偏 1.8 格（原来 2.4 高、偏 2.4 格）：后仰时照它冲前上方的脸，往前吼时在它脸前偏上
  return [{ at: add3(up(wGround(a), 2.9), scale3(flat(sub3(landSlide, wGround(a))), 1.8)), color: '#7fe9ff', intensity: 5 * k, distance: 6, decay: 1.6 }];
};
/** 「破墙」：它钻出西面那一下破口外亮一团火光，半秒褪掉（三看丁：整镜平均亮度 17.5，暗深板岩碎块落在暗处，「西面朝镜头炸开」读不出）。
 *  挂在破口外 1 格、往镜头那边（南）偏半格：朝镜头飞的碎块迎着镜头那一面照得到；顿完它冲出来那几帧还亮着三成，照得到它 */
const breachLight = (t: number): FxLight[] => {
  const u = t - storyOfA(wallOutA);
  if (u < -0.05 || u > 0.5) return [];
  const k = u < 0 ? smoothstep01((u + 0.05) / 0.05) : (1 - u / 0.5) ** 1.5;
  return [{ at: G4(BREACH_WEST_X - 1, -49.5, BREACH_Z + 0.5), color: '#ffb468', intensity: 16 * k, distance: 10, decay: 1.6 }];
};
const fx = (t: number): ScreenFx => {
  const live = dragSparks.filter((e) => t >= e.sec - 1e-6 && t < e.sec + (e.emitSec ?? 0) + 1.2);
  return { glows: sparksGlows(live, t), lights: [...dragLights(t), ...faceLight(t), ...breachLight(t)], puffs: dragDust.filter((p) => t >= p.sec - 1e-6 && t < p.sec + p.life) };
};

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  homingMortars: [{ paths: [mortarPath] }],
  stops,
  hits,
  breaks,
  env,
  swordArts,
  woolGone: [...woolHit, ...smashedWool],
  damage,
  hud,
  fx,
  shots: [
    // 墙头：刘心忠身后（东边）、比墙顶高一人，顺着杖往西上方看：他咬牙抡杖，炮出杖头就切（三轮：原来机位往下看，场子里那一地白羊毛最亮、把它掉头盖住了；
    //   复看丁：画左下那一撮白羊毛还是最亮的，镜头往右（北）转 26°、焦距 22→26，那一撮出画，他到画面下方偏左）
    { name: '墙头', t0: 0, t1: T.release + 0.01, cam: dollyShot(0, T.release, { pos: G4(-861.6, -42.1, 215.3), tgt: G4(-871.09, -42.6, 209.89), lens: 26 }, { pos: G4(-861.75, -42.1, 215.35), tgt: G4(-872.03, -42.4, 209.62), lens: 26 }) },
    // 跟炮：机位贴在炮后头偏南、高一格跟着飞（三轮问题单：机位跟着武器走）：炮一出膛从它头顶擦过去（它在机位正下方、不在画里），炮拖着绿光往西扎过一片房顶
    { name: '跟炮', t0: T.release + 0.01, t1: LOOK_SHOT, cam: shellCam },
    // 抬头：羊毛罩里，他脸前偏下、往上看：他站松了，头顶一声破空，猛地抬头看东边上空，往下一蹲（转组把 7-趁乱取卷 段尾的抬头挪到这里，因果才对）
    //   画右边那一条是罩的西墙（他在罩里）：机位绕他的头往西转 30° 墙出画，可脸也转没了、看不出抬头，留着墙
    //   三看丁：头仰到底时机位在他下巴底下，只见下巴和鼻底：收尾那头机位抬 0.3 格，看得到眼睛
    { name: '抬头', t0: LOOK_SHOT, t1: LOOK_SHOT_END, cam: dollyShot(LOOK_SHOT, LOOK_SHOT_END, { pos: G4(-952.85, -49.05, 228.35), tgt: G4(-952.5, -48.25, 229.45), lens: 24 }, { pos: G4(-952.9, -48.8, 228.3), tgt: G4(-952.5, -48.15, 229.45), lens: 25 }) },
    // 炸罩：小屋东边那道矮墙（z 226）后头、高出屋顶往西下方看进没顶的小屋：炮从右上方扎进羊毛罩，炸开；他从火光里蹬起来、蹿出画面上沿就切
    //   三看丁：羊毛罩整个炸飞以后多留 6 帧（原来 d(1.13) 就切，羊毛块飞起来那几帧不在画里）
    { name: '炸罩', t0: LOOK_SHOT_END, t1: BLAST_SHOT_END, cam: dollyShot(LOOK_SHOT_END, BLAST_SHOT_END, { pos: G4(-947.2, -43.6, 227.6), tgt: G4(-952.5, -48.4, 229.3), lens: 18 }, { pos: G4(-947.3, -43.5, 227.7), tgt: G4(-952.3, -47.6, 229.0), lens: 18 }) },
    // 跃起：跟着他飞：东边偏南 3 米、略高，看他从火光里翻着跟头蹿上来、越过高墙墙头（定机位远了，他在画面里太小、和小屋糊在一起）
    { name: '跃起', t0: BLAST_SHOT_END, t1: d(1.62), cam: trackShot((a) => liMove.at(a), [3.0, -2.2, 0.6], [0, 1.2, 0.9], 18, 0.04) },
    // 冲：南边侧跟（离地 2.3 米，高过场子里那几块两格高的碎石）：监守者从右往左冲过场子，压肩撞上拱墙；背后北墙走道上两个追兵也在往西跑。
    //   撞上以后机位停在墙外（再跟就钻进拱墙里了），看东面炸开、它整个没进墙里再切（看片丁：原来撞上 3 帧就切，砖没飞起来）
    { name: '冲', t0: d(1.62), t1: BREACH_SHOT_START, cam: trackShot((a) => wGround(Math.min(a, RAM_SEC + 0.04)), [2.8, -6.2, 2.3], [-1.2, 0, 2.7], 18, 0.05) },
    // 破墙：拱墙西面破口外西南、贴地往东北看：西面朝镜头炸开、碎块喷满屏，它从碎块里冲出来、从镜头左边冲过去（他从画外左后方迎上去，下一镜碰上）
    { name: '破墙', t0: BREACH_SHOT_START, t1: BREACH_SHOT_END, cam: (a) => {
      const k = smoothstep01(win(a, wallOutA, BREACH_SHOT_END));
      return { pos: G4(-920.4, -49.4, 224.2), tgt: lerpV(G4(-915.8, -49.3, 221.6), up(wGround(a), 1.8), 0.6 * k) as V3, lens: 18 };
    } },
    // 爪对刀：正南边 4 米（巷子南边那排房子到 x −923 为止，这里往南还空着）平视碰上那一点：他在左、它在右，
    //   他居合拔刀硬接，火花、闪光；顿帧完刚往后滑就切
    { name: '爪对刀', t0: BREACH_SHOT_END, t1: T.clash + 0.06, cam: dollyShot(BREACH_SHOT_END, T.clash + 0.06, { pos: G4(-921.2, -48.9, 225.8), tgt: clashPoint, lens: 16 }, { pos: G4(-921.3, -48.9, 225.6), tgt: clashPoint, lens: 16 }) },
    // 滑退：西头低机位、偏南往东看：他朝镜头滑过来、两只脚铲出两道沟、火花往后甩；滑停就蹬地冲回去，它在前面横扫过来
    //   开头 0.35 秒机位贴着碰刀那一点往西退（看片丁：原来开头两人在 10 米外），退到西头停住
    { name: '滑退', t0: T.clash + 0.06, t1: T.vault - 0.02, cam: (a) => {
      const k = smoothstep01(win(a, T.clash + 0.06, T.clash + 0.42));
      return { pos: lerpV(G4(-925.2, -49.6, 223.6), G4(-931.7, -49.5, 223.5), k) as V3, tgt: lerpV(liChest(a), chest(a), 0.4) as V3, lens: 18 };
    } },
    // 连斩：绕着它，从西南边转到东南边：他从横扫的胳膊上头翻过它的左肩，一路五刀，落在它身后
    { name: '连斩', t0: T.vault - 0.02, t1: T.land2 + 0.3, cam: orbitShot(T.vault, T.land2 + 0.3, (a) => lerpV(chest(a), liChest(a), 0.35) as V3, [4.6, 4.3], [-0.4, 0.4], [-62, -16], 18, 0.2) },
    // 次元斩：正南边侧面（他在右、背对着它收刀，它在左转过身拉拳）：两人在画面上分开，乙的碎裂只裂它那一团
    { name: '次元斩', t0: T.land2 + 0.3, t1: T.jade, cam: dollyShot(T.land2 + 0.3, T.jade, { pos: G4(-918.6, -49.5, 226.4), tgt: lerpV(chest(T.land2 + 0.3), liChest(T.land2 + 0.3), 0.45) as V3, lens: 20 }, { pos: G4(-918.9, -49.5, 226.2), tgt: lerpV(chest(T.click), liChest(T.click), 0.42) as V3, lens: 20 }) },
    // 血条：他身后东南、往西北拍：Jade 血条滑出来（41215 / 50000），它被掀出去站稳、冲他吼，脸对着镜头（看片丁：原来它背对镜头看不出在吼）；他回身压低扣刀
    //   复看丁：贴地时前景几只感测体的触须成大块青板挡住它，抬 0.8 格高过触须。
    //   三看丁：它吼的时候头往后仰，离地 1.4 格往上看只拍到下颌底：再抬到离地 3 格（高过它的头），往下看它仰起来的脸
    { name: '血条', t0: T.jade, t1: T.lunge - 0.02, cam: dollyShot(T.jade, T.lunge, { pos: G4(-916.5, -48.0, 223.7), tgt: lerpV(up(wGround(T.roar), 2.4), up(landSlide, 1.2), 0.25) as V3, lens: 20 }, { pos: G4(-916.7, -48.0, 223.5), tgt: lerpV(up(wGround(d(7.2)), 2.5), up(landSlide, 1.2), 0.22) as V3, lens: 21 }) },
    // 扑：东南边那条空街口上空 5 格往西北下方看（再低，巷子南边那排房子的东墙挡住他落脚的西头）：它扑过来一爪砸进地里（左往右），
    //   他压着身子贴它右肋擦过去（右往左），刹住、转身对着它；它拔出爪子、小跳着掉过头来瞪他
    { name: '扑', t0: T.lunge - 0.02, t1: 99, cam: dollyShot(T.lunge, endA, { pos: G4(-918.6, -45.8, 227.2), tgt: G4(-921.6, -50.2, 221.9), lens: 18 }, { pos: G4(-918.9, -45.9, 227.1), tgt: G4(-922.4, -50.2, 221.9), lens: 18 }) },
  ],
};
