// 7-借刀（转 3，3.75 秒，分镜见 剧本.md 与交卷 03 / 09）：严守第 3 / 9 条铁律——全程无人主动攻击监守者！
// 黄叛自以为已在 16 米掩体脱险，见西边李樱从容欲走，恨急闪出残垣至黄金射界点 HP_SHOT（15.62m，仍在原版 16 格听觉内），
// 刘心忠大惊扑出墙角伸手拦阻慢了半拍；黄叛仓促快射瞄向李樱（不开风扇）→ 箭擦过监守者身侧 2.07m 惊动它转西 →
// 李樱居合弹回钉入监守者正胸口（停 10 帧、变红、伤害 1527，总血量框已由 界面.ts 隐藏），随后执行第 8 条完整四阶段收刀 →
// 监守者按原版机制锁死射箭人黄叛、张肋爆发 8m 放大冲击环怒吼掀飞地上两块白羊毛 → 追兵骇退准备亡命逃窜（接 7-碎盾）。
// 用户 12-05 第 4 条：中箭以后的仰吼前摇压短——踉跄 0.2 秒就甩头转身、吼的举手后仰 3 倍速，中箭到吼出来 2.25 秒压到 1 秒，吼完推波 0.75 秒直接接起跳。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { bladePoints } from '@库/特效/拔刀剑剑技/刀位.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { wardenChain } from '@库/生物/监守者动作.ts';
import { wardenChestPoint } from '@库/生物/监守者骨架.ts';
import { wardenListen, wardenRoar, wardenStagger, wardenTurn } from '@库/生物/监守者招式.ts';
import { arcFromPoints } from '@库/特效/拔刀剑剑技/斩击弧状态.ts';
import { impaleArrowDir, planImpale } from '@库/特效/交锋.ts';
import { drawBowPose, liuHeight } from '../../../../角色/追兵姿势.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { add3, bump, dist3, holdAt, lerpV, mixJoints, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { chaseShot, dollyShot, glideShot } from '../动作/镜头.ts';
import { full, placePose, poses, sheathed, type BladeAim } from '../动作/姿势库.ts';
import { applyMove } from '../动作/招式.ts';
import { deflectBack } from '../动作/招式-李樱.ts';
import { buildKatanaSheathePlan } from '../动作/收刀.ts';
import * as b8 from './08-监守者钻出.ts';
import { bowTip } from './风矢.ts';
import { bodyPinAt, flat, gaitTable, kneelSafe, pinToBody, pulseTrain, quickWindup, runningPose, runSample, runSteps, sprint, tremble, wardenFrameState, type BodyPin } from './转-共用.ts';
import type { ArrowState, Beat, BlockPos, EnvDef, HitStop, HuangPanState, LiuState, LiYingState, WardenState } from './类型.ts';

const key = '7-借刀';
const SEC = 3.75;
const b8End = b8.times.endA;
const W = b8.wardenAt(b8End).p;
const HP_COVER = b8.HP_COVER;
const LIU_COVER = b8.LIU_COVER;
const LI = b8.LI_SAFE;
const deg = 180 / Math.PI;

// ---------- 实测黄金射界与段尾骇退坐标（交卷 03 §1.3） ----------
export const HP_SHOT = G4(-849.2, -51.0, 221.6); // 距 W 15.62m，射李樱 32.57m 全通且擦 W 右侧 2.07m
export const HP_END = G4(-847.2, -51.0, 222.4); // 暴吼气浪下骇退 2 步，距 W 17.76m（接 7-碎盾）
export const LIU_END = G4(-851.4, -51.0, 226.2); // 扑出残垣东北角拦阻落空位，距 W 15.50m（接 7-碎盾）

