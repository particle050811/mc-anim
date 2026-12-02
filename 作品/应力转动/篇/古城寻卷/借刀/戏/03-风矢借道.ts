// 6-风矢借道（起 3）：黄叛「一起收拾！」放风矢，370 米外的李樱站在羊毛上一刀上撩，把箭磕上 40 米高的洞顶（他脚下是羊毛，出刀不出振动；
//   箭扎进洞顶，离哪只感测体都远）。他甩刀、跃出兵营往东去。黄叛愣了一下，从门框墙顶一跳砸进北边广场，往西追；
//   广场西头那道墙（x −746～−744，4～6 格高）他不绕，一肩撞穿——碎墙的振动 5 刻到墙南 5 格的感测体 (−747, −51, 217)，
//   它再 5 格的尖啸体 (−747, −51, 222) 叫了第二声（离第一声 14 秒，过了 10 秒的警告冷却；警告记在撞墙的黄叛头上）。
// 两人从墙顶跳下以后的路线在 追逐.ts（按故事秒，6-破墙追击 接着用）；这里的动作秒要先换成故事秒再去查（磕箭、撞墙各停了几帧）。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { runPoseAt } from '@库/角色/跑步.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { add3, arcMove, bump, dist3, lerpV, mixJoints, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo, yawToward } from '../动作/关键帧.ts';
import { blade, full, placePose, poses, sheathed, slashRising, type BladeAim } from '../动作/姿势库.ts';
import { chaseShot, dollyShot, overShoulder, trackShot } from '../动作/镜头.ts';
import { cellMid } from '../地点.ts';
import { storyAt } from '../时钟.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { standWool } from './01-古城无声.ts';
import { hpOnBeam, liuEnd, nockedTip } from './02-追兵落城.ts';
import { chasePose, hpChase, hpLeapStart, liuChase, platformLand, plazaLand, WALL_HOLD, wallImpact } from './追逐.ts';
import { firstShot } from './风矢.ts';
import { type ArrowState, type Beat, type HuangPanState, type LiuState, type LiYingState } from './类型.ts';

const key = '6-风矢借道';
const local = (story: number) => story - storyAt(key, 0);
const liFeet = feetOnWool(standWool);
const beamFeet = hpOnBeam.feet;
const toShooterYaw = yawFromTo(liFeet, beamFeet);
const dH = norm3([beamFeet[0] - liFeet[0], beamFeet[1] - liFeet[1], 0]);
const liRight: V3 = [dH[1], -dH[0], 0];
const liLeft: V3 = [-dH[1], dH[0], 0];
/** 刀和箭碰上的那一点：他胸前偏右 */
const contact = add3(add3(liFeet, [0, 0, 1.3]), add3(scale3(dH, 0.62), scale3(liRight, 0.12)));
const arrowDir = norm3(sub3(contact, nockedTip));
const release = local(firstShot.release);
const hitT = release + dist3(nockedTip, contact) / firstShot.speed;
/** 磕飞以后：往他左后上方，120 米/秒，扎进洞顶 */
const deflectDir = norm3(add3(add3(scale3(dH, -0.32), scale3(liLeft, 0.42)), [0, 0, 0.85]));
const ceilingZ = G4(0, -6, 0)[2];
const deflectHitT = hitT + (ceilingZ - contact[2]) / (deflectDir[2] * 120);

// 他的出刀：上撩接在箭到之前，碰上那一刻 = hitT
const cut = slashRising(0);
const cutT0 = hitT - cut.contact;
const cutMove = slashRising(cutT0);
const iai = { t0: release + 0.25, t1: cutT0 }; // 看见弓弦一松就压腰按刀
const flick = { t0: cutMove.end + 0.25, t1: cutMove.end + 0.45 }; // 甩刀
const leap = arcMove(liFeet, G4(-1071.5, -51, 197.5), cutMove.end + 1.05, 3.2);

// 停顿：磕箭停 0.1 秒、撞墙停 WALL_HOLD 秒（画面秒）。撞墙那一刻在 追逐.ts 里按追逐的钟定，换回本段的动作秒要扣掉前面磕箭那一停
const PARRY_HOLD = 0.1;
const impactA = local(wallImpact) - PARRY_HOLD;
const stops = [{ t: hitT, hold: PARRY_HOLD }, { t: impactA, hold: WALL_HOLD }];
/** 本段动作秒 → 追逐的钟：磕箭那一停在追逐开始以前，加回去；撞墙那一停 追逐.ts 本来就不算 */
const sOf = (a: number) => storyAt(key, a < hitT ? a : a + PARRY_HOLD);
const hpStunned = hitT + 0.3;
const hpLeapA = local(hpLeapStart) - PARRY_HOLD;
const hpCrouchT = hpLeapA - 0.25;

