// 7-借刀（转 3，3.75 秒，分镜见 剧本.md 与交卷 03 / 09）：严守第 3 / 9 条铁律——全程无人主动攻击监守者！
// 黄叛自以为已在 16 米掩体脱险，见西边李樱从容欲走，恨急闪出残垣至黄金射界点 HP_SHOT（15.62m，仍在原版 16 格听觉内），
// 刘心忠大惊扑出墙角伸手拦阻慢了半拍；黄叛急停拉满，弓前化出鼓风机急蓄（吸风的呼啸惊得监守者往西转），放出风矢瞄向李樱（120 m/s）→
// 风矢贴着它身侧 2.2m 呼啸而过、触须炸亮甩头 → 李樱居合弹回，风压一炸，带着风痕钉入监守者正胸口（停 10 帧、变红、伤害 1527，总血量框已由 界面.ts 隐藏），
// 随后执行第 8 条完整四阶段收刀 →
// 监守者按原版机制锁死射箭人黄叛、张肋爆发 8m 放大冲击环怒吼掀飞地上两块白羊毛 → 追兵骇退准备亡命逃窜（接 7-碎盾）。
// 用户 12-05 第 4 条：中箭以后的仰吼前摇压短——踉跄 0.2 秒就甩头转身、吼的举手后仰 3 倍速，中箭到吼出来 2.25 秒压到 1 秒，吼完推波 0.75 秒直接接起跳。
// 用户 12-05 定这一箭加鼓风机（「这边射出的箭怎么没有鼓风机加速？没有加速怎么弹反出来打出 1500 多伤害？」）：刀碰上箭的那一刻不动，
//   中箭以后整截照旧，只重排它以前的——急停拉满、化扇、急蓄放箭、擦身、弹箭，不快进慢放，时间靠换机位分。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { hermite, lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import { bladePoints } from '@库/特效/拔刀剑剑技/刀位.ts';
import type { SprintSample } from '@库/角色/疾跑.ts';
import { pointAt } from '@库/角色/着地.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { wardenChain } from '@库/生物/监守者动作.ts';
import { wardenChestPoint } from '@库/生物/监守者骨架.ts';
import { wardenRoar, wardenStagger, wardenTurn } from '@库/生物/监守者招式.ts';
import { arcFromPoints } from '@库/特效/拔刀剑剑技/斩击弧状态.ts';
import { impaleArrowDir, planImpale } from '@库/特效/交锋.ts';
import { drawBowPose, liuHeight } from '../../../../角色/追兵姿势.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { storyAt } from '../时钟.ts';
import { add3, bump, dist3, holdAt, lerpV, mixJoints, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo, yawTrack, type Joints } from '../动作/关键帧.ts';
import { chaseShot, dollyShot, glideShot } from '../动作/镜头.ts';
import { full, placePose, poses, sheathed, type BladeAim } from '../动作/姿势库.ts';
import { applyMove, scalarTrack } from '../动作/招式.ts';
import { deflectBack } from '../动作/招式-李樱.ts';
import { buildKatanaSheathePlan } from '../动作/收刀.ts';
import { bodyOf, footPath, placeFeet, type Body } from '../动作/迈步.ts';
import * as b8 from './08-监守者钻出.ts';
import { bowTip } from './风矢.ts';
import { bodyPinAt, flat, forwardOf, gaitTable, kneelSafe, pinToBody, pulseTrain, quickWindup, rightOf, runningPose, runSample, runSteps, sprint, tremble, wardenFrameState, type BodyPin } from './转-共用.ts';
import type { ArrowState, Beat, BlockPos, BoostRingDef, BowFanSpec, EnvDef, HitStop, HuangPanState, LiuState, LiYingState, WardenState } from './类型.ts';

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
// 0.56 刹住就拉，0.66 拉满；拉满那一下风扇化出来（风矢计划 materialize），0.25 秒转到满速，放箭前 0.42 秒起压缩（默认三圈）、地上的灰和幽匿粒子往进风口收
const PULL0 = 0.56;
const DRAWN = 0.66;
const FAN_IN = 0.66;
// 风矢：急蓄只到 120 m/s（6-风矢借道 蓄满那一箭 300、6-第四声 150），31 米飞 0.26 秒，放箭、擦身、弹箭三镜才分得开（150 时只有 12 帧）
const ARROW_IN = 120;
const ARROW_OUT = 46; // 弹回速度 46 m/s（16.6m 飞 0.36s，追箭可读）
const PARRY_HOLD = 6 / 60; // 中档停顿 6 帧
const IMPACT_HOLD = 10 / 60; // 重档停顿 10 帧

// ---------- 追兵跑位：黄叛绕出残垣抢射界、刘心忠扑出墙角伸手拦阻 ----------
const hpOut = sprint([HP_COVER, G4(-851.5, -51.0, 228.0), G4(-851.2, -51.0, 224.8), HP_SHOT], HP_BREAK0, 22, 0.04, 0.1);
// 撑地只有两三帧：蹬离那一下不蹬直（落地一帧屈、下一帧蹬直再收，膝盖一伸一屈抽一下，库/角色/疾跑.ts 的 shortStanceSec）
const hpRunS = runSample(hpOut.at, gaitTable(hpOut.at, hpOut.t0, hpOut.t1), undefined, { shortStanceSec: 3 / 60 });
const liuOut = sprint([LIU_COVER, G4(-851.6, -51.0, 228.8), LIU_END], LIU_TRY0, 16, 0.04, 0.1);
const liuRunS = runSample(liuOut.at, gaitTable(liuOut.at, liuOut.t0, liuOut.t1), undefined, { height: liuHeight, shortStanceSec: 3 / 60 });