// ---------- 时刻（动作秒） ----------
const HP_BREAK0 = 0.1;
const LIU_TRY0 = 0.16;
const PULL0 = 0.6;
const REL = 0.96; // 仓促快射撒放（不开鼓风机）
const ARROW_IN = 65; // 快射初速 65 m/s
const ARROW_OUT = 46; // 弹回速度 46 m/s（16.6m 飞 0.36s，追箭可读）
const PARRY_HOLD = 6 / 60; // 中档停顿 6 帧
const IMPACT_HOLD = 10 / 60; // 重档停顿 10 帧

// ---------- 追兵跑位：黄叛绕出残垣抢射界、刘心忠扑出墙角伸手拦阻 ----------
const hpOut = sprint([HP_COVER, G4(-851.5, -51.0, 228.0), G4(-851.2, -51.0, 224.8), HP_SHOT], HP_BREAK0, 22, 0.04, 0.1);
const hpRunS = runSample(hpOut.at, gaitTable(hpOut.at, hpOut.t0, hpOut.t1));
const liuOut = sprint([LIU_COVER, G4(-851.6, -51.0, 228.8), LIU_END], LIU_TRY0, 16, 0.04, 0.1);
const liuRunS = runSample(liuOut.at, gaitTable(liuOut.at, liuOut.t0, liuOut.t1), undefined, { height: liuHeight });

// ---------- 箭：HP_SHOT → 擦 W 右侧 2.07m → 李樱居合弹回 → 钉入 W 正胸口 ----------
const liChest = add3(LI, [0, 0, 1.25]);
const aimYaw = yawFromTo(HP_SHOT, liChest);
const aimPitch = Math.atan2(liChest[2] - (HP_SHOT[2] + 1.55), Math.hypot(liChest[0] - HP_SHOT[0], liChest[1] - HP_SHOT[1])) * deg;
const tip = bowTip(HP_SHOT, aimYaw, aimPitch);
const toHpShot = flat(sub3(HP_SHOT, LI));
const contact = add3(liChest, add3(scale3(toHpShot, 0.62), [0, 0, 0.05]));
const inDir = norm3(sub3(contact, tip));
export const hitA = REL + dist3(tip, contact) / ARROW_IN;

// ---------- 监守者：空场继续嗅探 → 听弓响触须炸亮 → 听箭擦身 2.07m 猛转西 → 胸口中箭踉跄变红 → 锁死射箭人黄叛转东南 → 张肋暴吼 ----------
const faceCoverE = b8.wardenFaceCoverE;
const sniff = b8.wardenSniffMove(b8.times.stand - b8End);
const listenBow = wardenListen({ from: { p: W, entityYaw: faceCoverE }, startSec: REL + 0.02, source: tip, sec: 0.28 });
const TURN_LI = 1.12;
const turnLi = wardenTurn({ from: { p: W, entityYaw: faceCoverE }, startSec: TURN_LI, lookAt: LI, sec: 0.3 });
const beforeHit = wardenChain([sniff, listenBow, turnLi], 0.08);
let impactA = hitA + 0.36;
for (let i = 0; i < 4; i++) impactA = hitA + dist3(contact, wardenChestPoint(beforeHit.at(impactA), 0)) / ARROW_OUT;
const wardenHitP = wardenChestPoint(beforeHit.at(impactA), 0);
const outDir = norm3(sub3(wardenHitP, contact));
export { impactA };

const stagger = wardenStagger({ from: turnLi.end, startSec: impactA, kind: 'arrow', source: contact, hitAt: wardenHitP, strength: 1.3 });
// 中箭一顿就甩头转向射箭的黄叛（原来踉跄完 0.38 秒才转），转到一半就起吼；吼的举手、后仰（原版 1.5 秒）3 倍速，吼出来以后照原速
const TURN_BACK = impactA + 0.2;
const ROAR0 = TURN_BACK + 0.24;
const turnBack = wardenTurn({ from: turnLi.end, startSec: TURN_BACK, lookAt: HP_SHOT, sec: 0.26 });
const roar = quickWindup(wardenRoar({ from: turnBack.end, startSec: ROAR0, lookAt: HP_SHOT }), ROAR0, 1.5, 3);
/** 整段监守者动作（7-碎盾 接续同一个吼叫收势起跳） */
export const wardenMove = wardenChain([sniff, listenBow, turnLi, stagger, turnBack, roar], 0.08);
export { roar as roarMove };
const roarEvent = roar.events.find((e) => e.kind === 'roar')!;
export const roarPushA = roarEvent.sec;
const ROAR_GUST_ARRIVE = roarPushA + 0.3; // 气浪传抵东侧追兵（15 米外）的动作秒

