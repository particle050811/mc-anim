// 6-第四声（承 3）：黄叛隔着刘心忠的护盾拉满风矢（弓前鼓风机转起来），她手按刀柄等。放箭——她出刀往下一压，把箭斜着磕进他们脚边：
//   箭扎在第四声那只感测体 (−868, −51, 218) 旁边的地上，振动当刻就到，旁边的尖啸体叫第四声（第三声的 10 秒冷却刚过）。
//   箭是黄叛的，警告记在他头上（原版 SculkShriekerBlockEntity.tryGetPlayer：投射物的主人）。满四声：尖啸体叫完 90 刻（4.5 秒）后叫出监守者（接 7-监守者钻出）。
//   刘心忠看着她：「……她是故意的。」她往后退一步、退到另一块羊毛上，收刀。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { add3, arcMoveTimed, dist3, lerpV, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { blade, parryDown, placePose, poses, sheathed, type BladeAim } from '../动作/姿势库.ts';
import { dollyShot } from '../动作/镜头.ts';
import { cellMid } from '../地点.ts';
import { storyAt } from '../时钟.ts';
import * as b6 from './06-迫击炮.ts';
import { bowTip } from './风矢.ts';
import type { ArrowState, Beat, BlockPos, HitStop, HuangPanState, LiuState, LiYingState, ShieldState } from './类型.ts';

const key = '6-第四声';
const SEC = 7;
const { li: P4, liu: liuFeet, hp: hpFeet } = b6.standoff;
const liChest = add3(P4, [0, 0, 1.25]);
const sensor4: BlockPos = [-868, -51, 218];
const shrieker4: BlockPos = [-869, -51, 218];

// ---------- 箭 ----------
const relA = 2.1;
const aimYaw = yawFromTo(hpFeet, P4);
const aimPitch = (Math.atan2(liChest[2] - (hpFeet[2] + 1.55), Math.hypot(liChest[0] - hpFeet[0], liChest[1] - hpFeet[1])) * 180) / Math.PI;
const tip = bowTip(hpFeet, aimYaw, aimPitch);
const toHim = norm3([hpFeet[0] - P4[0], hpFeet[1] - P4[1], 0]);
const contact = add3(liChest, add3(scale3(toHim, 0.6), [0, 0, -0.1]));
const inDir = norm3(sub3(contact, tip));
const hitA = relA + dist3(tip, contact) / 250;
/** 磕下去扎进地里的那一点：感测体西南角外 0.3 格 */
export const stuckP = G4(-868.25, -51.0, 218.75);
const outDir = norm3(sub3(stuckP, contact));
const stuckA = hitA + dist3(contact, stuckP) / 90;
const PARRY_HOLD = 0.1;
const stops: HitStop[] = [{ t: hitA, hold: PARRY_HOLD }];
export const endA = SEC - PARRY_HOLD;
/** 扎在地上的箭（7-监守者钻出 接着画，直到监守者钻出来把地拱碎） */
export const stuckArrow: ArrowState = { p: stuckP, dir: outDir };
const arrowsAt = (a: number): ArrowState[] => {
  if (a < relA) return [];
  if (a < hitA) return [{ p: lerpV(tip, contact, (a - relA) / (hitA - relA)) as V3, dir: inDir }];
  if (a < stuckA) return [{ p: lerpV(contact, stuckP, (a - hitA) / (stuckA - hitA)) as V3, dir: outDir, spin: (a - hitA) * 30 }];
  // 扎进去以后尾巴颤几下
  const wob = Math.exp(-(a - stuckA) * 5) * Math.sin((a - stuckA) * 60) * 0.06;
  return [{ p: stuckP, dir: norm3(add3(outDir, [wob, -wob, 0])) }];
};

