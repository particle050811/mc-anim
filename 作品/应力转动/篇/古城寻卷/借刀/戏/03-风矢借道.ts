// 6-风矢借道（起 3，8 秒，第三版）：鼓风机起转、放箭，风矢 300 米/秒横穿全城，370 米外的李樱站在兵营东墙沿的羊毛上居合一刀上撩，把箭挑上洞顶；
//   甩刀、收刀、往东迎上去。黄叛从门框底梁跳进广场往西冲、一肩撞穿广场西墙（第二声），刘心忠一路火箭跳跟上。不说话。纯函数。
// 分镜见 剧本.md「6-风矢借道」；下面是实际落的秒和改动的原因：
// - 箭路（起-核对 逐米量过）大部分离城里的房顶十几米高，只有放箭后 0.27 秒掠过第五根石柱顶（0.8 米），所以「掠过屋顶」挪到「城的大远景」前面。
// - 兵营上头没有屋顶（屋子没顶），往上 12～15 米是一大块从洞顶垂下来的岩体：箭挑上去扎进它的底面（离屋里感测体 17 格，原版听不见）。
//   「连穿两层屋顶」这里做不出来；40 米处的真洞顶在方块格外，碎不了。
// - 磕箭停 6 帧、撞墙停 3 帧（剧本）。第二声照原版的刻（起-振动.ts）：撞上以前 0.21 秒那一脚离墙脚感测体 (−746, −51, 219) 6.7 格，6 刻后它亮，
//   再 3 刻 3 格外的尖啸体 (−747, −51, 222) 叫，撞上以后 0.24 秒；落在故事秒 23.7（剧本「尖啸时刻」约 23.5；离第一声 14 秒、离第三声 15 秒，都过了 10 秒冷却）。
//   第一声的冷却 19.65 就过了：刘心忠头一跳那一炮（21.3）炸在走廊北头贴西墙的地方，炸坑离走廊里、城心东边的感测体都在 8 格外，不抢第二声。
// - 两个追兵从起跳往后的路线在 追逐.ts（6-破墙追击 接着用），这里的动作秒就是追逐的钟。李樱、黄叛的动作是 动作/ 的招式和跑跳，见各处注释。
import type { V3 } from '@engine/core/坐标.ts';
import { softMax } from '@engine/core/机位.ts';
import { lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { drawBowPose, liuHeight } from '../../../../角色/追兵姿势.ts';
import { add3, bump, dist3, lerpV, mixJoints, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo, yawToward } from '../动作/关键帧.ts';
import { dollyShot, smoothShot, whipShot } from '../动作/镜头.ts';
import { full, placePose, poses, sheathed, type BladeAim } from '../动作/姿势库.ts';
import { aimTrack, applyMove, f, move, type Move } from '../动作/招式.ts';
import { sheathe as sheatheLib } from '../动作/招式-李樱.ts';
import { jumpTakeoff } from '../动作/跑跳.ts';
import { onGround } from '@库/角色/着地.ts';
import { arcFromPoints } from '@库/特效/拔刀剑剑技/斩击弧状态.ts';
import { cellMid } from '../地点.ts';
import { storyAt } from '../时钟.ts';
import { wallFeet } from './01-古城无声.ts';
import { fanSpinStart, hpOnBeam, liuEnd, nockedTip } from './02-追兵落城.ts';
import { pathBlast } from '@库/特效/追踪弹道.ts';
import { A3END, chaseBreaks, chaseEnv, chaseHits, chasePulses, hpSteps, hpTimes, HP_BURST, HP_PHASE, hpTrack, liuMortarPaths, liuTimes, liuTrack, PARRY_HOLD, WALL_HOLD } from './追逐.ts';
import { firstShot } from './风矢.ts';
import { DUST_LIT, fallingPuffs, PEBBLE } from './落灰.ts';
import type { ArrowState, Beat, BlockPos, BowFanSpec, EnvDef, HuangPanState, LiuState, LiYingState } from './类型.ts';
import { hold, leap, sprint, styled, track } from './起-走位.ts';
import { moverPose } from './起-姿势.ts';
import { shriekAfter } from './起-振动.ts';

const key = '6-风矢借道';
const liFeet = wallFeet;
const beamFeet = hpOnBeam.feet;
const toShooter = yawFromTo(liFeet, beamFeet);
const dH = norm3([beamFeet[0] - liFeet[0], beamFeet[1] - liFeet[1], 0]);
const liLeft: V3 = [-dH[1], dH[0], 0];
const liRight: V3 = [dH[1], -dH[0], 0];
/** 他身上的一点（前、右、上，米）→ 场景坐标 */
const onBody = ([f, r, u]: readonly [number, number, number]): V3 => add3(add3(liFeet, [0, 0, u]), add3(scale3(dH, f), scale3(liRight, r)));
// 磕箭那一帧（上撩碰上那一刻）刀根、刀尖在他身上的位置：照 库/特效/拔刀剑剑技/刀位.ts 的 bladePoints（handMatrix × bladeInHand，刀光拖尾的根、尖两点）
//   离线算的（刀位.ts 引 three，戏里不能引），招式关键帧都挂在 hitT 上，这几点相对他不变；换了上撩的姿势要重算。碰点取刀身离刀根 45% 那一点
//   （剧本：刀刃在身前一米接住箭尖）。斩击弧用同一把刀的刀尖：hitT 前 2 帧（左下）、hitT、后 1 帧（右上）三点
const bladeRoot = onBody([0.802, 0.425, 1.46]);
const bladeTip = onBody([1.725, 0.589, 1.575]);
const arcTips = [onBody([0.799, -0.885, 0.456]), bladeTip, onBody([0.689, 1.042, 2.484])] as const;
const contact = lerpV(bladeRoot, bladeTip, 0.45) as V3;
const arrowDir = norm3(sub3(contact, nockedTip));
const release = firstShot.release - storyAt(key, 0);
const hitT = release + dist3(nockedTip, contact) / firstShot.speed;
// 挑飞：箭由画面按 交锋.ts 画（弹飞速度 = 来箭速度 × 0.35、重力 20、按故事秒飞，打击停顿里照飞）。要它 52 米/秒挑上去，
//   arrowVel 只好给 52 / 0.35 的大小（方向照真的来箭；HitEvent 没有弹飞速度的字段）。瞄 (−1095.5, −29.9, 195.6)，
//   起-核对 按这条弹道逐 1/600 秒找头一块实心：0.340 秒扎进屋子西头上方那块垂岩（格 (−1096, −31, 195)，离东沿一格），离屋里感测体 17 格，原版听不见
const DEFLECT_V = 52;
const deflectAim = norm3(sub3(G4(-1095.5, -29.9, 195.6), contact));
const ceilingHit = G4(-1095.56, -30.99, 195.6);
const ceilingT = hitT + 0.34 - PARRY_HOLD;
const deflectDir = norm3(sub3(ceilingHit, contact));

// ---------- 李樱 ----------
// 居合上撩（拔刀即撩，逆袈裟）：iaiReady 压腰按刀，箭到前 12 帧再压（同 招式-李樱.ts 的 iaiSlash 那一压），前 4 帧刀从左腰出鞘、刀尖从左下往右上撩
//   （刀身方向 120° → 345°，5 帧，线性；低的那一截刀尖往左偏 40～60°，不扫到脚下的地），箭到那一帧刀尖朝前上 20°；身子照 deflectUp 撩到顶的样子，残心 14 帧。
//   招式库的 iaiSlash 是横扫、deflectUp 是刀已出鞘的上挑，这里是两样拼的
const DRAW = f(4);
const STRIKE = f(5);
const liCut = (hit: number): Move => {
  const [t0, draw, done] = [hit - f(12), hit - DRAW, hit - DRAW + STRIKE];
  const aim = aimTrack([[draw, 120, -40], [hit - f(2), 215, -62, 0], [hit, 290, 10, 0], [done, 345, 35, 0], [done + f(14), 348, 36]]);
  return move({
    name: '居合上撩', t0,
    keys: [
      { t: t0, pose: { ...poses.iaiReady }, ease: 'out' },
      { t: draw, pose: { ...poses.iaiReady, pitch: -28, twist: 36, armR: 18, armRRoll: 52, elbowR: 78, headYaw: -30, legR: 54, kneeR: 82 }, ease: 'inOut' },
      { t: done, pose: { pitch: -2, twist: -12, armR: 132, armRRoll: -12, armRYaw: 0, elbowR: 16, armL: -30, armLRoll: -30, elbowL: 30, headYaw: 6, headPitch: 18, legR: 66, kneeR: 70, legL: -36, kneeL: 22 }, ease: 'linear' },
      { t: done + f(14), pose: { armR: 138, twist: -16, headPitch: 24 }, ease: 'out' },
    ],
    hits: [hit], cancel: done + f(10), end: done + f(14),
    blade: (t) => (t < draw ? sheathed : { drawn: true, ...aim(t) }),
  });
};
const iaiT = release + 0.2; // 看见那一点光就压腰按刀
const cutMove = liCut(hitT);
const cutDraw = hitT - DRAW;
const cutDone = cutDraw + STRIKE;
// 收刀：望着箭扎进垂岩 0.3 秒，招式库 sheathe（血振、横到左腰、送进鞘，第 22 帧咔）
const sheatheMove = sheatheLib(cutMove.end + 0.3);
const click = sheatheMove.hits[1]!;
const smirkT = click + 0.05;
const outWool: BlockPos = [-1080, -51, 196];
const outFeet = feetOnWool(outWool);
const leapOff = leap(liFeet, outFeet, click + 0.25, { T: 0.55 });
const liTakeoff = jumpTakeoff(leapOff.t0 - f(8));
// 墙外地面脚底 −51（羊毛垫在地上，站上去 −50）：从羊毛上一步跨下去，沿 z 198.5 往东（这一排地面平，没有凸起的格；这几下都在画外）
const liStepOff = leap(outFeet, G4(-1076.5, -51, 197.6), leapOff.t1 + 0.08, { vh: 34 });
const liRun = sprint([G4(-1076.5, -51, 197.6), G4(-1073.5, -51, 198.5), G4(-1066.5, -51, 198.5)], liStepOff.t1, { v: 38, v0: 30, ramp: 0.06 });
export const liTrack = track([hold(liFeet, 0, leapOff.t0, 'stand', toShooter), leapOff, styled(hold(outFeet, leapOff.t1, leapOff.t1 + 0.08, 'land'), 'soft'), liStepOff, liRun]);
const LI_GONE = liRun.t1;
const bladeAt = (t: number): BladeAim => {
  if (t < sheatheMove.t0) return cutMove.blade!(t);
  // 残心那一刀的方向接到 sheathe 起手（它从横扫完的 272°、100° 起），头 5 帧混过去
  const lib = sheatheMove.blade!(t);
  if (!lib.drawn) return lib;
  const k = smoothstep01(win(t, sheatheMove.t0, sheatheMove.t0 + f(5)));
  const hold = cutMove.blade!(cutMove.end);
  return { drawn: true, angle: lerp(hold.angle, lib.angle, k), side: lerp(hold.side, lib.side, k) };
};
const eastYaw = nearAngle(toShooter, yawToward(1, 0));
const liStand = (t: number) => {
  // 站着望东 → 压腰按刀 → 居合上撩 → 残心 → 收刀
  const ready = smoothstep01(win(t, iaiT, iaiT + 0.25));
  const base = placePose(mixJoints(full({ ...poses.tense, headPitch: 6 }), full(poses.iaiReady), ready), liFeet, toShooter);
  return applyMove(applyMove(base, cutMove, t), sheatheMove, t);
};
export const liYingAt = (t: number): LiYingState => {
  if (t < leapOff.t0) {
    // 收完刀望一眼东边，嘴角一挑；跳之前一压一蹬（jumpTakeoff）
    // 接：人物动作：嘴角一挑（表情）
    const look = smoothstep01(win(t, click - 0.05, smirkT + 0.15));
    const p = applyMove(liStand(t), liTakeoff, t);
    const pose = onGround({ ...p, yaw: lerp(toShooter, eastYaw, look), headPitch: (p.headPitch ?? 0) + 4 * look }, liFeet[2]);
    return { pose, blade: bladeAt(t), trail: [{ start: hitT - 0.08, end: cutDone + f(12) }] };
  }
  // 跃下东墙，落地前往脚下甩一块羊毛，往东跑（不逃，迎上去）
  const p = moverPose(liTrack, t, { place: true, phase0: 0.2 });
  // 不给残影：「甩刀」机位在他正后方，跃下东墙是背着镜头去的，残影夹在镜头和他中间成一团灰影（看片甲 #4，正前、正后跟拍不给）
  return { pose: t < leapOff.t0 + f(6) ? applyMove(p, liTakeoff, t) : p, blade: sheathed, hidden: t >= LI_GONE };
};

// ---------- 黄叛 ----------
const aimYaw = yawFromTo(beamFeet, liFeet);
const aimPitch = (Math.atan2(contact[2] - (beamFeet[2] + 1.6), Math.hypot(contact[0] - beamFeet[0], contact[1] - beamFeet[1])) * 180) / Math.PI;
const stunT = hitT + 0.15;
const shoulderT = hitT + 0.95; // 扛弓
const crouchT = hpTimes.jump - 0.28;
const jumpYaw = nearAngle(aimYaw, yawFromTo(beamFeet, hpTrack.at(hpTimes.jump + 0.3)));
const bowShoulder = { armL: 160, armLRoll: 20, elbowL: 120 };
const hpTakeoff = jumpTakeoff(hpTimes.jump - f(8));
export const huangPanAt = (t: number): HuangPanState => {
  if (t < release) {
    // 拉满等风扇转起来：拉弦的右臂绷着抖
    // 接：人物动作：拉满时手臂绷紧、微抖
    const shake = 0.8 * Math.sin(t * 61) * smoothstep01(win(t, 0.4, release));
    const p = drawBowPose(beamFeet, aimYaw, 0, aimPitch, 1);
    return { pose: { ...p, armR: p.armR + shake, legR: 18, kneeR: 16, legL: -14, kneeL: 10 }, bowPull: 1 };
  }
  if (t < shoulderT) {
    // 撒放：弓手往前一送、拉弦手甩到耳后；看见那一点火星以后愣住、放下弓
    const recoil = bump(t, release, release + 0.35);
    const lower = smoothstep01(win(t, stunT, stunT + 0.5));
    const p = drawBowPose(beamFeet, aimYaw, 0, aimPitch * (1 - lower), 1 - 0.8 * lower);
    return { pose: { ...p, armR: p.armR + 25 * recoil, armRYaw: (p.armRYaw ?? 0) + 30 * recoil, pitch: 4 * recoil - 3 * lower, legR: 18, kneeR: 16, legL: -14, kneeL: 10 }, bowPull: 0 };
  }
  if (t < hpTimes.jump) {
    // 扛起弓、咬牙，一压一蹬（跑跳.ts 的 jumpTakeoff，左手扛着弓不甩）
    // 接：人物动作：扛弓（弓搭在左肩上，没有这一招，左臂摆成扛的样子）、咬牙
    const sh = smoothstep01(win(t, shoulderT, shoulderT + 0.3));
    const k = smoothstep01(win(t, crouchT, hpTimes.jump));
    const j = mixJoints(full(poses.tense), full({ ...poses.tense, ...bowShoulder }), sh);
    const p = applyMove(placePose(j, beamFeet, lerp(aimYaw, jumpYaw, k)), hpTakeoff, t);
    return { pose: onGround({ ...p, ...(sh > 0.5 ? bowShoulder : {}) }, beamFeet[2]) };
  }
  const p0 = moverPose(hpTrack, t, { phase0: HP_PHASE, burst: HP_BURST });
  const p = t < hpTimes.jump + f(6) ? applyMove(p0, hpTakeoff, t) : p0;
  const act = hpTrack.legAt(t).act;
  // 跑的时候弓还扛在肩上（左臂不摆）
  const carry = act === 'run' || act === 'air' ? bowShoulder : {};
  return { pose: { ...p, ...carry }, afterimage: act === 'run' || act === 'crash' };
};

// ---------- 刘心忠 ----------
const liuLookYaw = yawFromTo(liuEnd, beamFeet);
const upPitch = (Math.atan2(beamFeet[2] + 1.5 - (liuEnd[2] + 1.6), Math.hypot(beamFeet[0] - liuEnd[0], beamFeet[1] - liuEnd[1])) * 180) / Math.PI;
export const liuAt = (t: number): LiuState => {
  if (t < liuTimes.first - 0.1) {
    // 仰头看着黄叛放箭；看见那一点火星一怔，扭头往西望
    const flinch = bump(t, hitT, hitT + 0.4);
    const west = smoothstep01(win(t, hitT + 0.3, hitT + 0.8));
    const p = placePose(poses.tense, liuEnd, liuLookYaw);
    return { pose: { ...p, headPitch: lerp(Math.min(60, upPitch * 0.8), 10, west), headYaw: lerp(0, 35, west), pitch: -6 + 8 * flinch } };
  }
  // 火箭跳：杖往脚下一指，炮炸在脚边，借爆炸腾起
  // 火箭跳：招式-刘心忠.ts 的 rocketJump，起-姿势 按每一跳的起点套
  // 接：人物动作：袍子被炮风鼓起来（没有衣摆零件）
  return { pose: moverPose(liuTrack, t, { armRScale: 0.5, phase0: 0.4, height: liuHeight }) };
};

// ---------- 箭、炮 ----------
// 磕上以前戏里画；挑飞那一截画面画（见上）；扎进垂岩以后插在那儿（画面画的那支接着往岩体里飞，看不见）
// 飞着的箭：箭尖从搭箭处直线飞到碰点（同 风矢计划 的箭，实体在箭尖后 0.225 格）、绕长轴自转（风矢计划 默认 1260 度/秒）
const ARROW_TIP_AHEAD = 0.225;
const ARROW_SPIN = 1260;
const arrowTipAt = (t: number): V3 => lerpV(nockedTip, contact, (t - release) / (hitT - release)) as V3;
const arrowsAt = (t: number): ArrowState[] => {
  if (t < release) return [];
  if (t < hitT) return [{ p: add3(arrowTipAt(t), scale3(arrowDir, -ARROW_TIP_AHEAD)), dir: arrowDir, spin: ARROW_SPIN * (t - release) }];
  if (t < ceilingT) return [];
  return [{ p: add3(ceilingHit, scale3(deflectDir, -0.3)), dir: deflectDir, spin: 1.2 }];
};
// 刘心忠火箭跳的炮：杖尖往脚边一发（追逐.ts 的 liuMortarPaths），起跳那一刻落地炸
const mortarPaths = liuMortarPaths(0, 0, A3END);
// 箭扎进垂岩以后，岩底那个洞一路往下落细灰、零星碎石（剧本「破顶后落灰」，复看甲 #14；那一下炸开的碎石是 breaks）
const roofDust = (() => {
  // storyAt 认的是画面秒：扎进垂岩以前有磕那一下的停顿
  const s0 = storyAt(key, ceilingT + PARRY_HOLD);
  const at = add3(ceilingHit, [0, 0, -0.4]);
  return [
    ...fallingPuffs({ sec: s0 + 0.06, at, spread: 1.1, spreadSec: 1.0, count: 30, speed: 2.2, size: 0.3, grow: 2.6, alpha: 0.5, life: 2.2, color: DUST_LIT, seed: 331 }),
    ...fallingPuffs({ sec: s0 + 0.15, at, spread: 0.9, spreadSec: 0.8, count: 14, speed: 7, size: 0.08, stretch: 0.6, alpha: 1, life: 1.4, color: PEBBLE, seed: 332 }),
  ];
})();

// 第五根石柱西南角那格（−800, −37, 226）的顶面（场景 z）；箭擦过它那一截（离放箭点的距离，箭下 0.5 米一查只在 80 米那一下 4 格内有实心）
const PILLAR_TOP_Z = G4(0, -36, 0)[2];
const SKIM_SPAN = [79.2, 81.0] as const;
const CHASE_DUST = [44, 160] as const;
// ---------- 墙上的振动、第二声 ----------
const wallSensor: BlockPos = [-746, -51, 219];
const wallShrieker: BlockPos = [-747, -51, 222];
const wallHit = chaseHits.find((h) => h.kind === 'wall')!;
// 墙根那两级台阶 (−743, −50, 220)、(−743, −50, 221) 在撞线边上半格（开路胶囊边上按格抖，它们留下来），冲到墙跟前那两步一脚一个踩碎。
//   时刻按腿算（hpTimes.wall = 身子中心到墙面）；打中、停顿在前沿碰上墙面那一刻（wallHit.t，早 0.035 秒，追逐.ts 的 contact）
const stepBreaks = ([220, 221] as const).map((z, i) => ({ t: hpTimes.wall - 0.07, kind: 'sphere' as const, center: cellMid([-743, -50, z]), radius: 0.5, seed: 34 + 100 * i, maxDebris: 2 }));
// 追逐.ts 按原版算的一路感测体（这两级台阶踩碎时墙脚那几只已经收下前一脚了，不另算）
const pulses = chasePulses.filter((p) => p.t < A3END);
const second = shriekAfter(pulses, wallShrieker);
if (second.by.sensor.join() !== wallSensor.join()) throw new Error(`6-风矢借道：第二声该由墙脚感测体 ${wallSensor.join(',')} 引，现在是 ${second.by.sensor.join(',')}`);
const sensorOn = second.by.t;
const shriekT = second.t;
export const times = { release, hitT, ceilingT, cutT0: cutMove.t0, sheathe: sheatheMove.t0, click, leapOff: leapOff.t0, liGone: LI_GONE, hpJump: hpTimes.jump, hpLand: hpTimes.plazaLand, wall: wallHit.t, sensorOn, shriekT };

// ---------- 镜头 ----------
const chestOf = (p: V3, h = 1.15): V3 => [p[0], p[1], p[2] + h];
const hpAt = (t: number) => huangPanAt(t).pose.loc as V3;
const fanDir = norm3(sub3(chestOf(liFeet, 1.1), nockedTip));
/** 顺着箭往前看的右手边（水平） */
const arrowRight = norm3([arrowDir[1], -arrowDir[0], 0]);
const arrowUp = norm3([-arrowDir[0] * arrowDir[2], -arrowDir[1] * arrowDir[2], arrowDir[0] ** 2 + arrowDir[1] ** 2]);
const fanSide = norm3([fanDir[1], -fanDir[0], 0]);
/** 箭身中点（箭尖往回 0.45 格） */
const arrowMid = (t: number): V3 => add3(arrowTipAt(t), scale3(arrowDir, -0.45));
// 箭飞的 1.22 秒切五镜：放 → 追 → 擦柱 → 远 → 迎 → 磕。
//   第三版二轮复看甲（12-03）：「追」机位在箭正后方、贴着螺旋飞，箭只是一个白叉、右下四分之一一团每帧换样的白螺旋；「远」箭只露六七帧小点加细线；「迎」正对着拍成一颗过曝的白胶囊；
//   擦柱火星只有一帧（机位 300 米/秒跟着箭，火星一出来就甩到身后）。照参考片 6:46.67～6:47.73：箭本身最显眼，箭杆、箭羽看得清。
//   所以「追」「迎」都偏开箭轴 28° 斜着拍、螺旋箭尾后 9 米里不画（风矢计划）；擦柱另给一镜定机位，看火星和灰留在柱顶（箭在「追」里擦过去）；「远」箭入画就切进来
const shot = {
  spin: [0, release],
  loose: [release, 1.5],
  // 「追」0.23 秒（14 帧）：箭杆、箭羽认出来以后还跟着飞一阵，箭在这一镜里擦过柱角（1.667），擦柱那一镜接着拍柱顶的火星和灰（第三版三看甲 中 1：原来 10 帧，箭刚认出来就切）。
  //   不拉到 1.78：第 104 帧（1.733）机位擦着箭路南边一根垂岩（游戏 −819, −36, 226）过去，离 0.47 米，左半边画面盖上一格黑青块，所以切在它前一帧
  chase: [1.5, 1.73],
  skim: [1.73, 1.93],
  wide: [1.93, 2.17],
  meet: [2.17, 2.36],
  // 磕多留 8 帧看他撩完、箭往上飞：破顶那一镜头 8 帧箭还没到、岩底几乎全黑（复看甲 轻），裁掉
  parry: [2.36, hitT + 0.153],
  roof: [hitT + 0.153, sheatheMove.t0 - 0.07],
  flick: [sheatheMove.t0 - 0.07, leapOff.t0 + 0.25],
  takeoff: [leapOff.t0 + 0.25, 5.05],
  // 「跳广场」落地后 0.1 秒（他起跑那一刻）就切，「冲」从他已经跑起来拍：落地以后 0.5 秒里刘心忠头一炮炸在画下沿、金色放射线扫满画、
  //   镜头往西摇只剩翻滚碎块（第三版二轮复看甲 严重 2）
  dive: [5.05, hpTimes.runStart],
  // 「冲」跟到他穿过广场南边柱廊的豁口（6.98）：撞墙那一镜的机位在柱廊南边，他还在柱廊北边时被柱子挡着
  run: [hpTimes.runStart, 6.98],
  // 撞墙另给一镜：原来「冲」一直跟到墙根，机位停在墙根台阶前，他转向墙那几帧擦着镜头过、半屏糊块（看片甲 轻 441–444）；
  //   撞上、停 3 帧、扎进墙里都在这一镜，切在墙西面快炸开那一刻
  crash: [6.98, 7.36],
  // 墙内 + 第二声一镜拍到段尾（0.64 秒）：墙西面炸开、他迎着镜头冲出来从镜头底下穿过去，墙脚的尖啸体同时叫起来、环一圈圈往上冒。
  //   原来墙内 0.2 秒、第二声 0.28 秒分两镜，都太短读不出（复看甲 中 2）；段长不动，两样都要 0.35 秒以上只能并成一镜
  wall: [7.36, 99],
} as const;

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  arrows: arrowsAt,
  homingMortars: [{ paths: mortarPaths }],
  // 鼓风机接着 6-追兵落城 转，放箭以后 0.3 秒收掉（visibility 只管鼓风机本体）；箭飞那一截（自转、螺旋风痕、尾迹、风套）一直画到刀碰上、尾迹褪完
  //   （原来 visibility 到 0 就整条不给，飞出去那 1.2 秒什么都没画，看片甲 12-03）
  // 起转、吸气、出风口的压缩光环、放箭的气流锥和风痕尾迹都是 风矢计划 画的（bowFans）
  //   groundZ + sparkSpan：箭只在离放箭点 80 米那一下擦过第五根石柱西南角那格（−800, −37, 226）顶上 0.87 格，风压在那格顶上擦出一把火星、扬一团灰；
  //   dustSpan：「追」那一截（44～160 米）沿路悬着的灰和幽匿粒子，箭过的那一刻被风推开（剧本「它掠过的屋顶上灰和幽匿粒子被掀起来」）
  //   scanSurfaces：沿路往下 7 格、往上 5 格里的面被风压掀起灰（剧本「它掠过的屋顶上灰和幽匿粒子被掀起来」，第三版二轮复看甲「风矢掠过的城几乎没反应」；
  //   箭路 36～144 米离洞顶只有 2～5 米，192～258 米离城西的房顶 4～6 米）；sparkScale 3：擦柱那一把火星放到三倍（原来十来颗，一帧就没了）
  //   随镜头取的（BowFanSpec 的 nearFade、farTrail、spiral）：「追」光片离镜头 0.8 格内不画、2 格画全（机位跟着箭飞，尾迹从镜头身边穿过去）；尾迹远看那层（宽 0.8 格）只在「远」给，
  //   1.5 倍（4K 下金线只有 6 像素高，三看甲 轻 2），近景里给两成（离镜头几米时它是一大片橙光）；「迎」顺着箭路往回看，箭后的螺旋压成一团白圈跟着箭（三看甲 轻 1），螺旋只给两成
  bowFans: (t): readonly BowFanSpec[] => {
    const visibility = 1 - smoothstep01((storyAt(key, t) - firstShot.release) / 0.3);
    const chase = t >= shot.chase[0] && t < shot.chase[1];
    const wide = t >= shot.wide[0] && t < shot.wide[1];
    const meet = t >= shot.meet[0] && t < shot.meet[1];
    return t < hitT + 0.15 && storyAt(key, t) >= fanSpinStart
      ? [{ tip: nockedTip, dir: fanDir, spinStart: fanSpinStart, windStop: firstShot.release + 0.25, seed: firstShot.seed, visibility, hitAt: contact, arrowSpeed: firstShot.speed, groundZ: PILLAR_TOP_Z, sparkSpan: SKIM_SPAN, dustSpan: CHASE_DUST, scanSurfaces: { below: 7, above: 5 }, sparkScale: 3, ...(chase ? { nearFade: [0.8, 2.0] as const } : {}), farTrail: wide ? 1.5 : 0.2, ...(meet ? { spiral: 0.2 } : {}) }]
      : [];
  },
  shots: [
    // 起转：弓前鼓风机大特写，从风扇前侧往回看，扇叶后面是他拉满的手臂；慢推
    { name: '起转', t0: shot.spin[0], t1: shot.spin[1], cam: (t) => {
      const k = smootherstep01(win(t, 0, release));
      const d = lerp(1.25, 0.95, k);
      return { pos: add3(add3(nockedTip, scale3(fanDir, d)), add3(scale3(fanSide, 0.5), [0, 0, 0.14])), tgt: add3(nockedTip, scale3(fanDir, -0.3)), lens: 22 };
    } },
    // 放：梁南边侧面中景，出风口炸出一锥气流、一圈冲击扭曲，箭没了
    // 接：爆炸环境：梁上的灰被风矢吹飞、蜡烛一排灭掉
    { name: '放', t0: shot.loose[0], t1: shot.loose[1], cam: () => ({ pos: G4(-721.3, -32.45, 239.4), tgt: G4(-720.6, -32.75, 235.4), lens: 20 }) },
    // 追：跟着箭飞（参考片 6:46.67～6:47.07）。机位在箭身中点后 2.0 米、左（南）1.0、下 0.25，偏开箭轴 28°、一样 300 米/秒：箭杆、四片箭羽斜着看得清，
    //   箭朝画左飞，和「放」（梁南边）、「远」「迎」（都在箭路南边）同一边不越轴（原来在箭北边，一秒里箭先往左、再往右、再往左，第三版三看甲 中 1）；
    //   洞顶离箭只有两三米，从画上沿往后刷；看着箭前 5 米
    { name: '追', t0: shot.chase[0], t1: shot.chase[1], cam: (t) => {
      const mid = arrowMid(t);
      return { pos: add3(mid, add3(scale3(arrowDir, -2.0), add3(scale3(arrowRight, -1.0), scale3(arrowUp, -0.25)))), tgt: add3(mid, add3(scale3(arrowDir, 5), scale3(arrowUp, -0.1))), lens: 26 };
    } },
    // 擦柱：第五根石柱西南角西南边 5 米、柱顶上 0.7 米定着。箭在「追」里擦过柱角（离顶 0.87 格），这一镜从擦过以后 0.06 秒拍起：一把火星往前、往上崩着落回柱顶，柱顶、洞顶扬灰，尾迹和螺旋往画左退去
    { name: '擦柱', t0: shot.skim[0], t1: shot.skim[1], cam: () => ({ pos: G4(-804.6, -35.3, 230.0), tgt: G4(-800.3, -35.8, 226.4), lens: 26 }) },
    // 远：城的大远景（箭路南边 38 米、贴着洞顶往北看城），箭从画右入画那一刻切进来（第 116 帧，离镜头 30 米），一道亮线从右往左横穿，城西房顶一路被掀起灰；
    //   第 130 帧出画左就切（逐帧投过）
    { name: '远', t0: shot.wide[0], t1: shot.wide[1], cam: () => ({ pos: G4(-900.0, -33.8, 252.0), tgt: G4(-906.0, -41.5, 214.0), lens: 20 }) },
    // 迎：倒着跟——机位在箭身中点前 3.0 米、左（南）1.6、上 0.5，偏开箭轴 28°、一样 300 米/秒往后退，回头看着箭斜着扑过来，螺旋风痕、尾迹拖在它身后往城里退去
    { name: '迎', t0: shot.meet[0], t1: shot.meet[1], cam: (t) => {
      const mid = arrowMid(t);
      return { pos: add3(mid, add3(scale3(arrowDir, 3.0), add3(scale3(arrowRight, -1.6), scale3(arrowUp, 0.5)))), tgt: add3(mid, add3(scale3(arrowDir, -2.5), scale3(arrowUp, -0.2))), lens: 26 };
    } },
    // 磕：他左前方近景，居合上撩，刀刃在身前一米接住箭尖，停 6 帧
    { name: '磕', t0: shot.parry[0], t1: shot.parry[1], cam: (t) => {
      const k = smootherstep01(win(t, shot.parry[0], shot.parry[1]));
      return { pos: add3(add3(liFeet, scale3(dH, lerp(2.3, 2.1, k))), add3(scale3(liLeft, 2.0), [0, 0, 1.35])), tgt: lerpV(add3(liFeet, [0, 0, 1.2]), contact, 0.4) as V3, lens: 22 };
    } },
    // 破顶：垂岩底下东南边 4.6 米的半空（原来在屋里贴地仰拍 14 米外，平均亮度十几、箭是个小点，看片甲 #13），箭打着转从右下往左上飞进来扎进垂岩底面，
    //   火星、闪光照亮岩底，碎石往下落；球面平滑甩镜消除近距线性插值 18,493°/s² 角加速度尖峰
    // 箭扎进垂岩以后岩底往下落细灰、零星碎石（roofDust）
    { name: '破顶', t0: shot.roof[0], t1: shot.roof[1], cam: whipShot(shot.roof[0], Math.max(ceilingT + 0.14, shot.roof[1]), G4(-1092.4, -32.2, 199.2), G4(-1093.0, -33.6, 196.0), G4(-1095.2, -31.6, 195.7), 20) },
    // 甩刀：屋里他身后左边中景，甩刀、收刀（咔），望东一挑嘴角，跃下东墙往东去
    { name: '甩刀', t0: shot.flick[0], t1: shot.flick[1], cam: smoothShot(shot.flick[0], shot.flick[1], (t) => {
      const p = liYingAt(Math.min(t, LI_GONE - 0.01)).pose.loc as V3;
      const base = add3(add3(liFeet, scale3(dH, -3.3)), add3(scale3(liLeft, 1.3), [0, 0, 1.5]));
      const follow = smootherstep01(win(t, leapOff.t0 - 0.05, leapOff.t1));
      return { pos: base, tgt: lerpV(add3(liFeet, [0, 0, 1.2]), add3(p, [0, 0, 0.9]), follow) as V3, lens: 24 };
    }, { posSigmaSec: 0, dirSigmaSec: 0.10 }) },
    // 起跳：梁南边侧面（同「放」那一镜的机位），黄叛扛着弓压腿、往东北一跃，越过塔东边飞出画面
    { name: '起跳', t0: shot.takeoff[0], t1: shot.takeoff[1], cam: smoothShot(shot.takeoff[0], shot.takeoff[1], (t) => ({ pos: G4(-721.3, -32.45, 239.4), tgt: lerpV(G4(-719.9, -32.6, 235.4), chestOf(hpAt(t), 0.8), 0.6 * smootherstep01(win(t, hpTimes.jump, hpTimes.jump + 0.3))) as V3, lens: 20 }), { posSigmaSec: 0, dirSigmaSec: 0.10 }) },
    // 跳广场：广场北墙头上 7 米高往下看，黄叛扛着弓从门框那边越过走廊墙飞下来，砸在右下 7 米外（地砖碎一圈、尘浪），刘心忠在左下火箭跳落进广场；
    //   原来在广场西边贴地，刘心忠正落在机位和黄叛落点中间，落地被他挡住、只看到一团白闪（看片甲 #11）
    //   落地起跑以后镜头跟着他往西摇（原来看点定在落点，他一跑就出画，后 0.17 秒画里只剩碎块）
    { name: '跳广场', t0: shot.dive[0], t1: shot.dive[1], cam: smoothShot(shot.dive[0], shot.dive[1], (t) => {
      const land = smootherstep01(win(t, hpTimes.plazaLand - 0.25, hpTimes.plazaLand + 0.1));
      const run = smootherstep01(win(t, hpTimes.runStart - 0.05, hpTimes.runStart + 0.25));
      const tgt = lerpV(lerpV(chestOf(hpAt(Math.min(t, hpTimes.plazaLand)), 0.9), G4(-707.6, -49.4, 212.0), land), chestOf(hpAt(t), 0.9), run) as V3;
      return { pos: G4(-710.0, -43.0, 209.6), tgt, lens: 18 };
    }, { posSigmaSec: 0, dirSigmaSec: 0.16 }) },
    // 冲：贴着他南边侧跟（广场只有 z 210～215 六格宽），机位在他东南（身后）0.6、南 2.8 米（不过广场南沿 z 215.6）、高 1.2，看他胸口往前
    //   刘心忠那边三成半：他在画右、刘心忠在北半边一弧一弧火箭跳领着他跑，那几炮炸在画左。原来机位贴着他北边，刘心忠起跳那一炮（6.92）
    //   炸在镜头旁边 2 米、画外，整帧先发绿、再洗成粉白、再发橙（复看甲 严重 2，段内 419–429）
    //   机位不过 z 215.1（光滑限位，再往南贴着柱廊的柱子，柱子挡住半边画）；跟到 x −731 就停下、往西摇着看他拐进柱廊豁口；竖直强低通滤除 16 次步频颠簸
    //   debrisCap：头 0.12 秒机位从他落地砸碎的那圈地砖、5.88 那一炮的碎块里穿过去，离镜头两三米的整块占半屏到一屏多、一帧一换（第三版三看甲 中 2），
    //   画面上超过画高两成半的碎块缩没，远处、他身边的飞溅照旧；这一镜不晚切：晚切 8 帧，「跳广场」那一镜头顶上就有 5.88 那一炮的整块飞到 3.5 米内（占半屏）
    { name: '冲', t0: shot.run[0], t1: shot.run[1], debrisCap: 0.25, cam: smoothShot(shot.run[0], shot.run[1], (t) => {
      const p = hpAt(t);
      const pos: V3 = [softMax(p[0] + 0.6, G4(-731, 0, 0)[0], 1.2), softMax(G4(0, 0, 215.1)[1], p[1] - 2.6, 0.35), p[2] + 1.2];
      return { pos, tgt: lerpV(chestOf(p, 1.0), chestOf(liuAt(t).pose.loc as V3, 1.0), 0.35) as V3, lens: 22 };
    }, { posSigmaSec: 0.12, posZSigmaSec: 0.22, dirSigmaSec: 0.15 }) },
    // 撞墙：墙根东南边 6 米贴地、侧着看，他从画右冲进来一肩撞上墙（停 3 帧）、扎进去（球面平稳带向撞点，消除近距盯人造成的 9,531°/s² 尖峰）
    //   机位在柱廊豁口南边、离他的跑线 3.5 米（x −737.6，再往东被 x −737 那根柱子挡住，再往西他擦着镜头过）
    { name: '撞墙', t0: shot.crash[0], t1: shot.crash[1], cam: whipShot(shot.crash[0], shot.crash[1], G4(-737.6, -49.2, 220.4), lerpV(chestOf(hpAt(shot.crash[0]), 1.0), G4(-742.9, -49.0, 221.9), 0.25) as V3, G4(-742.9, -49.0, 221.9), 20) },
    // 墙内：沟西边台子上空、他冲出来的那条线上（离墙西面 7.5 米、离台面 3.4 米）往下看墙脚：墙西面炸开、碎砖朝镜头喷，他从洞里迎着镜头扑过来、越过沟越来越大，
    //   从镜头底下穿过去（7.8 秒出画下沿）；墙脚的感测体触须亮起来、尖啸体在洞底下叫，声波环（放大 3.6 倍，ShriekDef.ringScale）一圈圈往上冒，
    //   6-破墙追击 撞穿第二根石柱以后切回来看环最大那 0.38 秒。黑暗、地底那一声回应都从尖啸推出来（叫完 4.5 秒），不另记。
    //   往下 28° 看：原版声波环的面南低北高斜 30°（法线朝上偏南），从西边平着看、从南边往上看都是侧面，成一叠斜青板条（复看甲 中 2、乙 M2），
    //   这里扁度 0.5；原来机位在沟对面台上平视、偏在跑线北边 2 米，他从画右上角出画。
    //   他出画以后 0.2 秒急推（22 → 40 毫米）到尖啸体：环才一格大，7 米外看不清
    { name: '墙内', t0: shot.wall[0], t1: shot.wall[1], cam: dollyShot(7.77, 7.97, { pos: G4(-753.5, -46.6, 224.0), tgt: G4(-746.4, -49.6, 222.6), lens: 22 }, { pos: G4(-753.5, -46.6, 224.0), tgt: G4(-746.5, -49.9, 222.5), lens: 40 }) },
  ],
  stops: [{ t: hitT, hold: PARRY_HOLD }, { t: wallHit.t, hold: WALL_HOLD }],
  hits: [
    // 放箭那一下的冲击环和震屏（风矢计划画气流锥和扭曲，震屏走打中）
    { t: release, at: nockedTip, kind: 'boom', strength: 1.2, dir: arrowDir },
    // 招架闪光缩到一半（夜幕原版 3.7 米宽的像素菱形正盖住他的脸和胸口，看片甲 12-03）
    //   灯压到三成半：离他胸口一米的白光把他整个人照成粉白（复看甲 轻 1356–1358；夜幕原版的配色不动）
    { t: hitT, at: contact, kind: 'parry', strength: 2.4, dir: arrowDir, blade: { root: bladeRoot, tip: bladeTip }, arrowVel: scale3(arrowDir, DEFLECT_V / 0.35), deflect: deflectAim, parryScale: 0.5, look: { light: { scale: 0.35 } } },
    // 箭扎进垂岩：重档（原来 1.0 一小团白，看片甲 #13）
    { t: ceilingT, at: ceilingHit, kind: 'wall', strength: 1.8, dir: deflectDir },
    { t: hpTimes.jump, at: beamFeet, kind: 'land', strength: 0.8, dir: [0, 0, -1] },
    ...chaseHits.filter((h) => h.t < A3END).map(({ hold: _h, ...h }) => h),
    // 炮炸开那一下（爆炸的火光、烟走打中那一路）：火箭跳借的是脚边一小炮，强度 0.8 → 0.3、灯压到三成、火和火星按威力 0.5 画（炸坑照旧 1.4 格）、碎渣不拖亮线：
    //   画外那几炮把整帧洗白、洗橙，放进画里以后满画金色火星；「冲」头 0.1 秒贴着 5.88 那一炮跑过，碎渣拖的金色亮线扫满画（复看甲 严重 2）
    ...mortarPaths.map((p) => pathBlast(p)!).map((b) => ({ t: b.sec, at: b.at, kind: 'explosion' as const, strength: 0.3, dir: [0, 0, 1] as V3, look: { light: { scale: 0.3 }, size: 0.5, trails: 0 } })),
  ],
  breaks: [
    // 箭扎进垂岩：一团碎石往下落（离屋里感测体 16 格，原版听不见）
    { t: ceilingT, kind: 'sphere', center: add3(ceilingHit, scale3(deflectDir, -0.6)), radius: 1.4, push: [0, 0, -1], seed: 33, maxDebris: 36 },
    ...chaseBreaks.filter((b) => b.t < A3END),
    ...stepBreaks,
  ],
  // 居合上撩那一刀的斩击弧（亮度 1），三点取同一把刀的刀尖（见上）
  swordArts: [{ kind: 'arc', arc: arcFromPoints(hitT - f(2), arcTips[0], arcTips[1], arcTips[2], { radiusScale: 1.3, minRadius: 1.4, sweepSec: f(3), intensity: 1, seed: 35 }) }],
  pulses,
  // 环境交互：撞穿广场西墙、落广场（碎渣一圈、尘浪、放射裂纹），疾跑每步压一个浅坑；箭扎进垂岩
  env: [
    ...chaseEnv.filter((e) => e.t < A3END),
    { kind: 'steps', t: hpTimes.runStart, steps: hpSteps.filter((s) => s.t < A3END), strong: true, by: '人', seed: 151 },
  ] satisfies EnvDef[],
  // 声波环放大 3.6 倍（原版一格大，叫后 0.5 秒才 0.4 格，看片甲 #5）
  shrieks: [{ t: shriekT, shrieker: wallShrieker, warning: 2, ringScale: 3.6 }],
  fx: () => ({ puffs: roofDust }),
  wool: [{ t: leapOff.t1 - 0.16, cell: outWool }],
};
