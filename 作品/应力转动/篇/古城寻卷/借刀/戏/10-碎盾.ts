// 7-碎盾（转 3）：监守者冲黄叛去了。一爪扫空——黄叛从它头顶翻过去，落在刘心忠身边；它掉头跳起来砸，两人往两边扑，地上砸出坑、刘心忠原来那面盾一起砸碎；
//   它冲着黄叛直撞，黄叛往边上一滚，它一头撞穿北墙墙脚；刘心忠跑过来再立一面盾，它从墙里拔出来一拳把盾打碎（护盾血打完原版就碎掉消失）。
//   刘心忠把苦力怕头往两人脚下一砸，炸自己，把两人一起炸上北墙墙头。李樱趁它撞墙那一下从羊毛上下来，往西边跑了（接 7-羊毛罩）。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { add3, arcMoveTimed, bump, dist3, holdAt, lerpV, lineMove, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { placePose, poses, sheathed } from '../动作/姿势库.ts';
import { dollyShot } from '../动作/镜头.ts';
import { storyAt } from '../时钟.ts';
import * as b7 from './07-第四声.ts';
import * as b9 from './09-借刀.ts';
import type { ArrowState, Beat, HitStop, HuangPanState, LiuState, LiYingState, MortarState, ShieldState, WardenState } from './类型.ts';

const key = '7-碎盾';
export const SEC = 7.5;
const b9End = b9.endA;
const W0 = b9.wardenAt(b9End).p;
const hp0 = b9.huangPanAt(b9End).pose.loc as V3;
const liu0 = b9.liuAt(b9End).pose.loc as V3;
const li0 = b9.liYingAt(b9End).pose.loc as V3;
const flat = (v: V3): V3 => norm3([v[0], v[1], 0]);

// ---------- 时刻 ----------
const swipeA = 0.08; // 一爪扫过去（攻击动画 0.333 秒）
const vault = arcMoveTimed(hp0, G4(-866.8, -51, 218.5), 0.1, 0.8, 4.4); // 从它头顶翻过去
const V1 = vault.at(vault.t1);
const leapT0 = 1.3;
const slamA = 1.95;
const WL = G4(-866.7, -51, 218.3);
const leap = arcMoveTimed(W0, WL, leapT0, slamA, 2.6);
const diveT0 = 1.42;
const D_hp = G4(-865.2, -51, 214.7);
const D_liu = G4(-869.4, -51, 220.4);
const hpDive = arcMoveTimed(V1, D_hp, diveT0, diveT0 + 0.45, 0.7);
const liuDive = arcMoveTimed(liu0, D_liu, diveT0 + 0.03, diveT0 + 0.5, 0.6);
const chargeT0 = 2.35;
const wallA = 2.78;
const wallHit = G4(-865.4, -50.4, 213.9);
const WIn = G4(-865.5, -51, 212.7);
const rollT0 = 2.42;
const R_hp = G4(-869.4, -51, 215.4);
const L4 = G4(-870.3, -51, 216.4);
const liuRun = lineMove(D_liu, L4, 2.3, 3.1, 'inOut');
const shieldCastA = 3.08;
const pullT0 = 2.95;
const WOut = G4(-866.2, -51, 214.7);
const WP = G4(-867.5, -51, 215.1);
const punchA = 3.62; // 攻击动画开始；爪子落在 +0.13
const shatterA = punchA + 0.13;
const K_hp = G4(-870.8, -51, 215.0);
const K_liu = G4(-871.6, -51, 216.5);
const mortarA = 4.2;
const mortarAt = G4(-871.2, -51, 215.7);
const flyT1 = 5.2;
// 落在墙头南沿垛口外那一排（z 214，脚底 −45）：从墙脚往上看看得见人
const hpTop = G4(-862.5, -45, 214.45);
const liuTop = G4(-864.4, -45, 214.35);
const hpFly = arcMoveTimed(K_hp, hpTop, mortarA + 0.02, flyT1, 4.0);
const liuFly = arcMoveTimed(K_liu, liuTop, mortarA + 0.03, flyT1 + 0.04, 4.0);
const stops: HitStop[] = [
  { t: slamA, hold: 0.08 },
  { t: wallA, hold: 0.07 },
  { t: shatterA, hold: 0.08 },
  { t: mortarA, hold: 0.06 },
];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);

