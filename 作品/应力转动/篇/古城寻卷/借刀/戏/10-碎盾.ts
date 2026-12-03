// 7-碎盾（转 3，第三版）：监守者打追兵，乱、狠，没有台词。场子东北角北墙根下那条通道（z 215～220）、它南边的空地、西南的亭子（x −882～−872 的一层高台、柱子、顶）、亭子东边那条南北的巷子。
//   黄叛往东窜，它蹲身跳起十格多追过去，双拳砸在他刚才站的地方（坑在拳头底下、它脚前）；黄叛贴地扑开。刘心忠在巷口甩出三发追踪炮拐着弯砸在它背上，它几乎没晃，
//   转身 18 米/秒冲他，一路撞穿断墙，一拳打碎他刚立起的护盾，把他打飞：翻滚着撞穿亭子两根柱子、滑出亭子南边。李樱趁乱从羊毛上跳走往西。
//   黄叛绕到北墙缺口东头的墙沿（脚底 −49，头上没顶）往它背上连射，它转身蓄音爆；刘心忠跑到巷子南口炸自己，顺着巷子扑到黄叛身边，往两人脚下砸一炮把两人崩上北墙顶；
//   音爆从墙沿轰过去，在墙缺口和墙北那栋楼上轰出一条沟。跟剧本不一样（场地定的）：刘心忠撞穿的「屋子」是亭子的柱子；音爆轰穿的是北墙和墙北那栋楼。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { mixPose } from '../../古城戏台/古城戏.ts';
import { chargeBreaks } from '../动作/开路.ts';
import { add3, arcMoveTimed, bump, dist3, holdAt, lerpV, mixJoints, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo, type MoveSeg } from '../动作/关键帧.ts';
import { dollyShot } from '../动作/镜头.ts';
import { full, lobCast, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { storyAt } from '../时钟.ts';
import * as b9 from './09-借刀.ts';
import { bowTip } from './风矢.ts';
import { clearFloor, endFix, flat, forwardOf, gaitTable, kneelSafe, rightOf, rigid, runningPose, settle, sprint, tremble, WARDEN_BODY, wardenBodyPitch, wardenPoint } from './转-共用.ts';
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
const S1 = G4(-853.8, -51, 218.6); // 跳砸落点：黄叛刚才站的地方
const P1 = G4(-867.26, -51, 224.06); // 冲到刘心忠跟前停下
const L1 = G4(-868.6, -51, 225.4); // 刘心忠立盾的地方（巷口）
const PUNCH_DIR = flat(sub3(L1, P1)); // 一拳往西南
const P2 = add3(P1, scale3(PUNCH_DIR, 1.4)); // 打飞他以后往亭子那边跟两步、嗅
const HL = G4(-867.5, -49, 212.1); // 北墙缺口东头的墙沿（羊毛上，脚底 −49，头上没顶），黄叛往它背上射的地方
const LL = G4(-866.5, -49, 211.6); // 刘心忠扑到黄叛身边
const AS = G4(-868.5, -51, 240.3); // 巷子南口：刘心忠在这炸自己，顺着巷子往北扑（巷子 x −869～−868 一路到北墙都没有顶）

// ---------- 时刻（动作秒）、打击停顿 ----------
const T0 = {
  crouch: 0.0, jump: 0.22, slam: 1.38,
  hpRun: 0.06, hpDive: 0.98, hpDiveEnd: 1.2, hpSlideEnd: 1.46, hpUp: 1.8, hpRun2: 2.62,
  lob: 1.86, mortarHits: [2.3, 2.42, 2.54],
  turn0: 2.56, charge0: 2.85, shieldUp: 3.05,
  liLeave: 4.72,
  arrowRel: [5.78, 6.03, 6.28, 6.53],
  wTurnHp: 6.62, boom: 7.0, fire: 8.7,
  liuUp: 5.85, liuRun: 6.35, rocket: 7.3, rocketLand: 8.3, blast: 8.45, topLand: 9.12,
};
// 冲：两三帧加到 18 米/秒（0.12 秒）、到他跟前 0.1 秒刹住；冲到断墙那一刻、出拳、盾碎都从这条轨上取
const charge = sprint([S1, P1], T0.charge0, 18, 0.12, 0.1);
const chargeDist = (a: number) => dist3(charge.at(a), S1);
// 断墙 (−861～−859, 221～222) 的东面离 S1 沿冲的方向 4.6 米（它的拳头、胸口前沿再早 0.9 米碰上）
const RUIN_D = 4.6 - 0.9;
const timeAtDist = (d: number) => {
  let lo = charge.t0, hi = charge.t1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (chargeDist(mid) < d) lo = mid;
    else hi = mid;
  }
  return hi;
};
// 断墙最西那截 (−861, 221～222) 离 S1 沿冲的方向 7.3～7.7 米，冲撞胶囊（下面 chargeBreaks，比脚前 2.5 米）走到那里才碎：镜头切到正面要等它碎了
const RUIN_THROUGH = 7.8 - 2.5;
const punch = charge.t1 - 0.03;
const shatter = punch + 0.17; // 原版攻击动作 0.17 秒落下
// 刘心忠被打飞：沿出拳方向（离巷口 s 米）先飞、落在亭子高台上滑、从南边掉下来滑到 LS。s 随时间按 1 − (1 − x)^2.2 衰减，起速 32 米/秒
const KB_END = 19.8;
const KB_SEC = 1.35;
const kbS = (a: number) => KB_END * (1 - Math.pow(1 - Math.min(1, Math.max(0, (a - shatter) / KB_SEC)), 2.2));
const kbTimeAt = (s: number) => shatter + KB_SEC * (1 - Math.pow(1 - s / KB_END, 1 / 2.2));
const t = {
  ...T0,
  ruin: timeAtDist(RUIN_D),
  ruinCut: timeAtDist(RUIN_THROUGH),
  punch,
  shatter,
  liuPillar: kbTimeAt(10.6), // 亭子柱子 (−877, 233)
  liuLand: kbTimeAt(13.0),
  liuPillar2: kbTimeAt(15.5), // 柱子 (−880, 236) 根上
  liuStop: shatter + KB_SEC,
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

// ---------- 监守者 ----------
const faceE = yawFromTo(W9, S1);
const leap = arcMoveTimed(W9, S1, t.jump, t.slam, 10.5);
const stepToP2: MoveSeg = { t0: t.shatter + 0.12, t1: t.shatter + 0.9, at: (x) => lerpV(P1, P2, smoothstep01(win(x, t.shatter + 0.12, t.shatter + 0.9))) as V3 };
// 音爆以后走到北墙根下（从 (−868, 218) 那只感测体、第二版 6-拆恼鬼 那个坑的东边绕），段尾前站定
const toEnd = sprint([P2, G4(-865.7, -51, 221.6), G4(-865.5, -51, 218.2), endFix.warden], 9.15, 10, 0.2, 0.25);
const wMove = moveTrack([holdAt(W9, 0, t.jump), leap, holdAt(S1, t.slam, charge.t0), charge, holdAt(P1, charge.t1, stepToP2.t0), stepToP2, holdAt(P2, stepToP2.t1, toEnd.t0), toEnd, holdAt(endFix.warden, toEnd.t1, SEC)]);
function wardenPos(a: number): V3 {
  return wMove.at(a);
}
const faceLiu = yawFromTo(S1, L1);
const faceCharge = yawFromTo(S1, P1);
const facePunch = yawFromTo(P1, L1);
const faceHpLedge = yawFromTo(P2, HL);
const wardenYaw = (a: number) => {
  const hp9yaw = w9.yaw - 180;
  if (a < t.jump) return lerp(hp9yaw, nearAngle(hp9yaw, faceE), smoothstep01(win(a, 0.05, t.jump + 0.04)));
  let y = nearAngle(hp9yaw, faceE);
  if (a < t.turn0) return y;
  y = lerp(y, nearAngle(y, faceLiu), smoothstep01(win(a, t.turn0, charge.t0)));
  if (a < charge.t0) return y;
  y = lerp(y, nearAngle(y, faceCharge), smoothstep01(win(a, charge.t0, charge.t0 + 0.1)));
  y = lerp(y, nearAngle(y, facePunch), smoothstep01(win(a, t.punch - 0.06, t.punch + 0.08)));
  if (a < t.wTurnHp) return y;
  y = lerp(y, nearAngle(y, faceHpLedge), smoothstep01(win(a, t.wTurnHp, t.wTurnHp + 0.45)));
  if (a < toEnd.t0) return y;
  const dir = sub3(wMove.at(a + 0.05), wMove.at(a - 0.05));
  const walkYaw = Math.hypot(dir[0], dir[1]) > 0.05 ? yawFromTo([0, 0, 0], dir) : yawFromTo(P2, endFix.warden);
  y = lerp(y, nearAngle(y, walkYaw), smoothstep01(win(a, toEnd.t0, toEnd.t0 + 0.2)));
  // 站定了转过去对着墙顶上的两人
  return lerp(y, nearAngle(y, yawFromTo(endFix.warden, lerpV(endFix.hp, endFix.liu, 0.5) as V3)), smoothstep01(win(a, toEnd.t1 - 0.1, toEnd.t1 + 0.3)));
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
  // 前栽：蹲身起跳、空中往前探、落地压低；冲的时候往前压；挨炮一晃；冷箭一顿（接：监守者：疾冲，现在只是原版走路加前栽）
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
  // 头：落地后转向扑开的黄叛；走到墙根下抬头看墙顶上的两人
  const hpLook = a > t.slam && a < t.turn0 ? Math.max(-55, Math.min(55, nearAngle(0, yawFromTo(p, hpMove.at(a)) - wardenYaw(a)))) * smoothstep01(win(a, t.slam + 0.15, t.slam + 0.4)) : 0;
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
    tendril: a > t.shatter + 0.9 && a < t.shatter + 1.6 ? 0.6 + 0.4 * Math.abs(Math.sin(a * 9)) : 0.25,
    hurt,
    heartbeatTicks: 10,
  };
};
const wFace = (a: number) => wardenYaw(a);
// 砸坑在拳头底下：它脚前 2.1 米（坑的边按种子抖 ±0.8，后沿最多到它前脚掌，它站得住）
const CRATER = add3(add3(S1, scale3(forwardOf(faceE), 2.1)), [0, 0, -0.4]);

