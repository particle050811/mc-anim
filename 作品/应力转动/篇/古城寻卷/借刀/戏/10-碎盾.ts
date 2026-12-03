// 7-碎盾（转 3，第三版）：监守者打追兵，乱、狠，没有台词。场子东北角北墙根下那条通道（z 215～220）和它南边的空地、西南的高塔（x −884～−869）。
//   黄叛往东窜，它蹲身跳起十一格追过去砸地，他贴地扑开；刘心忠在巷口甩出三发追踪炮拐着弯砸在它背上，它几乎没晃，转身冲他（18 米/秒），
//   一头撞穿中间那截断墙 (−861～−859, 221～222)，一拳打碎他刚立起来的护盾，把他打飞、撞穿高塔东南角三根柱子滑出去。
//   李樱趁乱从羊毛上跳走，一块羊毛一块羊毛往西去（剧本 4.8～6.0 插的那一镜）。黄叛翻上北墙缺口东头那道墙沿（脚底 −49，头上没顶）往它背上连射，
//   它转身蓄音爆；刘心忠炸自己火箭跳扑到他身边，往两人脚下砸一炮，把两人崩上北墙顶；音爆从墙沿轰过去，在墙缺口和北边那栋楼上轰出一条沟。
//   跟剧本不一样的地方（场地定的）：刘心忠撞穿的「屋子」是高塔东南角的柱子；音爆轰穿的是北墙缺口东头和墙北那栋大楼，不是三间屋子。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { add3, arcMoveTimed, bump, dist3, holdAt, lerpV, mixJoints, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo, type MoveSeg } from '../动作/关键帧.ts';
import { dollyShot } from '../动作/镜头.ts';
import { full, lobCast, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { storyAt } from '../时钟.ts';
import * as b9 from './09-借刀.ts';
import { bowTip } from './风矢.ts';
import { endFix, flat, forwardOf, gaitTable, rightOf, runningPose, sprint, toward, tremble, WARDEN_BODY, wardenBodyPitch, wardenPoint } from './转-共用.ts';
import type { ArrowState, Beat, BlockPos, BoomDef, BreakDef, HitEvent, HitStop, HuangPanState, LiuState, LiYingState, MortarState, ShieldState, WardenState } from './类型.ts';

const key = '7-碎盾';
export const SEC = 11;
const b9End = b9.endA;
const w9 = b9.wardenAt(b9End);
const W9 = w9.p;
const HP9 = b9.huangPanAt(b9End).pose.loc as V3;
const LIU9 = b9.liuAt(b9End).pose.loc as V3;
const LI9 = b9.liYingAt(b9End).pose.loc as V3;
const deg = 180 / Math.PI;

// ---------- 地方（游戏坐标量的，见文件头） ----------
const S1 = G4(-853.8, -51, 218.6); // 砸地点：黄叛刚才站的地方
const P1 = G4(-867.26, -51, 224.06); // 冲到刘心忠跟前停下（一路撞穿断墙）
const L1 = G4(-868.6, -51, 225.4); // 刘心忠立盾的地方（巷口）
const PUNCH_DIR = flat(sub3(L1, P1)); // 一拳往西南
const P2 = add3(P1, scale3(PUNCH_DIR, 1.4)); // 打飞他以后往塔那边跟两步、嗅
const HL = G4(-867.5, -49, 212.1); // 北墙缺口东头的墙沿（脚底 −49，羊毛上，头上没顶），黄叛往它背上射的地方
const LL = G4(-866.5, -49, 211.6); // 刘心忠火箭跳落在黄叛身边
const LS = G4(-882.6, -51, 239.4); // 刘心忠被打飞、撞穿塔角滑到这里

// ---------- 时刻（动作秒）、打击停顿 ----------
export const t = {
  crouch: 0.0, jump: 0.3, slam: 1.22,
  hpRun: 0.06, hpDive: 0.8, hpDiveEnd: 1.06,
  lob: 1.3, mortarHits: [1.95, 2.07, 2.19],
  turn0: 2.2, charge0: 2.5, ruin: 2.98, charge1: 3.32, punch: 3.28, shatter: 3.45,
  shieldUp: 2.72,
  liuPillar: 3.86, liuSlide: 3.98, liuStop: 4.45,
  liLeave: 4.4,
  hpLedge: 3.62,
  arrowRel: [5.27, 5.57, 5.87, 6.17],
  wTurnHp: 6.4,
  boom: 7.0, fire: 8.7,
  rocket: 7.5, rocketLand: 8.35, blast: 8.45, topLand: 9.12,
};
const stops: HitStop[] = [
  { t: t.slam, hold: 10 / 60 },
  { t: t.ruin, hold: 3 / 60 },
  { t: t.shatter, hold: 8 / 60 },
  { t: t.liuPillar, hold: 3 / 60 },
  { t: t.blast, hold: 2 / 60 },
  { t: t.fire, hold: 4 / 60 },
];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);