const stops: HitStop[] = [
  { t: hitA, hold: PARRY_HOLD },
  { t: impactA, hold: IMPACT_HOLD },
];
export const endA = SEC - PARRY_HOLD - IMPACT_HOLD;
// 吼出来推波以后留 0.75 秒（追兵骇退两步），直接接 7-碎盾 起跳（看片丙表 B：原来吼完收尾还有 1.2 秒）
if (Math.abs(endA - (roarPushA + 0.75)) > 0.02) throw new Error(`7-借刀：段尾离吼出来 ${(endA - roarPushA).toFixed(3)} 秒，段长该是 ${(roarPushA + 0.75 + PARRY_HOLD + IMPACT_HOLD).toFixed(3)}`);

export const wardenAt = (a: number): WardenState => {
  const s = wardenFrameState(wardenMove, a, a < impactA ? 30 : 14);
  const sniffTendril = a < REL ? 0.35 + 0.65 * pulseTrain(a + b8End, 0.38, 0.24) : s.tendril;
  const bowAlert = a >= REL + 0.02 && a < TURN_LI + 0.35 ? 1 : sniffTendril;
  const hurt = a >= impactA && a < impactA + 0.5 ? 1 : s.hurt;
  return { ...s, tendril: bowAlert, hurt };
};

// 箭钉在监守者胸口（随转身、吼叫折腰走，7-碎盾 继续画）
export const chestPin: BodyPin = pinToBody(wardenMove.at(impactA), wardenHitP, outDir);
const chestImpale = planImpale({ sec: impactA, at: wardenHitP, dir: chestPin.dir, strength: 2.0 });
export const pinnedArrow = (f: ReturnType<typeof wardenMove.at>, pin: BodyPin, wobble: (a: number) => V3, a: number): ArrowState => {
  const at = bodyPinAt(f, { p: pin.p, dir: wobble(a) });
  return { p: add3(at.p, scale3(at.dir, 0.15)), dir: at.dir };
};
const arrowsAt = (a: number): ArrowState[] => {
  if (a >= REL && a < hitA) return [{ p: lerpV(tip, contact, (a - REL) / (hitA - REL)) as V3, dir: inDir }];
  if (a >= hitA && a < impactA) return [{ p: lerpV(contact, wardenHitP, (a - hitA) / (impactA - hitA)) as V3, dir: outDir, spin: (a - hitA) * 24 }];
  if (a < impactA) return [];
  return [pinnedArrow(wardenMove.at(a), chestPin, (x) => impaleArrowDir(chestImpale, x), a)];
};

export const damage = 1527;
// 保留导出供 12-交手.ts 兼容；界面.ts 已将 7-借刀 加入 JADE_HIDDEN_SEGS，总血量框不显示
export const wardenMaxHp = 50000;
export const wardenHpAfter = wardenMaxHp - damage;

// ---------- 黄叛：闪离残垣 → 急刹快射李樱 → 闻吼气浪扑面踉跄连退两步准备亡命逃窜 ----------
const hp8 = b8.huangPanAt(b8End).pose;
const hpLegs = { legR: 16, kneeR: 22, legL: -12, kneeL: 16 };
const hpRetreat = moveTrack([
  holdAt(HP_COVER, 0, hpOut.t0),
  hpOut,
  holdAt(HP_SHOT, hpOut.t1, ROAR_GUST_ARRIVE),
  {
    t0: ROAR_GUST_ARRIVE,
    t1: ROAR_GUST_ARRIVE + 0.42,
    at: (a) => lerpV(HP_SHOT, HP_END, smoothstep01(win(a, ROAR_GUST_ARRIVE, ROAR_GUST_ARRIVE + 0.42))) as V3,
  },
  holdAt(HP_END, ROAR_GUST_ARRIVE + 0.42, SEC),
]);