// ---------- 监守者 ----------
const wTrack = moveTrack([
  holdAt(W0, 0, leapT0),
  leap,
  holdAt(WL, slamA, chargeT0),
  lineMove(WL, add3(wallHit, [0, 0, -0.6]), chargeT0, wallA, 'in'),
  lineMove(add3(wallHit, [0, 0, -0.6]), WIn, wallA, wallA + 0.12, 'out'),
  lineMove(WIn, WOut, pullT0, pullT0 + 0.4, 'inOut'),
  lineMove(WOut, WP, 3.4, punchA + 0.05, 'in'),
]);
const yawW = (a: number) => {
  const toHp0 = yawFromTo(W0, hp0);
  const toV1 = nearAngle(toHp0, yawFromTo(W0, V1));
  if (a < leapT0) return lerp(toHp0, toV1, smoothstep01(win(a, 0.3, 1.1)));
  const toWL = nearAngle(toV1, yawFromTo(W0, WL));
  if (a < slamA) return lerp(toV1, toWL, smoothstep01(win(a, leapT0, leapT0 + 0.2)));
  const toWall = nearAngle(toWL, yawFromTo(WL, wallHit));
  if (a < pullT0 + 0.3) return lerp(toWL, toWall, smoothstep01(win(a, slamA + 0.1, chargeT0)));
  const toThem = nearAngle(toWall, yawFromTo(WOut, lerpV(K_hp, K_liu, 0.5) as V3));
  if (a < mortarA) return lerp(toWall, toThem, smoothstep01(win(a, pullT0 + 0.3, 3.5)));
  // 两人飞上墙头：转过去仰头看
  return lerp(toThem, nearAngle(toThem, yawFromTo(WP, lerpV(hpTop, liuTop, 0.5) as V3)), smoothstep01(win(a, mortarA + 0.2, flyT1)));
};
export const wardenAt = (a: number): WardenState => {
  const anims: WardenState['anims'] = {};
  if (a >= swipeA && a < swipeA + 0.34) anims.攻击 = a - swipeA;
  if (a >= punchA && a < punchA + 0.34) anims.攻击 = a - punchA;
  const p = wTrack.at(a);
  // 冲的时候迈腿：走过的距离当摆腿相位
  const run = a >= chargeT0 && a < wallA + 0.1 ? 1 : a >= 3.4 && a < punchA ? 0.8 : 0;
  const legPhase = dist3(p, WL) * 1.6 + dist3(p, W0) * 0.2;
  // 蹲身起跳、空中前栽、砸地压低；撞墙一头扎进去；拔出来往后仰
  const lean = 14 * bump(a, leapT0 - 0.25, leapT0 + 0.1) + 18 * win(a, leapT0, slamA) * (1 - win(a, slamA, slamA + 0.35)) + 20 * smoothstep01(win(a, chargeT0, wallA)) * (1 - smoothstep01(win(a, wallA + 0.1, pullT0 + 0.3))) - 8 * bump(a, pullT0, pullT0 + 0.45) + 12 * bump(a, punchA - 0.1, punchA + 0.35);
  const lookUp = smoothstep01(win(a, mortarA + 0.3, flyT1 + 0.2));
  return {
    p,
    yaw: yawW(a) + 180,
    sec: storyAt(key, a),
    anims,
    walkCycle: run ? { legPhase, amplitude: run } : undefined,
    lean,
    headPitch: 38 * lookUp,
    hurt: 0,
    heartbeatTicks: 18,
  };
};

