// 7-借刀（转 2，第三版）：监守者还弯着腰嗅黄叛。黄叛眼珠转向李樱、咬着牙把弓抬起来对准他，一拉弦它的头猛地转向那张弓；他照样射了（快射，没开风扇）。
//   箭飞出去，它跟着声音转过身；李樱刀尖一挑，箭掉头扎进它胸口（1527，Jade 48473 / 50000）。箭是黄叛的，仇记在主人头上（原版 Warden.hurt → increaseAngerAt），
//   它转回去冲黄叛吼：一圈冲击从嘴里推出去，两个追兵被吹得往后仰。没有台词。接 7-碎盾（它跳起来砸黄叛）。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { impaleArrowDir, planImpale } from '@库/特效/交锋.ts';
import { vDot } from '@库/特效/向量.ts';
import { add3, bump, dist3, lerpV, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { chaseShot, dollyShot } from '../动作/镜头.ts';
import { blade, parryFlick, placePose, poses, sheathed, type BladeAim } from '../动作/姿势库.ts';
import { storyAt } from '../时钟.ts';
import * as b8 from './08-监守者钻出.ts';
import { bowTip } from './风矢.ts';
import { flat, forwardOf, rightOf, tremble, WARDEN_BODY, wardenBodyPitch, wardenDir, wardenFace, wardenPoint } from './转-共用.ts';
import type { ArrowState, Beat, HitStop, HuangPanState, LiuState, LiYingState, WardenState } from './类型.ts';

const key = '7-借刀';
const SEC = 6;
const b8End = b8.times.endA;
const W = b8.wardenSniffAt;
const w8 = b8.wardenAt(b8End);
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

// 它：放箭时头已经转向弓，箭一飞它跟着声音转身朝李樱那边（挑回来的箭才扎得进胸口）
const faceHp = yawFromTo(W, HP);
const faceLi = nearAngle(faceHp, yawFromTo(W, LI));
const TURN0 = REL + 0.04;
const TURN1 = REL + 0.3;
// 扎进去的那一点：它这时正面朝李樱、身子直起来（前栽 6°），胸口 1.55 格高、前 0.25
const IMPACT_LEAN = 6;
const chestAt = (yaw: number, lean: number) => wardenPoint(W, yaw, lean, [0, WARDEN_BODY.chestFwd, 1.55]);
// 回程时间按距离定，距离按扎进去那一刻的胸口算（迭代两次就收敛）
let impactA = hitA + 0.28;
for (let i = 0; i < 3; i++) impactA = hitA + dist3(contact, chestAt(faceLi, IMPACT_LEAN)) / ARROW_OUT;
const wardenHitP = chestAt(faceLi, IMPACT_LEAN);
const outDir = norm3(sub3(wardenHitP, contact));
export { impactA };
const stops: HitStop[] = [
  { t: hitA, hold: PARRY_HOLD },
  { t: impactA, hold: IMPACT_HOLD },
];
export const endA = SEC - PARRY_HOLD - IMPACT_HOLD;
// 扎进胸口以后箭钉在它身上（原版打中生物的箭当刻就没了，这里照剧本「扎进它胸口」留着，7-碎盾 接着画）：
// 钉的那一点、箭飞进去的方向都换到它身上（side 往它右手、fwd 往它面前、up 往上），跟着它转身、前栽、吼叫折腰走；箭杆抖照 交锋.ts 的 planImpale
export const chestPin: V3 = [0.08, WARDEN_BODY.chestFwd, 1.55];
export const chestPinDir: V3 = norm3([vDot(outDir, rightOf(faceLi)), vDot(outDir, forwardOf(faceLi)), outDir[2]]);
const chestImpale = planImpale({ sec: impactA, at: wardenHitP, dir: chestPinDir, strength: 2.0 });
const arrowsAt = (a: number): ArrowState[] => {
  if (a >= REL && a < hitA) return [{ p: lerpV(tip, contact, (a - REL) / (hitA - REL)) as V3, dir: inDir }];
  if (a >= hitA && a < impactA) return [{ p: lerpV(contact, wardenHitP, (a - hitA) / (impactA - hitA)) as V3, dir: outDir, spin: (a - hitA) * 24 }];
  if (a < impactA) return [];
  const w = wardenAt(a);
  const faceYaw = w.yaw - 180;
  const bp = wardenBodyPitch(w.anims);
  const dir = wardenDir(faceYaw, w.lean ?? 0, impaleArrowDir(chestImpale, a), bp);
  // 箭的位置是箭头：从钉的那一点往里扎 0.15
  return [{ p: add3(wardenPoint(w.p, faceYaw, w.lean ?? 0, chestPin, bp), scale3(dir, 0.15)), dir }];
};
export const damage = 1527;
export const wardenMaxHp = 50000;
export const wardenHpAfter = wardenMaxHp - damage;

// ---------- 监守者 ----------
const ROAR0 = impactA + 0.42; // 转回黄叛、吼
const ROAR_BACK = impactA + 0.12;
/** 吼叫动画播到第几秒：前半段（仰身蓄气到往前一送，原版 1.48 秒）快 1.3 倍，之后原速 */
const roarAnim = (a: number) => (a < ROAR0 ? -1 : a < ROAR0 + 1.48 / 1.3 ? (a - ROAR0) * 1.3 : 1.48 + (a - ROAR0 - 1.48 / 1.3));
/** 吼声推出去的那一刻（动画 1.5 秒：身子往前一送、张嘴） */
export const roarPushA = ROAR0 + 1.5 / 1.3;
const wardenYaw = (a: number) => {
  if (a < TURN0) return faceHp;
  if (a < impactA + 0.05) return lerp(faceHp, faceLi, smoothstep01(win(a, TURN0, TURN1)));
  return lerp(faceLi, faceHp, smoothstep01(win(a, ROAR_BACK, ROAR0 + 0.05)));
};
export const wardenAt = (a: number): WardenState => {
  const anims: WardenState['anims'] = {};
  const r = roarAnim(a);
  if (r >= 0 && r < 4.2) anims.吼叫 = r;
  // 嗅着（接 7-监守者钻出 的弯腰）→ 听见弓弦响，头一下抬起来、转向弓 → 跟着箭转身、直起身 → 中箭一挺 → 转回去压低身子吼
  const alarm = smoothstep01(win(a, SNAP, SNAP + 0.12));
  const straight = smoothstep01(win(a, TURN0, TURN1));
  const bent0 = w8.lean ?? 0;
  const lean = lerp(lerp(bent0, 14, alarm), IMPACT_LEAN, straight) - 12 * bump(a, impactA, impactA + 0.35) + 4 * smoothstep01(win(a, ROAR_BACK, ROAR0));
  const sniff = a < SNAP ? Math.sin(a * 2 * Math.PI * 3.2) : 0;
  const headPitch = lerp(lerp((w8.headPitch ?? 0) + 4 * sniff, 12, alarm), 0, straight) + 18 * smoothstep01(win(a, ROAR_BACK, ROAR0)) * (1 - smoothstep01(win(a, ROAR0, ROAR0 + 0.5)));
  // 头猛转：弓在它面前偏左（黄叛左手持弓，往李樱那边举）
  const bowYaw = nearAngle(0, yawFromTo(W, tip) - faceHp);
  const headYaw = (-bowYaw * alarm) * (1 - straight);
  const hurt = a >= impactA ? Math.max(0, 1 - (a - impactA) / 0.5) : 0;
  return {
    p: W,
    yaw: wardenYaw(a) + 180,
    sec: storyAt(key, a),
    anims,
    lean,
    headPitch,
    headYaw,
    tendril: a < SNAP ? 0.5 + 0.5 * Math.max(0, Math.sin(a * 20)) : Math.max(0.3, 1 - (a - SNAP) / 0.5) * (a < impactA ? 1 : 0) + (a >= impactA ? Math.max(0.25, 1 - (a - impactA) / 0.8) : 0),
    hurt,
    heartbeatTicks: a < impactA ? 30 : 14,
  };
};
/** 吼的时候嘴在哪（冲击从这里推出去） */
const mouthAt = (a: number) => {
  const w = wardenAt(a);
  return wardenFace(w.p, faceHp, w.lean ?? 0, w.headPitch ?? 0);
};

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
  // 撒放；箭被挑回去扎在它身上，他一愣；它转回来冲他吼：往后仰、抬弓挡脸
  const recoil = bump(a, REL, REL + 0.28);
  const freeze = smoothstep01(win(a, impactA, impactA + 0.2));
  const blast = smoothstep01(win(a, roarPushA - 0.05, roarPushA + 0.18)) * (1 - 0.35 * smoothstep01(win(a, roarPushA + 1.4, roarPushA + 2.2)));
  const pose = drawBowPose(HP, lerp(aimYaw, nearAngle(aimYaw, yawFromTo(HP, W)), freeze), lerp(0, -30, blast), lerp(aimPitch, 6, freeze) - 16 * blast, 1 - 0.5 * blast);
  return {
    pose: { ...pose, ...hpLegs, armR: (pose.armR ?? 0) + 24 * recoil + 26 * blast, armL: (pose.armL ?? 0) + 14 * blast + tremble(a, 1.5 * freeze, 3), pitch: 18 * blast, kneeR: 22 + 14 * blast, legR: 16 + 10 * blast },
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

// ---------- 李樱：看他拉弦，身子一沉、手扣刀柄；刀尖一挑把箭送回去；甩刀收刀 ----------
const parryProbe = parryFlick(0, 22);
const parryT0 = hitA - parryProbe.contact;
const parryMove = parryFlick(parryT0, 22);
const SHEATHE = impactA + 0.55;
const liYaw = yawFromTo(LI, HP);
const liTrack = poseTrack([
  { t: 0, pose: { ...li8.pose } },
  { t: PULL0, pose: { ...li8.pose } },
  { t: PULL0 + 0.3, pose: { ...poses.iaiReady, pitch: -12, kneeR: 46, kneeL: 30, legR: 28, legL: -18 }, ease: 'out' },
  ...parryMove.keys,
  { t: SHEATHE, pose: { ...poses.guard, pitch: -8 }, ease: 'inOut' },
  { t: SHEATHE + 0.3, pose: { ...poses.rest, armR: 30, armRRoll: 10, elbowR: 40, headPitch: 4, legR: 5, kneeR: 9 }, ease: 'inOut' },
]);
const bladeAt = (a: number): BladeAim => {
  if (a < parryT0) return sheathed;
  if (a < parryMove.end) return parryMove.blade!(a);
  if (a < SHEATHE) return blade.low;
  return sheathed;
};
export const liYingAt = (a: number): LiYingState => {
  const pose = liTrack(a);
  // 吼完往西边瞟一眼（#240 那间屋子，接 7-碎盾 他趁乱走）
  const glance = smoothstep01(win(a, 4.9, 5.3));
  return {
    pose: { ...pose, loc: LI, yaw: lerp(li8.pose.yaw ?? liYaw, liYaw, smoothstep01(win(a, PULL0, PULL0 + 0.25))), headYaw: (pose.headYaw ?? 0) + 50 * glance },
    blade: bladeAt(a),
    trail: [{ start: hitA - 0.06, end: parryMove.end }],
  };
};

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
  stops,
  hud,
  hits: [
    { t: hitA, at: contact, kind: 'parry', strength: 1.4, dir: outDir },
    // 箭扎进它胸口：重档（一圈幽匿青火星，打击.ts 走 交锋.ts 的 planImpale）
    { t: impactA, at: wardenHitP, kind: 'impale', strength: 2.0, dir: outDir },
    // 吼：一圈冲击从嘴里推出去（接：爆炸环境：吼声冲击把地上的尘土、碎渣往外推，不碎方块；人物动作：衣摆往后飘）
    { t: roarPushA, at: mouthAt(roarPushA), kind: 'boom', strength: 1.8, dir: toHpFromW },
  ],
  damage: [{ t: impactA + 0.05, amount: damage, at: add3(W, [0, 0, 2.9]) }],
  shots: [
    // 咬牙：黄叛左前方近景（同 7-监守者钻出「嗅」那一侧），它的脸压在画面一边；他眼珠转向李樱，慢慢把弓抬起来
    { name: '咬牙', t0: 0, t1: PULL0, cam: dollyShot(0, PULL0, { pos: add3(hpHead, add3(scale3(hpFwd, 1.35), add3(scale3(hpRight, -1.0), [0, 0, -0.05]))), tgt: lerpV(hpHead, wardenFace(W, faceHp, w8.lean ?? 0, w8.headPitch ?? 0), 0.25) as V3, lens: 26 }, { pos: add3(hpHead, add3(scale3(hpFwd, 1.25), add3(scale3(hpRight, -0.95), [0, 0, -0.05]))), tgt: lerpV(hpHead, wardenFace(W, faceHp, w8.lean ?? 0, w8.headPitch ?? 0), 0.2) as V3, lens: 28 }) },
    // 转头：它的头侧面，弓弦一响它的头一下抬起来转向那张弓（接：监守者：听见声音猛一转头、触须炸开）
    { name: '转头', t0: PULL0, t1: REL, cam: dollyShot(PULL0, REL, { pos: add3(lerpV(W, HP, 0.5) as V3, add3(scale3(roarSide, 3.1), [0, 0, 2.0])), tgt: add3(lerpV(W, HP, 0.35) as V3, [0, 0, 2.0]), lens: 24 }, { pos: add3(lerpV(W, HP, 0.5) as V3, add3(scale3(roarSide, 2.9), [0, 0, 2.05])), tgt: add3(lerpV(W, HP, 0.3) as V3, [0, 0, 2.15]), lens: 25 }) },
    // 弹：李樱南侧近景，箭从画右飞来，他刀尖一挑
    { name: '弹', t0: REL, t1: hitA + 0.04, cam: dollyShot(REL, hitA + 0.04, { pos: add3(liHead, add3(scale3(sideLi, 2.4), add3(scale3(toHp, 0.9), [0, 0, -0.25]))), tgt: lerpV(liHead, contact, 0.55) as V3, lens: 22 }, { pos: add3(liHead, add3(scale3(sideLi, 2.3), add3(scale3(toHp, 0.9), [0, 0, -0.25]))), tgt: lerpV(liHead, contact, 0.6) as V3, lens: 22 }) },
    // 追箭：机位贴着挑回去的箭尾飞，它在前面越来越大，扎上前一刻切
    { name: '追箭', t0: hitA + 0.04, t1: impactA - 0.02, cam: (a) => chaseShot(lerpV(contact, wardenHitP, (a - hitA) / (impactA - hitA)) as V3, outDir, 1.0, 0.32, -0.45, 8, 26) },
    // 中：它正面（李樱那一侧）中景，箭扎进胸口：火花、一挺、变红，冒出 1527，Jade 框滑出来
    { name: '中', t0: impactA - 0.02, t1: ROAR0 + 0.25, cam: dollyShot(impactA - 0.02, ROAR0 + 0.25, { pos: add3(W, add3(scale3(toLi, 4.4), add3(scale3(sideW, 1.4), [0, 0, 1.25]))), tgt: add3(W, [0, 0, 1.9]), lens: 21 }, { pos: add3(W, add3(scale3(toLi, 4.6), add3(scale3(sideW, 1.5), [0, 0, 1.2]))), tgt: add3(W, [0, 0, 2.05]), lens: 21 }) },
    // 吼：黄叛身后偏南贴地仰拍它的正面，它转回来压低身子冲他吼，冲击从嘴里推出来
    { name: '吼', t0: ROAR0 + 0.25, t1: roarPushA + 0.9, cam: dollyShot(ROAR0 + 0.25, roarPushA + 0.9, { pos: add3(HP, add3(scale3(toHpFromW, 1.7), add3(scale3(roarSide, 1.25), [0, 0, 0.55]))), tgt: add3(W, [0, 0, 2.1]), lens: 18 }, { pos: add3(HP, add3(scale3(toHpFromW, 1.9), add3(scale3(roarSide, 1.3), [0, 0, 0.5]))), tgt: add3(W, [0, 0, 2.2]), lens: 18 }) },
    // 黄叛：他脸前近景，被吼得往后仰、抬弓挡着，脸都白了
    //   （他和它只隔 1.6 格，机位放在他南侧偏前，不夹在两人中间）
    { name: '黄叛', t0: roarPushA + 0.9, t1: 99, cam: dollyShot(roarPushA + 0.9, endA, { pos: add3(hpHead, add3(scale3(toHpFromW, -0.4), add3(scale3(roarSide, 1.35), [0, 0, -0.1]))), tgt: add3(hpHead, [0, 0, -0.05]), lens: 28 }, { pos: add3(hpHead, add3(scale3(toHpFromW, -0.35), add3(scale3(roarSide, 1.25), [0, 0, -0.1]))), tgt: add3(hpHead, [0, 0, -0.08]), lens: 30 }) },
  ],
};