export const huangPanAt = (a: number): HuangPanState => {
  const p = hpRetreat.at(a);
  if (a < hpOut.t0) return b8.huangPanAt(b8End);
  if (a < hpOut.t1) {
    // 爆发侧冲绕出残垣，边跑边抬弓搭箭
    const runP = runningPose(hpRunS, a);
    const prep = smoothstep01(win(a, hpOut.t0 + 0.15, hpOut.t1));
    return {
      pose: {
        ...runP,
        armL: lerp(runP.armL ?? 0, 76, prep),
        elbowL: lerp(runP.elbowL ?? 0, 18, prep),
      },
      bowPull: 0,
      afterimage: 'highSpeed',
    };
  }
  if (a < REL) {
    // 急刹半蹲、仓促发狠拉满普通弓直瞄西侧李樱（绝不瞄监守者）
    const arriveYaw = yawFromTo(G4(-851.2, -51.0, 224.8), HP_SHOT);
    const settleK = smoothstep01(win(a, hpOut.t1, hpOut.t1 + 0.08));
    const pull = smoothstep01(win(a, PULL0, REL - 0.02));
    const yaw = lerp(arriveYaw, nearAngle(arriveYaw, aimYaw), settleK);
    const pose = drawBowPose(HP_SHOT, yaw, 0, aimPitch, lerp(0.55, 1, settleK));
    return {
      pose: {
        ...pose,
        ...hpLegs,
        pitch: lerp(-12, 2, settleK),
        armL: (pose.armL ?? 0) + tremble(a, 1.0 * (1 - pull), 2),
      },
      bowPull: pull,
    };
  }
  // 撒放回弹 → 见箭被弹进监守者胸口呆滞惊骇 → 暴吼气浪拍来踉跄连退两步至 HP_END 并压低重心准备逃命（段尾 0.75 秒里转身欲逃，接 7-碎盾）
  const recoil = bump(a, REL, REL + 0.24);
  const shock = smoothstep01(win(a, impactA, impactA + 0.22));
  const gust = smoothstep01(win(a, ROAR_GUST_ARRIVE - 0.04, ROAR_GUST_ARRIVE + 0.18)) * (1 - 0.55 * smoothstep01(win(a, ROAR_GUST_ARRIVE + 0.15, endA)));
  const turnFlee = smoothstep01(win(a, ROAR_GUST_ARRIVE + 0.15, endA));
  const stepPhase = win(a, ROAR_GUST_ARRIVE, ROAR_GUST_ARRIVE + 0.42) * 2;
  const lift = a > ROAR_GUST_ARRIVE && a < ROAR_GUST_ARRIVE + 0.42 ? Math.abs(Math.sin(Math.PI * stepPhase)) : 0;
  const right = Math.floor(stepPhase) % 2 === 0;
  const faceW = yawFromTo(p, W);
  const fleeYaw = yawFromTo(HP_END, G4(-847.6, -51.0, 216.2));
  const yaw = lerp(lerp(aimYaw, nearAngle(aimYaw, faceW), shock), nearAngle(faceW, fleeYaw), turnFlee * 0.55);
  const pose = drawBowPose(p, yaw, lerp(0, -24, gust) + 28 * turnFlee, lerp(aimPitch, 8, shock) - 14 * gust, 1 - 0.55 * gust - 0.2 * turnFlee);
  return {
    pose: {
      ...pose,
      ...hpLegs,
      armR: (pose.armR ?? 0) + 24 * recoil + 22 * gust,
      armL: (pose.armL ?? 0) + 18 * gust,
      pitch: lerp(28 * gust, -14, turnFlee),
      legR: 16 + 10 * gust + (right ? 16 * lift : 0) + 12 * turnFlee,
      kneeR: 22 + 12 * gust + (right ? 22 * lift : 0) + 18 * turnFlee,
      legL: -12 + (right ? 0 : 16 * lift) - 10 * turnFlee,
      kneeL: 16 + (right ? 0 : 22 * lift) + 10 * turnFlee,
    },
    bowPull: 0,
  };
};