// ---------- 振动、第四声 ----------
const sensorOn = stuckA + Math.floor(dist3(stuckP, cellMid(sensor4))) / 20;
const shriekA = sensorOn + Math.floor(dist3(cellMid(sensor4), cellMid(shrieker4))) / 20;
/** 第四声的故事秒（监守者在这之后 4.5 秒钻出来） */
export const shriek4Story = storyAt(key, shriekA + PARRY_HOLD);
const lineA = shriekA + 2.0;

// ---------- 李樱 ----------
const parry = parryDown(0);
const parryT0 = hitA - parry.contact;
const parryMove = parryDown(parryT0, -24);
export const backWool: BlockPos = [-876, -51, 213];
const P5 = feetOnWool(backWool);
const stepT0 = lineA + 0.9;
const step = arcMoveTimed(P4, P5, stepT0, stepT0 + 0.42, 0.5);
const sheatheT = step.t1 + 0.35;
const liTrack = poseTrack([
  { t: 0, pose: { ...poses.iaiReady, pitch: -14, kneeR: 50, kneeL: 34, legR: 30, legL: -20 } },
  { t: parryT0 - 0.1, pose: { ...poses.iaiReady, pitch: -16, kneeR: 54, kneeL: 36, legR: 30, legL: -20 } },
  ...parryMove.keys,
  { t: shriekA + 0.3, pose: { ...poses.guard, pitch: -16, headPitch: -6 }, ease: 'inOut' },
  { t: stepT0, pose: { ...poses.guard, pitch: -10 }, ease: 'inOut' },
  { t: stepT0 + 0.2, pose: { ...poses.airSpread, pitch: 6 }, ease: 'out' },
  { t: step.t1, pose: { ...poses.guard, pitch: -18, kneeR: 50, kneeL: 40 }, ease: 'in' },
  { t: sheatheT, pose: { ...poses.rest, armR: 30, armRRoll: 10, elbowR: 40, headPitch: 4 }, ease: 'inOut' },
]);
const bladeAt = (a: number): BladeAim => {
  if (a < parryT0) return sheathed;
  if (a < parryMove.end) return parryMove.blade!(a);
  if (a < sheatheT) return blade.low;
  return sheathed;
};
export const liYingAt = (a: number): LiYingState => {
  const p = a < step.t0 ? P4 : a < step.t1 ? step.at(a) : P5;
  return {
    pose: { ...placePose(liTrack(a), p, yawFromTo(p, lerpV(hpFeet, liuFeet, 0.5) as V3)), ...(a > step.t0 && a < step.t1 ? { ground: 0 } : {}) },
    blade: bladeAt(a),
    trail: [{ start: hitA - 0.06, end: parryMove.end }],
  };
};

// ---------- 黄叛 ----------
export const huangPanAt = (a: number): HuangPanState => {
  if (a < relA) return { pose: { ...drawBowPose(hpFeet, aimYaw, 0, aimPitch, 1), legR: 16, kneeR: 18, legL: -12, kneeL: 12 }, bowPull: 1 };
  // 撒放；箭磕回来扎在脚边，他一愣，低头看那只感测体、尖啸体叫，弓慢慢放下来
  const recoil = Math.sin(Math.PI * win(a, relA, relA + 0.3));
  const lower = smoothstep01(win(a, shriekA, shriekA + 1.2));
  const look = smoothstep01(win(a, stuckA, stuckA + 0.3));
  const pose = drawBowPose(hpFeet, lerp(aimYaw, yawFromTo(hpFeet, stuckP), look * 0.6), 0, lerp(aimPitch, -38, look), 1 - 0.85 * lower);
  return { pose: { ...pose, armR: pose.armR + 22 * recoil, pitch: 6 * look, legR: 16, kneeR: 18, legL: -12, kneeL: 12 }, bowPull: 0 };
};

