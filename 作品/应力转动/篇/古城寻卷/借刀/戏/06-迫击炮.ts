// 6-迫击炮（承 2）：炮坑里的振动叫出第三声（6-拆恼鬼 记的）。黄叛等不及，从墙头跳进场子；刘心忠拿迫击炮炸自己脚下，借爆炸把自己崩进场子
//   （铁魔法迫击炮炸到施法者自己也推人：用户 12-01 要的「用迫击炮炸自己推动自己」）。他落在第四声那对感测体、尖啸体旁边，感测体触角一抖，
//   尖啸体不叫（第三声的 10 秒警告冷却还没过）。落地就连抛两发炮追着他炸，他一块羊毛一块羊毛地跳开（羊毛不出振动），反倒往他们那边逼过去；
//   炸出来的坑、碎石照样有振动，冷却里一声都没叫。刘心忠竖起护盾，黄叛拉满弓对着他，他手按刀柄（接 6-第四声）。
//   场子地面 y −52 一层，脚底 −51；北墙顶脚底 −45（墙顶铺羊毛）。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { add3, arcMoveTimed, dist3, lerpV, mixJoints, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { blade, full, lobCast, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { dollyShot, trackShot } from '../动作/镜头.ts';
import { cellMid } from '../地点.ts';
import * as b5 from './05-拆恼鬼.ts';
import { hpStopAt, liuChase } from './追逐.ts';
import type { Beat, BlockPos, HitStop, HuangPanState, LiuState, LiYingState, MortarState, ShieldState } from './类型.ts';

const key = '6-迫击炮';
const SEC = 8;
const cell = (b: BlockPos) => feetOnWool(b);

// ---------- 站位 ----------
const liuTop = liuChase.at(liuChase.stop);
/** 刘心忠落点：第四声那只感测体 (−868, −51, 218) 东边 2 格 */
export const liuLand = G4(-865.6, -51, 219.3);
/** 黄叛落点 */
export const hpLand = G4(-862.6, -51, 216.4);
const W2 = b5.dodgeWool; // 他开场站的那块（6-拆恼鬼 跳过去的）
export const wool3: BlockPos = [-878, -51, 216];
const P2 = cell(W2);
const P3 = cell(wool3);
// 最后站的那块紧挨着感测体 (−875, −51, 214) 东边
export const wool4: BlockPos = [-874, -51, 214];
const P4 = cell(wool4);

// ---------- 时刻 ----------
const hpJumpT = 1.38;
const hpJump = arcMoveTimed(hpStopAt, hpLand, hpJumpT, hpJumpT + 0.72, 0.9);
const rocketT = 1.62; // 脚下那发炮炸开
const liuFly = arcMoveTimed(liuTop, liuLand, rocketT + 0.02, rocketT + 0.98, 3.8);
const liuLandT = rocketT + 0.98;
const lob2 = lobCast(liuLandT + 0.18);
const m2Launch = liuLandT + 0.42;
const m2Hit = m2Launch + 0.72;
const dodge2 = arcMoveTimed(P2, P3, m2Hit - 0.5, m2Hit - 0.08, 1.2);
const lob3 = lobCast(m2Hit + 0.05);
const m3Launch = m2Hit + 0.3;
const m3Hit = m3Launch + 0.66;
const dodge3 = arcMoveTimed(P3, P4, m3Hit - 0.48, m3Hit - 0.06, 1.0);
const shieldT = m3Hit + 0.35;
const drawT = shieldT + 0.2;

