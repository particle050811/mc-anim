// 6-破墙追击（起 4）：黄叛跑过高台、跳过西头没顶的豁口落上北墙顶，墙顶上那座深板岩拱门不绕、一肩撞穿，沿墙顶刹住；刘心忠晚一步跟上来。
//   场子中央高台前沿，李樱站在自己垫的一块羊毛上（放羊毛、站着、起跳都不出振动：原版 DAMPENS_VIBRATIONS），抬头看着他们。
//   黄叛搭箭；刘心忠举杖召出五只恼鬼（铁魔法召唤恼鬼：施法者眼睛 + (±2, +1, ±2) 处冒出来），恼鬼举剑扑下去，他压腿一跃迎上去（接 6-拆恼鬼）。
//   撞拱门那一下墙肚子走廊里两只感测体收到、触角抖，8 格里没有尖啸体；第二声以后的 10 秒警告冷却要到故事秒 34.78 才过，这一段一声都不会叫。
//   墙顶剖面（z 211，片场存档）：脚下 y −46 一层羊毛（x −865～−821），拱门 x −840～−834 是 y −45 一层拱脚 + 两根柱子 + −41～−39 的拱顶。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { add3, arcMoveTimed, dist3, lerpV, mixJoints, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { full, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { dollyShot, trackShot } from '../动作/镜头.ts';
import { storyAt } from '../时钟.ts';
import { archImpact, chasePose, hpChase, hpStop, hpStopAt, liuChase, WALL_HOLD } from './追逐.ts';
import type { Beat, BlockPos, HuangPanState, LiuState, LiYingState, VexState } from './类型.ts';

const key = '6-破墙追击';
const SEC = 8.5;
/** 本段动作秒 → 追逐的钟（撞墙那一停扣掉；本段撞柱子那一停冻的是动作秒，追逐的钟跟着冻） */
const cOf = (a: number) => storyAt(key, a) - WALL_HOLD;
/** 追逐的钟 → 本段动作秒 */
const aOf = (c: number) => c - storyAt(key, 0) + WALL_HOLD;
const archA = aOf(archImpact);
const ARCH_HOLD = 0.08;
const stops = [{ t: archA, hold: ARCH_HOLD }];
/** 本段动作秒的尾（6-拆恼鬼 接着这个钟往下走） */
export const endA = SEC - ARCH_HOLD;
const hpStopA = aOf(hpStop);
const liuStopA = aOf(liuChase.stop);
const hpLeaps = hpChase.leaps.map((l) => ({ t0: aOf(l.t0), land: aOf(l.land) }));

// ---------- 李樱：高台前沿的羊毛上 ----------
/** 他垫脚的羊毛（高台前沿砖面 y −45，羊毛放在 −44 上） */
export const platWool: BlockPos = [-877, -44, 223];
const liFeet = feetOnWool(platWool);
const liuFeetEnd = liuChase.at(liuChase.stop);
const pursuers = lerpV(hpStopAt, liuFeetEnd, 0.5) as V3;
const toThemYaw = yawFromTo(liFeet, pursuers);
const liChest = add3(liFeet, [0, 0, 1.3]);
/** 恼鬼、他在半空碰上的那一点（他脚下 4 米多高、往他们那边 5 米） */
export const meetPoint = add3(add3(liFeet, scale3(norm3([pursuers[0] - liFeet[0], pursuers[1] - liFeet[1], 0]), 5.2)), [0, 0, 4.2]);
/** 碰上的那一刻（本段动作秒；在段尾之后一点，6-拆恼鬼 开头第一刀） */
export const meetA = endA + 0.12;
// 0.62 秒蹿上 4 米多、正好在碰头那一刻到那一点（拱顶比那一点高 0.7）
export const leap = arcMoveTimed(liFeet, meetPoint, meetA - 0.62, meetA, 0.7);
const crouchT = leap.t0 - 0.3;
const liTrack = poseTrack([
  { t: 0, pose: { ...poses.guard, headPitch: -24, armR: 20, armL: 14 } },
  { t: crouchT, pose: { ...poses.guard, headPitch: -26, armR: 20, armL: 14 } },
  { t: leap.t0, pose: { ...poses.iaiReady, pitch: -30, headPitch: -34, kneeR: 100, kneeL: 96, legR: 60, legL: 40 }, ease: 'in' },
]);
export const liYingAt = (t: number): LiYingState => {
  if (t < 2.4) return { pose: placePose(poses.guard, liFeet, toThemYaw), blade: sheathed, hidden: true };
  if (t < leap.t0) return { pose: placePose(liTrack(t), liFeet, toThemYaw), blade: sheathed };
  // 起跳：伸展、手按刀柄（拔刀在 6-拆恼鬼 第一刀）
  const u = win(t, leap.t0, meetA);
  const j = mixJoints(full({ ...poses.iaiReady, pitch: -20, headPitch: -30 }), full({ ...poses.airSpread, pitch: -12, headPitch: -24 }), smoothstep01(u * 1.4));
  return { pose: { ...placePose(j, leap.at(t), toThemYaw), ground: 0 }, blade: sheathed, afterimage: true };
};