// ---------- 黄叛：往东窜 → 扑开 → 滚、起身 → 绕到北墙根往西窜 → 翻上墙沿 → 连射 → 僵 → 被崩上墙顶 ----------
const R1 = G4(-853.0, -51, 217.8);
const D1 = G4(-847.6, -51, 222.9);
const ROLL = G4(-846.4, -51, 224.4);
const hpDash = sprint([HP9, lerpV(HP9, R1, 0.5) as V3, R1], t.hpRun, 30, 0.05, 0.1);
const hpDive = arcMoveTimed(R1, D1, t.hpDive, t.hpDiveEnd, 0.6);
const hpRoll: MoveSeg = { t0: t.hpDiveEnd, t1: 1.4, at: (x) => lerpV(D1, ROLL, smoothstep01(win(x, t.hpDiveEnd, 1.4))) as V3 };
const hpRun2 = sprint([ROLL, G4(-850.5, -51, 219.0), G4(-853.0, -51, 216.2), G4(-860.0, -51, 215.9), G4(-864.9, -51, 215.7)], 2.5, 27, 0.05, 0.08);
const hpHop = arcMoveTimed(G4(-864.9, -51, 215.7), HL, hpRun2.t1, t.hpLedge, 1.4);
const hpBlast = arcMoveTimed(HL, endFix.hp, t.blast, t.topLand, 2.6);
const hpMove = moveTrack([holdAt(HP9, 0, t.hpRun), hpDash, holdAt(R1, hpDash.t1, t.hpDive), hpDive, hpRoll, holdAt(ROLL, 1.4, hpRun2.t0), hpRun2, hpHop, holdAt(HL, t.hpLedge, t.blast), hpBlast, holdAt(endFix.hp, t.topLand, SEC)]);
const hpGait1 = gaitTable(hpDash.at, hpDash.t0, hpDash.t1);
const hpGait2 = gaitTable(hpRun2.at, hpRun2.t0, hpRun2.t1);
const aimP = (k: number) => add3(P2, [0, 0, 1.5 + 0.12 * k]);
const hpAimYaw = yawFromTo(HL, P2);
const hpAimPitch = Math.atan2(aimP(0)[2] - (HL[2] + 1.55), Math.hypot(P2[0] - HL[0], P2[1] - HL[1])) * deg;
export const huangPanAt = (a: number): HuangPanState => {
  const p = hpMove.at(a);
  if (a < t.hpRun) return { ...b9.huangPanAt(b9End), pose: { ...b9.huangPanAt(b9End).pose, loc: p } };
  if (a < hpDash.t1) return { pose: runningPose(hpDash.at, hpGait1, a), bowPull: 0, afterimage: true };
  if (a < t.hpDive) {
    // 刹住、回头：它已经在头顶上了
    const k = smoothstep01(win(a, hpDash.t1, t.hpDive));
    const yaw = lerp(yawFromTo(HP9, R1), nearAngle(yawFromTo(HP9, R1), yawFromTo(R1, W9)), k);
    return { pose: { ...placePose(mixJoints(full(poses.dash), full(poses.tense), k), p, yaw), headPitch: 20 + 25 * k }, bowPull: 0 };
  }
  if (a < t.hpDiveEnd) return { pose: { ...placePose(poses.dash, p, yawFromTo(R1, D1)), pitch: -70, ground: 0 }, bowPull: 0, afterimage: true };
  if (a < 1.4) return { pose: { ...placePose(poses.tuck, p, yawFromTo(R1, D1)), pitch: -360 * win(a, t.hpDiveEnd, 1.4), ground: 0 }, bowPull: 0 };
  if (a < hpRun2.t0) {
    // 起身，蹲着看它挨炮、转身冲刘心忠去
    const up = smoothstep01(win(a, 1.4, 1.7));
    return { pose: { ...placePose(mixJoints(full(poses.heroLand), full(poses.tense), up), ROLL, yawFromTo(ROLL, S1)), headPitch: 6 }, bowPull: 0 };
  }
  if (a < hpRun2.t1) return { pose: runningPose(hpRun2.at, hpGait2, a), bowPull: 0, afterimage: true };
  if (a < t.hpLedge) return { pose: { ...placePose(poses.tuck, p, yawFromTo(G4(-864.9, -51, 215.7), HL)), ground: 0, pitch: -10 }, bowPull: 0 };
  if (a < t.blast) {
    // 墙沿上：蹲落 → 搭箭 → 连射四箭（每箭 0.3 秒：拉、放）→ 它转身，僵住，弓垂下来、手抖
    const land = smoothstep01(win(a, t.hpLedge, t.hpLedge + 0.3));
    const rel = t.arrowRel;
    const draw = a < rel[0] - 0.55 ? smoothstep01(win(a, 4.2, 4.7)) * 0.4 : (() => {
      for (let i = 0; i < rel.length; i++) {
        if (a < rel[i]) return i === 0 ? smoothstep01(win(a, rel[0] - 0.55, rel[0] - 0.05)) : smoothstep01(win(a, rel[i - 1] + 0.06, rel[i] - 0.04));
      }
      return 0;
    })();
    const after = a > rel[rel.length - 1];
    const frozen = smoothstep01(win(a, t.wTurnHp + 0.2, t.wTurnHp + 0.6));
    const aimK = smoothstep01(win(a, 4.2, 4.6));
    const pose = drawBowPose(HL, lerp(yawFromTo(HL, P2) + 30, hpAimYaw, aimK), 0, lerp(-10, hpAimPitch, aimK) + 10 * frozen, after ? lerp(1, 0.35, frozen) : aimK);
    const crouch = mixJoints(full(poses.heroLand), full(poses.tense), land);
    return {
      pose: { ...pose, kneeR: (crouch.kneeR ?? 0) * 0.5 + 20, kneeL: (crouch.kneeL ?? 0) * 0.5 + 16, legR: 22, legL: -10, pitch: (pose.pitch ?? 0) + 8 * frozen, armL: (pose.armL ?? 0) + tremble(a, 2.5 * frozen, 7) },
      bowPull: after ? 0 : draw,
    };
  }
  if (a < t.topLand) return { pose: { ...placePose(a < t.blast + 0.25 ? poses.flail : poses.tuck, p, yawFromTo(HL, endFix.hp)), ground: 0 }, bowPull: 0, hurt: a < t.blast + 0.2 };
  const up = smoothstep01(win(a, t.topLand, t.topLand + 0.5));
  // 墙顶上蹲着回头看那条沟
  return { pose: { ...placePose(mixJoints(full(poses.heroLand), full(poses.tense), up), endFix.hp, yawFromTo(endFix.hp, P2)), headPitch: -24 }, bowPull: 0 };
};
// 四支冷箭：放箭时箭尖 → 它背上那一点（扎上以后钉在身上，跟着它走）
const ARROW_V = 80;
const backPins: V3[] = [[0.28, WARDEN_BODY.backFwd, 1.72], [0.05, WARDEN_BODY.backFwd, 1.45], [0.4, WARDEN_BODY.backFwd, 1.98], [-0.12, WARDEN_BODY.backFwd, 1.62]];