// ---------- 李樱 ----------
const faceThem = (p: V3) => yawFromTo(p, lerpV(liuLand, hpLand, 0.5) as V3);
const liPos = (a: number): V3 => {
  if (a < dodge2.t0) return P2;
  if (a < dodge2.t1) return dodge2.at(a);
  if (a < dodge3.t0) return P3;
  if (a < dodge3.t1) return dodge3.at(a);
  return P4;
};
const liTrack = poseTrack([
  { t: 0, pose: { ...poses.guard, pitch: -12, armL: 60, armLRoll: 30, elbowL: 80 } },
  { t: 0.6, pose: { ...poses.guard, headPitch: 8 }, ease: 'inOut' },
  { t: dodge2.t0 - 0.12, pose: { ...poses.guard, headPitch: -6 }, ease: 'inOut' },
  { t: dodge2.t0, pose: { ...poses.iaiReady, pitch: -24, kneeR: 90, kneeL: 84 }, ease: 'in' },
  { t: dodge2.t0 + 0.16, pose: { ...poses.airSpread, pitch: -8 }, ease: 'out' },
  { t: dodge2.t1, pose: { ...poses.heroLand, pitch: -26 }, ease: 'in' },
  { t: dodge3.t0 - 0.06, pose: { ...poses.guard, pitch: -20, kneeR: 60, kneeL: 50 }, ease: 'out' },
  { t: dodge3.t0 + 0.14, pose: { ...poses.airSpread, pitch: -6 }, ease: 'out' },
  { t: dodge3.t1, pose: { ...poses.heroLand, pitch: -20 }, ease: 'in' },
  { t: dodge3.t1 + 0.4, pose: { ...poses.guard }, ease: 'out' },
  // 收刀、手按刀柄：等那一箭
  { t: drawT + 0.2, pose: { ...poses.iaiReady, pitch: -14, kneeR: 50, kneeL: 34, legR: 30, legL: -20 }, ease: 'inOut' },
]);
const sheatheT = drawT + 0.1;
export const liYingAt = (a: number): LiYingState => {
  const p = liPos(a);
  const air = (a > dodge2.t0 && a < dodge2.t1) || (a > dodge3.t0 && a < dodge3.t1);
  return {
    pose: { ...placePose(liTrack(a), p, faceThem(p)), ...(air ? { ground: 0 } : {}) },
    blade: a < sheatheT ? blade.low : sheathed,
    afterimage: air,
  };
};

// ---------- 黄叛：跳下来、拉弓 ----------
const hpFace = (a: number) => yawFromTo(hpLand, liPos(a));
const hpPitchAt = (a: number) => {
  const q = liPos(a);
  return (Math.atan2(q[2] + 1.2 - (hpLand[2] + 1.6), Math.hypot(q[0] - hpLand[0], q[1] - hpLand[1])) * 180) / Math.PI;
};
export const huangPanAt = (a: number): HuangPanState => {
  if (a < hpJumpT) {
    const yaw = yawFromTo(hpStopAt, liPos(a));
    return { pose: { ...drawBowPose(hpStopAt, yaw, 0, -12, 1), legR: 16, kneeR: 18, legL: -12, kneeL: 12 }, bowPull: 1 };
  }
  if (a < hpJump.t1) {
    const u = win(a, hpJump.t0, hpJump.t1);
    const j = mixJoints(full(poses.airSpread), full(poses.tuck), Math.sin(Math.PI * u) * 0.6);
    return { pose: { ...placePose(j, hpJump.at(a), yawFromTo(hpStopAt, hpLand)), ground: 0 }, bowPull: 0 };
  }
  const land = smoothstep01(win(a, hpJump.t1, hpJump.t1 + 0.3));
  const draw = smoothstep01(win(a, hpJump.t1 + 0.25, drawT + 0.6));
  const pose = drawBowPose(hpLand, hpFace(a), 0, hpPitchAt(a) * draw, draw);
  return { pose: { ...pose, pitch: lerp(-30, 0, land), kneeR: lerp(110, 18, land), kneeL: lerp(100, 12, land), legR: lerp(70, 16, land), legL: lerp(50, -12, land) }, bowPull: draw };
};

// ---------- 刘心忠：炸自己飞下来、连抛两发、竖盾 ----------
const liuYawTop = yawFromTo(liuTop, liuLand);
const liuTrack = poseTrack([
  { t: 0, pose: { ...poses.lobRelease, pitch: -8 } },
  { t: 0.9, pose: { ...poses.tense, headPitch: -20 }, ease: 'inOut' },
  // 杖往脚下一指
  { t: rocketT - 0.3, pose: { ...poses.castDown }, ease: 'out' },
  { t: rocketT, pose: { ...poses.castDown, pitch: -40 }, ease: 'in' },
  // 炸飞：先仰后缩
  { t: rocketT + 0.12, pose: { ...poses.flail }, ease: 'snap' },
  { t: rocketT + 0.6, pose: { ...poses.tuck }, ease: 'inOut' },
  { t: liuLandT, pose: { ...poses.heroLand, armR: 60 }, ease: 'in' },
  ...lob2.keys,
  ...lob3.keys,
  { t: shieldT, pose: { ...poses.shieldPush }, ease: 'snap' },
  { t: shieldT + 0.6, pose: { ...poses.shieldPush, pitch: -4 }, ease: 'out' },
]);
export const liuAt = (a: number): LiuState => {
  const p = a < rocketT ? liuTop : a < liuFly.t1 ? liuFly.at(a) : liuLand;
  const yaw = a < liuLandT ? liuYawTop : yawFromTo(liuLand, liPos(a));
  return { pose: { ...placePose(liuTrack(a), p, yaw), ...(a > rocketT && a < liuLandT ? { ground: 0 } : {}) }, hurt: a > rocketT && a < rocketT + 0.25 };
};
const shieldAt = (a: number): ShieldState | undefined => {
  if (a < shieldT) return undefined;
  const dir = norm3(sub3(add3(liPos(a), [0, 0, 1]), add3(liuLand, [0, 0, 1.6])));
  return { at: add3(add3(liuLand, scale3([dir[0], dir[1], 0], 2.2)), [0, 0, 1.4]), dir, sec: a - shieldT, fade: smoothstep01(win(a, shieldT, shieldT + 0.2)) };
};

