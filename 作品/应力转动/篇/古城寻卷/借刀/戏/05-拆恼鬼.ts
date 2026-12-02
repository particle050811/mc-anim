// 6-拆恼鬼（承 1）：她在半空迎上五只恼鬼：拔刀一斩劈开正中那只，拧身一圈带走左右两只，踩着第四只的背再蹿一次、上撩劈开最后一只；
//   落下前往脚下甩一块羊毛，落在羊毛上（不出振动）。恼鬼都死在离地 11 米以上，死的振动够不着地上的感测体（8 格）。
//   墙头上刘心忠一秒里没了五只恼鬼，咬牙换迫击炮，一发苦力怕头抛过来砸她脚下那块羊毛；她先一步跳开，落到另一块羊毛上。
//   砸中那一下（段尾）炸出坑，振动传到 4 格外的感测体 (−868, −51, 218)，旁边的尖啸体叫第三声（在 6-迫击炮 开头，警告算在刘心忠头上）。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { add3, arcMoveTimed, dist3, lerpV, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { blade, lobCast, placePose, poses, slashHorizontal, slashRising, type BladeAim } from '../动作/姿势库.ts';
import { dollyShot, orbitShot, trackShot } from '../动作/镜头.ts';
import { cellMid } from '../地点.ts';
import * as b4 from './04-破墙追击.ts';
import { hpStopAt, liuChase } from './追逐.ts';
import type { ArrowState, Beat, BlockPos, HitStop, HuangPanState, LiuState, LiYingState, MortarState, VexState } from './类型.ts';

const key = '6-拆恼鬼';
// 接 6-破墙追击 的动作秒：那一段的 a4 = b4.endA + 本段 a（本段停顿只冻本段的动作秒）
const a4 = (a: number) => b4.endA + a;
const liFeet0 = b4.leap.at(b4.leap.t1);
const pursuers = lerpV(hpStopAt, liuChase.at(liuChase.stop), 0.5) as V3;
const dT = norm3([pursuers[0] - liFeet0[0], pursuers[1] - liFeet0[1], 0]);
const rT: V3 = [dT[1], -dT[0], 0];
const toThemYaw = yawFromTo(liFeet0, pursuers);

// ---------- 她在半空的路线 ----------
const meet = b4.meetPoint;
const t0 = b4.meetA - b4.endA; // 碰头（本段动作秒）
// 第一刀（拔刀横斩）碰上正中那只
const cut1 = slashHorizontal(0);
const cut1T0 = t0 + 0.05 - cut1.contact;
const cut1Move = slashHorizontal(cut1T0, { holdFrames: 4 });
// 拧身一圈带左右两只（两下碰）
const spinT0 = cut1Move.end;
const spinT1 = spinT0 + 0.26;
// 踩第四只的背再蹿
const P2 = add3(add3(meet, scale3(rT, 0.9)), add3(scale3(dT, 0.5), [0, 0, -0.3]));
const kickT = spinT1 + 0.1;
const P3 = add3(add3(P2, scale3(dT, 1.8)), [0, 0, 2.5]);
// 上撩劈开最后一只
const cut5 = slashRising(0);
const cut5Hit = kickT + 0.42;
const cut5T0 = cut5Hit - cut5.contact;
const cut5Move = slashRising(cut5T0, { holdFrames: 10 });
// 落：甩一块羊毛到脚下，落在上面
// 场子地面是 y −52 一层，脚底 −51（感测体、尖啸体就搁在地面上）
export const landWool: BlockPos = [-869, -51, 221];
const L = feetOnWool(landWool);
const fallT0 = kickT + 0.5;
const landT = fallT0 + 0.82;
const woolT = landT - 0.2;
const seg1 = arcMoveTimed(meet, P2, t0, kickT, 0.45);
const seg2 = arcMoveTimed(P2, P3, kickT, fallT0, 0.25);
const seg3 = arcMoveTimed(P3, L, fallT0, landT, 0.15);
// 落地以后：刀一甩，站起来看着墙头；炮来了先跳开到另一块羊毛
export const dodgeWool: BlockPos = [-874, -51, 219]; // 离炮坑 5 格多；x −872 以西 z 222 起是中央高台
const L2 = feetOnWool(dodgeWool);
const mortarLaunch = landT + 3.0;
const mortarHitT = mortarLaunch + 1.55;
const dodgeT0 = mortarHitT - 0.55;
const dodgeT1 = mortarHitT - 0.08;
const dodge = arcMoveTimed(L, L2, dodgeT0, dodgeT1, 1.1);
const dodgeWoolT = dodgeT1 - 0.12;
const SEC = 7;