// ---------- 刘心忠：退进巷口 → 甩三发追踪炮 → 立盾 → 盾碎、被打飞撞穿塔角 → 咳着爬起来 → 炸自己火箭跳 → 崩上墙顶 ----------
const liuRun = sprint([LIU9, G4(-868.3, -51, 221.2), L1], 0.1, 16, 0.06, 0.1);
const liuGait = gaitTable(liuRun.at, liuRun.t0, liuRun.t1);
const lob = lobCast(t.lob - 13 / 60);
const PILLAR = G4(-874.6, -50.0, 230.9);
const liuFly: MoveSeg = {
  t0: t.shatter, t1: t.liuStop,
  at: (x) => {
    // 打飞：先腾空平飞撞上塔角（离地 1.2），穿过去落地贴地滑出去
    const fly = win(x, t.shatter, t.liuSlide);
    const slide = smoothstep01(win(x, t.liuSlide, t.liuStop));
    const mid = lerpV(L1, LS, 0.72) as V3;
    if (x < t.liuSlide) return add3(lerpV(L1, mid, fly * (2 - fly)) as V3, [0, 0, 1.2 * Math.sin(Math.PI * Math.min(1, fly * 0.9 + 0.05)) * (1 - fly * 0.6)]);
    return lerpV(mid, LS, slide) as V3;
  },
};
const liuRocket = arcMoveTimed(LS, LL, t.rocket, t.rocketLand, 9.0);
const liuBlast = arcMoveTimed(LL, endFix.liu, t.blast + 0.01, t.topLand + 0.05, 6.0);
const liuMove = moveTrack([holdAt(LIU9, 0, liuRun.t0), liuRun, holdAt(L1, liuRun.t1, t.shatter), liuFly, holdAt(LS, t.liuStop, t.rocket), liuRocket, holdAt(LL, t.rocketLand, t.blast + 0.01), liuBlast, holdAt(endFix.liu, t.topLand + 0.05, SEC)]);
const toWardenFrom = (p: V3, w: V3) => yawFromTo(p, w);
const liuTrack = poseTrack([
  { t: 0, pose: { ...poses.recoil, ground: 1 } },
  { t: liuRun.t1 + 0.05, pose: { ...poses.tense }, ease: 'out' },
  ...lob.keys,
  { t: lob.end + 0.25, pose: { ...poses.castForward }, ease: 'inOut' },
  { t: t.shieldUp - 0.08, pose: { ...poses.castForward }, ease: 'out' },
  { t: t.shieldUp + 0.12, pose: { ...poses.shieldPush }, ease: 'snap' },
  { t: t.shatter - 0.01, pose: { ...poses.shieldPush, pitch: -14 }, ease: 'linear' },
]);
export const liuAt = (a: number): LiuState => {
  const p = liuMove.at(a);
  if (a < liuRun.t0) return { pose: { ...placePose(poses.recoil, p, yawFromTo(LIU9, W9)), ground: 1 } };
  if (a < liuRun.t1) return { pose: runningPose(liuRun.at, liuGait, a) };
  if (a < t.shatter) {
    // 巷口：转身对着它甩炮、立盾
    const yaw = a < t.turn0 ? toWardenFrom(L1, S1) : toWardenFrom(L1, wardenPos(a));
    return { pose: placePose(liuTrack(a), L1, yaw) };
  }
  if (a < t.liuSlide) return { pose: { ...placePose(poses.flail, p, yawFromTo(L1, P1)), pitch: 30 + 400 * win(a, t.shatter, t.liuSlide), ground: 0 }, hurt: a < t.shatter + 0.3 };
  if (a < t.liuStop) return { pose: { ...placePose(poses.recoil, p, yawFromTo(L1, LS)), pitch: 72, ground: 0 }, hurt: false };
  if (a < t.rocket) {
    // 趴着咳 → 撑起来 → 看见黄叛在它那条线上 → 杖往脚下一指
    const up = smoothstep01(win(a, 5.9, 6.7));
    const cough = bump(a, 5.1, 5.35) + bump(a, 5.55, 5.8);
    const aim = smoothstep01(win(a, t.rocket - 0.25, t.rocket - 0.05));
    const lie = { ...poses.recoil, pitch: 78, headPitch: 20 + 12 * cough, ground: 1 };
    const j = mixJoints(mixJoints(full(lie), full(poses.tense), up), full(poses.castDown), aim);
    return { pose: placePose(j, LS, lerp(yawFromTo(L1, LS), yawFromTo(LS, HL), smoothstep01(win(a, 6.5, 7.1)))) };
  }
  if (a < t.rocketLand) return { pose: { ...placePose(a < t.rocket + 0.2 ? poses.flail : poses.airSpread, p, yawFromTo(LS, LL)), ground: 0, pitch: -20 }, hurt: a < t.rocket + 0.15 };
  if (a < t.blast + 0.01) return { pose: placePose(a < t.rocketLand + 0.04 ? poses.heroLand : poses.castDown, LL, yawFromTo(LL, P2)) };
  if (a < t.topLand + 0.05) return { pose: { ...placePose(poses.tuck, p, yawFromTo(LL, endFix.liu)), ground: 0 }, hurt: a < t.blast + 0.2 };
  const up = smoothstep01(win(a, t.topLand + 0.05, t.topLand + 0.6));
  return { pose: { ...placePose(mixJoints(full(poses.heroLand), full(poses.tense), up), endFix.liu, yawFromTo(endFix.liu, P2)), headPitch: -26 } };
};
/** 刘心忠的杖头（甩炮、立盾的出手点，大概：右手往前伸 0.9、肩高 1.45） */
const staffTip = (a: number): V3 => {
  const st = liuAt(a);
  return add3(st.pose.loc as V3, add3(scale3(forwardOf(st.pose.yaw ?? 0), 0.9), add3(scale3(rightOf(st.pose.yaw ?? 0), 0.35), [0, 0, 1.55])));
};