// ---------- 黄叛：往东窜 → 刹住回头 → 贴地扑开、滑 → 撑起来蹲着搭箭 → 绕到北墙根往西窜 → 跳上墙沿 → 连射 → 僵 → 被崩上墙顶 ----------
const R1 = G4(-853.0, -51, 217.8);
const D1 = G4(-847.6, -51, 222.9);
const diveDir = flat(sub3(D1, R1));
const D2 = add3(D1, scale3(diveDir, 1.6));
const hpDash = sprint([HP9, lerpV(HP9, R1, 0.5) as V3, R1], t.hpRun, 30, 0.05, 0.1);
const hpDive = arcMoveTimed(R1, D1, t.hpDive, t.hpDiveEnd, 0.5);
const hpSlide: MoveSeg = { t0: t.hpDiveEnd, t1: t.hpSlideEnd, at: (x) => lerpV(D1, D2, 1 - Math.pow(1 - win(x, t.hpDiveEnd, t.hpSlideEnd), 2)) as V3 };
const LEDGE_FOOT = G4(-864.9, -51, 215.7);
// 绕开砸坑（坑心 CRATER，半径 1.6 ± 0.8）的东边、北边，贴着北墙根往西
const hpRun2 = sprint([D2, G4(-848.6, -51, 220.6), G4(-849.6, -51, 215.7), G4(-856.0, -51, 215.6), LEDGE_FOOT], t.hpRun2, 27, 0.05, 0.08);
const hpLedge = hpRun2.t1 + 0.36;
const hpHop = arcMoveTimed(LEDGE_FOOT, HL, hpRun2.t1, hpLedge, 1.4);
const hpBlast = arcMoveTimed(HL, endFix.hp, t.blast, t.topLand, 2.6);
const hpMove = moveTrack([holdAt(HP9, 0, t.hpRun), hpDash, holdAt(R1, hpDash.t1, t.hpDive), hpDive, hpSlide, holdAt(D2, t.hpSlideEnd, hpRun2.t0), hpRun2, hpHop, holdAt(HL, hpLedge, t.blast), hpBlast, holdAt(endFix.hp, t.topLand, SEC)]);
const hpGait1 = gaitTable(hpDash.at, hpDash.t0, hpDash.t1);
const hpGait2 = gaitTable(hpRun2.at, hpRun2.t0, hpRun2.t1);
const aimP = (k: number) => add3(P2, [0, 0, 1.5 + 0.12 * k]);
const hpAimYaw = yawFromTo(HL, P2);
const hpAimPitch = Math.atan2(aimP(0)[2] - (HL[2] + 1.55), Math.hypot(P2[0] - HL[0], P2[1] - HL[1])) * deg;
// 贴地扑：身子放平、两手往前伸
const belly = { pitch: -86, headPitch: 62, legR: 6, legL: -10, kneeR: 0, kneeL: 0, armR: 160, armRRoll: -8, elbowR: 6, armL: 150, armLRoll: -10, elbowL: 10, ground: 0 };
const crouchAt = (loc: V3, yaw: number, up: number) => kneelSafe((w) => rigid(placePose(mixJoints(mixJoints(full(poses.heroLand), full(poses.tense), up), full(poses.tense), w), loc, yaw)), '黄叛');
export const huangPanAt = (a: number): HuangPanState => {
  const p = hpMove.at(a);
  if (a < t.hpRun) return { ...b9.huangPanAt(b9End), pose: rigid({ ...b9.huangPanAt(b9End).pose, loc: p }) };
  if (a < hpDash.t1) return { pose: rigid(runningPose(hpDash.at, hpGait1, a)), bowPull: 0, afterimage: true };
  if (a < t.hpDive) {
    // 刹住、回头：它已经在头顶上了
    const k = smoothstep01(win(a, hpDash.t1, hpDash.t1 + 0.2));
    const yaw = lerp(yawFromTo(HP9, R1), nearAngle(yawFromTo(HP9, R1), yawFromTo(R1, W9)), k);
    return { pose: rigid({ ...placePose(mixJoints(full(poses.dash), full(poses.tense), k), p, yaw), headPitch: 20 + 25 * k, ground: 1 }), bowPull: 0 };
  }
  const diveYaw = yawFromTo(R1, D1);
  if (a < t.hpDiveEnd) {
    const k = smoothstep01(win(a, t.hpDive, t.hpDiveEnd));
    const j = mixJoints(full(poses.dash), full(belly), k);
    const pose = rigid({ ...placePose(j, p, diveYaw), pitch: lerp(-40, -86, k), ground: 0 });
    // 扑到最后贴到地上（接下来贴地滑），落点前 40% 从「不插地」混到「贴地」
    const lifted = clearFloor(pose, '黄叛', R1[2]);
    const flatOn = settle(pose, '黄叛', R1[2]);
    const w = smoothstep01(win(a, lerp(t.hpDive, t.hpDiveEnd, 0.6), t.hpDiveEnd));
    return { pose: { ...pose, loc: [p[0], p[1], lerp(lifted.loc[2], flatOn.loc[2], w)] }, bowPull: 0, afterimage: true };
  }
  if (a < t.hpSlideEnd) return { pose: settle(rigid(placePose(belly, p, diveYaw)), '黄叛', D1[2]), bowPull: 0 };
  if (a < hpRun2.t0) {
    // 撑起来蹲着，扭头看它挨炮、转身冲刘心忠去，手上搭箭
    const up = smoothstep01(win(a, t.hpSlideEnd + 0.12, t.hpUp));
    const yaw = lerp(diveYaw, nearAngle(diveYaw, yawFromTo(D2, S1)), up);
    if (a < t.hpSlideEnd + 0.12) {
      const k = win(a, t.hpSlideEnd, t.hpSlideEnd + 0.12);
      return { pose: clearFloor(rigid({ ...placePose(mixJoints(full(belly), full(poses.heroLand), k), D2, yaw), ground: k }), '黄叛', D2[2]), bowPull: 0 };
    }
    return { pose: { ...crouchAt(D2, yaw, up), headPitch: 6 + tremble(a, 1.5, 3) }, bowPull: 0.25 * smoothstep01(win(a, t.hpUp, t.hpUp + 0.4)) };
  }
  if (a < hpRun2.t1) return { pose: rigid(runningPose(hpRun2.at, hpGait2, a)), bowPull: 0, afterimage: true };
  if (a < hpLedge) return { pose: rigid({ ...placePose(poses.tuck, p, yawFromTo(LEDGE_FOOT, HL)), ground: 0, pitch: -10 }), bowPull: 0 };
  if (a < t.blast) {
    // 墙沿上：蹲落 → 搭箭 → 连射四箭（每箭 0.25 秒：拉、放）→ 它转身，僵住，弓垂下来、手抖
    const rel = t.arrowRel;
    const draw = a < rel[0] - 0.5 ? smoothstep01(win(a, hpLedge + 0.4, hpLedge + 0.9)) * 0.4 : (() => {
      for (let i = 0; i < rel.length; i++) {
        if (a < rel[i]) return i === 0 ? smoothstep01(win(a, rel[0] - 0.5, rel[0] - 0.05)) : smoothstep01(win(a, rel[i - 1] + 0.05, rel[i] - 0.03));
      }
      return 0;
    })();
    const after = a > rel[rel.length - 1];
    const frozen = smoothstep01(win(a, t.wTurnHp + 0.2, t.wTurnHp + 0.6));
    const aimK = smoothstep01(win(a, hpLedge + 0.3, hpLedge + 0.7));
    const pose = drawBowPose(HL, lerp(yawFromTo(HL, P2) + 30, hpAimYaw, aimK), 0, lerp(-10, hpAimPitch, aimK) + 10 * frozen, after ? lerp(1, 0.35, frozen) : aimK);
    return {
      pose: rigid({ ...pose, legR: 16, legL: -8, pitch: (pose.pitch ?? 0) + 8 * frozen, armL: (pose.armL ?? 0) + tremble(a, 2.5 * frozen, 7) }),
      bowPull: after ? 0 : draw,
    };
  }
  if (a < t.topLand) return { pose: clearFloor(rigid({ ...placePose(a < t.blast + 0.25 ? poses.flail : poses.tuck, p, yawFromTo(HL, endFix.hp)), ground: 0 }), '黄叛', HL[2]), bowPull: 0, hurt: a < t.blast + 0.2 };
  // 墙顶上蹲着回头看那条沟
  const up = smoothstep01(win(a, t.topLand, t.topLand + 0.5));
  return { pose: { ...crouchAt(endFix.hp, yawFromTo(endFix.hp, P2), up), headPitch: -24 }, bowPull: 0 };
};
// 四支冷箭：放箭时箭尖 → 它背上那一点（扎上以后钉在身上，跟着它走）
const ARROW_V = 80;
const backPins: V3[] = [[0.28, WARDEN_BODY.backFwd, 1.72], [0.05, WARDEN_BODY.backFwd, 1.45], [0.4, WARDEN_BODY.backFwd, 1.98], [-0.12, WARDEN_BODY.backFwd, 1.62]];