// ---------- 刘心忠：扑出残垣伸手拦黄叛慢半拍 → 绝不还手 → 暴吼气浪中横杖扎地压重心准备西逃 ----------
const liu8 = b8.liuAt(b8End).pose;
const liuEndYaw = yawFromTo(LIU_END, HP_SHOT);
const liuFaceW = yawFromTo(LIU_END, W);
const liuFleeYaw = yawFromTo(LIU_END, G4(-868.6, -51.0, 225.4));
const liuTrack = poseTrack([
  { t: liuOut.t1, pose: { ...poses.tense, pitch: -16, armL: 92, armLRoll: -6, elbowL: 8, armR: 46, elbowR: 44, headPitch: 6 } },
  { t: REL + 0.08, pose: { ...poses.tense, pitch: -10, armL: 84, armLRoll: -8, elbowL: 14, armR: 46, elbowR: 44 }, ease: 'out' },
  { t: impactA + 0.15, pose: { ...poses.tense, pitch: 8, armL: 34, elbowL: 46, armR: 58, elbowR: 38, headPitch: 10 }, ease: 'out' },
  { t: ROAR_GUST_ARRIVE - 0.05, pose: { ...poses.tense, pitch: -6, armL: 42, elbowL: 42, armR: 72, elbowR: 30 }, ease: 'inOut' },
  { t: ROAR_GUST_ARRIVE + 0.22, pose: { ...poses.recoil, pitch: 18, armR: 96, armRRoll: 10, elbowR: 12, armL: 64, elbowL: 24, ground: 1 }, ease: 'out' },
  { t: endA, pose: { ...poses.tense, pitch: -14, armR: 62, elbowR: 42, armL: 42, elbowL: 40, legR: 26, kneeR: 36, legL: -16, kneeL: 24, ground: 1 }, ease: 'inOut' },
]);

export const liuAt = (a: number): LiuState => {
  if (a < liuOut.t0) return b8.liuAt(b8End);
  if (a < liuOut.t1) {
    // 扑出墙角伸出左手想抓住黄叛肩头
    const runP = runningPose(liuRunS, a);
    const reach = smoothstep01(win(a, liuOut.t0 + 0.08, liuOut.t1));
    return {
      pose: {
        ...runP,
        armL: lerp(runP.armL ?? 0, 92, reach),
        elbowL: lerp(runP.elbowL ?? 0, 10, reach),
      },
      afterimage: true,
    };
  }
  const toW = smoothstep01(win(a, impactA - 0.05, impactA + 0.35));
  const toFlee = smoothstep01(win(a, ROAR_GUST_ARRIVE + 0.12, endA));
  const yaw = lerp(lerp(liuEndYaw, nearAngle(liuEndYaw, liuFaceW), toW), nearAngle(liuFaceW, liuFleeYaw), toFlee * 0.6);
  const headYaw = toFlee > 0 ? lerp(0, Math.max(-65, Math.min(65, nearAngle(0, liuFaceW - yaw))), toFlee) : 0;
  return { pose: { ...placePose(liuTrack(a), LIU_END, yaw), headYaw }, hurt: false };
};