// ---------- 黄叛 ----------
const hpMove = moveTrack([
  holdAt(hp0, 0, vault.t0),
  vault,
  holdAt(V1, vault.t1, diveT0),
  hpDive,
  holdAt(D_hp, hpDive.t1, rollT0),
  lineMove(D_hp, R_hp, rollT0, rollT0 + 0.38, 'out'),
  holdAt(R_hp, rollT0 + 0.38, shatterA),
  lineMove(R_hp, K_hp, shatterA, shatterA + 0.25, 'out'),
  holdAt(K_hp, shatterA + 0.25, mortarA + 0.02),
  hpFly,
  holdAt(hpTop, flyT1, SEC),
]);
// 前空翻：身子绕髋转一圈
const flip = (a: number) => -360 * smoothstep01(win(a, 0.22, 0.72));
const hpTrack = poseTrack([
  { t: 0, pose: { ...poses.tense } },
  { t: 0.1, pose: { ...poses.tense, kneeR: 60, kneeL: 60, pitch: -18 }, ease: 'in' },
  { t: 0.2, pose: { ...poses.tuck }, ease: 'out' },
  { t: 0.7, pose: { ...poses.tuck }, ease: 'linear' },
  { t: vault.t1, pose: { ...poses.heroLand }, ease: 'in' },
  { t: 1.15, pose: { ...poses.guard }, ease: 'inOut' },
  { t: diveT0, pose: { ...poses.dash }, ease: 'snap' },
  { t: diveT0 + 0.45, pose: { ...poses.recoil }, ease: 'in' },
  { t: rollT0, pose: { ...poses.recoil }, ease: 'linear' },
  { t: rollT0 + 0.1, pose: { ...poses.tuck }, ease: 'out' },
  { t: rollT0 + 0.38, pose: { ...poses.heroLand }, ease: 'in' },
  { t: 3.25, pose: { ...poses.tense }, ease: 'inOut' },
  { t: shatterA + 0.02, pose: { ...poses.recoil }, ease: 'snap' },
  { t: mortarA, pose: { ...poses.tense, pitch: -10 }, ease: 'inOut' },
  { t: mortarA + 0.05, pose: { ...poses.flail }, ease: 'snap' },
  { t: mortarA + 0.5, pose: { ...poses.tuck }, ease: 'inOut' },
  { t: flyT1, pose: { ...poses.heroLand }, ease: 'in' },
  { t: flyT1 + 0.6, pose: { ...poses.tense, pitch: -16, headPitch: -30 }, ease: 'inOut' },
]);
const hpYaw = (a: number) => {
  if (a < vault.t1) return yawFromTo(hp0, V1);
  if (a < diveT0) return yawFromTo(V1, W0);
  if (a < rollT0 + 0.38) return yawFromTo(D_hp, WL);
  if (a < mortarA) return yawFromTo(R_hp, WOut);
  if (a < flyT1) return yawFromTo(K_hp, hpTop);
  return yawFromTo(hpTop, WP);
};
export const huangPanAt = (a: number): HuangPanState => {
  const air = (a > vault.t0 && a < vault.t1) || (a > diveT0 && a < hpDive.t1) || (a > mortarA && a < flyT1);
  const pose = hpTrack(a);
  return { pose: { ...placePose(pose, hpMove.at(a), hpYaw(a)), pitch: (pose.pitch ?? 0) + (a < 0.8 ? flip(a) : 0), ...(air ? { ground: 0 } : {}) }, bowPull: 0 };
};