// ---------- 监守者 ----------
const faceE = yawFromTo(W9, S1);
const leap = arcMoveTimed(W9, S1, t.jump, t.slam, 11);
const charge = sprint([S1, P1], t.charge0, 18, 0.12, 0.1);
const stepToP2: MoveSeg = { t0: 3.9, t1: 4.7, at: (x) => lerpV(P1, P2, smoothstep01(win(x, 3.9, 4.7))) as V3 };
const toEnd = sprint([P2, lerpV(P2, endFix.warden, 0.5) as V3, endFix.warden], 9.55, 12, 0.15, 0.25);
const wMove = moveTrack([holdAt(W9, 0, t.jump), leap, holdAt(S1, t.slam, charge.t0), charge, holdAt(P1, charge.t1, stepToP2.t0), stepToP2, holdAt(P2, 4.7, toEnd.t0), toEnd, holdAt(endFix.warden, toEnd.t1, SEC)]);
function wardenPos(a: number): V3 {
  return wMove.at(a);
}
const faceLiu = yawFromTo(S1, L1);
const faceCharge = yawFromTo(S1, P1);
const facePunch = yawFromTo(P1, L1);
const faceHpLedge = yawFromTo(P2, HL);
const wardenYaw = (a: number) => {
  const hp9yaw = w9.yaw - 180;
  if (a < t.jump) return lerp(hp9yaw, nearAngle(hp9yaw, faceE), smoothstep01(win(a, 0.05, 0.28)));
  let y = nearAngle(hp9yaw, faceE);
  if (a < t.turn0) return y;
  y = lerp(y, nearAngle(y, faceLiu), smoothstep01(win(a, t.turn0, charge.t0)));
  if (a < charge.t0) return y;
  y = lerp(y, nearAngle(y, faceCharge), smoothstep01(win(a, charge.t0, charge.t0 + 0.1)));
  y = lerp(y, nearAngle(y, facePunch), smoothstep01(win(a, t.punch - 0.06, t.punch + 0.08)));
  if (a < t.wTurnHp) return y;
  y = lerp(y, nearAngle(y, faceHpLedge), smoothstep01(win(a, t.wTurnHp, t.wTurnHp + 0.45)));
  if (a < toEnd.t0) return y;
  return lerp(y, nearAngle(y, yawFromTo(P2, endFix.warden)), smoothstep01(win(a, toEnd.t0, toEnd.t0 + 0.2)));
};
export const wardenAt = (a: number): WardenState => {
  const p = wardenPos(a);
  const anims: WardenState['anims'] = {};
  // 吼叫接着 7-借刀 播完
  const roar = (w9.anims.吼叫 ?? 4.2) + a;
  if (roar < 4.2) anims.吼叫 = roar;
  // 跳砸：原版只有攻击动作（0.33 秒双臂往下砸），落地前 0.19 秒起手，正好砸在落地那一刻（接：监守者：跳砸，蹲 → 起跳 → 双拳举过头 → 砸）
  if (a >= t.slam - 0.19 && a < t.slam + 0.15) anims.攻击 = a - (t.slam - 0.19);
  // 一拳：冲到跟前起手（接：监守者：冲到跟前那一拳，攻击动作 0.17 秒落下）
  if (a >= t.punch && a < t.punch + 0.34) anims.攻击 = a - t.punch;
  // 音爆：原版 3 秒动作，1.7 秒出手（接：监守者：蓄音爆过程，胸口越来越亮、往前弓）
  if (a >= t.boom && a < t.boom + 2.9) anims.音爆 = a - t.boom;
  // 前栽：蹲身起跳、空中往前探、落地压低；冲的时候往前压；挨炮一晃；冷箭一顿
  const crouch = bump(a, 0, t.jump + 0.08) * 16;
  const air = a > t.jump && a < t.slam ? 10 * Math.sin(Math.PI * win(a, t.jump, t.slam)) : 0;
  const slamDip = 14 * bump(a, t.slam - 0.03, t.slam + 0.45);
  const cannon = t.mortarHits.reduce((s, h) => s + 5 * bump(a, h, h + 0.22), 0);
  const charging = a > charge.t0 && a < charge.t1 + 0.1 ? 16 * Math.sin(Math.PI * Math.min(1, win(a, charge.t0 - 0.05, charge.t1 + 0.12) * 1.15)) : 0;
  const arrows = t.arrowRel.reduce((s, r) => s - 3 * bump(a, r + 0.18, r + 0.4), 0);
  const lean = crouch + air + slamDip + cannon + charging + arrows;
  const v = dist3(wMove.at(a + 0.02), wMove.at(a - 0.02)) / 0.04;
  const onGround = !(a > t.jump && a < t.slam);
  const walk = onGround && v > 0.5 ? { legPhase: a * Math.min(20, 4 * v), amplitude: Math.min(1, v / 4) } : undefined;
  // 头：落地后转向扑开的黄叛；冷箭扎上来一下一下往后扭
  const hpLook = a > t.slam && a < t.turn0 ? Math.max(-55, Math.min(55, nearAngle(0, yawFromTo(p, ROLL) - wardenYaw(a)))) * smoothstep01(win(a, t.slam + 0.15, t.slam + 0.4)) : 0;
  const lookUp = smoothstep01(win(a, toEnd.t0 + 0.2, SEC - 0.3));
  const hurt = Math.max(0, ...t.mortarHits.map((h) => (a >= h ? Math.max(0, 1 - (a - h) / 0.35) : 0)), ...t.arrowRel.map((r) => (a >= r + 0.18 ? Math.max(0, 1 - (a - r - 0.18) / 0.3) : 0)));
  return {
    p,
    yaw: wardenYaw(a) + 180,
    sec: storyAt(key, a),
    anims,
    walkCycle: walk,
    lean,
    headYaw: hpLook,
    headPitch: -34 * lookUp + 10 * bump(a, t.wTurnHp + 0.3, t.boom + 0.1),
    tendril: a > 4.7 && a < 5.4 ? 0.6 + 0.4 * Math.abs(Math.sin(a * 9)) : 0.25,
    hurt,
    heartbeatTicks: 10,
  };
};
const wFace = (a: number) => wardenYaw(a);