// ---------- 李樱（男）：早有防备居合弹箭（173.1° 回弹）→ 画外调用第 8 条新版四阶段完整收刀 → 望西 #240 ----------
const li8 = b8.liYingAt(b8End);
const deflect = deflectBack(hitA);
const SHEATHE_START = impactA + 0.48; // ~2.28s 甩刀起手
const SHEATHE_CLICK = impactA + 0.92; // ~2.72s 合锷「咔」
const sheathePlan = buildKatanaSheathePlan({
  chiburiStart: SHEATHE_START,
  click: SHEATHE_CLICK,
  headYaw: -10,
  headPitch: 4,
  holdSec: 0.14,
  releaseSec: 0.28,
  endPose: { ...poses.rest, armR: 30, armRRoll: 10, elbowR: 40, headPitch: 4, legR: 5, kneeR: 9 },
});
const liYaw = yawFromTo(LI, HP_SHOT);
const liTrack = poseTrack([
  { t: 0, pose: { ...li8.pose } },
  { t: PULL0 + 0.1, pose: { ...li8.pose } },
  { t: REL + 0.08, pose: { ...poses.iaiReady, pitch: -12, kneeR: 46, kneeL: 30, legR: 28, legL: -18 }, ease: 'out' },
  { t: deflect.t0 + 0.01, pose: { ...poses.iaiReady, pitch: -12, kneeR: 46, kneeL: 30, legR: 28, legL: -18 } },
  { t: deflect.end, pose: { ...poses.guard } },
  ...sheathePlan.keys,
]);
const liBlade = (a: number): BladeAim => {
  if (a < deflect.t0) return sheathed;
  if (a < SHEATHE_START - 0.08) return deflect.blade!(a);
  if (a < SHEATHE_START) {
    const prev = deflect.blade!(SHEATHE_START - 0.08);
    const k = smoothstep01(win(a, SHEATHE_START - 0.08, SHEATHE_START));
    return { drawn: true, angle: lerp(prev.angle, 162, k), side: lerp(prev.side, 12, k) };
  }
  return sheathePlan.bladeAt(a);
};
const liPose = (a: number): FigurePose => {
  let pose: FigurePose = { ...liTrack(a), loc: LI, yaw: lerp(li8.pose.yaw ?? liYaw, nearAngle(li8.pose.yaw ?? liYaw, liYaw), smoothstep01(win(a, PULL0, REL))) };
  if (a >= deflect.t0 && a <= deflect.end) pose = applyMove(pose, deflect, a);
  // 暴吼时冷眼瞥向西边 #240 方向，准备趁乱西撤
  const glance = smoothstep01(win(a, roarPushA, roarPushA + 0.5));
  return { ...pose, headYaw: (pose.headYaw ?? 0) + 52 * glance };
};
export const liYingAt = (a: number): LiYingState => ({
  pose: liPose(a),
  blade: liBlade(a),
  sheathing: a >= sheathePlan.marks.sheathStart && a <= sheathePlan.marks.releaseEnd ? sheathePlan.timing : undefined,
  trail: [
    { start: hitA - 0.06, end: deflect.cancel },
    sheathePlan.trail,
  ],
});

// 刀尖弹箭月牙弧（拔刀剑剑技斩击弧）
const bladeTip = (a: number): V3 => {
  const aim = liBlade(a);
  return bladePoints(liPose(a), { angle: aim.angle ?? 0, side: aim.side ?? 0 }).tip;
};
const SWEEP0 = hitA - 3 / 60;
const SWEEP1 = hitA + 2 / 60;
const deflectArc = arcFromPoints(SWEEP0, bladeTip(SWEEP0), bladeTip(hitA), bladeTip(SWEEP1), { radiusScale: 1.3, minRadius: 1.4, sweepSec: SWEEP1 - SWEEP0, intensity: 1, seed: 91 });

export const times = { rel: REL, hitA, impactA, sheatheClick: SHEATHE_CLICK, roarA: ROAR0, roarPushA, endA };

// ---------- 暴吼掀飞东侧两块白羊毛（10-碎盾 不再重复拆 [-859,-51,218]） ----------
const roarWoolGone = [
  { t: roarPushA + 0.05, cell: [-861, -51, 216] as BlockPos, look: { from: roarEvent.origin, push: 11, spread: 2.5, lift: 4.5, dust: 0.14 } },
  { t: roarPushA + 0.05, cell: [-859, -51, 218] as BlockPos, look: { from: roarEvent.origin, push: 11, spread: 2.5, lift: 4.5, dust: 0.14 } },
];