const posAt = (a: number): V3 => {
  if (a < t0) return b4.leap.at(a4(a));
  if (a < kickT) return seg1.at(a);
  if (a < fallT0) return seg2.at(a);
  if (a < landT) return seg3.at(a);
  if (a < dodgeT0) return L;
  if (a < dodgeT1) return dodge.at(a);
  return L2;
};
const liTrack = poseTrack([
  ...cut1Move.keys,
  // 拧身一圈：身子横过来、刀平着扫
  { t: spinT0 + 0.06, pose: { pitch: -10, twist: 40, armR: 92, armRRoll: -70, elbowR: 4, legR: 60, kneeR: 90, legL: 30, kneeL: 70 }, ease: 'out' },
  { t: spinT1, pose: { pitch: -6, twist: -50, armR: 90, armRRoll: 60, elbowR: 4, legR: 40, kneeR: 70, legL: 50, kneeL: 90 }, ease: 'inOut' },
  // 踩：右腿蹬下去
  { t: kickT - 0.06, pose: { pitch: 10, legR: 80, kneeR: 110, legL: -10, kneeL: 40, armR: 70, armRRoll: -20, elbowR: 20, armL: 50, armLRoll: 40 }, ease: 'in' },
  { t: kickT + 0.06, pose: { pitch: -20, legR: -20, kneeR: 10, legL: 70, kneeL: 100, armR: 40, armL: 60 }, ease: 'snap' },
  ...cut5Move.keys,
  // 往下落：收腿、左手甩羊毛到脚下
  { t: woolT - 0.1, pose: { ...poses.tuck, armL: -30, armLRoll: -10, elbowL: 10, armR: 40 }, ease: 'inOut' },
  { t: woolT, pose: { ...poses.placeDown, legR: 60, kneeR: 90, legL: 50, kneeL: 80 }, ease: 'snap' },
  { t: landT, pose: { ...poses.heroLand }, ease: 'in' },
  { t: landT + 0.35, pose: { ...poses.heroLand, pitch: -30 }, ease: 'out' },
  // 甩刀、起身
  { t: landT + 0.55, pose: { twist: -20, armR: 120, armRRoll: -20, elbowR: 10, pitch: -4, legR: 20, kneeR: 30, legL: -10, kneeL: 20 }, ease: 'inOut' },
  { t: landT + 0.7, pose: { ...poses.guard }, ease: 'snap' },
  { t: dodgeT0 - 0.15, pose: { ...poses.guard, headPitch: -20 }, ease: 'inOut' },
  { t: dodgeT0, pose: { ...poses.iaiReady, pitch: -26, kneeR: 96, kneeL: 90 }, ease: 'in' },
  { t: dodgeT0 + 0.2, pose: { ...poses.airSpread, pitch: -10 }, ease: 'out' },
  { t: dodgeT1, pose: { ...poses.heroLand, pitch: -24 }, ease: 'in' },
  { t: dodgeT1 + 0.4, pose: { ...poses.guard, pitch: -12, armL: 60, armLRoll: 30, elbowL: 80 }, ease: 'out' },
]);
const bladeAt = (a: number): BladeAim => {
  if (a < cut1T0) return { drawn: false, angle: 0, side: 0 };
  if (a < cut1Move.end) return cut1Move.blade!(a);
  if (a < spinT1) return { drawn: true, angle: lerp(200, 560, smoothstep01(win(a, spinT0, spinT1))) % 360, side: 70 };
  if (a < cut5T0) return blade.low;
  if (a < cut5Move.end) return cut5Move.blade!(a);
  return blade.low;
};
// 转向：碰头时朝着扑来的那一只，拧身转一圈，踩完朝着上面那只，落地朝墙头
const yawAt = (a: number) => {
  if (a < spinT0) return toThemYaw;
  if (a < spinT1) return toThemYaw + 360 * smoothstep01(win(a, spinT0, spinT1));
  return toThemYaw + 360;
};
export const liYingAt = (a: number): LiYingState => {
  const p = posAt(a);
  const airborne = a < landT || (a > dodgeT0 && a < dodgeT1);
  const j = liTrack(a);
  const pose = { ...placePose(j, p, yawAt(a)), ...(airborne ? { ground: 0 } : {}) };
  return {
    pose,
    blade: bladeAt(a),
    handL: a > woolT - 0.3 && a < woolT + 0.05 ? 'wool' : undefined,
    afterimage: a < landT || (a > dodgeT0 && a < dodgeT1),
    trail: [
      { start: cut1T0 + cut1.contact - 0.06, end: cut1Move.end },
      { start: spinT0, end: spinT1 },
      { start: cut5Hit - 0.06, end: cut5Move.end },
    ],
  };
};

