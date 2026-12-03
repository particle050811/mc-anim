// 7-借刀（转 2，第三版）：监守者还弯着腰嗅黄叛。黄叛眼珠转向李樱、咬着牙把弓抬起来对准他，一拉弦它的头猛地转向那张弓；他照样射了（快射，没开风扇）。
//   箭飞出去，它跟着声音转过身；李樱刀尖一挑，箭掉头扎进它胸口（1527，Jade 48473 / 50000）。箭是黄叛的，仇记在主人头上（原版 Warden.hurt → increaseAngerAt），
//   它转回去冲黄叛吼：一圈冲击从嘴里推出去，两个追兵被吹得往后仰。没有台词。接 7-碎盾（它跳起来砸黄叛）。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { bladePoints } from '@库/特效/拔刀剑剑技/刀位.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { wardenChain, yawToward } from '@库/生物/监守者动作.ts';
import { wardenChestPoint } from '@库/生物/监守者骨架.ts';
import { wardenListen, wardenRoar, wardenStagger, wardenTurn } from '@库/生物/监守者招式.ts';
import { arcFromPoints } from '@库/特效/拔刀剑剑技/斩击弧状态.ts';
import { impaleArrowDir, planImpale } from '@库/特效/交锋.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { add3, bump, dist3, lerpV, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { chaseShot, dollyShot } from '../动作/镜头.ts';
import { placePose, poses, sheathed, type BladeAim } from '../动作/姿势库.ts';
import { applyMove, type Move } from '../动作/招式.ts';
import { deflectBack, sheathe } from '../动作/招式-李樱.ts';
import * as b8 from './08-监守者钻出.ts';
import { bowTip } from './风矢.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { bodyPinAt, flat, forwardOf, pinToBody, rightOf, tremble, wardenFrameState, type BodyPin } from './转-共用.ts';
import { type ArrowState, type Beat, type HitStop, type HuangPanState, type LiuState, type LiYingState, type WardenState } from './类型.ts';

const key = '7-借刀';
const SEC = 6;
const b8End = b8.times.endA;
const W = b8.wardenSniffAt;
const hp8 = b8.huangPanAt(b8End).pose;
const liu8 = b8.liuAt(b8End).pose;
const li8 = b8.liYingAt(b8End);
const HP = hp8.loc as V3;
const LIU = liu8.loc as V3;
const LI = li8.pose.loc as V3;
const deg = 180 / Math.PI;

// ---------- 时刻（动作秒） ----------
const TURN_EYES = 0.12; // 黄叛眼珠转向李樱
const RAISE0 = 0.42; // 慢慢抬弓
const RAISE1 = 1.0;
const PULL0 = 1.0; // 拉弦：它听见弓弦响
const SNAP = 1.06; // 它的头猛地转向弓
const REL = 1.45; // 撒放
const ARROW_IN = 80; // 快射，米/秒
const ARROW_OUT = 40; // 挑回去那一箭（追拍跟得上；6-第四声 那种 6 帧定格的磕法，这里是刀尖一挑）
// 打击停顿按档（打击.ts）：刀尖挑箭是中档 6 帧，箭扎进胸口（1527）是重档 10 帧
const PARRY_HOLD = 6 / 60;
const IMPACT_HOLD = 10 / 60;

// ---------- 箭：黄叛 → 李樱 → 挑回去扎进它胸口 ----------
const liChest = add3(LI, [0, 0, 1.25]);
const aimYaw = yawFromTo(HP, liChest);
const aimPitch = Math.atan2(liChest[2] - (HP[2] + 1.55), Math.hypot(liChest[0] - HP[0], liChest[1] - HP[1])) * deg;
const tip = bowTip(HP, aimYaw, aimPitch);
const toHp = flat(sub3(HP, LI));
const contact = add3(liChest, add3(scale3(toHp, 0.62), [0, 0, 0.05]));
const inDir = norm3(sub3(contact, tip));
export const hitA = REL + dist3(tip, contact) / ARROW_IN;