// ---------- 迫击炮 ----------
const lobFrom = (a: number) => add3(liuLand, add3(scale3(norm3([liPos(a)[0] - liuLand[0], liPos(a)[1] - liuLand[1], 0]), 0.6), [0, 0, 2.0]));
const m2From = lobFrom(m2Launch);
const m2To = add3(P2, [0, 0, -0.5]);
const m2Arc = arcMoveTimed(m2From, m2To, m2Launch, m2Hit, 3.0);
const m3From = lobFrom(m3Launch);
const m3To = add3(P3, [0, 0, -0.5]);
const m3Arc = arcMoveTimed(m3From, m3To, m3Launch, m3Hit, 2.6);
const rocketAt = add3(liuTop, [0, 0, -0.4]);
const mortarsAt = (a: number): MortarState[] => {
  const out: MortarState[] = [];
  const push = (arc: typeof m2Arc, t0: number, t1: number) => {
    if (a < t0 || a >= t1) return;
    const p = arc.at(a);
    const q = arc.at(a + 0.02);
    out.push({ at: p, vel: scale3(sub3(q, p), 50) });
  };
  push(m2Arc, m2Launch, m2Hit);
  push(m3Arc, m3Launch, m3Hit);
  // 脚下那发：杖头冒出来往下一砸
  if (a >= rocketT - 0.18 && a < rocketT) out.push({ at: lerpV(add3(liuTop, [0.4, 0, 1.2]), rocketAt, win(a, rocketT - 0.18, rocketT)) as V3, vel: [0, 0, -8] });
  return out;
};

// ---------- 振动（冷却里：感测体抖、尖啸体不叫） ----------
const sensor4: BlockPos = [-868, -51, 218];
const pulseAt = (t: number, from: V3, sensor: BlockPos) => ({ t: t + Math.floor(dist3(from, cellMid(sensor))) / 20, sensor, source: from });

const stops: HitStop[] = [
  { t: rocketT, hold: 0.06 },
  { t: m2Hit, hold: 0.05 },
  { t: m3Hit, hold: 0.05 },
];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);
export const times = { hpJumpT, rocketT, liuLandT, m2Launch, m2Hit, m3Launch, m3Hit, shieldT, drawT, endA };
/** 6-第四声 接着用：三人站位、黄叛拉满弓的朝向 */
export const standoff = { li: P4, liu: liuLand, hp: hpLand, shield: shieldAt(endA)! };