// ---------- 恼鬼：接 6-破墙追击 的扑，碰上就死 ----------
type VexPlan = { killT: number; via?: { t: number; p: V3 }; knock: V3 };
const vexPlans: VexPlan[] = [
  // 0：扑空冲过头，兜一圈从上面再扑，被上撩劈开
  { killT: cut5Hit, via: { t: cut5Hit, p: add3(posAt(cut5Hit), add3(scale3(dT, 0.75), [0, 0, 0.9])) }, knock: add3(scale3(dT, 3), [0, 0, 5]) },
  // 1、3：拧身那一圈的两下
  { killT: spinT0 + 0.07, knock: add3(scale3(rT, -5), [0, 0, 1]) },
  // 2：拔刀第一斩
  { killT: cut1T0 + cut1.contact, knock: add3(scale3(dT, 6), [0, 0, 0.5]) },
  { killT: spinT0 + 0.19, knock: add3(scale3(rT, 5), [0, 0, 1]) },
  // 4：被她踩着背蹬下去（往墙那边斜下飞，死在半空）
  { killT: kickT, via: { t: kickT, p: add3(P2, [0, 0, -0.95]) }, knock: add3(scale3(dT, 7), [0, 0, -4]) },
];
const vexAlive = (i: number, a: number): V3 => {
  const plan = vexPlans[i];
  const base = b4.vexPathAt(i, a4(a));
  if (!plan.via) return base;
  // 从扑过来的路上拐到要碰的那一点（最后 0.35 秒拐过去）
  const k = smoothstep01(win(a, plan.via.t - 0.35, plan.via.t));
  return lerpV(base, plan.via.p, k) as V3;
};
const vexAt = (i: number, a: number): { p: V3; dead: number | null } => {
  const plan = vexPlans[i];
  if (a < plan.killT) return { p: vexAlive(i, a), dead: null };
  // 死了：被打飞的方向滑出去、越来越慢（0.6 秒停住）
  const s = a - plan.killT;
  const slide = (1 - Math.exp(-s / 0.18)) * 0.18;
  return { p: add3(vexAlive(i, plan.killT), scale3(plan.knock, slide)), dead: s };
};
const vexesAt = (a: number): VexState[] =>
  vexPlans.flatMap((plan, i) => {
    const { p, dead } = vexAt(i, a);
    if (dead !== null && dead >= 1) return [];
    const q = vexAt(i, a + 0.03).p;
    const moving = dist3(p, q) > 0.005;
    const face = dead === null && moving ? yawFromTo(p, q) : yawFromTo(p, posAt(a));
    return [{ p, yaw: face + 180, charging: dead === null, ...(dead !== null ? { secSinceDeath: dead } : { hurt: 0 }) }];
  });

// ---------- 墙头上：刘心忠换迫击炮，黄叛举着弓找不到空当 ----------
const liuFeet = liuChase.at(liuChase.stop);
const liuYaw = yawFromTo(liuFeet, L);
/** 墙头往她那边的水平方向 */
const toHer = norm3([L[0] - liuFeet[0], L[1] - liuFeet[1], 0]);
const lob = lobCast(mortarLaunch - 0.32);
const liuTrack = poseTrack([
  { t: 0, pose: { ...poses.castForward, pitch: -8, armR: 70 } },
  { t: landT + 0.3, pose: { ...poses.castForward, pitch: -8, armR: 70 } },
  // 一秒没了五只：手一僵、往后缩
  { t: landT + 0.6, pose: { ...poses.recoil, pitch: 6, headPitch: -8 }, ease: 'out' },
  { t: landT + 1.6, pose: { ...poses.tense, headPitch: -16 }, ease: 'inOut' },
  ...lob.keys,
  { t: mortarLaunch + 0.6, pose: { ...poses.lobRelease, pitch: -8 }, ease: 'out' },
]);
export const liuAt = (a: number): LiuState => ({ pose: placePose(liuTrack(a), liuFeet, liuYaw) });
const hpAimYaw = yawFromTo(hpStopAt, posAt(0));
export const huangPanAt = (a: number): HuangPanState => {
  // 拉满了一直跟着她转，她在恼鬼堆里，不敢放
  const p = posAt(a);
  const yaw = yawFromTo(hpStopAt, p);
  const pitch = (Math.atan2(p[2] + 1.2 - (hpStopAt[2] + 1.6), Math.hypot(p[0] - hpStopAt[0], p[1] - hpStopAt[1])) * 180) / Math.PI;
  return { pose: { ...drawBowPose(hpStopAt, nearAngle(hpAimYaw, yaw), 0, pitch, 1), legR: 16, kneeR: 18, legL: -12, kneeL: 12 }, bowPull: 1 };
};