// ---------- 李樱 ----------
const liTrack = poseTrack([
  { t: 0, pose: { ...poses.tense, headPitch: 8 } },
  { t: iai.t0, pose: { ...poses.tense, headPitch: 8 } },
  { t: iai.t1, pose: { ...poses.iaiReady }, ease: 'out' },
  ...cutMove.keys,
  { t: flick.t0, pose: { twist: -20, armR: 120, armRRoll: -20, elbowR: 10, pitch: 0 }, ease: 'inOut' },
  { t: flick.t1, pose: { twist: 10, armR: 40, armRRoll: 30, elbowR: 6, pitch: -10, legR: 20, kneeR: 30 }, ease: 'snap' },
  { t: leap.t0 - 0.25, pose: { ...poses.guard, pitch: -14 }, ease: 'inOut' },
  { t: leap.t0, pose: { ...poses.tense, pitch: -30, kneeR: 90, kneeL: 90, legR: 50, legL: 40 }, ease: 'in' },
]);
const bladeAt = (t: number): BladeAim => {
  if (t < cutT0) return sheathed;
  if (t < cutMove.end) return cutMove.blade!(t);
  if (t < flick.t1) return { drawn: true, angle: lerp(20, 150, smoothstep01(win(t, flick.t0, flick.t1))), side: lerp(36, 10, smoothstep01(win(t, flick.t0, flick.t1))) };
  return blade.low;
};
// 转向：出刀时朝着箭来的方向；甩完刀转向东边（他要去的方向，城心那头）
const eastYaw = nearAngle(toShooterYaw, yawToward(1, -0.05));
export const liYingAt = (t: number): LiYingState => {
  if (t < leap.t0) {
    const yaw = lerp(toShooterYaw, eastYaw, smoothstep01(win(t, flick.t1, leap.t0 - 0.1)));
    return { pose: placePose(liTrack(t), liFeet, yaw), blade: bladeAt(t), trail: [{ start: cutT0 + cut.contact - 0.08, end: cutMove.end }] };
  }
  if (t < leap.land) {
    const u = win(t, leap.t0, leap.t1);
    const j = mixJoints(full(poses.tuck), full(poses.airSpread), bump(u, 0.3, 1.1));
    return { pose: { ...placePose(j, leap.at(t), eastYaw), ground: 0 }, blade: blade.low };
  }
  return { pose: placePose(poses.dash, leap.at(leap.land), eastYaw), blade: blade.low, hidden: true };
};

// ---------- 黄叛 ----------
const aimYaw = yawFromTo(beamFeet, liFeet);
const aimPitch = (Math.atan2(contact[2] - (beamFeet[2] + 1.6), Math.hypot(contact[0] - beamFeet[0], contact[1] - beamFeet[1])) * 180) / Math.PI;
export const huangPanAt = (t: number): HuangPanState => {
  if (t < release) {
    return { pose: { ...drawBowPose(beamFeet, aimYaw, 0, aimPitch, 1), legR: 18, kneeR: 16, legL: -14, kneeL: 10 }, bowPull: 1 };
  }
  if (t < hpCrouchT) {
    // 撒放：弓手往前一送、拉弦手甩到耳后；看见那一点火星以后愣住、慢慢放下弓
    const recoil = bump(t, release, release + 0.35);
    const lower = smoothstep01(win(t, hpStunned, hpStunned + 0.6));
    const pose = drawBowPose(beamFeet, aimYaw, 0, aimPitch * (1 - lower), 1 - 0.8 * lower);
    return { pose: { ...pose, armR: pose.armR + 25 * recoil, armRYaw: (pose.armRYaw ?? 0) + 30 * recoil, pitch: 4 * recoil - 3 * lower, legR: 18, kneeR: 16, legL: -14, kneeL: 10 }, bowPull: 0 };
  }
  if (t < hpLeapA) {
    const k = smoothstep01(win(t, hpCrouchT, hpLeapA));
    const yaw = lerp(aimYaw, nearAngle(aimYaw, yawFromTo(beamFeet, plazaLand)), k);
    return { pose: { ...placePose(poses.tense, beamFeet, yaw), pitch: -26 * k, kneeR: 22 + 70 * k, kneeL: 18 + 70 * k, legR: 14 + 50 * k, legL: -6 + 40 * k, armR: 25 - 50 * k, armL: 20 - 50 * k } };
  }
  const s = sOf(t);
  if (s >= hpChase.landT && s < hpChase.runStart) return { pose: placePose(poses.heroLand, plazaLand, nearAngle(0, yawToward(-1, 0))) };
  return { pose: chasePose(hpChase, s, [wallImpact], hpChase.runStart), afterimage: s > hpChase.runStart + 0.25 };
};