const liChest = (a: number) => add3(liPos(a), [0, 0, 1.2]);
export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  mortars: mortarsAt,
  shield: shieldAt,
  shots: [
    // 第三声：尖啸体边上贴地，往炮坑、他那边看，尖啸体喷出声波环
    { name: '第三声', t0: 0, t1: 1.0, cam: dollyShot(0, 1.0, { pos: G4(-864.6, -49.3, 215.2), tgt: G4(-870.4, -50.0, 219.4), lens: 22 }, { pos: G4(-864.9, -49.2, 215.4), tgt: G4(-871.0, -49.6, 219.4), lens: 24 }) },
    // 墙顶：走道西头侧面，黄叛一咬牙跳下去，刘心忠杖头朝下对着自己脚下
    { name: '墙顶', t0: 1.0, t1: rocketT - 0.05, cam: dollyShot(1.0, rocketT, { pos: G4(-862.6, -43.2, 211.2), tgt: add3(lerpV(liuTop, hpStopAt, 0.5) as V3, [0, 0, 1.2]), lens: 26 }, { pos: G4(-862.3, -43.3, 211.4), tgt: add3(liuTop, [0, 0, 0.9]), lens: 30 }) },
    // 炸自己：场子里往墙头看，他脚下炸开、整个人被崩出来（停 4 帧）
    { name: '炸自己', t0: rocketT - 0.05, t1: rocketT + 0.45, cam: dollyShot(rocketT - 0.05, rocketT + 0.45, { pos: G4(-856.4, -49.4, 223.2), tgt: G4(-856.6, -43.6, 213.4), lens: 20 }, { pos: G4(-856.8, -49.5, 223.4), tgt: G4(-858.8, -44.6, 215.0), lens: 20 }) },
    // 飞：侧面跟着他飞进场子，落在感测体旁边，感测体一抖
    { name: '飞', t0: rocketT + 0.45, t1: liuLandT + 0.3, cam: trackShot((a) => (a < liuFly.t1 ? liuFly.at(a) : liuLand), [-2.0, -4.6, 0.6], [0, 0, 0.6], 22, 0.08) },
    // 炮二：他身后，看他一落地就抛炮，李樱跳开
    { name: '炮二', t0: liuLandT + 0.3, t1: m2Hit + 0.12, cam: (a) => {
      const back = norm3([liuLand[0] - P2[0], liuLand[1] - P2[1], 0]);
      return { pos: add3(add3(liuLand, scale3(back, 2.4)), add3(scale3([back[1], -back[0], 0], 0.9), [0, 0, 1.9])), tgt: lerpV(add3(liuLand, [0, 0, 1.4]), liChest(a), 0.75) as V3, lens: 26 };
    } },
    // 炮三：高台上侧面看全场，两发炮追着他炸、坑一个接一个
    { name: '炮三', t0: m2Hit + 0.12, t1: m3Hit + 0.3, cam: dollyShot(m2Hit, m3Hit + 0.3, { pos: G4(-880.6, -42.4, 222.6), tgt: G4(-873.0, -49.0, 216.8), lens: 24 }, { pos: G4(-880.2, -42.6, 222.2), tgt: G4(-872.0, -49.2, 215.6), lens: 24 }) },
    // 盾：他竖起护盾，黄叛在盾边拉满弓
    { name: '盾', t0: m3Hit + 0.3, t1: drawT + 1.0, cam: dollyShot(m3Hit + 0.3, drawT + 1.0, { pos: G4(-866.2, -49.4, 214.0), tgt: lerpV(add3(hpLand, [0, 0, 1.4]), shieldAt(m3Hit + 1)!.at, 0.45) as V3, lens: 24 }, { pos: G4(-866.0, -49.35, 214.2), tgt: lerpV(add3(hpLand, [0, 0, 1.5]), shieldAt(m3Hit + 1)!.at, 0.35) as V3, lens: 26 }) },
    // 他：正面近景，收刀、手按刀柄，眼睛盯着箭尖
    { name: '李樱', t0: drawT + 1.0, t1: 99, cam: dollyShot(drawT + 1.0, endA, { pos: add3(add3(P4, scale3(norm3([hpLand[0] - P4[0], hpLand[1] - P4[1], 0]), 2.3)), [0, 0, 1.3]), tgt: add3(P4, [0, 0, 1.5]), lens: 38 }, { pos: add3(add3(P4, scale3(norm3([hpLand[0] - P4[0], hpLand[1] - P4[1], 0]), 2.0)), [0, 0, 1.35]), tgt: add3(P4, [0, 0, 1.55]), lens: 44 }) },
  ],
  stops,
  hits: [
    { t: hpJump.t1, at: hpLand, kind: 'land', strength: 1.0, dir: [0, 0, -1] },
    { t: rocketT, at: rocketAt, kind: 'explosion', strength: 1.8 },
    { t: liuLandT, at: liuLand, kind: 'land', strength: 1.2, dir: [0, 0, -1] },
    { t: m2Hit, at: m2To, kind: 'explosion', strength: 2.0 },
    { t: m3Hit, at: m3To, kind: 'explosion', strength: 2.0 },
  ],
  breaks: [
    { t: rocketT, kind: 'sphere', center: rocketAt, radius: 1.5, seed: 61, smoke: 0.7 },
    { t: m2Hit, kind: 'sphere', center: m2To, radius: 2.1, seed: 62, smoke: 0.7 },
    { t: m3Hit, kind: 'sphere', center: m3To, radius: 2.1, seed: 63, smoke: 0.7 },
  ],
  wool: [
    { t: dodge2.t1 - 0.12, cell: wool3 },
    { t: dodge3.t1 - 0.12, cell: wool4 },
  ],
  woolGone: [
    { t: m2Hit, cell: W2 },
    { t: m3Hit, cell: wool3 },
  ],
  // 一只感测体收到一下就要亮 1.5 秒：第四声那只先收到黄叛落地，刘心忠落地、第二发炮都赶上它亮着；第三发炮旁边那只（他脚边）抖一下
  pulses: [
    pulseAt(hpJump.t1, hpLand, sensor4),
    pulseAt(m3Hit, m3To, [-875, -51, 214]),
  ],
};