// ---------- 刘心忠 ----------
const liuMove = moveTrack([
  holdAt(liu0, 0, liuDive.t0),
  liuDive,
  holdAt(D_liu, liuDive.t1, liuRun.t0),
  liuRun,
  holdAt(L4, liuRun.t1, shatterA),
  lineMove(L4, K_liu, shatterA, shatterA + 0.28, 'out'),
  holdAt(K_liu, shatterA + 0.28, liuFly.t0),
  liuFly,
  holdAt(liuTop, liuFly.t1, SEC),
]);
const liuTrack = poseTrack([
  { t: 0, pose: { ...poses.shieldPush, pitch: 2 } },
  { t: diveT0, pose: { ...poses.dash }, ease: 'snap' },
  { t: liuDive.t1, pose: { ...poses.recoil }, ease: 'in' },
  { t: 2.3, pose: { ...poses.dash, pitch: -24 }, ease: 'inOut' },
  { t: shieldCastA - 0.1, pose: { ...poses.castForward }, ease: 'out' },
  { t: shieldCastA + 0.25, pose: { ...poses.shieldPush }, ease: 'out' },
  { t: shatterA + 0.02, pose: { ...poses.recoil }, ease: 'snap' },
  { t: mortarA - 0.2, pose: { ...poses.castDown }, ease: 'out' },
  { t: mortarA, pose: { ...poses.castDown, pitch: -40 }, ease: 'in' },
  { t: mortarA + 0.06, pose: { ...poses.flail }, ease: 'snap' },
  { t: mortarA + 0.5, pose: { ...poses.tuck }, ease: 'inOut' },
  { t: liuFly.t1, pose: { ...poses.heroLand }, ease: 'in' },
  { t: liuFly.t1 + 0.6, pose: { ...poses.tense, pitch: -14, headPitch: -28 }, ease: 'inOut' },
]);
const liuYaw = (a: number) => {
  if (a < diveT0) return yawFromTo(liu0, W0);
  if (a < 2.3) return yawFromTo(D_liu, WL);
  if (a < liuRun.t1) return yawFromTo(D_liu, L4);
  if (a < mortarA) return yawFromTo(L4, WP);
  if (a < liuFly.t1) return yawFromTo(K_liu, liuTop);
  return yawFromTo(liuTop, WP);
};
export const liuAt = (a: number): LiuState => {
  const air = (a > liuDive.t0 && a < liuDive.t1) || (a > mortarA && a < liuFly.t1);
  return { pose: { ...placePose(liuTrack(a), liuMove.at(a), liuYaw(a)), ...(air ? { ground: 0 } : {}) }, hurt: a > mortarA && a < mortarA + 0.25 };
};

// ---------- 护盾：原来那面被它一跳砸碎；他再立一面，挨一拳就碎 ----------
const shieldOld = b9.shieldAt(b9End);
const shieldNewDir = norm3(sub3(add3(WP, [0, 0, 1.7]), add3(L4, [0, 0, 1.5])));
const shieldNew = { at: add3(add3(L4, scale3(flat(shieldNewDir), 1.5)), [0, 0, 1.4]), dir: shieldNewDir };
export const shieldAt = (a: number): ShieldState | undefined => {
  if (a < slamA) return { ...shieldOld, sec: shieldOld.sec + a };
  if (a < shieldCastA) return undefined;
  if (a < shatterA + 0.05) return { ...shieldNew, sec: a - shieldCastA, fade: smoothstep01(win(a, shieldCastA, shieldCastA + 0.12)) * (1 - win(a, shatterA, shatterA + 0.05)) };
  return undefined;
};

// ---------- 迫击炮：往两人脚下一砸 ----------
const mortarsAt = (a: number): MortarState[] => (a >= mortarA - 0.16 && a < mortarA ? [{ at: lerpV(add3(K_liu, [0.3, 0, 1.3]), mortarAt, win(a, mortarA - 0.16, mortarA)) as V3, vel: [0, 0, -9] }] : []);