// ---------- 刘心忠 ----------
// 黄叛一跳他就往北跑出通道北口 (−709.5, 217.5)，进广场往西，正好在 追逐.ts 定的那一刻跟到墙洞，之后走黄叛那条路
const gap = G4(-709.5, -50, 217.5);
const turn = G4(-712.0, -50, 213.6);
const liuRunStart = storyAt(key, hpLeapA + PARRY_HOLD + 0.15);
const holeIn = liuChase.at(liuChase.joinT);
const liuLegs: [V3, V3][] = [[liuEnd, gap], [gap, turn], [turn, holeIn]];
const liuLen = liuLegs.reduce((a, [p, q]) => a + dist3(p, q), 0);
const liuSpeed = liuLen / (liuChase.joinT - liuRunStart);
if (liuSpeed > 26) throw new Error(`6-风矢借道：刘心忠要 ${liuSpeed.toFixed(1)} 米/秒才跟得上`);
const liuPathAt = (s: number): V3 => {
  let d = Math.max(0, s - liuRunStart) * liuSpeed;
  for (const [p, q] of liuLegs) {
    const len = dist3(p, q);
    if (d <= len) return lerpV(p, q, d / len) as V3;
    d -= len;
  }
  return holeIn;
};
export const liuAt = (t: number): LiuState => {
  const s = sOf(t);
  if (s < liuRunStart) {
    // 抬头看着黄叛射、愣住
    const yaw = yawFromTo(liuEnd, beamFeet);
    return { pose: { ...placePose(poses.tense, liuEnd, yaw), headPitch: 40 } };
  }
  if (s < liuChase.joinT) {
    const p = liuPathAt(s);
    const q = liuPathAt(s + 0.05);
    return { pose: runPoseAt(p, yawFromTo(p, q), (s - liuRunStart) * 3.0, liuSpeed) };
  }
  return { pose: chasePose(liuChase, s, [], liuRunStart) };
};

// ---------- 箭 ----------
const arrowsAt = (t: number): ArrowState[] => {
  if (t < release) return [];
  if (t < hitT) return [{ p: lerpV(nockedTip, contact, (t - release) / (hitT - release)) as V3, dir: arrowDir }];
  if (t < deflectHitT) return [{ p: add3(contact, scale3(deflectDir, 120 * (t - hitT))), dir: deflectDir, spin: (t - hitT) * 40 }];
  return [];
};

// 墙上的振动：墙芯 x −745 是一列羊毛（y −50～−47），东面撞上那一点到墙南感测体的连线穿过它、游戏里不算；
//   算的是同一下崩掉的西面那一格 (−746, −50, 212)，到感测体 5 刻。感测体 → 尖啸体
const wallHit = G4(-744.5, -49.0, 212.5);
const wallPulseFrom = G4(-745.5, -49.5, 212.5);
const wallSensor: [number, number, number] = [-747, -51, 217];
const wallShrieker: [number, number, number] = [-747, -51, 222];
const sensorOn = impactA + Math.floor(dist3(wallPulseFrom, cellMid(wallSensor))) / 20;
const shriekT = sensorOn + Math.floor(dist3(cellMid(wallSensor), cellMid(wallShrieker))) / 20;
export const times = { release, hitT, deflectHitT, iai: iai.t0, cutT0, leap: leap.t0, hpStunned, hpCrouch: hpCrouchT, hpLeap: hpLeapA, impactA, sensorOn, shriekT };
const hpLandA = local(hpChase.landT) - PARRY_HOLD;
const runStartA = local(hpChase.runStart) - PARRY_HOLD;
// 落上高台：落在幽匿块上，3 格外的感测体 (−802, −44, 213) 收到、触角抖（冷却里，尖啸体不叫）
const platformA = local(hpChase.leaps[1].land) - PARRY_HOLD;
const platformSensor: [number, number, number] = [-802, -44, 213];
const platformPulseFrom = add3(platformLand, [0, 0, 0.5]);