// ---------- 刘心忠：盾后面，看懂了 ----------
const liuTrack = poseTrack([
  { t: 0, pose: { ...poses.shieldPush, pitch: -4 } },
  { t: shriekA, pose: { ...poses.shieldPush, pitch: -4 } },
  { t: shriekA + 0.4, pose: { ...poses.tense, headPitch: -30, armL: 50 }, ease: 'out' },
  { t: lineA - 0.2, pose: { ...poses.tense, headPitch: 6 }, ease: 'inOut' },
  { t: lineA + 1.4, pose: { ...poses.tense, headPitch: 2, pitch: 4 }, ease: 'inOut' },
]);
export const liuAt = (a: number): LiuState => {
  const yawLook = a < shriekA ? yawFromTo(liuFeet, P4) : a < lineA - 0.3 ? yawFromTo(liuFeet, cellMid(shrieker4)) : yawFromTo(liuFeet, P4);
  return { pose: placePose(liuTrack(a), liuFeet, yawLook) };
};
/** 护盾：6-迫击炮 竖起来的，一直立着（碎在 7-碎盾） */
export const shieldAt = (a: number): ShieldState => ({ ...b6.standoff.shield, sec: b6.standoff.shield.sec + a });

// ---------- 弓前风扇（风矢） ----------
const fanSpin = storyAt(key, 0.5);
const bowFans = (a: number) => {
  const vis = smoothstep01(win(a, 0.4, 0.8)) * (1 - smoothstep01(win(a, relA, relA + 0.3)));
  return vis > 0 ? [{ tip, dir: inDir, spinStart: fanSpin, windStop: storyAt(key, relA + 0.25), seed: 72, visibility: vis }] : [];
};

export const times = { relA, hitA, stuckA, sensorOn, shriekA, shriek4Story, lineA, stepT0, endA };