// ---------- 刘心忠：退进巷口 → 甩三发追踪炮 → 立盾 → 盾碎、被打飞撞穿亭子两根柱子 → 咳着爬起来 → 跑到巷子南口炸自己 → 扑到墙沿 → 崩上墙顶 ----------
// 贴东边绕到巷口（第二版 6-拆恼鬼 在 (−869, −52, 221) 炸过一个坑，第三版别组的坑还不知道在哪，贴东边走两边都踩得到地）
const liuRun = sprint([LIU9, G4(-866.0, -51, 221.6), G4(-867.3, -51, 223.9), L1], 0.1, 16, 0.06, 0.1);
const liuGait = gaitTable(liuRun.at, liuRun.t0, liuRun.t1);
const lob = lobCast(t.lob - 13 / 60);
// 打飞那条线上的地面（离巷口 s 米，场景 z）：巷口地面 −51，亭子东台阶 3.4～4.6，高台顶 −50 到 16.4，再往南掉回 −51。
// 他是头朝前趴着滑的，腿在髋后面 0.8 米：髋过了台边 0.8 米（腿也出了台边）才往下掉，掉一格用 1 米
const KB_DROP = 17.2;
const kbDrop = (s: number) => Math.min(1, Math.max(0, (s - KB_DROP) / 1.0)) ** 2;
const kbFloor = (s: number) => L1[2] + (s < 3.2 ? 0 : s < 4.6 ? 0.5 : s < KB_DROP ? 1 : 1 - kbDrop(s));
const KB_LAND = 13.0;
const kbAt = (s: number): V3 => {
  const flatP = add3(L1, scale3(PUNCH_DIR, s));
  // 飞：抛物线从巷口地面到高台顶（拱 2.6），落了以后贴着台面滑；滑出台边掉一格
  if (s < KB_LAND) {
    const u = s / KB_LAND;
    return [flatP[0], flatP[1], L1[2] + u + 4 * 2.6 * u * (1 - u)];
  }
  return [flatP[0], flatP[1], L1[2] + 1 - kbDrop(s)];
};
const LS = kbAt(KB_END);
const liuFly: MoveSeg = { t0: t.shatter, t1: t.liuStop, at: (x) => kbAt(kbS(x)) };
const liuRun2 = sprint([LS, G4(-875.0, -51, 239.9), AS], t.liuRun, 26, 0.06, 0.1);
const liuGait2 = gaitTable(liuRun2.at, liuRun2.t0, liuRun2.t1);
const liuRocket = arcMoveTimed(AS, LL, t.rocket, t.rocketLand, 4.0);
const liuBlast = arcMoveTimed(LL, endFix.liu, t.blast + 0.01, t.topLand + 0.05, 2.4);
const liuMove = moveTrack([holdAt(LIU9, 0, liuRun.t0), liuRun, holdAt(L1, liuRun.t1, t.shatter), liuFly, holdAt(LS, t.liuStop, liuRun2.t0), liuRun2, holdAt(AS, liuRun2.t1, t.rocket), liuRocket, holdAt(LL, t.rocketLand, t.blast + 0.01), liuBlast, holdAt(endFix.liu, t.topLand + 0.05, SEC)]);
const liuTrack = poseTrack([
  { t: 0, pose: { ...poses.recoil, ground: 1 } },
  { t: liuRun.t1 + 0.05, pose: { ...poses.tense }, ease: 'out' },
  ...lob.keys,
  { t: lob.end + 0.25, pose: { ...poses.castForward }, ease: 'inOut' },
  { t: t.shieldUp - 0.08, pose: { ...poses.castForward }, ease: 'out' },
  { t: t.shieldUp + 0.12, pose: { ...poses.shieldPush }, ease: 'snap' },
  { t: t.shatter - 0.01, pose: { ...poses.shieldPush, pitch: -14 }, ease: 'linear' },
]);
const liuCrouch = (loc: V3, yaw: number, up: number) => kneelSafe((w) => rigid(placePose(mixJoints(mixJoints(full(poses.heroLand), full(poses.tense), up), full(poses.tense), w), loc, yaw)), '刘心忠');
export const liuAt = (a: number): LiuState => {
  const p = liuMove.at(a);
  if (a < liuRun.t0) return { pose: rigid({ ...placePose(poses.recoil, p, yawFromTo(LIU9, W9)), ground: 1 }) };
  if (a < liuRun.t1) return { pose: rigid(runningPose(liuRun.at, liuGait, a)) };
  if (a < t.shatter) {
    // 巷口：转身对着它甩炮、立盾
    const yaw = a < t.turn0 ? yawFromTo(L1, S1) : yawFromTo(L1, wardenPos(a));
    return { pose: rigid(placePose(liuTrack(a), L1, yaw)) };
  }
  const kbYaw = yawFromTo(L1, P1); // 脸朝着它倒飞出去
  if (a < t.liuLand) {
    const s = kbS(a);
    const pose = rigid({ ...placePose(poses.flail, p, kbYaw), pitch: 30 + 330 * win(a, t.shatter, t.liuLand), ground: 0 });
    return { pose: clearFloor(pose, '刘心忠', kbFloor(s)), hurt: a < t.shatter + 0.3 };
  }
  if (a < t.liuStop) {
    // 落在台上贴着滑，撞断柱子根，滑出台边掉下来，脸朝下趴着滑停
    const s = kbS(a);
    const k = smoothstep01(win(a, t.liuLand, t.liuLand + 0.15));
    const pose = rigid({ ...placePose(mixJoints(full(poses.flail), full(belly), k), p, kbYaw + 180 * k), ground: 0 });
    return { pose: settle(pose, '刘心忠', kbFloor(s)), hurt: false };
  }
  if (a < liuRun2.t0) {
    // 趴着咳两下 → 撑起来 → 往东看巷子
    const up = smoothstep01(win(a, t.liuUp, t.liuRun - 0.05));
    const cough = bump(a, 5.25, 5.5) + bump(a, 5.6, 5.85);
    const yaw = lerp(kbYaw + 180, nearAngle(kbYaw + 180, yawFromTo(LS, AS)), smoothstep01(win(a, t.liuUp + 0.2, t.liuRun)));
    if (up < 0.35) {
      const lie = rigid({ ...placePose(belly, LS, yaw), headPitch: 40 + 14 * cough, armR: 110, armL: 100 });
      return { pose: settle(rigid(mixPose(lie, rigid(placePose(poses.heroLand, LS, yaw)), up / 0.35)), '刘心忠', LS[2]) };
    }
    return { pose: liuCrouch(LS, yaw, (up - 0.35) / 0.65) };
  }
  if (a < liuRun2.t1) return { pose: rigid(runningPose(liuRun2.at, liuGait2, a)) };
  if (a < t.rocket) {
    // 杖往脚下一指
    const aim = smoothstep01(win(a, liuRun2.t1, t.rocket - 0.04));
    return { pose: rigid(placePose(mixJoints(full(poses.tense), full(poses.castDown), aim), AS, yawFromTo(AS, LL))) };
  }
  if (a < t.rocketLand) return { pose: clearFloor(rigid({ ...placePose(a < t.rocket + 0.2 ? poses.flail : poses.airSpread, p, yawFromTo(AS, LL)), ground: 0, pitch: -20 }), '刘心忠', AS[2]), hurt: a < t.rocket + 0.15 };
  if (a < t.blast + 0.01) return { pose: a < t.rocketLand + 0.04 ? liuCrouch(LL, yawFromTo(LL, P2), 0) : rigid(placePose(poses.castDown, LL, yawFromTo(LL, P2))) };
  if (a < t.topLand + 0.05) return { pose: clearFloor(rigid({ ...placePose(poses.tuck, p, yawFromTo(LL, endFix.liu)), ground: 0 }), '刘心忠', LL[2]), hurt: a < t.blast + 0.2 };
  const up = smoothstep01(win(a, t.topLand + 0.05, t.topLand + 0.6));
  return { pose: { ...liuCrouch(endFix.liu, yawFromTo(endFix.liu, P2), up), headPitch: -26 } };
};
/** 刘心忠的杖头（甩炮、立盾的出手点，大概：右手往前伸 0.9、肩高 1.55） */
const staffTip = (a: number): V3 => {
  const st = liuAt(a);
  return add3(st.pose.loc as V3, add3(scale3(forwardOf(st.pose.yaw ?? 0), 0.9), add3(scale3(rightOf(st.pose.yaw ?? 0), 0.35), [0, 0, 1.55])));
};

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
    const ahead = wardenPoint(w.p, wFace(a), w.lean ?? 0, add3(pn.local, scale3(pn.dirLocal, 0.3)), bp);
    const dir = norm3(sub3(ahead, base));
    // 箭身露在外面：箭的位置是箭头，往里扎进去 0.15
    const wob = Math.exp(-(a - pn.hit) * 6) * Math.sin((a - pn.hit) * 55) * 0.08;
    out.push({ p: add3(base, scale3(dir, 0.15)), dir: norm3(add3(dir, [wob, -wob, 0])) });
  }
  return out;
};