// ---------- 李樱：它撞墙那一下，从羊毛上下来往西跑 ----------
const liGo = 2.98;
const liRunTo = G4(-905.5, -51, 216.5);
const liMove = moveTrack([holdAt(li0, 0, liGo), arcMoveTimed(li0, add3(li0, [-1.6, 0.3, -1]), liGo, liGo + 0.22, 0.3), lineMove(add3(li0, [-1.6, 0.3, -1]), liRunTo, liGo + 0.22, liGo + 2.2, 'dash')]);
const liTrack = poseTrack([
  { t: 0, pose: { ...poses.rest, armR: 30, armRRoll: 10, elbowR: 40, headPitch: 4 } },
  { t: liGo, pose: { ...poses.tense, pitch: -14 }, ease: 'in' },
  { t: liGo + 0.22, pose: { ...poses.dash }, ease: 'out' },
]);
export const liYingAt = (a: number): LiYingState => {
  const p = liMove.at(a);
  const yaw = a < liGo ? yawFromTo(li0, W0) : yawFromTo(li0, liRunTo);
  // 跑出这片场子就不画了（下一段在 #240 接上）
  return { pose: { ...placePose(liTrack(a), p, yaw), ...(a > liGo && a < liGo + 0.22 ? { ground: 0 } : {}) }, blade: sheathed, hidden: a > liGo + 2.2, afterimage: a > liGo + 0.2 };
};

// 7-第四声 扎在地上的箭：它一跳砸在旁边，箭跟着地面一起没了
const arrowsAt = (a: number): ArrowState[] => (a < slamA ? [b7.stuckArrow] : []);