const hpHead = add3(hpFeet, [0, 0, 1.62]);
export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  arrows: arrowsAt,
  shield: shieldAt,
  bowFans,
  shots: [
    // 拉：他右肩后，隔着盾的边看她（风扇转起来）
    { name: '拉', t0: 0, t1: 0.75, cam: dollyShot(0, 0.75, { pos: add3(add3(hpFeet, scale3(toHim, 1.3)), add3(scale3([toHim[1], -toHim[0], 0], -0.45), [0, 0, 1.75])), tgt: add3(P4, [0, 0, 1.2]), lens: 40 }, { pos: add3(add3(hpFeet, scale3(toHim, 1.2)), add3(scale3([toHim[1], -toHim[0], 0], -0.42), [0, 0, 1.74])), tgt: add3(P4, [0, 0, 1.25]), lens: 46 }) },
    // 扇：弓前侧面近景，鼓风机虚影越转越快
    { name: '扇', t0: 0.75, t1: 1.3, cam: dollyShot(0.75, 1.3, { pos: add3(add3(tip, scale3(inDir, 0.5)), add3(scale3([inDir[1], -inDir[0], 0], 1.2), [0, 0, 0.15])), tgt: add3(tip, scale3(inDir, 0.25)), lens: 30 }, { pos: add3(add3(tip, scale3(inDir, 0.45)), add3(scale3([inDir[1], -inDir[0], 0], 1.05), [0, 0, 0.12])), tgt: add3(tip, scale3(inDir, 0.25)), lens: 34 }) },
    // 手：她腰间特写，手指扣住刀柄
    { name: '手', t0: 1.3, t1: 1.85, cam: dollyShot(1.3, 1.85, { pos: add3(add3(P4, scale3(toHim, 1.2)), add3(scale3([toHim[1], -toHim[0], 0], 0.6), [0, 0, 0.9])), tgt: add3(P4, [0, 0, 0.95]), lens: 50 }, { pos: add3(add3(P4, scale3(toHim, 1.05)), add3(scale3([toHim[1], -toHim[0], 0], 0.55), [0, 0, 0.92])), tgt: add3(P4, [0, 0, 0.95]), lens: 56 }) },
    // 眼：他眯眼
    { name: '眼', t0: 1.85, t1: relA, cam: dollyShot(1.85, relA, { pos: add3(hpHead, add3(scale3(norm3(sub3(P4, hpFeet)), 1.1), [0, 0, -0.05])), tgt: hpHead, lens: 60 }, { pos: add3(hpHead, add3(scale3(norm3(sub3(P4, hpFeet)), 1.0), [0, 0, -0.05])), tgt: hpHead, lens: 64 }) },
    // 放：两人中间侧面看，箭一出手她就出刀往下一压，磕回去扎在他们脚边（停 6 帧）
    { name: '放', t0: relA, t1: stuckA + 0.08, cam: (a) => {
      const mid = lerpV(P4, hpFeet, 0.45) as V3;
      const side: V3 = [toHim[1], -toHim[0], 0];
      const k = smoothstep01(win(a, hitA, stuckA + 0.08));
      return { pos: add3(add3(mid, scale3(side, 5.2)), [0, 0, 1.6]), tgt: lerpV(add3(contact, [0, 0, -0.2]), stuckP, k * 0.6) as V3, lens: 24 };
    } },
    // 扎：地上近景，箭还在颤，感测体触角一亮、旁边尖啸体张开嘴
    { name: '扎', t0: stuckA + 0.08, t1: shriekA + 0.55, cam: dollyShot(stuckA, shriekA + 0.55, { pos: G4(-866.6, -50.25, 220.0), tgt: G4(-868.6, -50.7, 218.4), lens: 30 }, { pos: G4(-866.8, -50.15, 220.2), tgt: G4(-868.7, -50.4, 218.3), lens: 26 }) },
    // 第四声：高处俯看三个人定住，声波一圈圈往上冒
    { name: '第四声', t0: shriekA + 0.55, t1: lineA - 0.15, cam: dollyShot(shriekA + 0.55, lineA, { pos: G4(-866.0, -43.6, 225.8), tgt: G4(-868.0, -50.0, 217.2), lens: 24 }, { pos: G4(-866.4, -44.0, 225.2), tgt: G4(-868.0, -50.0, 217.4), lens: 26 }) },
    // 故意：刘心忠正面近景
    { name: '故意', t0: lineA - 0.15, t1: stepT0 + 0.1, cam: dollyShot(lineA - 0.15, stepT0, { pos: add3(liuFeet, add3(scale3(norm3(sub3(P4, liuFeet)), 1.6), [0, 0, 1.55])), tgt: add3(liuFeet, [0, 0, 1.6]), lens: 40 }, { pos: add3(liuFeet, add3(scale3(norm3(sub3(P4, liuFeet)), 1.45), [0, 0, 1.56])), tgt: add3(liuFeet, [0, 0, 1.62]), lens: 44 }) },
    // 退：她身后低处，她往后一跳落在另一块羊毛上、收刀；那边两人脚下的地开始震
    { name: '退', t0: stepT0 + 0.1, t1: 99, cam: dollyShot(stepT0, endA, { pos: add3(add3(P5, scale3(toHim, -2.6)), add3(scale3([toHim[1], -toHim[0], 0], -1.0), [0, 0, 0.8])), tgt: add3(lerpV(P4, liuFeet, 0.5) as V3, [0, 0, 0.8]), lens: 22 }, { pos: add3(add3(P5, scale3(toHim, -2.8)), add3(scale3([toHim[1], -toHim[0], 0], -1.1), [0, 0, 0.7])), tgt: add3(lerpV(P4, liuFeet, 0.6) as V3, [0, 0, 0.6]), lens: 22 }) },
  ],
  stops,
  hits: [
    { t: hitA, at: contact, kind: 'parry', strength: 2.0, dir: outDir },
    { t: stuckA, at: stuckP, kind: 'land', strength: 0.35, dir: outDir },
  ],
  pulses: [{ t: sensorOn, sensor: sensor4, source: stuckP }],
  shrieks: [{ t: shriekA, shrieker: shrieker4, warning: 4 }],
  lines: [{ id: '6-刘心忠-故意的', t: lineA, who: '刘心忠' }],
  wool: [{ t: step.t1 - 0.12, cell: backWool }],
};