// ---------- 箭 ----------
type Pin = { rel: number; hit: number; from: V3; to: V3; local: V3; dirLocal: V3 };
const pins: Pin[] = t.arrowRel.map((rel, i) => {
  const hitT = rel + 0.18;
  const w = wardenAt(hitT);
  const local = backPins[i];
  const to = wardenPoint(w.p, wFace(hitT), w.lean ?? 0, local, wardenBodyPitch(w.anims));
  const from = bowTip(HL, yawFromTo(HL, to), Math.atan2(to[2] - (HL[2] + 1.55), Math.hypot(to[0] - HL[0], to[1] - HL[1])) * deg);
  const hit = rel + dist3(from, to) / ARROW_V;
  // 扎进去的方向换到它身上：大致从背后往前，偏一点
  return { rel, hit, from, to, local, dirLocal: norm3([-0.25 + 0.15 * i, 1, -0.15]) };
});
const arrowsAt = (a: number): ArrowState[] => {
  const out: ArrowState[] = [];
  const w = wardenAt(a);
  const bp = wardenBodyPitch(w.anims);
  for (const pn of pins) {
    if (a < pn.rel) continue;
    if (a < pn.hit) {
      out.push({ p: lerpV(pn.from, pn.to, (a - pn.rel) / (pn.hit - pn.rel)) as V3, dir: norm3(sub3(pn.to, pn.from)) });
      continue;
    }
    // 钉在它背上（接：监守者：插在背上的箭钉在 body 部件上，现在跟根节点、前栽和几个原版动作的折腰走）
    const base = wardenPoint(w.p, wFace(a), w.lean ?? 0, pn.local, bp);
    const ahead = wardenPoint(w.p, wFace(a), w.lean ?? 0, add3(pn.local, scale3([pn.dirLocal[0], pn.dirLocal[1], pn.dirLocal[2]], 0.3)), bp);
    const dir = norm3(sub3(ahead, base));
    // 箭身露在外面：箭的位置是箭头，往里扎进去 0.15
    const wob = Math.exp(-(a - pn.hit) * 6) * Math.sin((a - pn.hit) * 55) * 0.08;
    out.push({ p: add3(base, scale3(dir, 0.15)), dir: norm3(add3(dir, [wob, -wob, 0])) });
  }
  return out;
};

// ---------- 迫击炮（接：投射物：三发追踪炮——先散开、拖着绿光和烟，再拐着弯咬上它的背；炸自己火箭跳；往两人脚下砸一炮） ----------
type Shell = { t0: number; t1: number; p0: () => V3; c: (p0: V3, p2: V3) => V3; p2: () => V3 };
const bez = (p0: V3, c: V3, p2: V3, u: number): V3 => add3(add3(scale3(p0, (1 - u) * (1 - u)), scale3(c, 2 * u * (1 - u))), scale3(p2, u * u));
const bezD = (p0: V3, c: V3, p2: V3, u: number): V3 => add3(scale3(sub3(c, p0), 2 * (1 - u)), scale3(sub3(p2, c), 2 * u));
const spread = [-1, 0, 1];
const backHit = (i: number) => () => {
  const h = t.mortarHits[i];
  const w = wardenAt(h);
  return wardenPoint(w.p, wFace(h), w.lean ?? 0, [0.35 * spread[i], WARDEN_BODY.backFwd - 0.1, 1.5 + 0.25 * i], 0);
};
const shells: Shell[] = [
  ...[0, 1, 2].map((i) => ({
    t0: t.lob + 0.07 * i,
    t1: t.mortarHits[i],
    p0: () => staffTip(t.lob + 0.07 * i),
    // 先往上、往两边散开，再兜回来扎它的背（控制点抬高 7～9 格、往侧面甩 5 格）
    c: (p0: V3, p2: V3) => add3(lerpV(p0, p2, 0.35) as V3, add3(scale3(rightOf(yawFromTo(p0, p2)), 5.5 * spread[i] + 1.2), [0, 0, 7.5 + 1.2 * i])),
    p2: backHit(i),
  })),
  { t0: t.rocket - 0.06, t1: t.rocket, p0: () => staffTip(t.rocket - 0.06), c: (p0: V3, p2: V3) => lerpV(p0, p2, 0.5) as V3, p2: () => add3(LS, [0.3, 0, 0.2]) },
  { t0: t.blast - 0.05, t1: t.blast, p0: () => staffTip(t.blast - 0.05), c: (p0: V3, p2: V3) => lerpV(p0, p2, 0.5) as V3, p2: () => lerpV(HL, LL, 0.5) as V3 },
];
const shellCache = shells.map((s) => {
  const p0 = s.p0();
  const p2 = s.p2();
  return { ...s, P0: p0, P2: p2, C: s.c(p0, p2) };
});
const mortarsAt = (a: number): MortarState[] =>
  shellCache
    .filter((s) => a >= s.t0 && a < s.t1)
    .map((s) => {
      // 追踪炮越飞越快
      const x = win(a, s.t0, s.t1);
      const u = x * x * 0.4 + x * 0.6;
      const du = (0.8 * x + 0.6) / (s.t1 - s.t0);
      return { at: bez(s.P0, s.C, s.P2, u), vel: scale3(bezD(s.P0, s.C, s.P2, u), du) };
    });

