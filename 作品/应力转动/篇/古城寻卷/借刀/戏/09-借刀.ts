// 7-借刀（转 2）：监守者还弯着腰嗅黄叛。黄叛咬着牙「先拿下他……」，举弓拉满风矢射李樱（箭落在李樱那边，振动也在李樱那边——黄叛想把监守者引过去）。
//   他出刀一挑，把箭弹回去扎进监守者身上：1527，五万血掉了一丝（Jade 48473 / 50000）。箭是黄叛的，仇恨记在主人头上（原版 Warden.hurt → increaseAngerAt 攻击者）。
//   监守者直起身，冲着黄叛吼（吼叫 4.2 秒）；刘心忠把盾转过来挡在它面前：「你射它干什么！」「我射的是他！」接 7-碎盾。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { add3, bump, dist3, lerpV, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { blade, parryFlick, poses, sheathed, type BladeAim } from '../动作/姿势库.ts';
import { chaseShot, dollyShot } from '../动作/镜头.ts';
import { storyAt } from '../时钟.ts';
import * as b7 from './07-第四声.ts';
import * as b8 from './08-监守者钻出.ts';
import { bowTip } from './风矢.ts';
import type { ArrowState, Beat, HitStop, HuangPanState, LiuState, LiYingState, ShieldState, WardenState } from './类型.ts';

const key = '7-借刀';
const SEC = 8;
const W = b8.wardenSpawn;
const b8End = b8.times.endA;
const hpEnd = b8.huangPanAt(b8End).pose;
const liuEnd = b8.liuAt(b8End).pose;
const liEnd = b8.liYingAt(b8End);
const hpFeet = hpEnd.loc as V3;
const liuFeet = liuEnd.loc as V3;
const liFeet = liEnd.pose.loc as V3;
const liChest = add3(liFeet, [0, 0, 1.25]);
const flat = (v: V3): V3 => norm3([v[0], v[1], 0]);
const toHp = flat(sub3(hpFeet, W));
const toLi = flat(sub3(liFeet, W));
const toHim = flat(sub3(hpFeet, liFeet));
const deg = 180 / Math.PI;

// ---------- 箭：黄叛 → 他 → 弹回监守者身上 ----------
const relA = 2.35;
const aimYaw = yawFromTo(hpFeet, liChest);
const aimPitch = Math.atan2(liChest[2] - (hpFeet[2] + 1.55), Math.hypot(liChest[0] - hpFeet[0], liChest[1] - hpFeet[1])) * deg;
const tip = bowTip(hpFeet, aimYaw, aimPitch);
const contact = add3(liChest, add3(scale3(toHim, 0.6), [0, 0, -0.05]));
const inDir = norm3(sub3(contact, tip));
const hitA = relA + dist3(tip, contact) / 250;
// 扎进去的那一点：它弯着腰（胸口往黄叛那边探出半格多），身上朝他那一面
const wardenHitP = add3(add3(W, scale3(toHp, 0.55)), add3(scale3(toLi, 0.42), [0, 0, 1.75]));
const outDir = norm3(sub3(wardenHitP, contact));
// 弹回去那一箭放慢到 30 米/秒（约 0.4 秒到）：按 120 米/秒不到 0.1 秒就扎上，镜头里看不出箭是被他弹回去扎进监守者的，「回」一镜要跟得上
const RETURN_SPEED = 30;
const impactA = hitA + dist3(contact, wardenHitP) / RETURN_SPEED;
const PARRY_HOLD = 0.08;
const IMPACT_HOLD = 0.1;
const stops: HitStop[] = [
  { t: hitA, hold: PARRY_HOLD },
  { t: impactA, hold: IMPACT_HOLD },
];
export const endA = SEC - PARRY_HOLD - IMPACT_HOLD;
// 打中生物的箭原版当刻就没了（插在身上的箭只画在玩家身上）
const arrowsAt = (a: number): ArrowState[] => {
  const out: ArrowState[] = [b7.stuckArrow];
  if (a >= relA && a < hitA) out.push({ p: lerpV(tip, contact, (a - relA) / (hitA - relA)) as V3, dir: inDir });
  else if (a >= hitA && a < impactA) out.push({ p: lerpV(contact, wardenHitP, (a - hitA) / (impactA - hitA)) as V3, dir: outDir, spin: (a - hitA) * 20 });
  return out;
};
export const damage = 1527;
export const wardenMaxHp = 50000;
export const wardenHpAfter = wardenMaxHp - damage;