// ---------- 起跑：躲着 → 头先转、身子压低，右脚迈出去落在步态第一步、左脚撑着 → 左脚蹬离地摆进步态，身子在右脚上拧过去 → 接疾跑步态 ----------
// 原来一帧从躲着的姿势换成疾跑姿势，腿、手、头、朝向一下跳过去，撑地的脚也一下挪到步态的落脚点（用户 12-05：方块人肢体要像真人）。
// 腿照脚底反解（动作/迈步.ts）：右脚落地后钉住，步态里它抬脚了就跟回步态（步态刚起步速度对不上步幅，撑地脚会往前滑）；
// 左脚在右脚快落地时蹬离地，渐渐摆进步态里那只在空中的脚（等右脚落稳再蹬，留给它的帧太少，膝盖一帧抽上去）。身子大半在左脚离地以后、右脚撑着的时候才拧过去（左脚撑着拧，两腿绞在一起）
type RunStart = { runS: (t: number) => SprintSample; t0: number; lead: number; cover: FigurePose; height: number; gather: Partial<Joints> };
const runStart = (d: RunStart) => {
  const floor = d.cover.loc[2]!;
  const from = d.t0 - d.lead;
  const gait = (a: number) => runningPose(d.runS, Math.max(a, d.t0));
  const sole = (a: number, side: 'footR' | 'footL') => pointAt(gait(a), side, d.height);
  const [coverR, coverL, firstR] = [pointAt(d.cover, 'footR', d.height), pointAt(d.cover, 'footL', d.height), sole(d.t0, 'footR')];
  let upR = d.t0;
  while (sole(upR, 'footR')[2]! < floor + 0.001 && upR < d.t0 + 0.3) upR += 1 / 480;
  const downR = d.t0 - 0.02;
  const stepR = footPath([{ t0: from, t1: from, at: coverR }, { t0: downR, t1: upR, at: firstR }], 0.13);
  const coverHip = bodyOf(d.cover, floor, d.height).hipPx;
  const upper = poseTrack([{ t: from, pose: d.cover }, { t: d.t0 - 0.035, pose: d.gather }]);
  return {
    /** 这一刻起两只脚都回到步态里，直接用步态 */
    end: Math.max(upR, d.t0 + 0.06),
    at: (a: number): FigurePose => {
      const g = gait(a);
      // 右脚在步态里抬脚那一刻身子已经是步态的身子（髋高、前倾不一样，步态的脚够不着，腿一下伸直）
      const w = smoothstep01(win(a, d.t0 - 0.04, d.t0 + 0.04));
      const j = mixJoints(full(upper(a)), full(g), w);
      const yaw = lerp(d.cover.yaw ?? 0, nearAngle(d.cover.yaw ?? 0, g.yaw ?? 0), smoothstep01(win(a, from + 0.3 * d.lead, d.t0 + 0.04)));
      const hip = lerp(coverHip - 1.4 * smoothstep01(win(a, from, d.t0 - 0.035)), 12 + ((g.loc[2]! - floor) * 32) / d.height, w);
      const body: Body = { loc: [g.loc[0]!, g.loc[1]!, floor], yaw, pitch: j.pitch, hipPx: hip };
      // 左脚：钉在躲着时那一点，右脚快落地时起渐回步态；摆过撑地的右腿时往外让一点（贴着右腿摆，两小腿插在一起）
      const [gl, gl0, k] = [sole(a, 'footL'), sole(downR - 0.015, 'footL'), 1 - smoothstep01(win(a, downR - 0.015, d.t0 + 0.065))];
      const out = scale3(rightOf(yaw), -0.15 * Math.sin(Math.PI * k));
      const footL = a <= downR - 0.015 ? coverL : gl.map((v, i) => v + (coverL[i]! - gl0[i]!) * k + (out[i] ?? 0));
      return placeFeet({ ...j, loc: g.loc }, body, a < upR ? stepR(a) : sole(a, 'footR'), footL, d.height);
    },
  };
};