// ---------- 黄叛 ----------
const aimYaw = yawFromTo(hpStopAt, liFeet);
const aimPitch = (Math.atan2(liChest[2] - (hpStopAt[2] + 1.6), Math.hypot(liChest[0] - hpStopAt[0], liChest[1] - hpStopAt[1])) * 180) / Math.PI;
const drawT0 = hpStopA + 0.55;
const drawT1 = drawT0 + 1.3;
export const huangPanAt = (t: number): HuangPanState => {
  if (t < hpStopA) {
    const s = cOf(t);
    const pose = chasePose(hpChase, s, [archImpact], hpChase.runStart);
    // 刹车那 0.2 秒：身子往后仰、前脚蹬出去
    const skid = smoothstep01(win(t, hpStopA - 0.22, hpStopA));
    const skidPose = { ...pose, pitch: lerp(pose.pitch ?? 0, 16, skid), legR: lerp(pose.legR ?? 0, 46, skid), kneeR: lerp(pose.kneeR ?? 0, 10, skid), legL: lerp(pose.legL ?? 0, -24, skid), kneeL: lerp(pose.kneeL ?? 0, 50, skid) };
    return { pose: skidPose, afterimage: hpChase.speed(s) > 9 };
  }
  // 刹住、转过来看他，搭箭拉满
  const turn = smoothstep01(win(t, hpStopA, hpStopA + 0.35));
  const yaw = lerp(hpChase.yaw(cOf(hpStopA) - 0.05), nearAngle(hpChase.yaw(cOf(hpStopA) - 0.05), aimYaw), turn);
  const draw = smoothstep01(win(t, drawT0, drawT1));
  const pose = drawBowPose(hpStopAt, yaw, 0, aimPitch * smoothstep01(win(t, drawT0 - 0.2, drawT0 + 0.4)), Math.min(1, draw * 1.2));
  return { pose: { ...pose, legR: 16, kneeR: 18, legL: -12, kneeL: 12 }, bowPull: draw };
};