// 它：嗅着（接 7-监守者钻出 的凑近嗅）→ 弓弦一响一激灵、头扭向弓（wardenListen）→ 箭一飞，跟着声音小跳着转过身朝李樱那边（wardenTurn，挑回来的箭才扎得进胸口）
//   → 中箭一顿、变红（wardenStagger arrow）→ 转回黄叛（wardenTurn）→ 冲他吼（wardenRoar，原版吼叫 × 1.4）。吼到 7-碎盾 开头接跳扑
const faceHpE = yawToward(W, HP);
const sniff = b8.sniffMove(b8.times.sniff - b8End);
const listen = wardenListen({ from: { p: W, entityYaw: faceHpE }, startSec: SNAP, source: tip, sec: 0.6 });
const turnLi = wardenTurn({ from: { p: W, entityYaw: faceHpE }, startSec: REL + 0.02, lookAt: LI, sec: 0.3 });
const beforeHit = wardenChain([sniff, listen, turnLi], 0.1);
// 扎进去的那一点：胸口方盒正面（随转身走），回程时间按距离定（迭代几次就收敛）
let impactA = hitA + 0.3;
for (let i = 0; i < 4; i++) impactA = hitA + dist3(contact, wardenChestPoint(beforeHit.at(impactA), 0)) / ARROW_OUT;
const wardenHitP = wardenChestPoint(beforeHit.at(impactA), 0);
const outDir = norm3(sub3(wardenHitP, contact));
export { impactA };
const stagger = wardenStagger({ from: turnLi.end, startSec: impactA, kind: 'arrow', source: contact, hitAt: wardenHitP, strength: 1.3 });
const TURN_BACK = impactA + 0.35;
const ROAR0 = TURN_BACK + 0.42;
// 箭扎上以后黄叛贴着北墙往东北一点点挪开（它弯腰吼的时候头往前探 1.2 格，他还站在原地头就撞上了）；它听着他挪，转过去冲他吼。
// 他不是强者，不撞碎方块：正东是 6-拆恼鬼 那块羊毛 (−861, −51, 216)，从它和北墙中间那一格宽的缝里挪（原来左小腿踩进羊毛，看片丙 M2）；
// 吼声推过来再往东退一步（看片丙 M1）
const HP_E = G4(-861.6, -51, 215.6);
const HP_BACK = G4(-861.15, -51, 215.55);
const SHUFFLE0 = impactA + 0.2;
const SHUFFLE1 = ROAR0 + 1.25;
const turnBack = wardenTurn({ from: turnLi.end, startSec: TURN_BACK, lookAt: HP_E, sec: 0.3 });
const roar = wardenRoar({ from: turnBack.end, startSec: ROAR0, lookAt: HP_E });
/** 整段的监守者动作（7-碎盾 接着用：同一个吼叫换到它的钟上接跳扑） */
export const wardenMove = wardenChain([sniff, listen, turnLi, stagger, turnBack, roar], 0.1);
export { roar as roarMove };
const roarEvent = roar.events.find((e) => e.kind === 'roar')!;
/** 吼声推出去的那一刻（往前一顶、张嘴） */
export const roarPushA = roarEvent.sec;
const stops: HitStop[] = [
  { t: hitA, hold: PARRY_HOLD },
  { t: impactA, hold: IMPACT_HOLD },
];
export const endA = SEC - PARRY_HOLD - IMPACT_HOLD;
// 箭扎进去那一刻起变红 0.5 秒（原版 hurtTime 10 刻，同 7-碎盾 挨炮）：原来跟着受击动作走，只红 13 帧（看片丙复看 L-3）
export const wardenAt = (a: number): WardenState => {
  const s = wardenFrameState(wardenMove, a, a < impactA ? 30 : 14);
  return a >= impactA && a < impactA + 0.5 ? { ...s, hurt: 1 } : s;
};

// 扎进胸口以后箭钉在它身上（原版打中生物的箭当刻就没了，这里照剧本「扎进它胸口」留着，7-碎盾 接着画）：
// 钉在身子那一节上（转-共用.ts 的 pinToBody，跟着转身、吼叫折腰走），箭杆抖照 交锋.ts 的 planImpale（方向在身子坐标里抖）
export const chestPin: BodyPin = pinToBody(wardenMove.at(impactA), wardenHitP, outDir);
const chestImpale = planImpale({ sec: impactA, at: wardenHitP, dir: chestPin.dir, strength: 2.0 });
/** 钉着的箭这一帧在哪（箭的位置是箭头：从钉的那一点往里扎 0.15） */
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
export const wardenMaxHp = 50000;
export const wardenHpAfter = wardenMaxHp - damage;