// ---------- 箭：HP_SHOT → 擦 W 右侧 2.07m → 李樱居合弹回 → 钉入 W 正胸口 ----------
const liChest = add3(LI, [0, 0, 1.25]);
const aimYaw = yawFromTo(HP_SHOT, liChest);
const aimPitch = Math.atan2(liChest[2] - (HP_SHOT[2] + 1.55), Math.hypot(liChest[0] - HP_SHOT[0], liChest[1] - HP_SHOT[1])) * deg;
const tip = bowTip(HP_SHOT, aimYaw, aimPitch);
const toHpShot = flat(sub3(HP_SHOT, LI));
const contact = add3(liChest, add3(scale3(toHpShot, 0.62), [0, 0, 0.05]));
const inDir = norm3(sub3(contact, tip));
// 刀碰上箭那一刻（动作秒）定在原来那支空弓快射（0.96 放、65 m/s）到刀的那一刻：中箭、转身、吼、段尾（用户 12-05 第 4 条）、
//   7-碎盾 接着用的站位和钉在胸口的箭都从它往后排、一点不动；这一镜重排只动它以前的，放箭按风矢的箭速倒推
export const hitA = 0.96 + dist3(tip, contact) / 65;
const REL = hitA - dist3(tip, contact) / ARROW_IN;
// 风矢贴着监守者身侧过去那一刻（箭尖到离它最近的那一点）
const passS = (W[0] - tip[0]) * inDir[0] + (W[1] - tip[1]) * inDir[1];
export const passPoint = add3(tip, scale3(inDir, passS));
const PASS = REL + passS / ARROW_IN;
/** 风矢计划 的鼓风机中心：箭尖前 0.04 + 半个边长（0.3 格） */
const fanCenter = add3(tip, scale3(inDir, 0.19));
// 拉弓的朝向：前（朝李樱，西）、左（南）
const aimF: V3 = [-Math.sin(rad(aimYaw)), Math.cos(rad(aimYaw)), 0];
const aimL: V3 = [-Math.cos(rad(aimYaw)), -Math.sin(rad(aimYaw)), 0];
const hpFace = add3(HP_SHOT, [0, 0, 1.65]);
const fanFaceMid = (k: number) => lerpV(fanCenter, hpFace, k) as V3;

// ---------- 监守者：空场继续嗅探 → 风扇急蓄吸风的呼啸惊得它往西转 → 风矢擦身 2.2m 触须炸亮甩头 → 胸口中箭踉跄变红 → 锁死射箭人黄叛转东南 → 张肋暴吼 ----------
const faceCoverE = b8.wardenFaceCoverE;
const sniff = b8.wardenSniffMove(b8.times.stand - b8End);
// 风扇急蓄那一口狂风往里收到最响的时候它往西转（转身起点照旧 1.12：中箭那一刻转完站定的姿势、胸口那一点和原来一模一样，
//   弹回去的箭钉的地方、7-碎盾 接着画的箭不动）；风矢在转身开头 0.18 秒从它身侧擦过去，正赶上甩头那一下
const TURN_LI = 1.12;
const turnLi = wardenTurn({ from: { p: W, entityYaw: faceCoverE }, startSec: TURN_LI, lookAt: LI, sec: 0.3 });
const beforeHit = wardenChain([sniff, turnLi], 0.08);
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
export const wardenMove = wardenChain([sniff, turnLi, stagger, turnBack, roar], 0.08);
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
  const sniffTendril = a < PASS ? 0.35 + 0.65 * pulseTrain(a + b8End, 0.38, 0.24) : s.tendril;
  // 风矢擦身那一下触须炸亮，亮到转身甩完
  const flare = a >= PASS - 1 / 60 && a < TURN_LI + 0.35 ? 1 : sniffTendril;
  const hurt = a >= impactA && a < impactA + 0.5 ? 1 : s.hurt;
  return { ...s, tendril: flare, hurt };
};