// ---------- 护盾：巷口立起来，挨一拳整面碎掉（接：打击反馈：护盾整面碎成发光碎片、碎片带光散开） ----------
const shieldDir = norm3(sub3(add3(P1, [0, 0, 1.8]), add3(L1, [0, 0, 1.6])));
const shieldAtP = add3(add3(L1, scale3(flat(shieldDir), 1.05)), [0, 0, 1.45]);
const shieldAt = (a: number): ShieldState | undefined => {
  if (a < t.shieldUp || a >= t.shatter + 0.02) return undefined;
  return { at: shieldAtP, dir: shieldDir, sec: a - t.shieldUp, fade: smoothstep01(win(a, t.shieldUp, t.shieldUp + 0.1)) };
};

// ---------- 李樱：一直站在羊毛上看；它一拳把刘心忠打飞那一下，他从羊毛上跳走，一块羊毛一块羊毛往西（接 7-羊毛罩） ----------
const LW1: BlockPos = [-883, -51, 216];
const LW2: BlockPos = [-895, -51, 218];
const F1 = G4(-882.5, -50, 216.5);
const F2 = G4(-894.5, -50, 218.5);
const jump1 = arcMoveTimed(LI9, F1, t.liLeave, t.liLeave + 0.3, 1.3);
const jump2 = arcMoveTimed(F1, F2, t.liLeave + 0.36, t.liLeave + 0.72, 2.0);
const jump3 = arcMoveTimed(F2, G4(-913.0, -43.5, 220.5), t.liLeave + 0.78, t.liLeave + 1.28, 4.0);
const liMove = moveTrack([holdAt(LI9, 0, jump1.t0), jump1, holdAt(F1, jump1.t1, jump2.t0), jump2, holdAt(F2, jump2.t1, jump3.t0), jump3]);
export const liYingAt = (a: number): LiYingState => {
  const p = liMove.at(a);
  const rest = { ...poses.rest, armR: 30, armRRoll: 10, elbowR: 40, legR: 5, kneeR: 9, legL: -3 };
  if (a < jump1.t0) {
    // 看着：头跟着它转；它冲过去的时候身子一沉（准备走）
    const w = wardenPos(a);
    const look = Math.max(-60, Math.min(60, nearAngle(0, yawFromTo(LI9, w) - yawFromTo(LI9, HP9))));
    const set = smoothstep01(win(a, jump1.t0 - 0.25, jump1.t0));
    return { pose: { ...placePose(mixJoints(full(rest), full(poses.tense), set), LI9, yawFromTo(LI9, HP9)), headYaw: look * (1 - set) }, blade: sheathed };
  }
  const air = (s: MoveSeg) => a >= s.t0 && a < s.t1;
  if (air(jump1) || air(jump2) || air(jump3)) {
    const seg = air(jump1) ? jump1 : air(jump2) ? jump2 : jump3;
    const k = win(a, seg.t0, seg.t1);
    const yaw = yawFromTo(seg.at(seg.t0), seg.at(seg.t1));
    return { pose: { ...placePose(mixJoints(full(poses.airSpread), full(poses.tuck), Math.sin(Math.PI * k)), p, yaw), ground: 0, pitch: -16 }, blade: sheathed, handR: k > 0.55 ? 'wool' : undefined, afterimage: true, hidden: seg === jump3 && k > 0.62 };
  }
  if (a >= jump3.t1) return { pose: placePose(rest, p), blade: sheathed, hidden: true };
  // 落在羊毛上一点头就蹬出去
  return { pose: { ...placePose(poses.heroLand, p, yawFromTo(F1, F2)), squash: 0.9 }, blade: sheathed, afterimage: true };
};

// ---------- 音爆 ----------
const fireW = wardenAt(t.fire);
const boomOrigin = wardenPoint(fireW.p, wFace(t.fire), fireW.lean ?? 0, [0, 0.24, 1.41], wardenBodyPitch(fireW.anims));
const hpChestAtFire = add3(HL, [0, 0, 1.4]);
const boomDir = norm3(sub3(hpChestAtFire, boomOrigin));
// 打到北边那栋楼的南墙（z ≈ 198.5）
const boomTarget = add3(boomOrigin, scale3(boomDir, (boomOrigin[1] - (240 - 198.5)) / -boomDir[1]));
const booms: BoomDef[] = [{ t: t.boom, fire: t.fire, origin: boomOrigin, target: boomTarget, seed: 807 }];