// ---------- 刘心忠：跟上来、召恼鬼 ----------
const castT0 = liuStopA + 0.45;
const summonT = castT0 + 0.5;
// 召出来先悬着、剑尖对着他（停一拍），再扑
const chargeT = summonT + 1.5;
const liuFace = yawFromTo(liuFeetEnd, liFeet);
const liuTrack = poseTrack([
  { t: liuStopA, pose: { ...poses.tense } },
  { t: castT0, pose: { ...poses.tense, headPitch: -10 }, ease: 'inOut' },
  { t: summonT, pose: { ...poses.castRaise }, ease: 'back' },
  { t: chargeT - 0.15, pose: { ...poses.castRaise, armR: 180 } },
  { t: chargeT + 0.1, pose: { ...poses.castForward, pitch: -14 }, ease: 'snap' },
  { t: chargeT + 0.9, pose: { ...poses.castForward, pitch: -8, armR: 70 }, ease: 'out' },
]);
export const liuAt = (t: number): LiuState => {
  if (t < liuStopA) {
    const s = cOf(t);
    return { pose: chasePose(liuChase, s, [], hpChase.runStart), afterimage: liuChase.speed(s) > 9 };
  }
  const turn = smoothstep01(win(t, liuStopA, liuStopA + 0.35));
  const yaw0 = liuChase.yaw(liuChase.stop);
  return { pose: placePose(liuTrack(t), liuFeetEnd, lerp(yaw0, nearAngle(yaw0, liuFace), turn)) };
};

// ---------- 恼鬼：从他眼前冒出来，悬一下，举剑扑下去 ----------
const liuEye = add3(liuFeetEnd, [0, 0, 1.62]);
const dHer = norm3([liFeet[0] - liuFeetEnd[0], liFeet[1] - liuFeetEnd[1], 0]);
const rHer: V3 = [dHer[1], -dHer[0], 0];
const VEX_N = 5;
// 出生点：他眼睛前上方一个扇面（±2 格里，高 +1 上下），出生先后打乱
const spawnOrder = [2, 0, 4, 1, 3];
export const vexSpawn = Array.from({ length: VEX_N }, (_, i): { p: V3; t: number } => {
  const lat = (i - 2) * 0.95;
  const fwd = 0.9 - 0.18 * Math.abs(i - 2);
  return { p: add3(add3(add3(liuEye, scale3(rHer, lat)), scale3(dHer, fwd)), [0, 0, 1 + 0.22 * (2 - Math.abs(i - 2)) - 0.15 * (i % 2)]), t: summonT + spawnOrder.indexOf(i) * 0.06 };
});
// 扑下去：二次贝塞尔（出生点 → 侧上方的控制点 → 他跳上来碰头的那一点，五只错开），加速到 14 米/秒左右
const vexTarget = (i: number): V3 => add3(add3(meetPoint, scale3(rHer, (i - 2) * 0.55)), [0, 0, (i % 2) * 0.5 - 0.2 + (i === 2 ? 0.3 : 0)]);
const vexCharge0 = (i: number) => chargeT + spawnOrder.indexOf(i) * 0.07;
const vexArrive = (i: number) => meetA + 0.05 + Math.abs(i - 2) * 0.12;
const bez = (p0: V3, c: V3, p1: V3, u: number): V3 => add3(add3(scale3(p0, (1 - u) * (1 - u)), scale3(c, 2 * u * (1 - u))), scale3(p1, u * u));
const vexCtrl = (i: number): V3 => add3(lerpV(vexSpawn[i].p, vexTarget(i), 0.45) as V3, add3(scale3(rHer, (i - 2) * 1.6), [0, 0, 2.2]));
/** 第 i 只恼鬼在本段动作秒 a 的位置（6-拆恼鬼 接着用：拿 endA + 那一段的动作秒来查） */
export const vexPathAt = (i: number, a: number): V3 => {
  const sp = vexSpawn[i];
  if (a < vexCharge0(i)) return add3(sp.p, [0, 0, 0.12 * Math.sin((a - sp.t) * 5 + i)]);
  const u = Math.min(1.15, win(a, vexCharge0(i), vexArrive(i)) ** 2.2 * (a > vexArrive(i) ? 1 + (a - vexArrive(i)) / (vexArrive(i) - vexCharge0(i)) : 1));
  return bez(sp.p, vexCtrl(i), vexTarget(i), u);
};
const vexesAt = (t: number): VexState[] =>
  vexSpawn.flatMap((sp, i) => {
    if (t < sp.t) return [];
    const p = vexPathAt(i, t);
    const q = vexPathAt(i, t + 0.03);
    const moving = dist3(p, q) > 0.005;
    const face = moving ? yawFromTo(p, q) : yawFromTo(p, liFeet);
    const pitch = moving ? (Math.atan2(q[2] - p[2], Math.hypot(q[0] - p[0], q[1] - p[1])) * 180) / Math.PI : -20;
    return [{ p, yaw: face + 180, charging: t >= vexCharge0(i) - 0.25, headPitch: -pitch * 0.6 }];
  });

