// 7-交手（合 1，第三版，分镜见 剧本.md）：追兵反借刀——墙头上刘心忠甩一发追踪炮扎进 #240 的羊毛罩；监守者跟着炮声掉头，24 米/秒冲过场子、一头撞穿拱墙；
//   李樱从火光里跃过小屋那道高墙，落进巷子迎上去：爪对刀硬接（他贴地滑退六米、铲出两道沟）→ 第二爪他翻过去、沿它身子五连斩 → 落在它身后收刀「咔」：次元斩。
//   血条才掉到四万出头，它吼着转身对准他。两个追兵沿北墙走道往西赶到交汇处，蹲在南沿往下看。李樱只用拔刀剑，一句话不说。纯函数。
// 走位、地形见 合-走位.ts。监守者冲撞用 24 米/秒（剧本写 18）：它离拱墙 40 米，18 米/秒要 3.6 秒才到，李樱落地后得原地等一秒多。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { runPoseAt } from '@库/角色/跑步.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { mixPose } from '../../古城戏台/古城戏.ts';
import { add3, arcMoveTimed, bump, dist3, holdAt, lerpV, lineMove, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo, type PoseKey } from '../动作/关键帧.ts';
import { blade, lobCast, placePose, poses, sheathed, type BladeAim, type Pose } from '../动作/姿势库.ts';
import { dollyShot, orbitShot, trackShot } from '../动作/镜头.ts';
import { G4, toGame4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { storyAt } from '../时钟.ts';
import { handoffB3 } from './交接.ts';
import * as b11 from './11-羊毛罩.ts';
import { behindLand, bezier3, bezier3Len, BREACH_EAST_X, BREACH_WEST_X, BREACH_Z, clashLi, clashPoint, clashWarden, DECK_FEET, EAST_DECK_WEST_EDGE, breachBreaks, hpWatch, WARDEN_HEAD_REACH, JUNCTION_APEX, JUNCTION_EAST, JUNCTION_WEST, liStand, liuWatch, parkour, SENSOR_HOP, slideStop, straightLegs, strideCycles, WALK_Z, WEST_DECK_EAST_EDGE } from './合-走位.ts';
import type { Beat, BreakDef, HitEvent, HitStop, HudState, HuangPanState, LiuState, LiYingState, MortarState, WardenState } from './类型.ts';

const key = '7-交手';
const SEC = 9;
const f = (n: number) => n / 60;

// ---------- 时刻（动作秒） ----------
export const T = {
  lob: 0.083, // 刘心忠抡杖（lobCast：预备 8 帧、出手 5 帧）
  release: 0.3,
  mortarHit: 1.05,
  wHead: 0.34, // 炮从头顶上飞过去，它的头猛地跟过去
  wGo: 0.5,
  hpGo: 0.55,
  liuGo: 0.63,
  liCrouch: 0.72,
  liJump: 1.0, // 听见破空声就蹲、炮落下前 0.05 秒蹬地：人在半空被火光吞进去
  liLand: 1.95,
  liRun: 2.22,
  wallIn: 2.3,
  wallOut: 2.75,
  clash: 2.97,
  slideEnd: 3.45,
  vault: 3.55,
  attack2: 3.6,
  cuts: [3.8, 4.0, 4.2, 4.4, 4.64],
  land2: 4.74,
  flick: 5.05,
  sheathe: 5.32,
  click: 6.1,
  roar: 6.6,
  wTurn0: 6.66,
  wTurn1: 7.55,
  jade: 6.72,
  // 它一吼他就回身（不背对着站过一秒），退一步拉开
  liTurn0: 6.7,
  liTurn1: 7.1,
  step0: 7.25,
  step1: 7.6,
} as const;
const stops: HitStop[] = [
  { t: T.wallOut, hold: f(3) },
  { t: T.clash, hold: f(8) },
  { t: T.cuts[4], hold: f(4) },
  { t: T.click, hold: f(9) },
];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);
export const times = T;

const flat = (v: V3): V3 => norm3([v[0], v[1], 0]);
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];

// ---------- 起点（交接.ts） ----------
const W0 = handoffB3.warden;
const hp0 = handoffB3.huangPan;
const liu0 = handoffB3.liuXinzhong;
/** 交接点落在 7-羊毛罩 码的羊毛里（他垫脚那块 [−953, −50, 229]，第二版就站在它顶上）就站到羊毛顶上；转组不垫了就照交接点 */
const liftOntoWool = (p: V3): V3 => {
  const [x, y, z] = toGame4([...p]);
  const cell = [Math.floor(x), Math.floor(y + 0.01), Math.floor(z)];
  return (b11.beat.wool ?? []).some((w) => w.cell.every((v, i) => v === cell[i])) ? G4(x, cell[1] + 1, z) : p;
};
const L0 = liftOntoWool(handoffB3.liYing);
const wallTop = lerpV(hp0, liu0, 0.5) as V3;