// ---------- 黄叛 ----------
const hpLegs = { legR: 16, kneeR: 22, legL: -12, kneeL: 16 };
const hpYaw0 = hp8.yaw ?? yawFromTo(HP, W);
export const huangPanAt = (a: number): HuangPanState => {
  // 眼珠（头）先转向李樱，再慢慢把弓举起来；身子跟着转过去
  const eyes = smoothstep01(win(a, TURN_EYES, TURN_EYES + 0.35));
  const raise = smoothstep01(win(a, RAISE0, RAISE1));
  const pull = smoothstep01(win(a, PULL0, REL - 0.03));
  if (a < REL) {
    const yaw = lerp(hpYaw0, nearAngle(hpYaw0, aimYaw), raise);
    const headYaw = lerp(lerp(hp8.headYaw ?? 0, Math.max(-70, Math.min(70, nearAngle(0, aimYaw - hpYaw0))), eyes), 0, raise);
    const pose = drawBowPose(HP, yaw, headYaw, lerp(lerp(hp8.headPitch ?? 0, aimPitch, eyes), aimPitch, raise), lerp(0.2, 1, raise));
    return { pose: { ...pose, pitch: lerp(hp8.pitch ?? 0, 2, raise), ...hpLegs, armL: (pose.armL ?? 0) + tremble(a, 1.2 * (1 - pull), 2) }, bowPull: pull };
  }
  // 撒放；箭被挑回去扎在它身上，他一愣，贴着墙往东一点点挪（一步一步：两脚轮流抬）；它转回来冲他吼：往后仰、扭脸、抬弓挡着
  const recoil = bump(a, REL, REL + 0.28);
  const freeze = smoothstep01(win(a, impactA, impactA + 0.2));
  const k = smoothstep01(win(a, SHUFFLE0, SHUFFLE1));
  const back = smoothstep01(win(a, roarPushA + 0.02, roarPushA + 0.3));
  const loc = lerpV(lerpV(HP, HP_E, k) as V3, HP_BACK, back) as V3;
  const stepPhase = win(a, SHUFFLE0, SHUFFLE1) * 3; // 挪三步
  const backStep = bump(a, roarPushA + 0.02, roarPushA + 0.3); // 退那一步：右脚往后抬
  const lift = a > SHUFFLE0 && a < SHUFFLE1 ? Math.abs(Math.sin(Math.PI * stepPhase)) : 0;
  const right = Math.floor(stepPhase) % 2 === 0;
  const blast = smoothstep01(win(a, roarPushA - 0.05, roarPushA + 0.18)) * (1 - 0.35 * smoothstep01(win(a, roarPushA + 1.4, roarPushA + 2.2)));
  // 扭脸往东（背着它、朝「黄叛」那一镜的镜头）：原来往西北扭，镜头里只看得见他后脑勺（看片丙复看 M-4）
  const pose = drawBowPose(loc, lerp(aimYaw, nearAngle(aimYaw, yawFromTo(loc, W)), freeze), lerp(0, -35, blast), lerp(aimPitch, 6, freeze) - 16 * blast, 1 - 0.5 * blast);
  return {
    pose: {
      ...pose,
      ...hpLegs,
      armR: (pose.armR ?? 0) + 24 * recoil + 26 * blast,
      armL: (pose.armL ?? 0) + 14 * blast + tremble(a, 1.5 * freeze, 3),
      // 被吼得往后仰 40°（原来 26° 只仰一点，看片丙 M1）
      pitch: 40 * blast,
      legR: 16 + 10 * blast + (right ? 14 * lift : 0) - 18 * backStep,
      kneeR: 22 + 14 * blast + (right ? 24 * lift : 0) + 22 * backStep,
      legL: -12 + (right ? 0 : 14 * lift),
      kneeL: 16 + (right ? 0 : 24 * lift),
    },
    bowPull: 0,
  };
};