// ---------- 打中、碎方块 ----------
const chargeMid = (x: number) => add3(charge.at(x), [0, 0, 1.5]);
const hits: HitEvent[] = [
  // 跳砸落地：最重的一下之一（接：打击反馈：落地 1～2 帧反色；爆炸环境：裂纹放射、尘浪贴地扑出去）
  { t: t.slam, at: add3(S1, [0, 0, 0.1]), kind: 'hammer', strength: 3.0, dir: [0, 0, -1] },
  ...t.mortarHits.map((h, i): HitEvent => ({ t: h, at: shellCache[i].P2, kind: 'explosion', strength: 1.3 })),
  { t: t.ruin, at: chargeMid(t.ruin), kind: 'wall', strength: 2.4, dir: flat(sub3(P1, S1)) },
  { t: t.shatter, at: shieldAtP, kind: 'shield', strength: 2.8, dir: PUNCH_DIR },
  { t: t.liuPillar, at: PILLAR, kind: 'wall', strength: 1.8, dir: PUNCH_DIR },
  ...pins.map((pn): HitEvent => ({ t: pn.hit, at: pn.to, kind: 'slash', strength: 0.7, dir: norm3(sub3(pn.to, pn.from)) })),
  { t: t.rocket, at: add3(LS, [0.3, 0, 0.2]), kind: 'explosion', strength: 1.5 },
  { t: t.rocketLand, at: LL, kind: 'land', strength: 0.8 },
  { t: t.blast, at: lerpV(HL, LL, 0.5) as V3, kind: 'explosion', strength: 1.9 },
  { t: t.topLand, at: endFix.hp, kind: 'land', strength: 0.9 },
  { t: t.topLand + 0.05, at: endFix.liu, kind: 'land', strength: 0.8 },
];
const breaks: BreakDef[] = [
  // 砸出来的坑
  { t: t.slam, kind: 'sphere', center: add3(S1, [0, 0, -0.55]), radius: 2.4, seed: 1001, smoke: 1.2, maxDebris: 46 },
  // 一路撞过去：断墙、脚下的幽匿块、巷口那截矮台（身子中心离地 1.5，宽 2.2、高 3）
  { t: t.charge0 + 0.08, kind: 'capsule', from: chargeMid(t.charge0 + 0.08), to: add3(P1, [0, 0, 1.5]), t1: charge.t1, radius: 1.1, height: 3.0, seed: 1002, smoke: 0.9, maxDebris: 40 },
  // 刘心忠撞穿塔角的柱子
  { t: t.shatter + 0.12, kind: 'capsule', from: add3(lerpV(L1, PILLAR, 0.3) as V3, [0, 0, 0.6]), to: add3(lerpV(L1, LS, 0.72) as V3, [0, 0, 0.9]), t1: t.liuSlide, radius: 0.55, height: 1.6, seed: 1003, smoke: 0.8, maxDebris: 26 },
  // 火箭跳炸出的小坑、墙沿上那一炮
  { t: t.rocket, kind: 'sphere', center: add3(LS, [0.3, 0, -0.3]), radius: 1.0, seed: 1004, smoke: 0.6 },
  { t: t.blast, kind: 'sphere', center: add3(lerpV(HL, LL, 0.5) as V3, [0, 0, -0.4]), radius: 0.9, seed: 1005, smoke: 0.6 },
  // 音爆轰出来的沟：从墙沿一直到北边那栋楼（起点放在它面前 3 格，免得把它脚下也挖了）
  { t: t.fire, kind: 'cone', apex: add3(boomOrigin, scale3(boomDir, 3)), to: add3(boomTarget, scale3(boomDir, 6)), r0: 0.7, r1: 2.6, t1: t.fire + 0.3, seed: 1006, smoke: 1.0, maxDebris: 60 },
];

export const times = { ...t, endA };