// ---------- 迫击炮：苦力怕头抛过去 ----------
const mortarFrom = add3(liuFeet, add3(scale3(toHer, 0.6), [0, 0, 2.1]));
const mortarTo = add3(L, [0, 0, -0.5]);
const mortarArc = arcMoveTimed(mortarFrom, mortarTo, mortarLaunch, mortarHitT, 4.5);
const mortarsAt = (a: number): MortarState[] => {
  if (a < mortarLaunch || a >= mortarHitT) return [];
  const p = mortarArc.at(a);
  const q = mortarArc.at(a + 0.02);
  return [{ at: p, vel: scale3(sub3(q, p), 50) }];
};

// ---------- 时刻、振动 ----------
const kills = vexPlans.map((p) => p.killT).sort((x, y) => x - y);
const holdFor = (t: number) => (t === cut1T0 + cut1.contact ? 0.07 : t === cut5Hit ? 0.08 : t === kickT ? 0.05 : 0.04);
const stops: HitStop[] = kills.map((t) => ({ t, hold: holdFor(t) }));
/** 本段动作秒的尾 */
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);
if (mortarHitT > endA - 0.03) throw new Error(`6-拆恼鬼：炮 ${mortarHitT.toFixed(2)} 秒砸中，段尾动作秒 ${endA.toFixed(2)}：要在段尾前一点`);
// 第三声：坑里的振动 → 感测体 (−868, −51, 218) → 尖啸体 (−869, −51, 218)。叫在下一段开头
export const shriek3 = (() => {
  const sensor: BlockPos = [-868, -51, 218];
  const shrieker: BlockPos = [-869, -51, 218];
  const on = mortarHitT + Math.floor(dist3(mortarTo, cellMid(sensor))) / 20;
  return { source: mortarTo, sensor, shrieker, sensorOn: on, shriekT: on + Math.floor(dist3(cellMid(sensor), cellMid(shrieker))) / 20 };
})();
export const times = { t0, cut1: cut1T0 + cut1.contact, spin: spinT0, kickT, cut5Hit, landT, mortarLaunch, mortarHitT, dodgeT0, dodgeT1, endA, shriek3: shriek3.shriekT };
export const mortarImpact = { at: mortarTo, t: mortarHitT };