// ---------- 监守者：嗅着 → 挨一箭（变红、往后一挺）→ 冲黄叛吼 ----------
const sniff0 = b8.wardenAt(b8End).anims.嗅 ?? 0;
const roarA = impactA + 0.32;
export const ROAR = 4.2;
const faceHp = b8.wardenYawAt(b8End);
export const wardenAt = (a: number): WardenState => {
  const anims: WardenState['anims'] = {};
  if (a < impactA) anims.嗅 = sniff0 + a;
  else if (a >= roarA) anims.吼叫 = a - roarA;
  // 弯着腰嗅（22°）→ 挨箭那一下往后一挺 → 吼的时候身子往前压
  const bent = 22 * (1 - smoothstep01(win(a, impactA, impactA + 0.18)));
  const recoil = -8 * bump(a, impactA, impactA + 0.4);
  const press = 8 * smoothstep01(win(a, roarA + 0.3, roarA + 0.9)) * (1 - smoothstep01(win(a, roarA + ROAR - 0.6, roarA + ROAR)));
  return {
    p: W,
    yaw: faceHp + 180,
    sec: storyAt(key, a),
    anims,
    lean: bent + recoil + press,
    headPitch: -24 * (1 - smoothstep01(win(a, impactA, impactA + 0.25))),
    hurt: a >= impactA ? Math.max(0, 1 - (a - impactA) / 0.5) : 0,
    heartbeatTicks: a > impactA ? 20 : 40,
  };
};

// ---------- 黄叛 ----------
const raise = (a: number) => smoothstep01(win(a, 0.95, 1.6));
const pull = (a: number) => smoothstep01(win(a, 1.5, 2.2));
const legs = { legR: 16, kneeR: 18, legL: -12, kneeL: 12 };
export const huangPanAt = (a: number): HuangPanState => {
  const yaw0 = hpEnd.yaw ?? 0;
  if (a < relA) {
    const k = raise(a);
    const pose = drawBowPose(hpFeet, lerp(yaw0, nearAngle(yaw0, aimYaw), k), lerp(hpEnd.headYaw ?? 0, 0, k), lerp(hpEnd.headPitch ?? 0, aimPitch, k), lerp(0.15, 1, k));
    return { pose: { ...pose, pitch: lerp(hpEnd.pitch ?? 0, 0, k), ...legs }, bowPull: pull(a) };
  }
  // 撒放；箭弹回去扎在它身上，他一愣；它冲他吼：往后仰、抬弓挡脸、头别开；骂回去时转头冲刘心忠
  const recoil = bump(a, relA, relA + 0.3);
  const flinch = smoothstep01(win(a, roarA, roarA + 0.25)) * (1 - 0.55 * smoothstep01(win(a, 6.3, 6.7)));
  const yell = smoothstep01(win(a, 6.3, 6.6));
  const pose = drawBowPose(hpFeet, aimYaw, lerp(0, -38, flinch) + lerp(0, 40, yell), lerp(aimPitch, 10, smoothstep01(win(a, impactA, impactA + 0.2))) - 18 * flinch, 1 - 0.4 * flinch);
  return { pose: { ...pose, armR: (pose.armR ?? 0) + 22 * recoil + 20 * flinch, pitch: 16 * flinch, ...legs }, bowPull: 0 };
};