// ---------- 刘心忠：看他举弓，伸手想拦（来不及），箭回来扎上一缩；吼声吹得往后仰、杖横在脸前 ----------
const liuYaw0 = liu8.yaw ?? yawFromTo(LIU, W);
const liuTrack = poseTrack([
  { t: 0, pose: { ...liu8 } },
  { t: RAISE0 + 0.2, pose: { ...liu8 } },
  { t: PULL0 + 0.15, pose: { ...poses.tense, armL: 70, armLRoll: -10, elbowL: 10, headPitch: 6 }, ease: 'out' },
  { t: hitA + 0.1, pose: { ...poses.tense, armL: 60, elbowL: 16, pitch: 4 }, ease: 'inOut' },
  { t: impactA + 0.15, pose: { ...poses.tense, armL: 30, elbowL: 40, pitch: 8, headPitch: 10 }, ease: 'out' },
  { t: roarPushA - 0.05, pose: { ...poses.tense, armL: 30, elbowL: 40, pitch: 4 }, ease: 'inOut' },
  { t: roarPushA + 0.2, pose: { ...poses.recoil, armR: 96, armRRoll: 10, elbowR: 10, ground: 1 }, ease: 'out' },
  { t: roarPushA + 1.6, pose: { ...poses.tense, armR: 70, pitch: 6, headPitch: 4 }, ease: 'inOut' },
]);
export const liuAt = (a: number): LiuState => {
  const lookHp = smoothstep01(win(a, RAISE0, RAISE0 + 0.3)) * (1 - smoothstep01(win(a, impactA - 0.2, impactA)));
  const headYaw = lookHp * Math.max(-70, Math.min(70, nearAngle(0, yawFromTo(LIU, HP) - liuYaw0)));
  return { pose: { ...placePose(liuTrack(a), LIU, liuYaw0), headYaw }, hurt: false };
};

// ---------- 李樱：看他拉弦，身子一沉、手扣刀柄；拔刀横着一弹把箭原路打回去（deflectBack），甩刀收刀（sheathe） ----------
const deflect = deflectBack(hitA);
const SHEATHE = impactA + 0.55;
const sheath = sheathe(SHEATHE);
const liYaw = yawFromTo(LI, HP);
const liTrack = poseTrack([
  { t: 0, pose: { ...li8.pose } },
  { t: PULL0, pose: { ...li8.pose } },
  { t: PULL0 + 0.3, pose: { ...poses.iaiReady, pitch: -12, kneeR: 46, kneeL: 30, legR: 28, legL: -18 }, ease: 'out' },
  { t: sheath.end, pose: { ...poses.rest, armR: 30, armRRoll: 10, elbowR: 40, headPitch: 4, legR: 5, kneeR: 9 }, ease: 'inOut' },
]);
const liBlade = (a: number): BladeAim => (a < deflect.t0 ? sheathed : a < sheath.t0 ? deflect.blade!(a) : sheath.blade!(a));
const liPose = (a: number): FigurePose => {
  let pose: FigurePose = { ...liTrack(a), loc: LI, yaw: lerp(li8.pose.yaw ?? liYaw, liYaw, smoothstep01(win(a, PULL0, PULL0 + 0.25))) };
  for (const m of [deflect, sheath] as Move[]) pose = applyMove(pose, m, a);
  // 吼完往西边瞟一眼（#240 那间屋子，接 7-碎盾 他趁乱走）
  const glance = smoothstep01(win(a, 4.9, 5.3));
  return { ...pose, headYaw: (pose.headYaw ?? 0) + 50 * glance };
};
export const liYingAt = (a: number): LiYingState => ({ pose: liPose(a), blade: liBlade(a), trail: [{ start: hitA - 0.06, end: deflect.cancel }] });
// 弹那一刀的月牙（拔刀剑剑技的斩击弧）：刀尖扫过的三点定一道弧，刀尖照 库/特效/拔刀剑剑技/刀位.ts 的 bladePoints（同画面上那把刀，算了刀身的弯）
const bladeTip = (a: number): V3 => {
  const aim = liBlade(a);
  return bladePoints(liPose(a), { angle: aim.angle ?? 0, side: aim.side ?? 0 }).tip;
};
const SWEEP0 = hitA - 3 / 60;
const SWEEP1 = hitA + 2 / 60;
const deflectArc = arcFromPoints(SWEEP0, bladeTip(SWEEP0), bladeTip(hitA), bladeTip(SWEEP1), { radiusScale: 1.3, minRadius: 1.4, sweepSec: SWEEP1 - SWEEP0, intensity: 1, seed: 91 });