const meAt = (a: number) => add3(posAt(a), [0, 0, 1.1]);
export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  vexes: vexesAt,
  mortars: mortarsAt,
  arrows: (): ArrowState[] => [],
  shots: [
    // 一刀：她侧面半空、略低往上看，拔刀横斩劈开正中那只（停 4 帧）
    { name: '一刀', t0: 0, t1: spinT0, cam: dollyShot(0, spinT0, { pos: add3(add3(meet, scale3(rT, -3.4)), add3(scale3(dT, 0.4), [0, 0, -0.7])), tgt: add3(meet, [0, 0, 1.0]), lens: 22 }, { pos: add3(add3(meet, scale3(rT, -3.3)), add3(scale3(dT, 0.6), [0, 0, -0.6])), tgt: add3(meet, [0, 0, 1.1]), lens: 22 }) },
    // 回旋：绕着她转 70 度，她拧身一圈带走左右两只
    { name: '回旋', t0: spinT0, t1: kickT - 0.04, cam: orbitShot(spinT0, kickT, (a) => meAt(a), [3.6, 3.4], [0.4, 0.2], [200, 270], 20, 0) },
    // 踩：她脚边下方往上看，一脚蹬在恼鬼背上、恼鬼往下飞、她往上蹿（机位跟着往上抬一截）
    { name: '踩', t0: kickT - 0.04, t1: cut5Hit - 0.12, cam: (a) => {
      const me = meAt(a);
      const base = add3(add3(P2, scale3(rT, 1.9)), [0, 0, -1.5 + 0.55 * Math.max(0, me[2] - P2[2] - 1.1)]);
      return { pos: base, tgt: lerpV(add3(P2, [0, 0, 0.6]), me, 0.7) as V3, lens: 22 };
    } },
    // 上撩：最后那只恼鬼身后，看她从下面蹿上来一刀上撩（停 5 帧）
    { name: '上撩', t0: cut5Hit - 0.12, t1: cut5Hit + 0.2, cam: (a) => {
      const vex = vexPlans[0].via!.p;
      return { pos: add3(add3(vex, scale3(dT, 1.6)), add3(scale3(rT, 0.7), [0, 0, 0.9])), tgt: lerpV(meAt(a), vex, 0.25) as V3, lens: 24 };
    } },
    // 落：场子地上远一点，她从半空落下（看点跟着她往下走），甩一块羊毛、落在上面；头顶上恼鬼的白烟
    { name: '落', t0: cut5Hit + 0.2, t1: landT + 0.85, cam: (a) => {
      const pos = add3(add3(L, scale3(rT, -5.8)), add3(scale3(dT, -2.2), [0, 0, 0.7]));
      const k = smoothstep01(win(a, landT, landT + 0.6));
      return { pos, tgt: lerpV(lerpV(add3(L, [0, 0, 1]), meAt(a), 0.85) as V3, add3(L, [0, 0, 1.0]), k) as V3, lens: lerp(20, 24, k) };
    } },
    // 墙上：墙顶走道西头、比人高一点，侧面看两人：刘心忠一僵，咬牙换迫击炮；黄叛拉满弓跟着她转（从场子里看会被垛口挡掉半个画面）
    { name: '墙上', t0: landT + 0.85, t1: mortarLaunch + 0.45, cam: dollyShot(landT + 0.85, mortarLaunch + 0.45, { pos: G4(-862.6, -43.2, 211.2), tgt: add3(lerpV(liuFeet, hpStopAt, 0.5) as V3, [0, 0, 1.4]), lens: 28 }, { pos: G4(-862.2, -43.3, 211.4), tgt: add3(liuFeet, [0, 0, 1.55]), lens: 32 }) },
    // 炮：跟着苦力怕头飞过去，前面是她
    { name: '炮', t0: mortarLaunch + 0.45, t1: dodgeT0 - 0.05, cam: (a) => {
      const c = trackShot((x) => mortarArc.at(x), add3(scale3(rT, -2.4), [0, 0, 0.8]), [0, 0, -0.3], 24, 0.08)(a);
      return { ...c, tgt: lerpV(c.tgt, add3(L, [0, 0, 1]), 0.45) as V3 };
    } },
    // 跳开：她身后低处，她一蹬跳开，苦力怕头砸在她刚站的那块羊毛上（段尾那一下炸开）
    { name: '跳开', t0: dodgeT0 - 0.05, t1: 99, cam: dollyShot(dodgeT0, endA, { pos: add3(add3(L2, scale3(rT, -3.2)), add3(scale3(dT, -2.6), [0, 0, 0.6])), tgt: add3(L, [0, 0, 0.8]), lens: 22 }, { pos: add3(add3(L2, scale3(rT, -3.4)), add3(scale3(dT, -2.8), [0, 0, 0.5])), tgt: add3(lerpV(L, L2, 0.4) as V3, [0, 0, 0.8]), lens: 21 }) },
  ],
  stops,
  hits: [
    { t: cut1T0 + cut1.contact, at: vexAt(2, cut1T0 + cut1.contact).p, kind: 'slash', strength: 1.6, dir: dT },
    { t: spinT0 + 0.07, at: vexAt(1, spinT0 + 0.07).p, kind: 'slash', strength: 1.0, dir: scale3(rT, -1) },
    { t: spinT0 + 0.19, at: vexAt(3, spinT0 + 0.19).p, kind: 'slash', strength: 1.0, dir: rT },
    { t: kickT, at: add3(P2, [0, 0, -0.6]), kind: 'kick', strength: 1.4, dir: [0, 0, -1] },
    { t: cut5Hit, at: vexAt(0, cut5Hit).p, kind: 'slash', strength: 2.0, dir: [0, 0, 1] },
    { t: landT, at: L, kind: 'land', strength: 0.5, dir: [0, 0, -1] },
    { t: mortarHitT, at: mortarTo, kind: 'explosion', strength: 2.2 },
  ],
  breaks: [{ t: mortarHitT, kind: 'sphere', center: mortarTo, radius: 2.3, seed: 51, smoke: 0.8 }],
  wool: [
    { t: woolT, cell: landWool },
    { t: dodgeWoolT, cell: dodgeWool },
  ],
  woolGone: [{ t: mortarHitT, cell: landWool }],
  // 第三声（动作秒在段尾之后，叫在下一段开头）
  pulses: [{ t: shriek3.sensorOn, sensor: shriek3.sensor, source: shriek3.source }],
  shrieks: [{ t: shriek3.shriekT, shrieker: shriek3.shrieker, warning: 3 }],
  deaths: vexPlans.map((p, i) => ({ t: p.killT, at: vexAt(i, p.killT + 1).p, width: 0.4, height: 0.8 })),
};