const env: EnvDef[] = [
  ...runSteps(hpRunS, hpOut.t0, hpOut.t1, 1902),
  ...runSteps(liuRunS, liuOut.t0, liuOut.t1, 1903),
  // 暴吼推出时场中大片尘浪 + 4.48s 狂风尘雾扫抵东侧追兵
  { kind: 'gust', t: roarPushA, at: [roarEvent.origin[0] + roarEvent.dir[0] * 1.4, roarEvent.origin[1] + roarEvent.dir[1] * 1.4, W[2]], dir: roarEvent.dir, strength: 2.0, seed: 1901 },
  { kind: 'gust', t: ROAR_GUST_ARRIVE, at: lerpV(W, HP_SHOT, 0.8) as V3, dir: roarEvent.dir, strength: 1.6, seed: 1904 },
];

const AIM_CUT = 0.76; // 黄叛急停搭箭以后切去李樱身后看他瞄谁
const PARRY_CUT = hitA + 0.055;
const IMPACT_CUT = impactA - 0.02;
const ROAR_CUT = ROAR0 - 0.03;
const GUST_CUT = ROAR_GUST_ARRIVE - 0.06;

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  arrows: arrowsAt,
  swordArts: [{ kind: 'arc', arc: deflectArc }],
  stops,
  woolGone: roarWoolGone,
  hits: [
    { t: hitA, at: contact, kind: 'parry', strength: 1.4, dir: outDir },
    { t: impactA, at: wardenHitP, kind: 'impale', strength: 2.0, dir: outDir },
    // 第 7 条放大：锁仇暴吼冲击环扩至 8.0m，亮边清晰震碎空气
    { t: roarPushA, at: roarEvent.origin, kind: 'boom', strength: 2.0, dir: roarEvent.dir, look: { ring: { radius: 8.0, rim: 0.48 } } },
  ],
  damage: [{ t: impactA + 0.05, amount: damage, at: add3(W, [0, -0.8, 2.7]) }],
  env,
  shots: [
    // 镜 1 闪身拦阻：残垣东南外侧平滑侧移（避开 (-848,-50,229) 矮块），黄叛绕出抢射界、刘心忠扑出伸手拦阻慢半拍（二人同框清晰不出画）
    {
      name: '闪身拦阻',
      t0: 0,
      t1: 0.52,
      cam: dollyShot(0, 0.52, { pos: G4(-849.8, -48.8, 230.8), tgt: G4(-852.6, -49.6, 228.6), lens: 18 }, { pos: G4(-848.8, -48.8, 227.4), tgt: G4(-850.6, -49.6, 224.8), lens: 18 }),
    },
    // 镜 2 急停快射：黄叛东南侧近景稳推，急刹、抬弓搭箭，画左后可见刘心忠伸手未及
    {
      name: '急停快射',
      t0: 0.52,
      t1: AIM_CUT,
      cam: dollyShot(0.52, AIM_CUT, { pos: G4(-846.8, -49.2, 225.2), tgt: G4(-849.5, -49.5, 222.0), lens: 24 }, { pos: G4(-846.7, -49.25, 224.9), tgt: G4(-849.3, -49.5, 221.8), lens: 25 }),
    },
    // 镜 2b 瞄他：李樱身后过肩反打（看片丙必改 3：原来弓瞄的方向上只有监守者、李樱不在画里，读成黄叛射监守者，违反用户第 9 条）——
    //   画左前景是李樱的肩背，正中远处是监守者，它右边更远处黄叛拉满弓正对着镜头（李樱），撒放
    {
      name: '瞄他',
      t0: AIM_CUT,
      t1: 1.04,
      cam: dollyShot(AIM_CUT, 1.04, { pos: G4(-883.4, -48.45, 217.75), tgt: G4(-856.0, -49.6, 219.8), lens: 50 }, { pos: G4(-883.3, -48.45, 217.75), tgt: G4(-856.0, -49.6, 219.8), lens: 52 }),
    },
    // 镜 3 听箭甩头：监守者西南侧低中景，箭擦过身侧 2.07m 呼啸飞西，触须炸亮猛甩头转向李樱
    {
      name: '听箭甩头',
      t0: 1.04,
      t1: 1.32,
      cam: dollyShot(1.04, 1.32, { pos: G4(-865.4, -49.5, 222.2), tgt: G4(-864.3, -48.8, 217.6), lens: 20 }, { pos: G4(-866.0, -49.4, 222.0), tgt: G4(-864.5, -48.7, 217.6), lens: 21 }),
    },
    // 镜 4 刀尖弹箭：李樱东南侧近景带势稳推，拔刀横挑将箭原路弹回（停 6 帧，消除短镜五次缓动焦距/角加速尖峰）
    {
      name: '刀尖弹箭',
      t0: 1.32,
      t1: PARRY_CUT,
      cam: glideShot(1.32, PARRY_CUT, { pos: G4(-879.2, -48.8, 220.4), tgt: G4(-881.2, -48.7, 217.5), lens: 22 }, { pos: G4(-879.4, -48.8, 220.2), tgt: G4(-881.0, -48.7, 217.5), lens: 23 }, 0.2),
    },
    // 镜 5 追箭：紧贴弹回箭尾高速平移追拍 16.6m，机位保在箭的南侧（side = +0.45 不越轴）
    {
      name: '追箭',
      t0: PARRY_CUT,
      t1: IMPACT_CUT,
      cam: (a) => chaseShot(lerpV(contact, wardenHitP, (a - hitA) / (impactA - hitA)) as V3, outDir, 1.0, 0.32, 0.45, 8, 26),
    },
    // 镜 6 箭钉胸口：监守者西南偏西中景微拉（机位微抬 0.35m 保持地面清透），钉胸停 10 帧变红飘 1527（总血量框已隐藏），一顿就甩头转向东南锁死黄叛
    {
      name: '箭钉胸口',
      t0: IMPACT_CUT,
      t1: ROAR_CUT,
      cam: dollyShot(IMPACT_CUT, ROAR_CUT, { pos: G4(-869.0, -49.25, 220.5), tgt: G4(-864.3, -49.0, 217.6), lens: 21 }, { pos: G4(-869.2, -49.25, 220.55), tgt: G4(-864.3, -48.95, 217.6), lens: 21 }),
    },
    // 镜 7 锁仇暴吼：它正前偏右、东南边低机位仰拍（看片丙表 B：原来机位在它背后，吼得再凶也看不见脸），举手后仰 3 倍速，冲镜头张肋暴吼、8m 冲击环扑面；
    //   视线从 (-861, 221..222) 断墙北边擦过
    {
      name: '锁仇暴吼',
      t0: ROAR_CUT,
      t1: GUST_CUT,
      cam: dollyShot(ROAR_CUT, GUST_CUT, { pos: G4(-857.0, -49.7, 221.6), tgt: G4(-864.3, -48.8, 217.7), lens: 24 }, { pos: G4(-857.5, -49.75, 221.35), tgt: G4(-864.3, -48.7, 217.7), lens: 25 }),
    },
    // 镜 8 追兵骇退：东侧东南退位双人同框中景平滑后拉，气浪尘雾拍面、黄叛连退两步、刘心忠横杖蓄势准备逃窜
    {
      name: '追兵骇退',
      t0: GUST_CUT,
      t1: 99,
      cam: dollyShot(GUST_CUT, endA, { pos: G4(-845.4, -49.2, 227.8), tgt: G4(-849.8, -49.5, 223.8), lens: 20 }, { pos: G4(-844.6, -49.1, 228.6), tgt: G4(-849.2, -49.5, 224.2), lens: 21 }),
    },
  ],
};