// ---------- 迫击炮（接：投射物：三发追踪炮——先散开、拖着绿光和烟，再拐着弯咬上它的背；炸自己；往两人脚下砸一炮） ----------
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
  { t0: t.rocket - 0.06, t1: t.rocket, p0: () => staffTip(t.rocket - 0.06), c: (p0: V3, p2: V3) => lerpV(p0, p2, 0.5) as V3, p2: () => add3(AS, [0, -0.4, 0.2]) },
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

// ---------- 李樱：一直站在羊毛上看；它一拳把刘心忠打飞以后，他从羊毛上跳走，一块羊毛一块羊毛往西（接 7-羊毛罩） ----------
const LW1: BlockPos = [-883, -51, 216];
const LW2: BlockPos = [-895, -51, 218];
const F1 = G4(-882.5, -50, 216.5);
const F2 = G4(-894.5, -50, 218.5);
const jump1 = arcMoveTimed(LI9, F1, t.liLeave, t.liLeave + 0.3, 1.3);
const jump2 = arcMoveTimed(F1, F2, jump1.t1 + 0.07, jump1.t1 + 0.44, 2.0);
const jump3 = arcMoveTimed(F2, G4(-913.0, -43.5, 220.5), jump2.t1 + 0.07, jump2.t1 + 0.87, 1.5);
const liMove = moveTrack([holdAt(LI9, 0, jump1.t0), jump1, holdAt(F1, jump1.t1, jump2.t0), jump2, holdAt(F2, jump2.t1, jump3.t0), jump3]);
const liLand = (loc: V3, yaw: number) => kneelSafe((w) => placePose(mixJoints(full(poses.heroLand), full(poses.tense), w), loc, yaw), '李樱');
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
  return { pose: liLand(p, yawFromTo(F1, F2)), blade: sheathed, afterimage: true };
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
// 冲：匀速那一段（加速完到开始刹）给 chargeBreaks；身子连两臂一个胶囊（两臂到身子中线 1.04，断墙最高那截离冲的线 1.1）、
// 贴地再宽的一个（手垂到离地 0.4；断墙脚、它跟前的催发体离冲的线 1.1，胶囊边按格抖 ±0.5，放到 1.9 才碎得稳）
const cruise0 = charge.t0 + 0.12;
const cruise1 = charge.t1 - 0.1;
const chargeRoute = { from: charge.at(cruise0), to: charge.at(cruise1), t0: cruise0, t1: cruise1 };
const kbRoute = (s0: number, s1: number, radius: number, height: number) => ({ from: kbAt(s0), to: kbAt(s1), t0: kbTimeAt(s0), t1: kbTimeAt(s1), radius, height });
const hits: HitEvent[] = [
  // 跳砸落地：最重的一下之一（接：打击反馈：落地 1～2 帧反色；爆炸环境：裂纹放射、尘浪贴地扑出去）
  { t: t.slam, at: add3(CRATER, [0, 0, 0.5]), kind: 'hammer', strength: 3.0, dir: [0, 0, -1] },
  ...t.mortarHits.map((h, i): HitEvent => ({ t: h, at: shellCache[i].P2, kind: 'explosion', strength: 1.3 })),
  { t: t.ruin, at: add3(charge.at(t.ruin), add3(scale3(flat(sub3(P1, S1)), 0.9), [0, 0, 1.4])), kind: 'wall', strength: 2.4, dir: flat(sub3(P1, S1)) },
  { t: t.shatter, at: shieldAtP, kind: 'shield', strength: 2.8, dir: PUNCH_DIR },
  { t: t.liuPillar, at: add3(kbAt(10.6), [0, 0, 0.8]), kind: 'wall', strength: 1.8, dir: PUNCH_DIR },
  { t: t.liuLand, at: add3(kbAt(KB_LAND), [0, 0, 0.3]), kind: 'land', strength: 1.0 },
  { t: t.liuPillar2, at: add3(kbAt(15.5), [0, 0, 0.4]), kind: 'wall', strength: 1.1, dir: PUNCH_DIR },
  ...pins.map((pn): HitEvent => ({ t: pn.hit, at: pn.to, kind: 'slash', strength: 0.7, dir: norm3(sub3(pn.to, pn.from)) })),
  { t: t.rocket, at: add3(AS, [0, 0, 0.2]), kind: 'explosion', strength: 1.5 },
  { t: t.rocketLand, at: LL, kind: 'land', strength: 0.8 },
  { t: t.blast, at: lerpV(HL, LL, 0.5) as V3, kind: 'explosion', strength: 1.9 },
  { t: t.topLand, at: endFix.hp, kind: 'land', strength: 0.9 },
  { t: t.topLand + 0.05, at: endFix.liu, kind: 'land', strength: 0.8 },
];
const breaks: BreakDef[] = [
  // 砸出来的坑（拳头底下）
  { t: t.slam, kind: 'sphere', center: CRATER, radius: 1.6, seed: 1001, smoke: 1.2, maxDebris: 46 },
  // 一路撞过去：断墙、脚下凸起的幽匿块、它跟前那只催发体
  // 身子胶囊多提前 0.04 秒（比脚前 2.5 米）：冲的时候往前栽 16°，头比脚往前探 1.4 米
  chargeBreaks({ ...chargeRoute, radius: 1.25, height: 3.4 }, { seed: 1002, smoke: 0.9, maxDebris: 40, leadSec: 0.04 }),
  chargeBreaks({ ...chargeRoute, radius: 1.9, height: 1.6 }, { seed: 1012, smoke: 0.5, maxDebris: 24 }),
  // 刘心忠翻滚着撞断亭子的柱子、滑过去铲掉感测体、撞断另一根柱子的根
  chargeBreaks(kbRoute(8.0, KB_LAND, 0.5, 1.6), { seed: 1003, smoke: 0.8, maxDebris: 26 }),
  chargeBreaks(kbRoute(KB_LAND, 16.3, 0.8, 2.4), { seed: 1013, smoke: 0.6, maxDebris: 18, leadSec: 0.08 }), // 头朝前趴着滑，头在脚前 1.2 米；胶囊放大，边缘按格抖也碎得到柱子 −49 那格
  // 炸自己的小坑、墙沿上那一炮
  { t: t.rocket, kind: 'sphere', center: add3(AS, [0, 0, -0.3]), radius: 1.0, seed: 1004, smoke: 0.6 },
  { t: t.blast, kind: 'sphere', center: add3(lerpV(HL, LL, 0.5) as V3, [0, 0, -0.4]), radius: 0.9, seed: 1005, smoke: 0.6 },
  // 音爆轰出来的沟：从墙沿一直到北边那栋楼（起点放在它面前 3 格，免得把它脚下也挖了）
  { t: t.fire, kind: 'cone', apex: add3(boomOrigin, scale3(boomDir, 3)), to: add3(boomTarget, scale3(boomDir, 6)), r0: 0.7, r1: 2.6, t1: t.fire + 0.3, seed: 1006, smoke: 1.0, maxDebris: 60 },
];