// ---------- 刘心忠：看他射、吓一跳；把盾转过来挡在它面前，冲黄叛吼 ----------
const liuLine = 5.35;
const liuTrack = poseTrack([
  { t: 0, pose: { ...liuEnd } },
  { t: relA - 0.05, pose: { ...liuEnd } },
  { t: relA + 0.25, pose: { ...liuEnd, pitch: 6, headPitch: 8 }, ease: 'out' },
  { t: roarA + 0.1, pose: { ...poses.shieldPush, pitch: 10, headPitch: -6 }, ease: 'out' },
  { t: liuLine - 0.15, pose: { ...poses.shieldPush, pitch: 8, headPitch: -2 }, ease: 'inOut' },
  { t: liuLine + 0.15, pose: { ...poses.shieldPush, pitch: -6, headPitch: 6, armR: 70 }, ease: 'out' },
  { t: liuLine + 1.2, pose: { ...poses.shieldPush, pitch: 2, headPitch: 2 }, ease: 'inOut' },
]);
const liuYawTo = yawFromTo(liuFeet, W);
export const liuAt = (a: number): LiuState => {
  const turn = smoothstep01(win(a, roarA - 0.1, roarA + 0.3));
  const yaw = lerp(liuEnd.yaw ?? 0, nearAngle(liuEnd.yaw ?? 0, liuYawTo), turn);
  const lookHp = a < relA ? 0 : smoothstep01(win(a, relA, relA + 0.2)) * (1 - smoothstep01(win(a, roarA - 0.2, roarA + 0.1))) + smoothstep01(win(a, liuLine - 0.2, liuLine + 0.05)) * (1 - smoothstep01(win(a, liuLine + 1.3, liuLine + 1.7)));
  const headYaw = lookHp * Math.max(-70, Math.min(70, nearAngle(0, yawFromTo(liuFeet, hpFeet) - yaw)));
  return { pose: { ...liuTrack(a), loc: liuFeet, yaw, headYaw } };
};
/** 护盾：一直立在刘心忠和李樱之间；它一吼，刘心忠把盾转过来挡在它面前 */
const shield0 = b7.shieldAt(b7.endA + b8End);
export const shieldAt = (a: number): ShieldState => {
  const k = smoothstep01(win(a, roarA - 0.1, roarA + 0.35));
  const dir = norm3(lerpV(shield0.dir, norm3(sub3(add3(W, [0, 0, 1.6]), add3(liuFeet, [0, 0, 1.4]))), k) as V3);
  const flatDir = flat(dir);
  const at = lerpV(shield0.at, add3(add3(liuFeet, scale3(flatDir, 1.05)), [0, 0, 1.4]), k) as V3;
  return { at, dir, sec: shield0.sec + b8End + a, fade: 1 };
};

// ---------- 李樱：等他放箭，一挑弹回去，收刀 ----------
const parryProbe = parryFlick(0, 26);
const parryT0 = hitA - parryProbe.contact;
const parryMove = parryFlick(parryT0, 26);
const sheatheT = impactA + 0.75;
const liTrack = poseTrack([
  { t: 0, pose: { ...liEnd.pose } },
  { t: 1.85, pose: { ...liEnd.pose } },
  { t: 2.15, pose: { ...poses.iaiReady, pitch: -14, kneeR: 50, kneeL: 34, legR: 30, legL: -20 }, ease: 'out' },
  ...parryMove.keys,
  { t: sheatheT, pose: { ...poses.guard, pitch: -10 }, ease: 'inOut' },
  { t: sheatheT + 0.35, pose: { ...poses.rest, armR: 30, armRRoll: 10, elbowR: 40, headPitch: 4 }, ease: 'inOut' },
]);
const bladeAt = (a: number): BladeAim => {
  if (a < parryT0) return sheathed;
  if (a < parryMove.end) return parryMove.blade!(a);
  if (a < sheatheT) return blade.low;
  return sheathed;
};
const liYaw = yawFromTo(liFeet, lerpV(hpFeet, W, 0.5) as V3);
export const liYingAt = (a: number): LiYingState => {
  const pose = liTrack(a);
  // 吼完了往西边瞥一眼（#240 那只箱子的方向，接 7-碎盾 他走）
  const glance = smoothstep01(win(a, 6.6, 7.1));
  return {
    pose: { ...pose, loc: liFeet, yaw: liYaw, headYaw: (pose.headYaw ?? 0) + 55 * glance },
    blade: bladeAt(a),
    trail: [{ start: hitA - 0.05, end: parryMove.end }],
  };
};