// 箭钉在监守者胸口（随转身、吼叫折腰走，7-碎盾 继续画）
export const chestPin: BodyPin = pinToBody(wardenMove.at(impactA), wardenHitP, outDir);
const chestImpale = planImpale({ sec: impactA, at: wardenHitP, dir: chestPin.dir, strength: 2.0 });
export const pinnedArrow = (f: ReturnType<typeof wardenMove.at>, pin: BodyPin, wobble: (a: number) => V3, a: number): ArrowState => {
  const at = bodyPinAt(f, { p: pin.p, dir: wobble(a) });
  return { p: add3(at.p, scale3(at.dir, 0.15)), dir: at.dir };
};
// 飞来的箭：实体在箭尖后 0.225 格（同 风矢计划，风痕、尾迹的头对得上箭尖），绕长轴自转（风矢计划 默认 1260 度/秒）
const ARROW_TIP_AHEAD = 0.225;
const arrowsAt = (a: number): ArrowState[] => {
  if (a >= REL && a < hitA) return [{ p: add3(lerpV(tip, contact, (a - REL) / (hitA - REL)) as V3, scale3(inDir, -ARROW_TIP_AHEAD)), dir: inDir, spin: 1260 * (a - REL) }];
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

// 起跑：头往右转、压低拧身，右脚迈出去、左脚蹬
const hpStart = runStart({
  runS: hpRunS, t0: hpOut.t0, lead: hpOut.t0, cover: hp8, height: 1.875,
  gather: { pitch: -30, twist: -12, headYaw: -28, headPitch: 10, armR: -24, armRRoll: -8, elbowR: 70, armL: 56, armLRoll: -6, elbowL: 64 },
});
/** 跑：边跑边抬弓搭箭 */
const hpRunPose = (a: number): FigurePose => {
  const runP = a < hpStart.end ? hpStart.at(a) : runningPose(hpRunS, Math.min(a, hpOut.t1));
  const prep = smoothstep01(win(a, hpOut.t0 + 0.15, hpOut.t1));
  return { ...runP, armL: lerp(runP.armL ?? 0, 76, prep), elbowL: lerp(runP.elbowL ?? 0, 18, prep) };
};

/**
 * 急刹半蹲、发狠拉满直瞄西侧李樱（绝不瞄监守者），弓前化出风扇急蓄：拉弦的右手绷着抖，越到放箭越凶（两个频率叠，同 6-风矢借道）；
 *   弓在左手、箭跟着弓，只抖右手，箭尖和风扇不错开。朝向、前倾由调用的地方给
 */
const hpDraw = (a: number, yaw: number, pitch: number): HuangPanState => {
  const settleK = smoothstep01(win(a, hpOut.t1, hpOut.t1 + 0.08));
  const pull = smoothstep01(win(a, PULL0, DRAWN));
  const strain = smoothstep01(win(a, REL - 0.42, REL));
  const shake = strain * (1.4 * Math.sin(a * 61) + 0.8 * Math.sin(a * 89 + 1.3));
  const pose = drawBowPose(HP_SHOT, yaw, 0, aimPitch, lerp(0.55, 1, settleK));
  return {
    pose: {
      ...pose,
      ...hpLegs,
      pitch,
      armL: (pose.armL ?? 0) + tremble(a, 1.0 * (1 - pull), 2),
      armR: (pose.armR ?? 0) + shake,
      armRYaw: (pose.armRYaw ?? 0) + 0.6 * shake,
    },
    bowPull: pull,
  };
};

/** 撒放回弹 → 见箭被弹进监守者胸口呆滞惊骇 → 暴吼气浪拍来踉跄连退两步至 HP_END 并压低重心准备逃命（段尾 0.75 秒里转身欲逃，接 7-碎盾） */
const hpAfterRel = (a: number): HuangPanState => {
  const p = hpRetreat.at(a);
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
      // 撒放后右手往后上甩过头侧时往外让（举过水平 roll 正是往外）：方块人头大，贴着脸甩前臂插进头 2 像素（姿势体检）
      armRRoll: (pose.armRRoll ?? 0) + 12 * recoil + 10 * gust,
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

// ---------- 黄叛急停（滑步急刹半蹲）：左脚提早一步落地撑住，右脚往前一伸落地铲着滑、蹲下去刹住；转身时右脚挪到身前、左脚往后撤，起身拉弓 ----------
// 原来一帧从跑步姿势换成拉弓站姿（腿、手一下跳过去），身子 0.08 秒转 117°、两脚跟着身子贴地转过去（用户 12-05：方块人肢体要像真人）。拉满、化扇、放箭的时刻不动，身子怎么减速照原来的跑（hpOut）。
// 往左转 117° 站成右脚在前的拉弓站姿，两脚得换边：刹住时右脚在右前、左脚在身后，转身时右脚先挪到身前、左脚再往左后撤，两腿不绞。
// 铲地滑的右脚刹住不久就抬：姿势体检把同一次着地里身子停了以后还钉着的帧也算进这一滑，拖久了就不算「跟着身子一起滑」。
// 站直那一刻两脚落在原来拉弓站姿（hpLegs）的脚上，从那一刻起照原来的拉弓、放箭、中箭、退两步接 7-碎盾
const FLOOR9 = HP_SHOT[2];
const L_FROM = 0.433; // 左脚这一步提早往前够：照跑的步子它 0.56 秒才落地，那时身子已经停了
const STOP_TURN = 0.455; // 右脚蹬离地，身子开始压低、往左拧
const L_TOUCH = 0.5; // 左脚落地钉住撑着刹，身子从它上面过去
const [R_TOUCH, R_UP, R_DOWN] = [0.525, 0.578, 0.64]; // 右脚往前一伸落地铲着滑到停；抬起来随转身挪到身前
const [L_UP, L_DOWN] = [0.65, 0.74]; // 左脚从身后撤到左后
const STOP_END = 0.76; // 起身站直
const moveYaw = yawFromTo(hpOut.at(L_TOUCH), hpOut.at(hpOut.t1 - 0.01));
const [mvR, mvF] = [rightOf(moveYaw), forwardOf(moveYaw)];
const bodyAt = (a: number) => hpOut.at(Math.min(a, hpOut.t1));
const nearBody = (a: number, fwd: number, right: number): V3 => {
  const b = bodyAt(a);
  return [b[0] + mvF[0] * fwd + mvR[0] * right, b[1] + mvF[1] * fwd + mvR[1] * right, FLOOR9];
};
const [standR, standL] = (() => {
  const p = hpDraw(STOP_END, aimYaw, 2).pose;
  return [pointAt(p, 'footR'), pointAt(p, 'footL')];
})();
const gaitFoot = (a: number, side: 'footR' | 'footL') => pointAt(hpRunPose(a), side) as V3;
/**
 * 左脚：跑的那一步从 L_FROM 起提早往前落到 lPlant。接着跑步里那只脚的位置和速度（三次埃尔米特，速度乘上这段时长），平挪越来越慢、落地那一刻停住，
 * 竖直方向一直抬着、最后一帧才踩下去（离地 0.12 格以内还在平挪，体检算脚滑）
 */
const lPlant = nearBody(L_TOUCH, 0.13, -0.1);
const lReach = (() => {
  const [p0, dt] = [gaitFoot(L_FROM, 'footL'), L_TOUCH - L_FROM];
  const v0 = sub3(gaitFoot(L_FROM + 1e-3, 'footL'), gaitFoot(L_FROM - 1e-3, 'footL')).map((x) => 0.8 * (x / 2e-3) * dt);
  const v1 = [0, 0, -12 * dt]; // 踩下去：落地那一刻往下 12 格/秒
  return (a: number) => [0, 1, 2].map((k) => hermite(p0[k]!, v0[k]!, lPlant[k]!, v1[k]!, win(a, L_FROM, L_TOUCH)));
})();
// 身子压过左脚、蹲下去，左腿伸到身后、小腿往后斜：脚跟离地、脚尖撑着（脚底中心抬一点），不然斜着的小腿方盒下角插进地里
const lToe = (a: number): V3 => [lPlant[0], lPlant[1], FLOOR9 + 0.06 * smoothstep01(win(a, L_TOUCH + 0.01, 0.55))];
const pathL = footPath([{ t0: L_TOUCH, t1: L_UP, at: lPlant, slide: lToe }, { t0: L_DOWN, t1: 99, at: standL }], 0.12);
const stopL = (a: number) => (a < L_FROM ? gaitFoot(a, 'footL') : a < L_TOUCH ? lReach(a) : pathL(a));
/** 右脚铲地：落在身子右前，跟着身子滑，身子慢慢压过来一点 */
const rSkid = (a: number) => nearBody(a, lerp(0.18, 0.1, smoothstep01(win(a, R_TOUCH, hpOut.t1))), 0.1);
/**
 * 右脚从跑步里蹬离地甩到身子右前：相对身子接着蹬地那一刻的位置、速度甩过去，落地前一帧就跟上身子，
 * 最后一帧跟着身子往下踩进铲地滑（落地比身子还快就像往前踢了一脚）
 */
const rSwing = (() => {
  const [dt, dz] = [R_TOUCH - 0.017 - STOP_TURN, R_TOUCH - STOP_TURN];
  const rel = (a: number) => sub3(gaitFoot(a, 'footR'), bodyAt(a));
  const [r0, r1] = [rel(STOP_TURN), sub3(rSkid(R_TOUCH), bodyAt(R_TOUCH))];
  const v0 = sub3(r1, r0).map((x) => 0.45 * x); // 一离地就往前甩（跑步里蹬完那一下脚还往后带，急停没那么长的一步）
  const vz0 = 0.3 * ((gaitFoot(STOP_TURN + 1e-3, 'footR')[2] - gaitFoot(STOP_TURN - 1e-3, 'footR')[2]) / 2e-3) * dz;
  const z0 = gaitFoot(STOP_TURN, 'footR')[2] - FLOOR9;
  return (a: number) => {
    const [b, u, uz] = [bodyAt(a), win(a, STOP_TURN, STOP_TURN + dt), win(a, STOP_TURN, R_TOUCH)];
    return [b[0] + hermite(r0[0], v0[0]!, r1[0], 0, u), b[1] + hermite(r0[1], v0[1]!, r1[1], 0, u), FLOOR9 + hermite(z0, vz0, 0, -0.6 * dz, uz) + 0.06 * Math.sin(Math.PI * uz)];
  };
})();
const pathR = footPath([{ t0: R_TOUCH, t1: R_UP, at: rSkid(R_TOUCH), slide: rSkid }, { t0: R_DOWN, t1: 99, at: standR }], 0.16);
const stopR = (a: number) => (a < STOP_TURN ? gaitFoot(a, 'footR') : a < R_TOUCH ? rSwing(a) : pathR(a));
const gaitAtStop = runningPose(hpRunS, STOP_TURN);
const holdHip = bodyOf(hpDraw(STOP_END, aimYaw, 2).pose, FLOOR9).hipPx;
const stopYaw = yawTrack([{ t: STOP_TURN, yaw: gaitAtStop.yaw ?? 0 }, { t: hpOut.t1, yaw: moveYaw + 15 }, { t: 0.69, yaw: aimYaw }]);
const stopPitch = scalarTrack([[STOP_TURN, gaitAtStop.pitch], [L_TOUCH, -12], [R_TOUCH, -7], [hpOut.t1, -12], [0.62, -10], [0.7, 2]]);
const stopHip = scalarTrack([[STOP_TURN, 12 + ((gaitAtStop.loc[2]! - FLOOR9) * 32) / 1.875], [L_TOUCH, 10.3], [R_TOUCH, 9.8], [hpOut.t1, 8.8], [0.6, 9.3], [L_UP, 9.5], [L_DOWN, 10.2], [STOP_END, holdHip]]);
/** 画出来没写的关节是 0（骨架.tsx），不是 restJoints 的站姿：拉弓姿势两肘是直的 */
const drawn = (p: FigurePose) => ({ ...full(p), elbowR: p.elbowR ?? 0, elbowL: p.elbowL ?? 0, twist: p.twist ?? 0 });
const hpStop = (a: number): HuangPanState => {
  const draw = hpDraw(a, stopYaw(a), stopPitch(a));
  const j = mixJoints(full(hpRunPose(a)), drawn(draw.pose), smoothstep01(win(a, STOP_TURN, 0.62)));
  const at = bodyAt(a);
  const loc: V3 = [at[0], at[1], FLOOR9];
  const body: Body = { loc, yaw: stopYaw(a), pitch: stopPitch(a), hipPx: stopHip(a) };
  return { pose: placeFeet({ ...j, loc }, body, stopR(a), stopL(a)), bowPull: draw.bowPull, ...(a < hpOut.t1 ? { afterimage: 'highSpeed' as const } : {}) };
};

export const huangPanAt = (a: number): HuangPanState => {
  if (a <= 0) return b8.huangPanAt(b8End);
  if (a < hpOut.t0) return { ...b8.huangPanAt(b8End), pose: hpStart.at(a) };
  // 爆发侧冲绕出残垣，最后左脚这一步提早落
  if (a < STOP_TURN) {
    const run = hpRunPose(a);
    return { pose: a < L_FROM ? run : placeFeet(run, bodyOf(run, FLOOR9), gaitFoot(a, 'footR'), stopL(a)), bowPull: 0, afterimage: 'highSpeed' };
  }
  if (a < STOP_END) return hpStop(a);
  return a < REL ? hpDraw(a, aimYaw, 2) : hpAfterRel(a);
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

// 起跑：慢黄叛半拍才回过神，头往右转、压低拧身，右脚撑着转过去、左脚蹬
const liuStart = runStart({
  runS: liuRunS, t0: liuOut.t0, lead: 0.12, cover: liu8, height: liuHeight,
  gather: { pitch: -28, twist: -10, headYaw: -22, headPitch: 6, armR: 30, elbowR: 50, armL: 40, armLRoll: -6, elbowL: 50 },
});

export const liuAt = (a: number): LiuState => {
  if (a <= liuOut.t0 - 0.12) return b8.liuAt(b8End);
  if (a < liuOut.t0) return { ...b8.liuAt(b8End), pose: liuStart.at(a) };
  if (a < liuOut.t1) {
    // 扑出墙角伸出左手想抓住黄叛肩头
    const runP = a < liuStart.end ? liuStart.at(a) : runningPose(liuRunS, a);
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
  // 看见弓前化出风扇那一点冷光就压腰按刀（早有防备），一直绷到箭到
  { t: FAN_IN + 0.3, pose: { ...poses.iaiReady, pitch: -12, kneeR: 46, kneeL: 30, legR: 28, legL: -18 }, ease: 'out' },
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
  let pose: FigurePose = { ...liTrack(a), loc: LI, yaw: lerp(li8.pose.yaw ?? liYaw, nearAngle(li8.pose.yaw ?? liYaw, liYaw), smoothstep01(win(a, PULL0, FAN_IN + 0.25))) };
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

// ---------- 分镜：放箭前、刀碰上箭以前这一截（中箭以后的照旧） ----------
// 放箭到刀碰上只有 0.26 秒（15 帧）：放箭的闪和气浪环留 5 帧、擦身 6 帧（风矢在第 3 帧擦过）、他拔刀横挑 4.5 帧（刀从箭到前 3 帧起挥）
const DRAW_CUT = 0.64;
const CHARGE_CUT = 0.93;
const LOOSE_CUT = REL + 0.08;
const PARRY_IN = hitA - 0.075;

export const times = { rel: REL, hitA, impactA, sheatheClick: SHEATHE_CLICK, roarA: ROAR0, roarPushA, endA, fanIn: FAN_IN, pass: PASS, chargeCut: CHARGE_CUT };

// ---------- 暴吼掀飞东侧两块白羊毛（10-碎盾 不再重复拆 [-859,-51,218]） ----------
const roarWoolGone = [
  // 推得近一点：「锁仇暴吼」机位就在它们东边几格，推 11 格/秒会扑镜头
  { t: roarPushA + 0.05, cell: [-861, -51, 216] as BlockPos, look: { from: roarEvent.origin, push: 5, spread: 2.5, lift: 3, dust: 0.14, particles: 0 } },
  { t: roarPushA + 0.05, cell: [-859, -51, 218] as BlockPos, look: { from: roarEvent.origin, push: 5, spread: 2.5, lift: 3, dust: 0.14, particles: 0 } },
];

const flat2 = (d: V3): V3 => norm3([d[0], d[1], 0]);
const env: EnvDef[] = [
  ...runSteps(hpRunS, hpOut.t0, hpOut.t1, 1902),
  ...runSteps(liuRunS, liuOut.t0, liuOut.t1, 1903),
  // 风矢的风压：放箭那一下贴地顺着箭推出去、擦过监守者身侧那一截扬一溜灰、刀上弹回去那一下往东吹开（同 6-风矢借道 放箭、磕箭）
  { kind: 'gust', t: REL, at: HP_SHOT, dir: flat2(inDir), strength: 1.6, seed: 1905 },
  { kind: 'gust', t: PASS, at: [passPoint[0], passPoint[1], W[2]], dir: flat2(inDir), strength: 0.9, seed: 1906 },
  { kind: 'gust', t: hitA, at: LI, dir: flat2(outDir), strength: 1.4, seed: 1907 },
  // 暴吼推出时场中大片尘浪 + 4.48s 狂风尘雾扫抵东侧追兵
  { kind: 'gust', t: roarPushA, at: [roarEvent.origin[0] + roarEvent.dir[0] * 1.4, roarEvent.origin[1] + roarEvent.dir[1] * 1.4, W[2]], dir: roarEvent.dir, strength: 2.0, seed: 1901 },
  { kind: 'gust', t: ROAR_GUST_ARRIVE, at: lerpV(W, HP_SHOT, 0.8) as V3, dir: roarEvent.dir, strength: 1.6, seed: 1904 },
];

// 急蓄：射界点四周地上（幽匿块铺的场子，顶面 y −51）1.2～3 格外的灰和幽匿粒子打着旋卷进进风口，他脚边 0.7 格里不起（风矢计划 gather）
const FAN_GATHER = {
  rate: 220,
  lead: 0.42,
  reach: [1.2, 3] as const,
  floors: [{ min: [G4(-853, 0, 0)[0], G4(0, 0, 225)[1]] as const, max: [G4(-845, 0, 0)[0], G4(0, 0, 218)[1]] as const, z: G4(0, -51, 0)[2] }],
  avoid: { at: HP_SHOT, radius: 0.7 },
};
const FAN_SEED = 93;
// 弹回去那一截的风痕：另给一份没有风扇的风矢计划（visibility 0），停顿完从刀上那一点飞到胸口（箭实体由这里画，风痕的头对上箭尖）；
//   它放箭那一套（一闪、光环、比箭快的气流锥）正落在刀上，就是弹回去那一下炸开的风压
const outRelease = storyAt(key, hitA + PARRY_HOLD);
const bowFans = (a: number): readonly BowFanSpec[] => {
  const out: BowFanSpec[] = [];
  // 「风矢擦身」一镜箭贴着镜头过，尾迹远看那层（宽 0.8 格的淡金光）整片盖在墙上，把深板岩染成砂岩黄（看片 12-05）；
  //   这一镜压到 0.2（弹回那一箭的近景同值），墙回灰、尾迹的金色还在
  if (a >= FAN_IN - 0.01 && a < hitA + 0.15)
    out.push({ tip, dir: inDir, spinStart: storyAt(key, FAN_IN), windStop: storyAt(key, REL) + 0.25, seed: FAN_SEED, visibility: 1, hitAt: contact, arrowSpeed: ARROW_IN, materialize: true, spinUpSec: 0.25, gather: FAN_GATHER, scanSurfaces: { below: 3, above: 2 }, farTrail: a >= LOOSE_CUT && a < PARRY_IN ? 0.2 : 0.6 });
  if (a > hitA && a < impactA + 0.3)
    out.push({ tip: add3(contact, scale3(outDir, ARROW_TIP_AHEAD)), dir: outDir, spinStart: outRelease, windStop: outRelease + 0.25, seed: FAN_SEED + 1, visibility: 0, hitAt: add3(wardenHitP, scale3(outDir, ARROW_TIP_AHEAD)), arrowSpeed: ARROW_OUT, ...(a < impactA - 0.02 ? { nearFade: [0.8, 2.0] as const, farTrail: 0.2 } : { farTrail: 0.6 }) });
  return out;
};
// 放箭：出风口顺着箭炸出两层气浪环（急蓄，比 6-风矢借道 蓄满那一箭小一号）；弹箭：停顿完刀上那一点再炸开一圈风压
const boostRings: BoostRingDef[] = [
  { t: REL, at: add3(tip, scale3(inDir, 0.35)), dir: inDir, radius: 2.6, durationSec: 0.3, rings: 3, style: 'wind', intensity: 0.65, seed: 1911 },
  { t: REL + 0.04, at: add3(tip, scale3(inDir, 1.2)), dir: inDir, radius: 4.8, durationSec: 0.45, rings: 2, style: 'wind', intensity: 0.4, seed: 1912 },
  { t: hitA + 0.02, at: contact, dir: outDir, radius: 3.0, durationSec: 0.3, rings: 2, style: 'wind', intensity: 0.35, seed: 1913 },
];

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
  bowFans,
  boostRings,
  hits: [
    // 弹的是加过速的风矢，按重的弹（用户 12-05：「没有加速怎么弹反出来打出 1500 多伤害？」）
    { t: hitA, at: contact, kind: 'parry', strength: 2.2, dir: outDir },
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
    // 镜 2 急停：黄叛东南侧近景（推的路线照原「急停快射」），刹住就拉弓，画左后可见刘心忠伸手未及
    {
      name: '急停',
      t0: 0.52,
      t1: DRAW_CUT,
      cam: dollyShot(0.52, 1.04, { pos: G4(-846.8, -49.2, 225.2), tgt: G4(-849.5, -49.5, 222.0), lens: 24 }, { pos: G4(-846.6, -49.3, 224.6), tgt: G4(-849.2, -49.5, 221.6), lens: 26 }),
    },
    // 镜 3 化扇：弓前大特写（同 6-风矢借道「化扇」的取法：风扇前偏南、略高往回看，风扇在左下、拉满的手臂和脸在后面）：拉满那一下冷光环一闪、
    //   轮廓的棱长出来、外壳成形，扇叶转快了糊成盘；镜头绕着风扇往正面挪、往前推
    {
      name: '化扇',
      t0: DRAW_CUT,
      t1: CHARGE_CUT,
      cam: glideShot(DRAW_CUT, CHARGE_CUT,
        { pos: add3(add3(add3(fanCenter, scale3(inDir, 1.0)), scale3(aimL, 0.7)), [0, 0, 0.35]), tgt: add3(add3(fanCenter, scale3(inDir, -0.35)), [0, 0, 0.22]), lens: 22 },
        { pos: add3(add3(add3(fanCenter, scale3(inDir, 0.8)), scale3(aimL, 0.45)), [0, 0, 0.3]), tgt: add3(add3(fanCenter, scale3(inDir, -0.35)), [0, 0, 0.2]), lens: 24 }),
    },
    // 镜 4 急蓄放箭：他左前方 40°、风扇高度（同 6-风矢借道「蓄满」）：地上的灰和幽匿粒子卷进进风口，压缩光环往里缩，拉弦的手在抖；
    //   放箭：出风口一闪、两层气浪环顺着箭炸出去，风矢从画左飞出。放完多留 0.08 秒
    {
      name: '急蓄放箭',
      t0: CHARGE_CUT,
      t1: LOOSE_CUT,
      cam: dollyShot(CHARGE_CUT, LOOSE_CUT,
        { pos: add3(add3(add3(HP_SHOT, scale3(aimF, 2.5)), scale3(aimL, 2.0)), [0, 0, 1.2]), tgt: fanFaceMid(0.5), lens: 22 },
        { pos: add3(add3(add3(HP_SHOT, scale3(aimF, 2.25)), scale3(aimL, 1.8)), [0, 0, 1.22]), tgt: fanFaceMid(0.5), lens: 24 }),
    },
    // 镜 5 风矢擦身：监守者西南侧低中景（原「听箭甩头」的机位）：风矢带着风痕从画右呼啸横穿、贴着它身侧 2.2m 过去，触须炸亮、正在往西转的头一甩
    {
      name: '风矢擦身',
      t0: LOOSE_CUT,
      t1: PARRY_IN,
      cam: dollyShot(LOOSE_CUT, PARRY_IN, { pos: G4(-865.4, -49.5, 222.2), tgt: G4(-864.3, -48.8, 217.6), lens: 20 }, { pos: G4(-865.7, -49.45, 222.1), tgt: G4(-864.4, -48.75, 217.6), lens: 20.5 }),
    },
    // 镜 6 刀尖弹箭：李樱东南侧近景带势稳推，箭到前 4.5 帧切进来，拔刀横挑将箭原路弹回（停 6 帧），刀上炸开一圈风压
    {
      name: '刀尖弹箭',
      t0: PARRY_IN,
      t1: PARRY_CUT,
      cam: glideShot(PARRY_IN, PARRY_CUT, { pos: G4(-879.2, -48.8, 220.4), tgt: G4(-881.2, -48.7, 217.5), lens: 22 }, { pos: G4(-879.4, -48.8, 220.2), tgt: G4(-881.0, -48.7, 217.5), lens: 23 }, 0.2),
    },
    // 镜 7 追箭：紧贴弹回箭尾高速平移追拍 16.6m，机位保在箭的南侧（side = +0.45 不越轴）；风痕、尾迹贴着镜头，光片 0.8 格内不画
    {
      name: '追箭',
      t0: PARRY_CUT,
      t1: IMPACT_CUT,
      cam: (a) => chaseShot(lerpV(contact, wardenHitP, (a - hitA) / (impactA - hitA)) as V3, outDir, 1.0, 0.32, 0.45, 8, 26),
    },
    // 镜 8 箭钉胸口：监守者西南偏西中景微拉（机位微抬 0.35m 保持地面清透），钉胸停 10 帧变红飘 1527（总血量框已隐藏），一顿就甩头转向东南锁死黄叛
    {
      name: '箭钉胸口',
      t0: IMPACT_CUT,
      t1: ROAR_CUT,
      cam: dollyShot(IMPACT_CUT, ROAR_CUT, { pos: G4(-869.0, -49.25, 220.5), tgt: G4(-864.3, -49.0, 217.6), lens: 21 }, { pos: G4(-869.2, -49.25, 220.55), tgt: G4(-864.3, -48.95, 217.6), lens: 21 }),
    },
    // 镜 9 锁仇暴吼：它正前偏右、东南边 9 格外微仰（看片丙表 B：原来机位在它背后，吼得再凶也看不见脸），举手后仰 3 倍速，冲镜头张肋暴吼、8m 冲击环扑面；
    //   视线从 (-861, 221..222) 断墙北边擦过（12-05 静帧：贴近了断墙占画左三成）
    {
      name: '锁仇暴吼',
      t0: ROAR_CUT,
      t1: GUST_CUT,
      cam: dollyShot(ROAR_CUT, GUST_CUT, { pos: G4(-855.8, -48.9, 220.4), tgt: G4(-864.3, -48.7, 217.7), lens: 28 }, { pos: G4(-856.2, -48.95, 220.25), tgt: G4(-864.3, -48.6, 217.7), lens: 29 }),
    },
    // 镜 10 追兵骇退：东侧东南退位双人同框中景平滑后拉，气浪尘雾拍面、黄叛连退两步、刘心忠横杖蓄势准备逃窜
    {
      name: '追兵骇退',
      t0: GUST_CUT,
      t1: 99,
      cam: dollyShot(GUST_CUT, endA, { pos: G4(-845.4, -49.2, 227.8), tgt: G4(-849.8, -49.5, 223.8), lens: 20 }, { pos: G4(-844.6, -49.1, 228.6), tgt: G4(-849.2, -49.5, 224.2), lens: 21 }),
    },
  ],
};