// ---------- 追踪炮：杖头甩出去，先往西上方蹿、在巷子上空拐弯，扎进小屋里的羊毛罩 ----------
// 接：投射物：追踪炮（拐弯咬人，拖绿光和烟）——现在 MortarState 只有位置、速度，画成一颗飞着的苦力怕头
const mortarP0 = G4(-865.3, -43.25, 213.4);
const mortarP1 = G4(-893.0, -37.0, 214.2);
const mortarP2 = G4(-941.0, -37.0, 219.6);
export const mortarAt = G4(-952.55, -49.3, 229.35);
const mortarLen = bezier3Len(mortarP0, mortarP1, mortarP2, mortarAt);
/** 曲线上按弧长均匀走（先查一张表） */
const mortarTable = (() => {
  const n = 96;
  const pts = Array.from({ length: n + 1 }, (_, i) => bezier3(mortarP0, mortarP1, mortarP2, mortarAt, i / n));
  const cum = [0];
  for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + dist3(pts[i - 1], pts[i]));
  return { pts, cum, n };
})();
const mortarPosAt = (s: number): V3 => {
  const { pts, cum, n } = mortarTable;
  const target = Math.max(0, Math.min(1, s)) * cum[n];
  let i = 1;
  while (i < n && cum[i] < target) i++;
  const k = (target - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
  return lerpV(pts[i - 1], pts[i], k) as V3;
};
export const MORTAR_SPEED = mortarLen / (T.mortarHit - T.release);
const mortarsAt = (a: number): MortarState[] => {
  if (a < T.release || a >= T.mortarHit) return [];
  const s = (a - T.release) / (T.mortarHit - T.release);
  const p = mortarPosAt(s);
  const q = mortarPosAt(s + 0.01);
  return [{ at: p, vel: scale3(norm3(sub3(q, p)), MORTAR_SPEED) }];
};
const blastAt = up(mortarAt, 0.3);
// 炸开的那几块羊毛：7-羊毛罩 放下的羊毛里离炸点 3.6 格以内的（转组码的墙怎么摆都跟着走）
// 接：爆炸环境：羊毛罩炸开——炸掉的羊毛整块翻滚着飞出去（真羊毛贴图），现在只是到点消失
const woolHit = (b11.beat.wool ?? []).filter((w) => dist3(G4(w.cell[0] + 0.5, w.cell[1] + 0.5, w.cell[2] + 0.5), blastAt) < 3.6).map((w) => ({ t: T.mortarHit, cell: w.cell }));

// ---------- 监守者 ----------
const wallEast = G4(BREACH_EAST_X, -51, BREACH_Z);
const wallWest = G4(BREACH_WEST_X, -51, BREACH_Z);
/** 头先碰上拱墙东面（x −908）那一刻的脚底：墙从这一刻开始碎，撞墙的一下也在这一刻 */
const wallTouch = G4(-908 + WARDEN_HEAD_REACH, -51, BREACH_Z);
const W_RAMP = 0.3;
/** 冲过场子：0.3 秒加到全速（约 24 米/秒，按到拱墙的路程和时刻反推），先往西南斜出去一步、再直奔拱墙东面：
 *  直线会擦着场子北沿 x −877～−875 那几只感测体（z 214、215）和 −872 的台阶，往南让开一格多 */
const wBend = G4(-873.5, -51, 217.2);
const chargeLen = dist3(W0, wBend) + dist3(wBend, wallEast);
export const W_V = chargeLen / (T.wallIn - T.wGo - W_RAMP / 2);
const wCharge = parkour(W0, T.wGo, [
  { kind: 'run', to: wBend, v: W_V, accel: W_RAMP },
  { kind: 'run', to: wallEast, v: W_V },
]);
const tBend = T.wGo + W_RAMP / 2 + dist3(W0, wBend) / W_V;
const wallTouchA = T.wallIn - dist3(wallTouch, wallEast) / W_V;
const charge = { t0: T.wGo, t1: T.wallIn, at: wCharge.at };
const recoilAt = add3(clashWarden, [1.1, 0, 0]);
const lungeAt = add3(recoilAt, [-2.0, 0, 0]);
// 挨刀晃、次元斩把它往西推半格
const staggerAt = add3(lungeAt, [-0.25, 0.15, 0]);
const knockAt = add3(staggerAt, [-0.5, 0.05, 0]);
const wMove = moveTrack([
  holdAt(W0, 0, T.wGo),
  charge,
  lineMove(wallEast, wallWest, T.wallIn, T.wallOut, 'linear'),
  lineMove(wallWest, clashWarden, T.wallOut, T.clash, 'linear'),
  lineMove(clashWarden, recoilAt, T.clash, T.clash + 0.28, 'out'),
  lineMove(recoilAt, lungeAt, T.attack2 - 0.04, T.attack2 + 0.16, 'in'),
  lineMove(lungeAt, staggerAt, T.cuts[2], T.cuts[4] + 0.2, 'inOut'),
  lineMove(staggerAt, knockAt, T.click, T.click + 0.3, 'out'),
]);
const faceWest = yawFromTo(wallEast, wallWest);
const yawTop = yawFromTo(W0, wallTop);
const yawCharge = yawFromTo(W0, wBend);
const yawCharge2 = yawFromTo(wBend, wallEast);
export const wardenYawAt = (a: number) => {
  if (a < T.wHead + 0.08) return yawTop;
  if (a < T.wGo + 0.2) return lerp(yawTop, nearAngle(yawTop, yawCharge), smoothstep01(win(a, T.wHead + 0.08, T.wGo + 0.2)));
  const yc = nearAngle(yawTop, yawCharge);
  const yc2 = nearAngle(yc, yawCharge2);
  const yb = lerp(yc, yc2, smoothstep01(win(a, tBend - 0.12, tBend + 0.12)));
  if (a < T.wallIn) return lerp(yb, nearAngle(yb, faceWest), smoothstep01(win(a, T.wallIn - 0.6, T.wallIn)));
  const yw = nearAngle(yc2, faceWest);
  // 头一爪由南往北扫：身子先往左拧再甩回来；翻过去以后跟着他往左转，次元斩以后转到正对东边的他
  const sweep1 = -22 * bump(a, T.clash - 0.2, T.clash + 0.05) + 16 * bump(a, T.clash - 0.02, T.clash + 0.3);
  const follow = 50 * smoothstep01(win(a, T.cuts[0], T.cuts[4] + 0.1));
  const drift = 55 * smoothstep01(win(a, T.cuts[4] + 0.1, T.click));
  const toLi = nearAngle(yw, yawFromTo(knockAt, liStand));
  const turn = smoothstep01(win(a, T.wTurn0, T.wTurn1));
  return lerp(yw + follow + drift, toLi, turn) + sweep1;
};
const hurtAt = (a: number) => Math.max(0, ...[...T.cuts, T.click].map((c) => (a >= c ? Math.max(0, 1 - (a - c) / 0.35) : 0)));
export const wardenAt = (a: number): WardenState => {
  const anims: WardenState['anims'] = {};
  // 接：监守者动作：一爪由南往北横扫（左臂）、第二爪往前下方抓、挨刀踉跄、吼着转身——现在借原版攻击、吼叫动作
  if (a >= T.clash - 0.13 && a < T.clash + 0.2) anims.攻击 = a - (T.clash - 0.13);
  if (a >= T.attack2 && a < T.attack2 + 0.333) anims.攻击 = a - T.attack2;
  if (a >= T.roar) anims.吼叫 = a - T.roar;
  const v = dist3(wMove.at(a + 0.01), wMove.at(a - 0.01)) / 0.02;
  // 原版 limbSwing 跟着走过的路走：冲撞那几秒按路程算，停下来摆幅收掉
  const travelled = a < T.wGo ? 0 : wCharge.dist(Math.min(a, T.wallIn)) + Math.max(0, Math.min(a, T.clash) - T.wallIn) * 20;
  const moving = a > T.wGo && a < T.clash + 0.05;
  // 冲撞前栽、撞墙那一下肩先进去；碰刀往后一挺；扑第二爪往前压；次元斩往后仰；吼的时候往前压
  const lean =
    14 * smoothstep01(win(a, T.wGo, T.wGo + 0.3)) * (1 - smoothstep01(win(a, T.clash - 0.05, T.clash + 0.1))) +
    10 * bump(a, T.wallIn - 0.1, T.wallOut + 0.1) -
    9 * bump(a, T.clash, T.clash + 0.35) +
    16 * bump(a, T.attack2 - 0.05, T.attack2 + 0.4) -
    5 * Math.max(0, ...T.cuts.map((c) => bump(a, c, c + 0.18))) -
    15 * bump(a, T.click, T.click + 0.55) +
    7 * smoothstep01(win(a, T.roar + 1.0, T.roar + 1.6));
  // 头：炮从头顶飞过去，猛一抬头跟着往西；翻过去那几刀头仰着跟他
  const snap = smoothstep01(win(a, T.wHead, T.wHead + 0.07));
  const headYaw = (a < T.wGo + 0.25 ? nearAngle(0, yawCharge - yawTop) * snap * (1 - smoothstep01(win(a, T.wHead + 0.12, T.wGo + 0.25))) : 0) - 30 * bump(a, T.cuts[0] - 0.1, T.cuts[3]);
  const headPitch = -28 * bump(a, T.wHead, T.wGo + 0.4) - 34 * bump(a, T.vault, T.cuts[3] + 0.1) + 10 * bump(a, T.click, T.click + 0.4);
  return {
    p: wMove.at(a),
    yaw: wardenYawAt(a) + 180,
    sec: storyAt(key, a),
    anims,
    walkCycle: moving ? { legPhase: travelled, amplitude: Math.min(1, v / 4) } : undefined,
    lean,
    headYaw,
    headPitch,
    tendril: Math.max(bump(a, T.wHead, T.wHead + 0.7), 0.7 * bump(a, T.mortarHit, T.mortarHit + 0.6)),
    hurt: hurtAt(a),
    heartbeatTicks: 10,
  };
};

// ---------- 李樱 ----------
// 位置：小屋里蹲 → 蹬地跃过 z 221 那道 8 格高的墙（最高点脚底 −40.5）→ 落进巷子、滚一下 → 冲 → 碰刀滑退 → 翻过它 → 落在它身后 → 退一步
// 落点在巷子北半边：巷子里 (−942, −51, 217) 是一只感测体（半格高），冲刺那条线得从它北边过去
const LAND1 = G4(-944.2, -51, 215.5);
const roll1 = G4(-943.4, -51, 215.75);
// 最高点比两头高 7.6（过高墙墙头还有一米），0.95 秒落地：落地那一下合起来 38 米/秒，不超过他的 40
const LEAP1 = arcMoveTimed(L0, LAND1, T.liJump, T.liLand, 7.6);
const sprintLen = dist3(roll1, clashLi);
const LI_RAMP = 0.12;
const LI_V = sprintLen / (T.clash - T.liRun - LI_RAMP / 2);
const sprint = {
  t0: T.liRun,
  t1: T.clash,
  at: (t: number): V3 => {
    const u = Math.max(0, t - T.liRun);
    const d = u < LI_RAMP ? (LI_V * u * u) / (2 * LI_RAMP) : (LI_V * LI_RAMP) / 2 + LI_V * (u - LI_RAMP);
    return lerpV(roll1, clashLi, Math.min(1, d / sprintLen)) as V3;
  },
};
const vaultArc = arcMoveTimed(slideStop, behindLand, T.vault, T.land2, 4.4);
const landSlide = add3(behindLand, [0.55, 0.0, 0]);
const liMove = moveTrack([
  holdAt(L0, 0, T.liJump),
  LEAP1,
  lineMove(LAND1, roll1, T.liLand, T.liRun - 0.04, 'out'),
  sprint,
  lineMove(clashLi, slideStop, T.clash, T.slideEnd, 'out'),
  vaultArc,
  lineMove(behindLand, landSlide, T.land2, T.land2 + 0.22, 'out'),
  lineMove(landSlide, liStand, T.step0, T.step1, 'inOut'),
]);
export const liPosAt = liMove.at;
const yawJump = yawFromTo(L0, LAND1);
const yawRun = yawFromTo(roll1, clashLi);
const yawEast = yawFromTo(slideStop, behindLand);
const yawBack = nearAngle(yawEast, yawEast + 180);
const liYawAt = (a: number) => {
  if (a < T.liLand) return yawJump;
  if (a < T.liRun) return lerp(yawJump, nearAngle(yawJump, yawRun), smoothstep01(win(a, T.liLand, T.liRun)));
  const yr = nearAngle(yawJump, yawRun);
  if (a < T.clash) return yr;
  const ye = nearAngle(yr, yawEast);
  if (a < T.liTurn0) return lerp(yr, ye, smoothstep01(win(a, T.clash, T.clash + 0.25)));
  // 背对着它站了一会儿，回身面向它（往右转，从南边转过去）
  return lerp(ye, nearAngle(ye, yawBack) , smoothstep01(win(a, T.liTurn0, T.liTurn1)));
};
// 姿势：从关键帧轨出（第二阶段换「人物动作」的招式）
// 接：人物动作：蹲身蹬地、空翻、落地滚、居合冲刺、拔刀硬接、贴地滑退、空翻连斩、血振、纳刀
const iaiDraw: Pose = { pitch: -30, headPitch: 22, twist: -46, legR: 64, kneeR: 88, legL: -36, kneeL: 40, legRRoll: -8, legLRoll: -12, armR: 86, armRYaw: -64, armRRoll: 10, elbowR: 30, armL: 30, armLRoll: 30, elbowL: 60, headYaw: 30 };
const iaiHit: Pose = { pitch: -24, headPitch: 18, twist: 30, legR: 70, kneeR: 96, legL: -40, kneeL: 46, armR: 92, armRYaw: 34, armRRoll: 0, elbowR: 6, armL: -10, armLRoll: -30, elbowL: 30, headYaw: -18 };
/** 贴地滑退：两脚叉开 1.2 米、身子压低，刀横在身前 */
const slideLow: Pose = { pitch: -30, headPitch: 26, squash: 0.94, legR: 44, kneeR: 110, legL: -10, kneeL: 70, legRRoll: -24, legLRoll: -24, armR: 70, armRYaw: 10, armRRoll: 16, elbowR: 30, armL: 52, armLRoll: 40, elbowL: 70, twist: 10 };
const flipKeys: PoseKey[] = [
  { t: T.vault - 0.08, pose: { ...poses.iaiReady, pitch: -30, kneeR: 100, kneeL: 90 }, ease: 'in' },
  { t: T.vault + 0.06, pose: { ...poses.airSpread, pitch: -10, armR: 150, armRRoll: -10, elbowR: 10 }, ease: 'snap' },
  // 五刀：上撩（爪子）、下劈（肩）、倒着横斩（头背）、横斩（背）、落地旋斩（腰腿）；每刀出手 4～5 帧，之间 12 帧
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
  { t: T.land2 + 0.25, pose: { ...poses.guard, pitch: -14, armR: 60, armRYaw: 40, elbowR: 10, twist: 20, kneeR: 50, kneeL: 40 }, ease: 'out' },
];
// 血振（刀往右下一甩）、纳刀（刀背贴着左手虎口滑进鞘口，最后一下「咔」）
const noto: PoseKey[] = [
  { t: T.flick, pose: { ...poses.guard, armR: 96, armRYaw: -20, elbowR: 30, twist: 10, pitch: -6, kneeR: 20, kneeL: 16 }, ease: 'inOut' },
  { t: T.flick + f(6), pose: { armR: 40, armRYaw: 40, elbowR: 4, twist: -16 }, ease: 'snap' },
  { t: T.sheathe, pose: { pitch: -4, headPitch: -10, twist: 26, armR: 40, armRYaw: -40, armRRoll: 40, elbowR: 70, armL: 20, armLRoll: 40, elbowL: 70, legR: 12, kneeR: 14, legL: -8, kneeL: 10, legRRoll: -6, legLRoll: -6 }, ease: 'inOut' },
  { t: T.click - 0.12, pose: { twist: 30, armR: 30, armRYaw: -10, armRRoll: 46, elbowR: 80 }, ease: 'inOut' },
  { t: T.click, pose: { twist: 22, armR: 24, armRRoll: 48, elbowR: 74, headPitch: -14 }, ease: 'snap' },
  // 背对着它站着；它吼的时候头往右偏一点；回身；退一步，右手扣着刀柄
  { t: T.liTurn0, pose: { ...poses.rest, armR: 24, armRRoll: 48, elbowR: 74, armL: 14, armLRoll: 30, elbowL: 60, headPitch: -6, twist: 20 }, ease: 'inOut' },
  { t: T.liTurn1, pose: { ...poses.tense, armR: 26, armRRoll: 48, elbowR: 76, armL: 18, armLRoll: 30, elbowL: 60, headPitch: 10, twist: 18 }, ease: 'inOut' },
  { t: T.step0 + 0.15, pose: { legR: -16, kneeR: 20, legL: 20, kneeL: 24, pitch: 2 }, ease: 'inOut' },
  { t: T.step1, pose: { legR: 10, kneeR: 16, legL: -10, kneeL: 14, pitch: -4, headPitch: 14 }, ease: 'inOut' },
];
const liTrack = poseTrack([
  { t: 0, pose: { ...poses.tense, headPitch: 40, pitch: 4 } },
  { t: T.liCrouch, pose: { ...poses.tense, headPitch: 36, pitch: 2 }, ease: 'inOut' },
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
  ...flipKeys,
  ...noto,
]);
// 冲刺那一段腿照跑步走（runPoseAt），上身照关键帧；居合拔刀前 14 帧换成关键帧
const sprintBlend = (a: number) => (a < T.liRun ? 0 : 1 - smoothstep01(win(a, T.clash - f(16), T.clash - f(8))));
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
  if (a < T.flick) return { drawn: true, angle: 280, side: -100 };
  if (a < T.flick + f(6)) return { drawn: true, angle: lerp(300, 210, (a - T.flick) / f(6)), side: lerp(-20, 30, (a - T.flick) / f(6)) };
  if (a < T.sheathe) return { drawn: true, angle: 210, side: 30 };
  // 纳刀：刀尖从身前转到身后、往左腰的鞘口里送
  if (a < T.click) return { drawn: true, angle: lerp(240, 120, smoothstep01(win(a, T.sheathe, T.click))), side: lerp(-10, -40, win(a, T.sheathe, T.click)) };
  return sheathed;
};
export const liYingAt = (a: number): LiYingState => {
  const p = liMove.at(a);
  const yaw = liYawAt(a);
  const keyed = liTrack(a);
  const run = runPoseAt(p, yaw, (a - T.liRun) * 3.6, LI_V);
  const k = sprintBlend(a);
  const legsFromRun = k > 0 ? mixPose(placePose(keyed, p, yaw), run, k) : placePose(keyed, p, yaw);
  // 冲刺时上身留着关键帧里扣刀柄的手
  const pose = k > 0 ? { ...legsFromRun, armR: lerp(keyed.armR ?? 0, run.armR, k * 0.5), armL: lerp(keyed.armL ?? 0, run.armL, k * 0.4) } : legsFromRun;
  const air = (a > T.liJump && a < T.liLand) || (a > T.vault && a < T.land2);
  return {
    pose: { ...pose, loc: p, yaw, pitch: (pose.pitch ?? 0) + flipPitch(a) + leap1Flip(a), ...(air ? { ground: 0 } : {}) },
    blade: bladeAt(a),
    afterimage: (a > T.liRun && a < T.clash) || (a > T.vault && a < T.land2),
    // 接：拔刀剑剑技：居合的刀光、五连斩的月牙刀光一道叠一道（现在是夜幕刀光的拖尾）
    trail: [{ start: T.clash - f(6), end: T.clash + 0.12 }, ...T.cuts.map((c, i) => ({ start: c - f(i === 4 ? 7 : 6), end: c + 0.12 })), { start: T.flick, end: T.flick + f(8) }],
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
/** 跑跳轨上的姿势：空中收腿再舒展，地上照速度跑 */
const runnerPose = (track: ReturnType<typeof parkour>, a: number, vRef: number) => {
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
    return straightLegs({ ...placePose(j, p, yaw), ground: air < 0.04 || air > 0.96 ? 1 : 0 });
  }
  return straightLegs(runPoseAt(p, yaw, strideCycles(track, a, vRef), Math.max(3, track.speed(a))));
};
/** 刹住以后探着身子往下看（眼睛跟着下面的监守者、李樱）：腿是直的，黄叛整个人往前压在南沿上，刘心忠站着微微前倾 */
const watchPose = (feet: V3, a: number, t0: number, kneel: boolean) => {
  const look = lerpV(wMove.at(a), liMove.at(a), 0.5) as V3;
  const yaw = yawFromTo(feet, look);
  const down = (Math.atan2(look[2] + 1.6 - (feet[2] + 1.4), Math.hypot(look[0] - feet[0], look[1] - feet[1])) * 180) / Math.PI;
  const k = smoothstep01(win(a, t0, t0 + 0.25));
  const crouch: Pose = kneel ? { pitch: -34, legR: 40, legL: 28, legRRoll: -6, legLRoll: -8 } : { pitch: -14, legR: 22, legL: 6 };
  // 下面每响一下都有反应：碰刀、次元斩那一下往后一缩，五连斩时往前探，它吼的时候一僵
  const flinch = Math.max(bump(a, T.clash, T.clash + 0.35), bump(a, T.click, T.click + 0.45), 0.6 * bump(a, T.roar, T.roar + 0.5));
  const lean = bump(a, T.cuts[0] - 0.1, T.cuts[4] + 0.2);
  const base = placePose({ ...poses.tense, ...crouch }, feet, yaw);
  return { pose: straightLegs({ ...base, pitch: base.pitch + 14 * flinch - 8 * lean, armR: (base.armR ?? 0) + 30 * flinch, armL: (base.armL ?? 0) + 24 * flinch, headPitch: lerp(4, Math.max(-50, down + 18), k) - 8 * flinch }), yaw };
};
export const huangPanAt = (a: number): HuangPanState => {
  if (a < T.hpGo) {
    // 墙沿上蹲着，起身、眼睛跟着那发炮往西
    const yaw = yawFromTo(hp0, mortarAt);
    const pose = drawBowPose(hp0, yaw, 0, lerp(-20, 6, smoothstep01(win(a, T.release, T.hpGo))), 0.1);
    return { pose: straightLegs({ ...pose, pitch: lerp(-16, -6, smoothstep01(win(a, 0, 0.4))), legR: 14, legL: -2 }), bowPull: 0 };
  }
  if (a < hpRun.t1) return { pose: runnerPose(hpRun, a, 30), bowPull: 0, afterimage: hpRun.speed(a) > 12 };
  return { pose: watchPose(hpWatch, a, hpRun.t1, true).pose, bowPull: 0 };
};
const lob = lobCast(T.lob);
const liuLobTrack = poseTrack([{ t: 0, pose: { ...poses.castForward, pitch: -10 } }, ...lob.keys, { t: T.liuGo, pose: { ...poses.lobRelease, armR: 60 }, ease: 'out' }]);
export const liuAt = (a: number): LiuState => {
  if (a < T.liuGo) {
    const yaw = yawFromTo(liu0, mortarP1);
    return { pose: straightLegs(placePose(liuLobTrack(a), liu0, yaw)) };
  }
  if (a < liuRun.t1) return { pose: runnerPose(liuRun, a, 27), afterimage: liuRun.speed(a) > 12 };
  return { pose: watchPose(liuWatch, a, liuRun.t1, false).pose };
};

// ---------- 事件 ----------
const hpLand = hpRun.leaps.map((l) => l.t1);
const liuLand = liuRun.leaps.map((l) => l.t1);
// 五刀碰上的地方：它的左爪、左肩、头背、背、腰（照翻过去那一刻他刀尖的位置挑在它身上）
const cutAt = (i: number): V3 => {
  const w = wMove.at(T.cuts[i]);
  const offs: V3[] = [
    [-0.9, -0.75, 1.6],
    [-0.35, -0.6, 2.4],
    [0.1, -0.25, 2.85],
    [0.45, -0.25, 2.0],
    [0.6, -0.1, 1.1],
  ];
  return add3(w, offs[i]);
};
const chest = (a: number) => up(wMove.at(a), 2.0);
const cutDirs: V3[] = [
  [0.3, 0, 1],
  [0.2, 0, -1],
  [0, 1, 0],
  [0, 1, 0],
  [0, 1, 0],
];
// 接：拔刀剑剑技：次元斩——它上半身那一团空间里几十道斩线同时斩开（光、扭曲、碎块）。现在拿十几下小的 slash 在它胸口周围一圈占位
const dimensionCuts: HitEvent[] = Array.from({ length: 14 }, (_, i) => {
  const ang = i * 2.399963;
  const r = 0.35 + 0.9 * ((i * 0.61803) % 1);
  const h = 1.2 + 1.8 * ((i * 0.38197 + 0.3) % 1);
  const c = wMove.at(T.click);
  return { t: T.click + (i % 5) * f(1), at: add3(c, [Math.cos(ang) * r, Math.sin(ang) * r, h]), kind: 'slash' as const, strength: i === 0 ? 2.4 : 1.1, dir: norm3([Math.cos(ang + 1.7), Math.sin(ang + 1.7), 0.3]) };
});
const hits: HitEvent[] = [
  { t: T.mortarHit, at: blastAt, kind: 'explosion', strength: 2.0 },
  ...hpLand.map((t) => ({ t, at: hpRun.at(t), kind: 'land' as const, strength: 0.6 })),
  ...liuLand.map((t) => ({ t, at: liuRun.at(t), kind: 'land' as const, strength: 0.6 })),
  { t: T.liLand, at: LAND1, kind: 'land', strength: 0.8 },
  // 接：打击反馈：撞墙那一下墙面往里凹、碎砖朝镜头喷——现在是 wall 的扭曲 + 方块崩碎
  { t: wallTouchA, at: G4(-908, -48.6, BREACH_Z), kind: 'wall', strength: 2.4, dir: flat(sub3(wallWest, wallEast)) },
  { t: T.wallOut, at: up(wallWest, 1.6), kind: 'wall', strength: 2.0, dir: flat(sub3(wallWest, wallEast)) },
  // 接：拔刀剑剑技：爪对刀——一大扇火花、闪光，两边都被推开（现在是夜幕招架闪光 + 刀磕的火花）
  { t: T.clash, at: clashPoint, kind: 'parry', strength: 2.8, dir: [-1, 0, 0.1] },
  ...T.cuts.map((c, i) => ({ t: c, at: cutAt(i), kind: 'slash' as const, strength: i === 4 ? 1.8 : 1.2, dir: cutDirs[i] })),
  { t: T.land2, at: behindLand, kind: 'land', strength: 0.5 },
  ...dimensionCuts,
];
// 碎方块：炸罩（小屋地面、北墙脚）、撞穿拱墙（基座、柱子，碎砖往西朝镜头喷）、滑退两只脚铲出的两道沟（z 220、222 两排地砖）
const slideFoot = (side: number) => ({ from: add3(clashLi, [0, side, -0.5]), to: add3(slideStop, [0, side, -0.5]) });
const breaks: BreakDef[] = [
  { t: T.mortarHit, kind: 'sphere', center: blastAt, radius: 1.7, seed: 1201, smoke: 1.0, maxDebris: 30 },
  ...breachBreaks({ from: wallTouch, to: wallWest, t0: wallTouchA, t1: T.wallOut }, G4(BREACH_WEST_X + 0.2, -51, BREACH_Z), { seed: 1202, push: [-1, 0, 0.15], smoke: 1.3, maxDebris: 70 }),
  ...[-0.6, 0.6].map((side, i): BreakDef => ({ t: T.clash + 0.02, kind: 'capsule', ...slideFoot(side), t1: T.slideEnd - 0.08, radius: 0.42, height: 0.7, seed: 1203 + i, smoke: 0.5, maxDebris: 8 })),
];
// 伤害数字：五刀一串蹦、次元斩一个大的；血条从 7-借刀 那一箭以后的 48473 掉到 41215
// （转组的 7-碎盾 要是也掉了血，HP_START 跟着改）
const HP_MAX = 50000;
const HP_START = 48473;
const cutDamage = [584, 612, 647, 703, 921];
const dimensionDamage = 3791;
export const hpAfter = HP_START - cutDamage.reduce((s, x) => s + x, 0) - dimensionDamage;
const damage = [
  ...T.cuts.map((c, i) => ({ t: c + 0.03, amount: cutDamage[i], at: add3(cutAt(i), [0, 0, 0.5]), crit: i === 4 })),
  { t: T.click + 0.05, amount: dimensionDamage, at: up(wMove.at(T.click), 3.2), crit: true },
];
const hud = (a: number): HudState => {
  if (a < T.jade) return {};
  const vis = smoothstep01(win(a, T.jade, T.jade + 0.12));
  return { jade: { hp: hpAfter, maxHp: HP_MAX, visibility: vis, anchor: chest(a), line: win(a, T.jade, T.jade + 0.3) } };
};

// ---------- 镜头 ----------
// 同一场机位都在动作线南边（交手那条线 z 221.5，追兵在北边墙上）：监守者往西冲是画面里从右往左，李樱往东是从左往右
const wAt = (a: number) => wMove.at(a);
const liChest = (a: number) => up(liMove.at(a), 1.2);
export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  mortars: mortarsAt,
  stops,
  hits,
  breaks,
  woolGone: woolHit,
  damage,
  hud,
  shots: [
    // 墙头：两人身后（东边）略高，往西看：刘心忠抡杖甩出追踪炮，炮往西上方蹿走；下面监守者头一甩跟过去、往西冲
    { name: '墙头', t0: 0, t1: 0.8, cam: dollyShot(0, 0.8, { pos: G4(-858.4, -42.3, 216.9), tgt: G4(-867.2, -46.9, 214.6), lens: 20 }, { pos: G4(-858.8, -42.4, 217.1), tgt: G4(-869.0, -47.4, 215.2), lens: 20 }) },
    // 炸罩：小屋东边那道矮墙（z 226）后头、高出屋顶往西下方看进没顶的小屋：炮从右上方扎进羊毛罩，炸开；他从火光里蹬起来、蹿出画面上沿就切
    { name: '炸罩', t0: 0.8, t1: 1.13, cam: dollyShot(0.8, 1.13, { pos: G4(-947.2, -43.6, 227.6), tgt: G4(-952.5, -48.4, 229.3), lens: 18 }, { pos: G4(-947.3, -43.5, 227.7), tgt: G4(-952.3, -47.6, 229.0), lens: 18 }) },
    // 跃起：高墙北边、巷子上空高处往南下看：他翻着跟头从火光和羊毛里冲出来，越过墙头朝镜头扑来（镜头跟着他往下摇）
    { name: '跃起', t0: 1.13, t1: 1.62, cam: (a) => ({ pos: G4(-949.3, -37.6, 219.3), tgt: up(liMove.at(a), 0.8), lens: 18 }) },
    // 冲：南边侧跟（离地 2.3 米，高过场子里那几块两格高的碎石）：监守者从右往左冲过场子（24 米/秒），背后北墙走道上两个追兵也在往西跑
    { name: '冲', t0: 1.62, t1: 2.4, cam: trackShot(wAt, [2.8, -6.2, 2.3], [-1.2, 0, 2.7], 18, 0.05) },
    // 破墙：跟在李樱身后（西边、偏南一点：再往南会擦着巷子西头那堵墙的角）往东追拍：他迎着拱墙冲；墙朝镜头炸开，监守者钻出来迎面扑上
    { name: '破墙', t0: 2.4, t1: 2.88, cam: trackShot((a) => liMove.at(a), [-3.4, -0.6, 1.35], [6.0, 0, 0.5], 20, 0.03) },
    // 爪对刀：正南边 4 米（巷子南边那排房子到 x −923 为止，这里往南还空着）平视碰上那一点：他在左、它在右，
    //   他居合拔刀硬接，火花、闪光；顿帧完刚往后滑就切
    { name: '爪对刀', t0: 2.88, t1: T.clash + 0.06, cam: dollyShot(2.88, T.clash + 0.06, { pos: G4(-921.2, -48.9, 225.8), tgt: clashPoint, lens: 16 }, { pos: G4(-921.3, -48.9, 225.6), tgt: clashPoint, lens: 16 }) },
    // 滑退：西头低机位、偏南往东看：他朝镜头滑过来、两只脚铲出两道沟、火花往后甩；它在他右后方扑上来
    { name: '滑退', t0: T.clash + 0.06, t1: T.vault - 0.02, cam: (a) => ({ pos: G4(-931.7, -49.5, 223.5), tgt: lerpV(liChest(a), chest(a), 0.4) as V3, lens: 18 }) },
    // 连斩：绕着它，从西南边转到东南边：他蹬地扑上来翻过它的左肩，一路五刀，落在它身后
    { name: '连斩', t0: T.vault - 0.02, t1: T.land2 + 0.3, cam: orbitShot(T.vault, T.land2 + 0.3, (a) => lerpV(chest(a), liChest(a), 0.35) as V3, [4.6, 4.3], [-0.4, 0.4], [-62, -16], 18, 0.2) },
    // 次元斩：它身后——拱墙西面外，他面朝镜头站着收刀，它在他背后；「咔」那一下它上半身那一团斩开
    { name: '次元斩', t0: T.land2 + 0.3, t1: T.roar + 0.25, cam: dollyShot(T.land2 + 0.3, T.roar + 0.25, { pos: G4(-915.5, -49.3, 223.5), tgt: lerpV(liChest(T.land2 + 0.3), chest(T.click), 0.4) as V3, lens: 20 }, { pos: G4(-915.6, -49.35, 223.35), tgt: lerpV(liChest(T.click), chest(T.click), 0.45) as V3, lens: 21 }) },
    // 血条：南边低机位仰拍它：Jade 血条滑出来（41215 / 50000），它吼着转过身对准他；他退一步
    { name: '血条', t0: T.roar + 0.25, t1: 99, cam: dollyShot(T.roar + 0.25, endA, { pos: G4(-918.7, -50.3, 226.6), tgt: up(knockAt, 2.2), lens: 18 }, { pos: G4(-918.5, -50.3, 226.3), tgt: lerpV(up(knockAt, 2.3), up(liStand, 1.3), 0.3) as V3, lens: 19 }) },
  ],
};