// ---------- 画面上的字 ----------
const JADE_ON = impactA + 0.1;
const JADE_OFF = 4.5;
const hud = (a: number) => {
  const vis = smoothstep01(win(a, JADE_ON, JADE_ON + 0.1)) * (1 - smoothstep01(win(a, JADE_OFF, JADE_OFF + 0.15)));
  return vis > 0 ? { jade: { hp: wardenHpAfter, maxHp: wardenMaxHp, visibility: vis, anchor: add3(W, [0, 0, 1.8]), line: win(a, JADE_ON, JADE_ON + 0.3) } } : {};
};

export const times = { hitA, impactA, roarA: ROAR0, roarPushA, endA };

// ---------- 镜头 ----------
// 轴：两个追兵和它在东边、李樱在西边。机位都在这条线的南侧（北墙当背景），反打李樱也在他南侧
const hpHead = add3(HP, [0, 0, 1.62]);
const hpFwd = forwardOf(hpYaw0), hpRight = rightOf(hpYaw0);
const liHead = add3(LI, [0, 0, 1.55]);
const toLi = flat(sub3(LI, W));
const southOf = (d: V3): V3 => {
  const s: V3 = [d[1], -d[0], 0];
  return s[1] < 0 ? s : scale3(s, -1);
};
const sideLi = southOf(toHp);
const sideW = southOf(toLi);
const toHpFromW = flat(sub3(HP, W));
const roarSide = southOf(toHpFromW);