export const times = { slamA, wallA, shatterA, mortarA, flyT1, liGo, endA };
const crater = add3(WL, [0, 0, -0.5]);
const perpVault: V3 = (() => {
  // 翻的路线往东南那一侧（北边是城墙）
  const d = flat(sub3(V1, hp0));
  return [-d[1], d[0], 0];
})();
const midVault = lerpV(hp0, V1, 0.5) as V3;
const topMid = lerpV(hpTop, liuTop, 0.5) as V3;
const shieldBack = flat(sub3(L4, WP));
const shieldSide: V3 = [shieldBack[1], -shieldBack[0], 0];
const upBack = flat(sub3(WP, lerpV(hpTop, liuTop, 0.5) as V3));
const upSide: V3 = [-upBack[1], upBack[0], 0];
const flyMid = (a: number) => lerpV(hpMove.at(a), liuMove.at(a), 0.5) as V3;

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  shield: shieldAt,
  mortars: mortarsAt,
  arrows: arrowsAt,
  stops,
  hits: [
    { t: slamA, at: add3(WL, [0, 0, 0.1]), kind: 'hammer', strength: 2.6, dir: [0, 0, -1] },
    { t: wallA, at: wallHit, kind: 'wall', strength: 2.6, dir: flat(sub3(wallHit, WL)) },
    { t: shatterA, at: shieldNew.at, kind: 'shield', strength: 2.6, dir: scale3(shieldNewDir, -1) },
    { t: mortarA, at: mortarAt, kind: 'explosion', strength: 1.8 },
    { t: flyT1, at: hpTop, kind: 'land', strength: 1.0 },
    { t: liuFly.t1, at: liuTop, kind: 'land', strength: 0.9 },
  ],
  breaks: [
    { t: slamA, kind: 'sphere', center: crater, radius: 2.2, seed: 71, smoke: 0.4, maxDebris: 22 },
    { t: chargeT0 + 0.32, kind: 'capsule', from: G4(-865.3, -50.4, 214.9), to: G4(-865.5, -50.4, 211.6), t1: wallA + 0.12, radius: 1.2, height: 2.8, seed: 72, smoke: 0.45, maxDebris: 18 },
    { t: mortarA, kind: 'sphere', center: mortarAt, radius: 1.3, seed: 73, smoke: 0.5 },
  ],
  shots: [
    // 挥：南边稍远，一爪扫过去，黄叛蹿起来从它头顶翻过去（背景是北墙）
    { name: '挥', t0: 0, t1: 1.05, cam: (a) => {
      const me = hpMove.at(a);
      const k = smoothstep01(win(a, 0, 1.05));
      return { pos: lerpV(G4(-861.0, -49.6, 224.2), G4(-861.8, -49.65, 224.0), k) as V3, tgt: lerpV(add3(W0, [0, 0, 2.0]), add3(me, [0, 0, 0.9]), 0.45) as V3, lens: 25 };
    } },
    // 扑：西南边，它转过身蹲下一跳扑过来，两人往两边扑开
    { name: '扑', t0: 1.05, t1: slamA, cam: dollyShot(1.05, slamA, { pos: G4(-875.0, -49.4, 222.2), tgt: add3(WL, [0, 0, 1.7]), lens: 24 }, { pos: G4(-875.2, -49.45, 222.4), tgt: add3(WL, [0, 0, 1.2]), lens: 23 }) },
    // 砸：南边高一点、退开七八格，坑、碎块、两人被震飞都在画里
    { name: '砸', t0: slamA, t1: chargeT0 + 0.05, cam: dollyShot(slamA, chargeT0, { pos: G4(-865.4, -48.5, 225.6), tgt: add3(WL, [0, 0, 0.7]), lens: 24 }, { pos: G4(-865.5, -48.4, 226.0), tgt: add3(WL, [0, 0, 0.9]), lens: 24 }) },
    // 撞：东边顺着墙脚往西看（侧面），它从左边冲过来，黄叛往远处滚开，它一头扎进右边的墙里
    { name: '撞', t0: chargeT0 + 0.05, t1: pullT0, cam: dollyShot(chargeT0, pullT0, { pos: G4(-859.4, -49.0, 216.0), tgt: G4(-865.8, -49.4, 215.4), lens: 25 }, { pos: G4(-859.6, -49.05, 215.9), tgt: G4(-865.6, -49.3, 214.4), lens: 25 }) },
    // 走：她从羊毛上跳下来，压低身子从镜头边上往西蹿过去（没人看她）
    { name: '走', t0: pullT0, t1: 3.38, cam: (a) => ({ pos: G4(-880.6, -49.6, 217.6), tgt: add3(liMove.at(a), [0, 0, 0.9]), lens: 26 }) },
    // 盾：刘心忠身后，新立的盾挡在前面；它从墙里拔出来，一拳把盾打碎
    { name: '盾', t0: 3.38, t1: mortarA - 0.08, cam: dollyShot(3.38, mortarA, { pos: add3(L4, add3(scale3(shieldBack, 3.6), add3(scale3(shieldSide, 1.1), [0, 0, 2.0]))), tgt: add3(WP, [0, 0, 1.6]), lens: 25 }, { pos: add3(L4, add3(scale3(shieldBack, 3.8), add3(scale3(shieldSide, 1.15), [0, 0, 1.95]))), tgt: add3(WP, [0, 0, 1.5]), lens: 25 }) },
    // 炸：西南边贴地广角，他往脚下一砸，两人被炸上天
    { name: '炸', t0: mortarA - 0.08, t1: mortarA + 0.42, cam: dollyShot(mortarA - 0.08, mortarA + 0.42, { pos: G4(-877.2, -49.6, 223.0), tgt: add3(mortarAt, [0, 0, 1.6]), lens: 21 }, { pos: G4(-877.3, -49.65, 223.2), tgt: add3(mortarAt, [0, 0, 4.4]), lens: 20 }) },
    // 飞：墙头东边往西看，两人朝墙头飞上来、落下
    { name: '飞', t0: mortarA + 0.42, t1: flyT1 + 0.2, cam: (a) => ({ pos: G4(-856.2, -43.6, 214.7), tgt: add3(lerpV(flyMid(a), topMid, 0.6) as V3, [0, 0, 0.6]), lens: 26 }) },
    // 墙：它身后过肩仰拍，墙头上两个人往下看着它
    { name: '墙', t0: flyT1 + 0.2, t1: 99, cam: dollyShot(flyT1 + 0.2, SEC, { pos: add3(WP, add3(scale3(upBack, 2.6), add3(scale3(upSide, 1.0), [0, 0, 2.5]))), tgt: add3(topMid, [0, 0, -0.6]), lens: 22 }, { pos: add3(WP, add3(scale3(upBack, 2.8), add3(scale3(upSide, 1.05), [0, 0, 2.45]))), tgt: add3(topMid, [0, 0, -0.5]), lens: 23 }) },
  ],
};