const eye = add3(beamFeet, [0, 0, 1.6]);
export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  arrows: arrowsAt,
  bowFans: (t) => {
    const s = storyAt(key, t);
    const visibility = 1 - smoothstep01((s - firstShot.release) / 0.3);
    return visibility > 0 ? [{ tip: nockedTip, dir: arrowDir, spinStart: storyAt('6-追兵落城', 8.2 - 0.6), windStop: firstShot.release + 0.25, seed: firstShot.seed, visibility }] : [];
  },
  shots: [
    // 瞄：他右肩后顺着箭看出去，370 米外兵营那一点（「……一起收拾！」）
    { name: '瞄', t0: 0, t1: release, cam: (t) => {
      const c = overShoulder(beamFeet, aimYaw, add3(eye, scale3(arrowDir, 40)), 0.55, 0.38, 1.72, lerp(32, 40, smoothstep01(t / release)));
      return c;
    } },
    // 撒放：持弓那一侧贴着风扇，箭离弦、风一炸
    { name: '撒放', t0: release, t1: release + 0.3, cam: () => ({ pos: add3(add3(nockedTip, scale3(arrowDir, -0.6)), add3(scale3(norm3([arrowDir[1], -arrowDir[0], 0]), -1.5), [0, 0, 0.25])), tgt: add3(nockedTip, scale3(arrowDir, 1.2)), lens: 24 }) },
    // 跟箭：机位贴着箭尾飞过城
    { name: '跟箭', t0: release + 0.3, t1: hitT - 0.38, cam: (t) => {
      const p = arrowsAt(t)[0]?.p ?? contact;
      return chaseShot(p, arrowDir, 1.7, 0.32, 0.28, 8, 26);
    } },
    // 眼：他正面特写，看见那一点光过来，手压上刀柄
    { name: '眼', t0: hitT - 0.38, t1: hitT - 0.05, cam: dollyShot(hitT - 0.38, hitT, { pos: G4(-1085.4, -44.35, 195.6), tgt: G4(-1087.5, -44.55, 195.5), lens: 42 }, { pos: G4(-1085.6, -44.4, 195.55), tgt: G4(-1087.5, -44.6, 195.5), lens: 46 }) },
    // 磕：南边侧面，上撩碰上箭，火星、冲击，定格几帧
    { name: '磕', t0: hitT - 0.05, t1: hitT + 0.35, cam: () => ({ pos: G4(-1087.0, -44.7, 198.2), tgt: G4(-1087.2, -44.75, 195.3), lens: 28 }) },
    // 收：兵营西北角中景，他举着刀收势、甩刀，转身朝东
    { name: '收', t0: hitT + 0.35, t1: leap.t0 - 0.35, cam: dollyShot(hitT + 0.35, leap.t0 - 0.35, { pos: G4(-1090.3, -44.9, 193.6), tgt: G4(-1087.5, -45.0, 195.5), lens: 30 }, { pos: G4(-1090.0, -45.0, 193.8), tgt: G4(-1087.4, -45.2, 195.5), lens: 32 }) },
    // 出：兵营西头往东看，他甩刀转身、跃过东墙；起跳以后看点跟着他走（不让他从画面顶上飞出去）
    { name: '出', t0: leap.t0 - 0.35, t1: leap.t0 + 0.45, cam: (t) => {
      const base = dollyShot(leap.t0 - 0.35, leap.t0 + 0.45, { pos: G4(-1093.2, -44.2, 196.9), tgt: G4(-1087.5, -45.0, 195.6), lens: 26 }, { pos: G4(-1093.0, -44.0, 196.8), tgt: G4(-1084.0, -45.0, 196.4), lens: 24 })(t);
      const k = smoothstep01(win(t, leap.t0 - 0.05, leap.t0 + 0.2));
      return { ...base, tgt: lerpV(base.tgt, add3(liYingAt(t - 0.04).pose.loc as V3, [0, 0, 1.0]), k) as V3 };
    } },
    // 愣：墙顶上的黄叛正面，放下弓、咬牙、压腿要跳
    { name: '愣', t0: leap.t0 + 0.45, t1: hpLeapA + 0.35, cam: dollyShot(leap.t0 + 0.45, hpLeapA, { pos: G4(-722.2, -32.3, 236.4), tgt: G4(-719.6, -32.5, 235.5), lens: 32 }, { pos: G4(-722.4, -32.6, 236.1), tgt: G4(-719.6, -33.0, 235.4), lens: 28 }) },
    // 落：落点西南 5.7 米贴地仰拍，他从墙顶跳下、砸在画面中间，地砖砸碎；站起来往西（画左）冲，看点跟过去。
    //   焦距跟着距离缩（4.5 × 米，24～70），人在画面里约三成高，背景从长焦压扁的城变成广角（从墙顶后面拍会被传送门框的柱子挡住）。
    //   机位不贴着落点：贴着拍，砸飞的地砖和烟尘扑满镜头、落地那一下看不清，他还会直冲进镜头里；和下一镜「冲」同在他跑的路线南边，不越轴
    { name: '落', t0: hpLeapA + 0.35, t1: runStartA + 0.25, cam: (t) => {
      const pos = G4(-730.5, -49.3, 216.5);
      const p = huangPanAt(t).pose.loc as V3;
      const chest = add3(p, [0, 0, 1.0]);
      const k = smoothstep01(win(t, hpLandA - 0.35, hpLandA));
      const follow = 0.7 * smoothstep01(win(t, runStartA - 0.1, runStartA + 0.25));
      const tgt = lerpV(lerpV(chest, add3(plazaLand, [0, 0, 0.7]), k) as V3, chest, follow) as V3;
      return { pos, tgt, lens: Math.min(70, Math.max(24, 4.5 * dist3(pos, chest))) };
    } },
    // 冲：贴着他左侧跟（侧面看得出快、残影往后拖），往西冲、肩膀顶墙；停的那几帧就在这一镜（东墙面炸开），穿进去一点再切到墙那边。机位不进墙（墙东面 x −743）
    { name: '冲', t0: runStartA + 0.25, t1: impactA + 0.12, cam: (t) => {
      const c = trackShot((x) => hpChase.at(sOf(x)), [0.9, -3.3, 0.9], [-3.0, 0, 0.9], 22, 0.05)(t);
      const minX = G4(-742.6, 0, 0)[0];
      return { ...c, pos: [Math.max(minX, c.pos[0]), c.pos[1], c.pos[2]] };
    } },
    // 穿墙：墙西边贴地、偏北一点迎着他：停的那几帧墙正在炸开，他从洞里冲出来、擦着镜头南边腾起来；看点跟着他
    { name: '穿墙', t0: impactA + 0.12, t1: shriekT - 0.05, cam: (t) => {
      const base = dollyShot(impactA, shriekT, { pos: G4(-751.4, -48.5, 210.3), tgt: G4(-745.5, -48.8, 212.4), lens: 22 }, { pos: G4(-751.7, -48.3, 210.1), tgt: G4(-747.5, -48.4, 212.3), lens: 22 })(t);
      const k = smoothstep01(win(t, impactA + 0.08, impactA + 0.3));
      return { ...base, tgt: lerpV(base.tgt, add3(hpChase.at(sOf(t)), [0, 0, 1.0]), k * 0.7) as V3 };
    } },
    // 第二声：尖啸体那头往北看，尖啸体叫，墙洞那边刘心忠也冲过来
    { name: '第二声', t0: shriekT - 0.05, t1: 99, cam: dollyShot(shriekT, shriekT + 1.4, { pos: G4(-748.2, -49.9, 225.3), tgt: G4(-746.8, -48.6, 214.0), lens: 22 }, { pos: G4(-748.4, -49.7, 225.6), tgt: G4(-746.5, -48.3, 213.5), lens: 22 }) },
  ],
  stops,
  hits: [
    { t: hitT, at: contact, kind: 'parry', strength: 2.2, dir: arrowDir },
    { t: hpLandA, at: plazaLand, kind: 'land', strength: 1.5, dir: [0, 0, -1] },
    { t: impactA, at: wallHit, kind: 'wall', strength: 2.6, dir: [-1, 0, 0.1] },
    { t: platformA, at: platformLand, kind: 'land', strength: 1.2, dir: [0, 0, -1] },
  ],
  breaks: [
    // 落地砸碎地砖不冒烟：sphere 的烟尘是原版爆炸那团（每片最大 4 格宽、全亮），给炮弹用的；人落地出它，满屏一整块白片把人盖住
    { t: hpLandA, kind: 'sphere', center: [plazaLand[0], plazaLand[1], plazaLand[2] - 0.5], radius: 1.1, seed: 31, smoke: 0, maxDebris: 10 },
    { t: impactA, kind: 'capsule', from: G4(-743.2, -48.6, 212.5), to: G4(-747.6, -48.6, 212.0), t1: impactA + 0.23, radius: 1.25, height: 2.6, push: [-1, 0, 0.25], seed: 32 },
  ],
  pulses: [
    { t: sensorOn, sensor: wallSensor, source: wallPulseFrom },
    { t: platformA + Math.floor(dist3(platformPulseFrom, cellMid(platformSensor))) / 20, sensor: platformSensor, source: platformPulseFrom },
  ],
  shrieks: [{ t: shriekT, shrieker: wallShrieker, warning: 2 }],
};