export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  arrows: arrowsAt,
  swordArts: [{ kind: 'arc', arc: deflectArc }],
  stops,
  // 吼声推出去，冲击环扫到他身边那块羊毛（6-拆恼鬼 铺的 (−861, −51, 216)），整块从它嘴那边往外掀飞（强者不绕方块，用户 12-01）
  woolGone: [{ t: roarPushA + 0.08, cell: [-861, -51, 216], look: { from: roarEvent.origin, push: 9, spread: 2, lift: 4, dust: 0.1 } }],
  hud,
  hits: [
    { t: hitA, at: contact, kind: 'parry', strength: 1.4, dir: outDir },
    // 箭扎进它胸口：重档（一圈幽匿青火星，打击.ts 走 交锋.ts 的 planImpale）
    { t: impactA, at: wardenHitP, kind: 'impale', strength: 2.0, dir: outDir },
    // 吼：一圈冲击从嘴里推出去，亮边看得见、跑到 4.5 格（扫过黄叛）；地上的尘和碎渣往外推在 env 的 gust（原来只有半径 2.9 的扭曲，读不出冲击，看片丙 M1）
    { t: roarPushA, at: roarEvent.origin, kind: 'boom', strength: 1.8, dir: roarEvent.dir, look: { ring: { radius: 4.5, rim: 0.35 } } },
  ],
  // 伤害数字冒在它头顶偏南 0.8 格（中那一镜的画右）：正头顶往上飘就飘进 Jade 框下沿、引线从数字中间穿过（看片丙 L3）
  damage: [{ t: impactA + 0.05, amount: damage, at: add3(W, [0, -0.8, 2.7]) }],
  // 吼声贴地推出去：嘴前 1.2 格的地上扬一圈尘、碎渣朝黄叛那边吹（只扬不碎）
  env: [{ kind: 'gust', t: roarPushA, at: [roarEvent.origin[0] + roarEvent.dir[0] * 1.2, roarEvent.origin[1] + roarEvent.dir[1] * 1.2, W[2]], dir: roarEvent.dir, strength: 1.3, seed: 1901 }],
  shots: [
    // 咬牙：黄叛西北侧（北墙根下）脸部近景，它弯着的头压在画右，他眼珠转向李樱（转向镜头这边），慢慢把弓抬起来。
    // 往后退 0.6 米（再退就进北墙；往西退它的身子就挡在他前面）、焦距 32 → 24：原来它背光的头占画右一半多，他的眼珠读不出（看片丙 M8）。
    // 看点再往画左让 0.3 米：它的身子还占画右四成半（看片丙复看 M-5）；再让多了他就贴到它胳膊上（它弯腰凑在他身边 1.5 米）
    { name: '咬牙', t0: 0, t1: PULL0, cam: dollyShot(0, PULL0, { pos: G4(-864.6, -49.21, 215.13), tgt: G4(-862.44, -49.38, 216.15), lens: 24 }, { pos: G4(-864.5, -49.22, 215.18), tgt: G4(-862.44, -49.38, 216.15), lens: 26 }) },
    // 转头：黄叛身后东边稍高处，弓弦一响它一激灵、头扭过来对着那张弓（正对镜头）
    { name: '转头', t0: PULL0, t1: REL, cam: dollyShot(PULL0, REL, { pos: G4(-859.5, -48.3, 216.85), tgt: G4(-862.9, -48.75, 217.05), lens: 22 }, { pos: G4(-859.65, -48.3, 216.85), tgt: G4(-863.0, -48.7, 217.05), lens: 23 }) },
    // 弹：李樱南侧近景，箭从画右飞来，他拔刀横着一弹
    { name: '弹', t0: REL, t1: hitA + 0.04, cam: dollyShot(REL, hitA + 0.04, { pos: add3(liHead, add3(scale3(sideLi, 2.4), add3(scale3(toHp, 0.9), [0, 0, -0.25]))), tgt: lerpV(liHead, contact, 0.55) as V3, lens: 22 }, { pos: add3(liHead, add3(scale3(sideLi, 2.3), add3(scale3(toHp, 0.9), [0, 0, -0.25]))), tgt: lerpV(liHead, contact, 0.6) as V3, lens: 22 }) },
    // 追箭：机位贴着弹回去的箭尾飞，它在前面越来越大，扎上前一刻切
    { name: '追箭', t0: hitA + 0.04, t1: impactA - 0.02, cam: (a) => chaseShot(lerpV(contact, wardenHitP, (a - hitA) / (impactA - hitA)) as V3, outDir, 1.0, 0.32, -0.45, 8, 26) },
    // 中：它正面（李樱那一侧）中景，箭扎进胸口：火花、一顿、变红，冒出 1527，Jade 框滑出来
    { name: '中', t0: impactA - 0.02, t1: ROAR0 + 0.25, cam: dollyShot(impactA - 0.02, ROAR0 + 0.25, { pos: add3(W, add3(scale3(toLi, 4.4), add3(scale3(sideW, 1.4), [0, 0, 1.25]))), tgt: add3(W, [0, 0, 1.9]), lens: 21 }, { pos: add3(W, add3(scale3(toLi, 4.6), add3(scale3(sideW, 1.5), [0, 0, 1.2]))), tgt: add3(W, [0, 0, 2.05]), lens: 21 }) },
    // 吼：两人南边侧面（北墙当背景），它在画左冲画右的黄叛吼，冲击从嘴里推出来，他被吹得往后仰（他已经贴着墙往东挪开了一点）
    { name: '吼', t0: ROAR0 + 0.25, t1: roarPushA + 0.9, cam: dollyShot(ROAR0 + 0.25, roarPushA + 0.9, { pos: G4(-861.6, -49.4, 222.2), tgt: G4(-862.5, -48.9, 216.9), lens: 18 }, { pos: G4(-861.65, -49.45, 222), tgt: G4(-862.4, -49.0, 216.9), lens: 19 }) },
    // 黄叛：他南边 2.3 米、齐胸高平着看、焦距 24，被吼得往后仰、扭脸、抬弓挡着，脸都白了（原来 1.5 米、焦距 28，只拍到兜帽和弓，看片丙 M8）。
    // 原来机位在他西南、贴着它（离它 1.8 米），它的胳膊、头、触须占画左一半，他只露背侧：往东挪 0.65 米、压低 0.45 米，它只剩画左边上一条（看片丙复看 M-4）
    { name: '黄叛', t0: roarPushA + 0.9, t1: 99, cam: dollyShot(roarPushA + 0.9, endA, { pos: G4(-861.25, -49.75, 217.85), tgt: G4(-861.1, -49.75, 215.6), lens: 24 }, { pos: G4(-861.25, -49.77, 217.75), tgt: G4(-861.1, -49.77, 215.6), lens: 25 }) },
  ],
};