// ---------- 镜头 ----------
const up = (p: V3, h: number) => add3(p, [0, 0, h]);
const southOf = (d: V3): V3 => {
  const s: V3 = [d[1], -d[0], 0];
  return s[1] < 0 ? s : scale3(s, -1);
};
const leapDir = flat(sub3(S1, W9));
const leapSide = southOf(leapDir);
const chargeDir = flat(sub3(P1, S1));
const chargeSide = southOf(chargeDir);
const toHpFromW = flat(sub3(HL, P2));
const boomSide: V3 = [toHpFromW[1], -toHpFromW[0], 0]; // 音爆线的东侧

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  arrows: arrowsAt,
  mortars: mortarsAt,
  shield: shieldAt,
  stops,
  hits,
  breaks,
  booms,
  wool: [
    { t: jump1.t1 - 0.12, cell: LW1 },
    { t: jump2.t1 - 0.12, cell: LW2 },
  ],
  shots: [
    // 起跳：南边侧面中景，它蹲身一跳十一格追着往东窜的黄叛（北墙当背景），镜头跟着往东摇
    { name: '起跳', t0: 0, t1: 0.62, cam: (a) => {
      const k = smoothstep01(win(a, 0, 0.62));
      const w = wardenPos(a);
      return { pos: add3(lerpV(W9, S1, 0.25 * k) as V3, add3(scale3(leapSide, 7.2), [0, 0, 1.3])), tgt: up(lerpV(w, hpMove.at(a), 0.35) as V3, 2.2 + 3 * k), lens: 17 };
    } },
    // 砸：落点东南贴地广角，黄叛从镜头边上扑出去，它从画面上头砸下来：坑、冲击环、碎块、尘浪扑向镜头
    { name: '砸', t0: 0.62, t1: 1.62, cam: dollyShot(0.62, 1.62, { pos: add3(S1, [4.3, -3.6, 0.55]), tgt: up(S1, 2.4), lens: 16 }, { pos: add3(S1, [4.6, -3.9, 0.6]), tgt: up(S1, 1.2), lens: 16 }) },
    // 甩炮：刘心忠巷口近景（他东南侧），一甩杖三发炮带着绿光飞出去
    { name: '甩炮', t0: 1.62, t1: 1.88, cam: dollyShot(1.62, 1.88, { pos: add3(L1, add3(scale3(forwardOf(yawFromTo(L1, S1)), 2.6), add3(scale3(rightOf(yawFromTo(L1, S1)), 1.6), [0, 0, 1.3]))), tgt: up(L1, 1.9), lens: 20 }, { pos: add3(L1, add3(scale3(forwardOf(yawFromTo(L1, S1)), 2.5), add3(scale3(rightOf(yawFromTo(L1, S1)), 1.5), [0, 0, 1.25]))), tgt: up(L1, 2.4), lens: 20 }) },
    // 挨炮：它背后过肩，三发炮拐着弯砸在背上三团火，它几乎没晃，转过身来
    { name: '挨炮', t0: 1.88, t1: t.charge0, cam: dollyShot(1.88, t.charge0, { pos: add3(S1, add3(scale3(flat(sub3(L1, S1)), 4.6), add3(scale3(chargeSide, 1.8), [0, 0, 2.6]))), tgt: up(S1, 1.9), lens: 20 }, { pos: add3(S1, add3(scale3(flat(sub3(L1, S1)), 4.8), add3(scale3(chargeSide, 1.9), [0, 0, 2.4]))), tgt: up(S1, 1.8), lens: 20 }) },
    // 冲：巷口贴地正面，它 18 米/秒冲过来一头撞穿断墙（碎砖朝镜头喷），刘心忠在前景立起盾
    { name: '冲', t0: t.charge0, t1: t.punch - 0.02, cam: dollyShot(t.charge0, t.punch, { pos: add3(L1, add3(scale3(chargeDir, 1.2), add3(scale3(chargeSide, 1.9), [0, 0, 0.45]))), tgt: up(lerpV(P1, S1, 0.4) as V3, 1.6), lens: 18 }, { pos: add3(L1, add3(scale3(chargeDir, 1.3), add3(scale3(chargeSide, 2.0), [0, 0, 0.42]))), tgt: up(P1, 1.6), lens: 18 }) },
    // 拳：侧面近景，一拳砸在盾上，盾整面碎，刘心忠被打飞
    { name: '拳', t0: t.punch - 0.02, t1: t.shatter + 0.32, cam: dollyShot(t.punch - 0.02, t.shatter + 0.32, { pos: add3(lerpV(P1, L1, 0.5) as V3, add3(scale3(southOf(PUNCH_DIR), 3.4), [0, 0, 1.6])), tgt: up(lerpV(P1, L1, 0.55) as V3, 1.65), lens: 20 }, { pos: add3(lerpV(P1, L1, 0.5) as V3, add3(scale3(southOf(PUNCH_DIR), 3.6), [0, 0, 1.55])), tgt: up(lerpV(L1, LS, 0.12) as V3, 1.4), lens: 20 }) },
    // 穿房：塔南边侧面远景，他翻滚着撞穿塔角的柱子、贴地滑出去
    { name: '穿房', t0: t.shatter + 0.32, t1: t.liLeave + 0.16, cam: (a) => ({ pos: G4(-872.5, -48.6, 243.5), tgt: up(liuMove.at(a), 0.6), lens: 20 }) },
    // 李樱：北墙根贴地，他从羊毛上跳下来，落在一块新冒出来的羊毛上，一点头又蹿出去往西（接：人物动作：跳着走的步子）
    { name: '李樱', t0: t.liLeave + 0.16, t1: t.liLeave + 0.95, cam: (a) => ({ pos: G4(-887.5, -50.2, 220.8), tgt: up(liMove.at(a), 0.8), lens: 22 }) },
    // 冷箭：黄叛身后过肩（墙沿上往南看），一箭一箭扎在它背上；它转过身来
    { name: '冷箭', t0: t.liLeave + 0.95, t1: t.wTurnHp + 0.42, cam: dollyShot(t.liLeave + 0.95, t.wTurnHp + 0.42, { pos: add3(HL, add3(scale3(toHpFromW, 1.3), add3(scale3(boomSide, 0.75), [0, 0, 2.05]))), tgt: up(P2, 1.6), lens: 24 }, { pos: add3(HL, add3(scale3(toHpFromW, 1.2), add3(scale3(boomSide, 0.72), [0, 0, 2.0]))), tgt: up(P2, 1.9), lens: 26 }) },
    // 蓄爆：音爆那条线的东侧，它和墙沿上的黄叛同框，胸口越来越亮，碎渣往它身上吸；黄叛僵在线上
    { name: '蓄爆', t0: t.wTurnHp + 0.42, t1: t.rocket - 0.05, cam: dollyShot(t.wTurnHp + 0.42, t.rocket, { pos: add3(lerpV(P2, HL, 0.42) as V3, add3(scale3(boomSide, 8.2), [0, 0, 1.9])), tgt: up(lerpV(P2, HL, 0.45) as V3, 1.6), lens: 18 }, { pos: add3(lerpV(P2, HL, 0.42) as V3, add3(scale3(boomSide, 7.6), [0, 0, 1.8])), tgt: up(lerpV(P2, HL, 0.45) as V3, 1.6), lens: 18 }) },
    // 火箭跳：刘心忠往脚下砸一炮把自己崩起来，镜头跟着他飞向墙沿
    { name: '火箭跳', t0: t.rocket - 0.05, t1: t.rocketLand, cam: (a) => {
      const me = liuMove.at(a);
      return { pos: add3(lerpV(LS, LL, 0.15 + 0.55 * smoothstep01(win(a, t.rocket, t.rocketLand))) as V3, [-6.5, -3.0, 3.6]), tgt: up(me, 0.8), lens: 18 };
    } },
    // 崩：墙沿侧面中景，刘心忠落到他身边往两人脚下一砸，两人被崩上墙顶；身后音爆打过来
    { name: '崩', t0: t.rocketLand, t1: t.fire + 0.1, cam: dollyShot(t.rocketLand, t.fire + 0.1, { pos: add3(lerpV(HL, LL, 0.5) as V3, add3(scale3(boomSide, 4.6), add3(scale3(toHpFromW, 2.4), [0, 0, 0.8]))), tgt: up(lerpV(HL, LL, 0.5) as V3, 1.6), lens: 19 }, { pos: add3(lerpV(HL, LL, 0.5) as V3, add3(scale3(boomSide, 4.9), add3(scale3(toHpFromW, 2.5), [0, 0, 1.0]))), tgt: up(lerpV(HL, endFix.hp, 0.6) as V3, 1.4), lens: 19 }) },
    // 轰：东边侧面大远景，一串环的冲击管从墙沿轰过去，墙缺口、北边那栋楼轰出一条沟；两人落在墙顶，它在墙下
    { name: '轰', t0: t.fire + 0.1, t1: 99, cam: dollyShot(t.fire + 0.1, endA, { pos: G4(-850.5, -44.0, 221.5), tgt: G4(-867.0, -48.0, 211.0), lens: 16 }, { pos: G4(-851.0, -43.6, 221.0), tgt: G4(-866.0, -47.2, 212.5), lens: 17 }) },
  ],
};