// ---------- 画面上的字 ----------
const jadeOn = impactA + 0.1;
const jadeOff = 4.9;
const hud = (a: number) => {
  const vis = smoothstep01(win(a, jadeOn, jadeOn + 0.1)) * (1 - smoothstep01(win(a, jadeOff, jadeOff + 0.12)));
  return vis > 0 ? { jade: { hp: wardenHpAfter, maxHp: wardenMaxHp, visibility: vis, anchor: add3(W, [0, 0, 1.8]), line: win(a, jadeOn, jadeOn + 0.3) } } : {};
};

// ---------- 弓前风扇（风矢） ----------
const fanSpin = storyAt(key, 1.45);
const bowFans = (a: number) => {
  const vis = smoothstep01(win(a, 1.4, 1.8)) * (1 - smoothstep01(win(a, relA, relA + 0.3)));
  return vis > 0 ? [{ tip, dir: inDir, spinStart: fanSpin, windStop: storyAt(key, relA + 0.25), seed: 73, visibility: vis }] : [];
};

export const times = { relA, hitA, impactA, roarA, liuLine, endA };
const hpHead = add3(hpFeet, [0, 0, 1.6]);
const wHeadBent = add3(add3(W, scale3(toHp, 1.05)), [0, 0, 2.6]);
const sideOfHp: V3 = [-toHim[1], toHim[0], 0];
const perpHp: V3 = [-toHp[1], toHp[0], 0];
// 7-监守者钻出 嗅 那一镜的同一侧、同一个两颗头中间
const sniffSide: V3 = [toHp[1], -toHp[0], 0];
const sniffMid = add3(W, scale3(toHp, 1.6));
// 他脸朝它（W 方向），往「嗅」那一侧转 60°
const faceSide = norm3(add3(scale3(scale3(toHp, -1), 0.5), scale3(sniffSide, 0.866)));
const pursuersMid = lerpV(hpFeet, liuFeet, 0.5) as V3;
const acrossPursuers = flat([liuFeet[1] - hpFeet[1], -(liuFeet[0] - hpFeet[0]), 0]);
const liSide: V3 = [toHim[1], -toHim[0], 0];

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  arrows: arrowsAt,
  shield: shieldAt,
  bowFans,
  stops,
  hud,
  hits: [
    { t: hitA, at: contact, kind: 'parry', strength: 1.3, dir: outDir },
    { t: impactA, at: wardenHitP, kind: 'punch', strength: 2.0, dir: outDir },
  ],
  damage: [{ t: impactA + 0.08, amount: damage, at: add3(W, [0, 0, 2.9]) }],
  lines: [
    { id: '7-黄叛-先拿下他', t: 0.3, who: '黄叛' },
    { id: '7-刘心忠-你射它干什么', t: liuLine, who: '刘心忠' },
    { id: '7-黄叛-我射的是他', t: 6.55, who: '黄叛' },
  ],
  shots: [
    // 憋：黄叛四分之三侧脸近景（和上一段「嗅」同一侧，不越轴），它的头压在画面另一边；他咬着牙「先拿下他……」
    { name: '憋', t0: 0, t1: 0.95, cam: dollyShot(0, 0.95, { pos: add3(hpHead, add3(scale3(faceSide, 2.1), [0, 0, 0.05])), tgt: add3(hpHead, [0, 0, 0.2]), lens: 32 }, { pos: add3(hpHead, add3(scale3(faceSide, 1.95), [0, 0, 0.05])), tgt: add3(hpHead, [0, 0, 0.2]), lens: 34 }) },
    // 抬：他右肩后面（离它远的那一边），慢慢举弓对准远处羊毛上的李樱，风扇转起来
    { name: '抬', t0: 0.95, t1: 1.9, cam: dollyShot(0.95, 1.9, { pos: add3(hpFeet, add3(scale3(toHim, 1.5), add3(scale3(sideOfHp, 0.65), [0, 0, 1.75]))), tgt: lerpV(hpHead, liChest, 0.65) as V3, lens: 30 }, { pos: add3(hpFeet, add3(scale3(toHim, 1.3), add3(scale3(sideOfHp, 0.62), [0, 0, 1.72]))), tgt: lerpV(hpHead, liChest, 0.7) as V3, lens: 34 }) },
    // 李樱：李樱脸前近景，看着黄叛拉满，身子往下一沉、手按刀柄
    { name: '李樱', t0: 1.9, t1: 2.3, cam: dollyShot(1.9, 2.3, { pos: add3(liFeet, add3(scale3(toHim, 2.0), add3(scale3(liSide, 0.6), [0, 0, 1.45]))), tgt: add3(liFeet, [0, 0, 1.5]), lens: 38 }, { pos: add3(liFeet, add3(scale3(toHim, 1.85), add3(scale3(liSide, 0.6), [0, 0, 1.35]))), tgt: add3(liFeet, [0, 0, 1.35]), lens: 40 }) },
    // 弹：他侧面中景，一挑，箭掉头
    { name: '弹', t0: 2.3, t1: hitA + 0.06, cam: dollyShot(2.3, hitA + 0.06, { pos: add3(liChest, add3(scale3(liSide, -2.6), add3(scale3(toHim, 0.9), [0, 0, 0.1]))), tgt: lerpV(liChest, contact, 0.6) as V3, lens: 24 }, { pos: add3(liChest, add3(scale3(liSide, -2.5), add3(scale3(toHim, 0.9), [0, 0, 0.1]))), tgt: lerpV(liChest, contact, 0.6) as V3, lens: 24 }) },
    // 回：跟箭（同 6-风矢借道 的「跟箭」）：机位贴着弹回去的箭尾飞，它在前面越来越大，箭扎进去前一刻切（看得出是他弹回去的，不是它自己撞上的）。
    //   不从他肩后拍：他的头正好挡住它，箭背着镜头飞只剩一个点；机位偏左走，离刘心忠的盾远一点
    { name: '回', t0: hitA + 0.06, t1: impactA - 0.03, cam: (a) => chaseShot(lerpV(contact, wardenHitP, (a - hitA) / (impactA - hitA)) as V3, outDir, 0.9, 0.3, -0.4, 8, 28) },
    // 中：它身上，箭扎进去、一圈扭曲，冒出 1527；Jade 框 48473 / 50000
    { name: '中', t0: impactA - 0.03, t1: roarA + 0.35, cam: dollyShot(impactA - 0.04, roarA + 0.35, { pos: add3(W, add3(scale3(toLi, 4.6), add3(scale3(liSide, -1.3), [0, 0, 1.3]))), tgt: add3(W, [0, 0, 2.35]), lens: 22 }, { pos: add3(W, add3(scale3(toLi, 4.9), add3(scale3(liSide, -1.4), [0, 0, 1.25]))), tgt: add3(W, [0, 0, 2.45]), lens: 22 }) },
    // 吼：黄叛身后贴地仰拍，它冲他的脸吼
    { name: '吼', t0: roarA + 0.35, t1: 5.2, cam: dollyShot(roarA + 0.35, 5.2, { pos: add3(hpFeet, add3(scale3(toHp, 1.6), add3(scale3(perpHp, 1.3), [0, 0, 0.9]))), tgt: add3(W, [0, 0, 2.3]), lens: 21 }, { pos: add3(hpFeet, add3(scale3(toHp, 1.8), add3(scale3(perpHp, 1.35), [0, 0, 0.8]))), tgt: add3(W, [0, 0, 2.4]), lens: 21 }) },
    // 骂：两个追兵隔着它对骂，它在中间吼完
    { name: '骂', t0: 5.2, t1: 99, cam: dollyShot(5.2, SEC, { pos: add3(pursuersMid, add3(scale3(acrossPursuers, 4.9), [0, 0, 2.9])), tgt: add3(pursuersMid, [0, 0, 1.75]), lens: 27 }, { pos: add3(pursuersMid, add3(scale3(acrossPursuers, 4.7), [0, 0, 2.85])), tgt: add3(pursuersMid, [0, 0, 1.75]), lens: 28 }) },
  ],
};