// ---------- 振动：撞拱门（拱脚下 x −839、−838 那两格没有羊毛，走廊里的感测体听得见） ----------
const archHit = G4(-833.6, -43.6, 211.5);
const archPulseFrom = G4(-838.5, -44.5, 211.5);
const cellMidG = ([x, y, z]: BlockPos): V3 => G4(x + 0.5, y + 0.5, z + 0.5);
const archFromA = archA + 5 / 18; // 撞到 x −838.5 那一刻
const pulses = ([[-840, -49, 210], [-841, -48, 213]] as BlockPos[]).map((sensor) => ({ t: archFromA + Math.floor(dist3(archPulseFrom, cellMidG(sensor))) / 20, sensor, source: archPulseFrom }));

export const times = { archA, hpStopA, liuStopA, castT0, summonT, chargeT, crouchT, leap: leap.t0, meetA, endA, leaps: hpLeaps.map((l) => l.land) };

const hpAt = (t: number) => huangPanAt(t).pose.loc as V3;
const gapLand = hpLeaps[2].land;
export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  vexes: vexesAt,
  shots: [
    // 跳豁口：南边高一点贴着跟（高台南沿有一排垛口），他跑出高台西头、一跃跳过没顶的豁口，落上北墙顶的羊毛（不出声）
    { name: '跳豁口', t0: 0, t1: gapLand + 0.1, cam: trackShot(hpAt, [0.8, -3.6, 1.7], [-2.8, 0, 0.5], 22, 0.06) },
    // 撞拱：右后方高一点跟着他上墙顶（看得见整座拱门），他一肩撞进拱门东柱，停的那几帧就在这一镜（碎块往前炸）
    { name: '撞拱', t0: gapLand + 0.1, t1: archA + 0.16, cam: trackShot(hpAt, [4.2, -1.6, 2.2], [-3.5, 0, 0.6], 28, 0.06) },
    // 穿拱：拱门西边走道南沿迎着他，他从西柱炸出来、擦着镜头冲过去（墙顶上的碎块迎面飞）
    { name: '穿拱', t0: archA + 0.16, t1: archA + 0.62, cam: dollyShot(archA + 0.16, archA + 0.62, { pos: G4(-848.8, -42.4, 212.7), tgt: G4(-838.8, -43.6, 211.5), lens: 24 }, { pos: G4(-849.0, -42.5, 212.75), tgt: G4(-844.8, -43.5, 211.6), lens: 24 }) },
    // 墙顶：走道西头迎着他，他沿墙顶冲过来、刹住，转头往场子里看
    { name: '墙顶', t0: archA + 0.62, t1: hpStopA + 0.3, cam: dollyShot(archA + 0.62, hpStopA + 0.3, { pos: G4(-862.3, -43.7, 211.4), tgt: G4(-846.0, -44.0, 211.6), lens: 26 }, { pos: G4(-862.0, -43.8, 211.5), tgt: G4(-858.6, -43.6, 211.8), lens: 30 }) },
    // 他：黄叛眼里看下去（长焦），20 米外高台前沿，他站在一块羊毛上抬头看着他们
    { name: '李樱', t0: hpStopA + 0.3, t1: hpStopA + 1.55, cam: (t) => {
      const k = smoothstep01(win(t, hpStopA + 0.3, hpStopA + 1.55));
      // 机位放在他脸前 0.6 米（放在眼睛那一点就在头模里面）
      const tgt = add3(liFeet, [0, 0, 0.95]);
      const eye = add3(hpStopAt, [0, 0, 1.62]);
      return { pos: add3(eye, scale3(norm3(sub3(tgt, eye)), 0.6)), tgt, lens: lerp(85, 110, k) };
    } },
    // 近他：他正面近景，平静地抬眼（刘心忠这时跟上来）
    { name: '近李樱', t0: hpStopA + 1.55, t1: castT0 + 0.25, cam: dollyShot(hpStopA + 1.55, castT0 + 0.25, { pos: add3(add3(liFeet, scale3(norm3([pursuers[0] - liFeet[0], pursuers[1] - liFeet[1], 0]), 2.5)), [0, 0, 1.25]), tgt: add3(liFeet, [0, 0, 1.55]), lens: 40 }, { pos: add3(add3(liFeet, scale3(norm3([pursuers[0] - liFeet[0], pursuers[1] - liFeet[1], 0]), 2.2)), [0, 0, 1.3]), tgt: add3(liFeet, [0, 0, 1.6]), lens: 44 }) },
    // 召：墙顶外侧半空、比他低一点往上看，他举杖，五只恼鬼一只只冒出来
    { name: '召', t0: castT0 + 0.25, t1: chargeT + 0.55, cam: dollyShot(castT0 + 0.25, chargeT + 0.55, { pos: add3(add3(liuFeetEnd, scale3(dHer, 3.0)), add3(scale3(rHer, -1.2), [0, 0, 0.5])), tgt: add3(liuEye, [0, 0, 0.6]), lens: 22 }, { pos: add3(add3(liuFeetEnd, scale3(dHer, 3.4)), add3(scale3(rHer, -1.4), [0, 0, 0.3])), tgt: add3(liuEye, [0, 0, 0.9]), lens: 21 }) },
    // 扑：他右肩后往上看，五只恼鬼举着剑从墙头扑下来、越来越大
    { name: '扑', t0: chargeT + 0.55, t1: crouchT + 0.1, cam: (t) => {
      const swarm = scale3(vexSpawn.reduce((acc, _, i) => add3(acc, vexPathAt(i, t)), [0, 0, 0] as V3), 1 / VEX_N);
      const away = norm3([liFeet[0] - pursuers[0], liFeet[1] - pursuers[1], 0]);
      const right: V3 = [away[1], -away[0], 0];
      return { pos: add3(add3(liFeet, scale3(away, 1.3)), add3(scale3(right, -0.45), [0, 0, 1.55])), tgt: lerpV(swarm, add3(liFeet, [0, 0, 1.6]), 0.2) as V3, lens: 26 };
    } },
    // 迎：他身后贴着台面往上看，他压腿、一跃冲进扑下来的恼鬼堆，镜头跟着往上抬
    { name: '迎', t0: crouchT + 0.1, t1: 99, cam: (t) => {
      const away = norm3([liFeet[0] - pursuers[0], liFeet[1] - pursuers[1], 0]);
      const me = add3(liYingAt(t - 0.05).pose.loc as V3, [0, 0, 1.2]);
      return { pos: add3(add3(liFeet, scale3(away, 3.0)), [0, 0, 0.5]), tgt: lerpV(meetPoint, me, 0.72) as V3, lens: 18 };
    } },
  ],
  stops,
  hits: [
    { t: archA, at: archHit, kind: 'wall', strength: 2.4, dir: [-1, 0, 0.1] },
  ],
  breaks: [{ t: archA, kind: 'capsule', from: G4(-833.3, -43.6, 211.5), to: G4(-841.6, -43.6, 211.5), t1: archA + 8.3 / 18, radius: 1.15, height: 2.6, push: [-1, 0, 0.2], seed: 41, maxDebris: 22, smoke: 0.5 }],
  pulses,
  wool: [{ t: 1.2, cell: platWool }],
};