export const times = { ...t, hpLedge, endA };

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
    // 起跳：东南边稍高处（断墙南边），它蹲身一跳十格多追着往东窜的黄叛（北墙当背景），镜头跟着往东摇、往上抬到它跳到最高
    { name: '起跳', t0: 0, t1: 0.9, cam: (a) => {
      const k = smoothstep01(win(a, 0.2, 0.8));
      return { pos: G4(-857.0, -47.5, 225.0), tgt: up(lerpV(wardenPos(a), hpMove.at(a), 0.3 * (1 - k)) as V3, 1.6 + 0.6 * k), lens: 15 };
    } },
    // 砸：落点西南贴地广角，镜头从上往下压，它从画面上头砸下来：坑、冲击环、碎块、尘浪；黄叛往画右扑出去
    { name: '砸', t0: 0.9, t1: 1.8, cam: (a) => {
      const k = smoothstep01(win(a, 0.9, t.slam + 0.04));
      return { pos: G4(-857.0, -50.4, 223.5), tgt: lerpV(up(S1, 6.5), up(lerpV(S1, CRATER, 0.4) as V3, 1.3), k) as V3, lens: 16 };
    } },
    // 甩炮：刘心忠巷口近景（他东南侧），一甩杖三发炮带着绿光飞出去
    { name: '甩炮', t0: 1.8, t1: 2.08, cam: dollyShot(1.8, 2.08, { pos: add3(L1, add3(scale3(forwardOf(yawFromTo(L1, S1)), 2.6), add3(scale3(rightOf(yawFromTo(L1, S1)), 1.6), [0, 0, 1.3]))), tgt: up(L1, 1.9), lens: 20 }, { pos: add3(L1, add3(scale3(forwardOf(yawFromTo(L1, S1)), 2.5), add3(scale3(rightOf(yawFromTo(L1, S1)), 1.5), [0, 0, 1.25]))), tgt: up(L1, 2.4), lens: 20 }) },
    // 挨炮：它南边侧面，三发炮拐着弯砸在背上三团火，它几乎没晃，转过身来，起步冲（镜头跟着摇），一头撞进断墙、墙炸开时切
    { name: '挨炮', t0: 2.08, t1: t.ruinCut, cam: (a) => ({ pos: add3(S1, add3(scale3(chargeSide, 5.2), add3(scale3(chargeDir, 1.2), [0, 0, 2.4]))), tgt: up(lerpV(S1, wardenPos(a), 0.85) as V3, 1.9), lens: 20 }) },
    // 冲：巷口低机位正面，它从炸开的断墙里冲出来（碎砖朝镜头喷），18 米/秒冲过来，刘心忠在前景立起盾
    { name: '冲', t0: t.ruinCut, t1: t.punch - 0.02, cam: dollyShot(t.ruinCut, t.punch, { pos: add3(L1, add3(scale3(chargeDir, 1.2), add3(scale3(chargeSide, 1.9), [0, 0, 1.0]))), tgt: up(lerpV(P1, S1, 0.55) as V3, 1.7), lens: 18 }, { pos: add3(L1, add3(scale3(chargeDir, 1.3), add3(scale3(chargeSide, 2.0), [0, 0, 0.95]))), tgt: up(P1, 1.6), lens: 18 }) },
    // 拳：侧面近景，一拳砸在盾上，盾整面碎，刘心忠被打飞
    { name: '拳', t0: t.punch - 0.02, t1: t.shatter + 0.18, cam: dollyShot(t.punch - 0.02, t.shatter + 0.18, { pos: add3(lerpV(P1, L1, 0.5) as V3, add3(scale3(southOf(PUNCH_DIR), 3.4), [0, 0, 1.6])), tgt: up(lerpV(P1, L1, 0.55) as V3, 1.65), lens: 20 }, { pos: add3(lerpV(P1, L1, 0.5) as V3, add3(scale3(southOf(PUNCH_DIR), 3.6), [0, 0, 1.55])), tgt: up(lerpV(L1, kbAt(3), 0.5) as V3, 1.4), lens: 20 }) },
    // 穿房：亭子东南角外（巷子南口往北）侧面，他翻滚着飞过台阶、撞断柱子（柱子格子里只这一条线看得见那根柱子）；落到台上那一刻切
    { name: '穿房', t0: t.shatter + 0.18, t1: kbTimeAt(12.6), cam: (a) => ({ pos: G4(-868.0, -48.5, 239.0), tgt: up(liuMove.at(a), 0.6), lens: 20 }) },
    // 滑出：亭子里他落点东南（两排柱子中间），他背朝镜头贴着台面滑出去、撞断另一根柱子的根、滑出台边掉下去
    { name: '滑出', t0: kbTimeAt(12.6), t1: t.liLeave + 0.16, cam: (a) => ({ pos: G4(-875.5, -48.6, 235.0), tgt: up(liuMove.at(a), 0.5), lens: 20 }) },
    // 李樱：北墙根贴地，他从羊毛上跳下来，落在一块新冒出来的羊毛上，一点头又蹿出去往西（接：人物动作：跳着走的步子）
    { name: '李樱', t0: t.liLeave + 0.16, t1: t.liLeave + 0.98, cam: (a) => ({ pos: G4(-887.5, -50.2, 220.8), tgt: up(liMove.at(a), 0.8), lens: 22 }) },
    // 冷箭：黄叛右肩后头（墙沿上往南看），一箭一箭扎在它背上；它转过身来
    { name: '冷箭', t0: t.liLeave + 0.98, t1: t.wTurnHp + 0.1, cam: dollyShot(t.liLeave + 0.98, t.wTurnHp + 0.1, { pos: G4(-867.9, -46.75, 211.35), tgt: up(P2, 1.6), lens: 24 }, { pos: G4(-867.92, -46.7, 211.3), tgt: up(P2, 1.9), lens: 26 }) },
    // 蓄爆：音爆那条线的东侧，它和墙沿上的黄叛同框，胸口越来越亮，碎渣往它身上吸；黄叛僵在线上
    { name: '蓄爆', t0: t.wTurnHp + 0.1, t1: t.rocket - 0.05, cam: dollyShot(t.wTurnHp + 0.1, t.rocket, { pos: add3(lerpV(P2, HL, 0.45) as V3, add3(scale3(boomSide, 13), [0, 0, 2.4])), tgt: up(lerpV(P2, HL, 0.45) as V3, 1.7), lens: 18 }, { pos: add3(lerpV(P2, HL, 0.45) as V3, add3(scale3(boomSide, 12.2), [0, 0, 2.3])), tgt: up(lerpV(P2, HL, 0.45) as V3, 1.7), lens: 18 }) },
    // 火箭跳：巷子南口，刘心忠往脚下砸一炮把自己崩起来，镜头在他东边身后跟着他顺着巷子往北扑
    { name: '火箭跳', t0: t.rocket - 0.05, t1: t.rocketLand, cam: (a) => {
      const me = liuMove.at(Math.max(a, t.rocket));
      return { pos: add3(me, [3.6, -4.2, 2.4]), tgt: up(me, 0.9), lens: 18 };
    } },
    // 崩：墙南边高处往北看（看得过墙沿的垛口），刘心忠落到他身边往两人脚下一砸，两人被崩上墙顶；音爆从镜头左边擦过去
    { name: '崩', t0: t.rocketLand, t1: t.fire + 0.1, cam: dollyShot(t.rocketLand, t.fire + 0.1, { pos: G4(-864.5, -45.8, 220.5), tgt: G4(-866.0, -47.0, 212.8), lens: 20 }, { pos: G4(-864.3, -45.4, 220.7), tgt: G4(-864.0, -44.6, 213.6), lens: 20 }) },
    // 轰：东边侧面大远景，一串环的冲击管从墙沿轰过去，墙缺口、北边那栋楼轰出一条沟；两人落在墙顶，它在墙下
    { name: '轰', t0: t.fire + 0.1, t1: 99, cam: dollyShot(t.fire + 0.1, endA, { pos: G4(-853.5, -43.8, 221.0), tgt: G4(-866.5, -47.5, 211.5), lens: 17 }, { pos: G4(-854.0, -43.4, 220.5), tgt: G4(-865.8, -46.8, 212.8), lens: 18 }) },
  ],
};
