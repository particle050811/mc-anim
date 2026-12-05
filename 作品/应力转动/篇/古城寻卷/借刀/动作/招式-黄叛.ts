// 黄叛的招式（左手弓，弓前的鼓风机是特效那一路的事）：0.3 秒快拉快放、跑着射（同一招只盖上身）、跳起后空翻射、近距离连射三箭、弓身格挡、前蹬、侧闪翻滚。
// 拉弓照原版 BOW_AND_ARROW 再加肘：左臂（持弓）伸直指着目标，右臂抬平、绕自身转 90°（armRRoll −90）让前臂横着往回折，肘折到 150° 手到下巴；
//   胸往右拧 30°（左肩朝目标，半侧身，YSM use_offhand:bow 是 64～75°，跑着射时拧得更多），头转回来看着目标。
// 指向：aimYaw 目标在身子朝向的左边多少度、aimPitch 往上多少度（世界里）；手臂角按当时的前倾换算（armFor），翻跟头倒着也指得准。
// 节奏照 Linker skill，数是 Agent 取的。弓拉到几成（bow.pull）给 弓.tsx 的 bowTextureFor 换贴图，放箭那一帧 pull 归 0（hits 就是放箭的时刻）。
import { clamp } from '@engine/core/数学.ts';
import { poses } from './姿势库.ts';
import { legsTo } from './跑跳.ts';
import { f, move, scalarTrack, type BowAim, type Move } from './招式.ts';

/** 手臂相对躯干的角：要让手臂在世界里指向仰角 elev（度，往上为正、0 平）、躯干前倾 pitch（负 = 前倾）时 */
export const armFor = (elev: number, pitch: number) => 90 + elev - pitch;

type Aim = { aimYaw?: number; aimPitch?: number };
// 半侧身的拧：左肩朝目标。目标偏左越多胸拧回来越多，最多 ±70°
const chestTwist = (aimYaw: number) => clamp(aimYaw - 30, -70, 70);

/** 拉弓的上身（pull 0～1 = 搭箭 → 拉满）：pitch 是当时的前倾 */
export const drawPose = (pull: number, aim: Aim = {}, pitch = -6) => {
  const yaw = aim.aimYaw ?? 0;
  const tw = chestTwist(yaw);
  const arm = armFor(aim.aimPitch ?? 0, pitch);
  return {
    twist: tw, headYaw: yaw - tw, headPitch: (aim.aimPitch ?? 0) - pitch * 0.5,
    armL: arm, armLYaw: yaw - tw, armLRoll: 0, elbowL: 4,
    armR: arm - 2, armRYaw: yaw - tw - 6 + 14 * pull, armRRoll: -90, elbowR: 80 + 70 * pull,
  };
};

/**
 * 快拉快放：5 帧抬弓搭箭、8 帧拉满（pull 0.15 → 1）、第 14 帧放箭（0.23 秒，连收不过 0.3 秒），右手往后一甩、左臂一顿，第 18 帧就能接下一招。
 * 跑着射就是同一招用 applyMove 的 mask 'upper' 盖在疾跑上（腿照跑，aimYaw 给目标在侧面多少度）。
 */
export const bowShot = (t0: number, aim: Aim = {}, o: { draw?: number } = {}): Move => {
  const raise = t0 + f(5);
  const full = raise + (o.draw ?? f(8));
  const release = full + f(1);
  const tw = chestTwist(aim.aimYaw ?? 0);
  const pullAt = scalarTrack([[t0, 0], [raise, 0.15], [full, 1, 2]]);
  return move({
    name: '快拉快放', t0,
    keys: [
      { t: t0, pose: { ...poses.rest }, ease: 'out' },
      { t: raise, pose: { ...drawPose(0, aim), pitch: -6, legR: 18, kneeR: 22, legL: -12, kneeL: 16, legRRoll: -6, legLRoll: -8 }, ease: 'inOut' },
      { t: full, pose: { ...drawPose(1, aim) }, ease: 'out' },
      { t: release + f(3), pose: { armRYaw: (aim.aimYaw ?? 0) - tw + 34, elbowR: 162, armRRoll: -96, armL: armFor(aim.aimPitch ?? 0, -6) - 5 }, ease: 'snap' },
      { t: release + f(10), pose: { armR: 60, armRYaw: 0, armRRoll: -20, elbowR: 70 }, ease: 'inOut' },
      { t: release + f(18), pose: { ...poses.rest, twist: 0, headYaw: 0, armLYaw: 0, armRYaw: 0 }, ease: 'inOut' },
    ],
    hits: [release], cancel: release + f(4), end: release + f(18),
    bow: (t): BowAim => ({ pull: t < release ? pullAt(t) : 0, nocked: t >= raise && t < release }),
  });
};
/** 跑着射：bowShot 的别名，叠在疾跑上用 applyMove(…, { mask: 'upper' }) */
export const runningShot = bowShot;

/**
 * 跳起后空翻射：蹲 6 帧一蹬，往后上跳（root：升 2.6 米、退 2.8 米），往后翻一整圈（pitch 0 → 360，第 26 帧翻到 175° 头朝下），
 * 倒着的那一刻（第 26 帧）对前下方 aimDown 度放箭，第 52 帧落地屈膝、76 帧站好。
 */
export const backflipShot = (t0: number, o: { aimDown?: number } = {}): Move => {
  const [launch, shoot, land] = [t0 + f(6), t0 + f(26), t0 + f(52)];
  const elev = -(o.aimDown ?? 35);
  const tuck = { legR: 100, kneeR: 120, legL: 96, kneeL: 124 };
  const aimArm = (p: number) => armFor(elev, p);
  return move({
    name: '后空翻射', t0,
    keys: [
      { t: t0, pose: { ...poses.rest }, ease: 'out' },
      { t: launch, pose: { ...legsTo(-25, [2, 7.8], [-2, 8]), armR: -50, armL: -40, elbowR: 30, elbowL: 20, headPitch: 20, ground: 1 }, ease: 'inOut' },
      { t: t0 + f(8), pose: { pitch: 0, legR: 10, kneeR: 10, legL: -6, kneeL: 8, armR: 150, armL: 150, ground: 0 }, ease: 'snap' },
      { t: t0 + f(16), pose: { pitch: 110, ...tuck, ...drawPose(0.3, { aimPitch: elev }, 110), armL: aimArm(110), armR: aimArm(110) - 2 }, ease: 'linear' },
      { t: shoot - f(1), pose: { pitch: 172, ...tuck, ...drawPose(1, { aimPitch: elev }, 172), armL: aimArm(172), armR: aimArm(172) - 2 }, ease: 'linear' },
      { t: shoot + f(3), pose: { pitch: 190, armR: aimArm(190) + 20, elbowR: 160, armRYaw: 0, legR: 70, kneeR: 90, legL: 60, kneeL: 100 }, ease: 'snap' },
      { t: t0 + f(40), pose: { pitch: 300, legR: 60, kneeR: 50, legL: 40, kneeL: 60, armR: 120, armRRoll: -40, elbowR: 30, armL: 110, armLRoll: -40, elbowL: 20, twist: 0, headYaw: 0, armLYaw: 0 }, ease: 'inOut' },
      // 前倾写在 legsTo 后面：legsTo 自带 pitch −16，盖在 344 上会让身子倒着转一整圈
      { t: land, pose: { ...legsTo(-16, [2, 10.5], [-2, 10.8]), pitch: 344, ground: 1 }, ease: 'inOut' },
      { t: land + f(6), pose: { pitch: 328, legR: 72, kneeR: 104, legL: 60, kneeL: 100, armR: 50, armL: 60, headPitch: 30 }, ease: 'snap' },
      { t: land + f(24), pose: { ...poses.rest, pitch: 354 }, ease: 'inOut' },
    ],
    hits: [shoot], cancel: land + f(8), end: land + f(24), air: [launch, land],
    bow: (t) => ({ pull: t >= t0 + f(14) && t < shoot ? Math.min(1, (t - (t0 + f(14))) / f(10)) : 0, nocked: t >= t0 + f(12) && t < shoot }),
    root: (t) => ({ fwd: scalarTrack([[launch, 0], [land, -2.8, 0]])(t), side: 0, up: scalarTrack([[launch, 0], [shoot, 2.6, 2], [land, 0, 3]])(t), spin: 0 }),
  });
};

/** 近距离连射三箭：每箭 10 帧（6 帧搭拉、第 7 帧放、3 帧回），箭与箭之间往左、往右横挪一步（root.side），目标方向 aimYaws 三个 */
export const pointBlankTriple = (t0: number, o: { aimYaws?: readonly [number, number, number] } = {}): Move => {
  const yaws = o.aimYaws ?? [0, 18, -14];
  const starts = [t0, t0 + f(10), t0 + f(20)];
  const releases = starts.map((s) => s + f(7));
  const keys = starts.flatMap((s, i) => [
    { t: s + f(2), pose: { ...drawPose(0.1, { aimYaw: yaws[i] }), pitch: -10, legR: 24, kneeR: 34, legL: -14, kneeL: 26 }, ease: 'out' as const },
    { t: s + f(6), pose: { ...drawPose(1, { aimYaw: yaws[i] }) }, ease: 'out' as const },
    { t: s + f(9), pose: { armRYaw: yaws[i]! - chestTwist(yaws[i]!) + 30, elbowR: 160 }, ease: 'snap' as const },
  ]);
  const end = releases[2]! + f(16);
  return move({
    name: '连射三箭', t0,
    keys: [{ t: t0, pose: { ...poses.rest }, ease: 'out' }, ...keys, { t: end, pose: { ...poses.rest, twist: 0, headYaw: 0, armLYaw: 0, armRYaw: 0 }, ease: 'inOut' }],
    hits: releases, cancel: releases[2]! + f(4), end,
    bow: (t) => {
      const i = starts.findIndex((s, k) => t >= s && t < (starts[k + 1] ?? Infinity));
      if (i < 0) return { pull: 0, nocked: false };
      const s = starts[i]!;
      const r = releases[i]!;
      return { pull: t < r ? Math.min(1, Math.max(0, (t - s - f(1)) / f(5))) : 0, nocked: t >= s + f(1) && t < r };
    },
    root: (t) => ({ fwd: 0, side: scalarTrack([[releases[0]!, 0], [starts[1]! + f(3), -0.6, 2], [releases[1]!, -0.6], [starts[2]! + f(3), 0.4, 2]])(t), up: 0, spin: 0 }),
  });
};

/** 弓身格挡：挨打那一刻 impact 前 6 帧两手横举弓（左手弓把、右手上梢），一磕身子后仰、膝更弯（3 帧），16 帧缓过来 */
export const bowBlock = (impact: number): Move => {
  const t0 = impact - f(6);
  return move({
    name: '弓身格挡', t0,
    keys: [
      { t: t0, pose: { ...poses.rest }, ease: 'out' },
      { t: impact - f(1), pose: { ...legsTo(-6, [2.5, 10.4], [-3, 10.6]), armL: 112, armLRoll: 10, armLYaw: -24, elbowL: 30, armR: 112, armRRoll: 10, armRYaw: 24, elbowR: 30, twist: 0, headPitch: 10 }, ease: 'snap' },
      { t: impact + f(3), pose: { ...legsTo(8, [3, 9.6], [-3.5, 9.8]), elbowL: 70, elbowR: 70, armL: 104, armR: 104, headPitch: 22 }, ease: 'snap' },
      { t: impact + f(16), pose: { ...poses.rest }, ease: 'inOut' },
    ],
    hits: [impact], cancel: impact + f(8), end: impact + f(16),
    root: (t) => ({ fwd: scalarTrack([[impact, 0], [impact + f(5), -0.35, 2]])(t), side: 0, up: 0, spin: 0 }),
  });
};

/** 侧闪翻滚：4 帧转身朝要闪的那边（dir），往那边扑出去团身滚一圈（pitch −360，18 帧），滚出 2.6 米蹲起，再转回来朝着原来的方向（第 30 帧），能接着拉弓。滚的那段按最低处贴地（settle 段） */
export const sideRoll = (t0: number, dir: 'L' | 'R'): Move => {
  const s = dir === 'L' ? 1 : -1;
  const tuck = { legR: 125, kneeR: 145, legL: 120, kneeL: 148, armR: 70, armRRoll: 22, elbowR: 118, armL: 72, armLRoll: 24, elbowL: 120, headPitch: -32, ground: 0 };
  return move({
    name: '侧闪翻滚', t0,
    keys: [
      { t: t0 + f(4), pose: { ...legsTo(-35, [2, 8.4], [-2, 8.6]), armR: 80, armL: 80, elbowR: 30, elbowL: 30, ground: 1 }, ease: 'snap' },
      { t: t0 + f(8), pose: { pitch: -110, ...tuck, legR: 70, kneeR: 80, legL: 60, kneeL: 76 }, ease: 'inOut' },
      { t: t0 + f(14), pose: { pitch: -210, ...tuck }, ease: 'linear' },
      { t: t0 + f(20), pose: { pitch: -310, ...tuck }, ease: 'linear' },
      { t: t0 + f(26), pose: { pitch: -372, legR: 90, kneeR: 120, legL: 10, kneeL: 110, armR: 40, armL: 60, elbowR: 60, elbowL: 40, headPitch: 10, ground: 0 }, ease: 'out' },
      { t: t0 + f(34), pose: { pitch: -366, legR: 50, kneeR: 90, legL: -10, kneeL: 100, ...drawPose(0, {}, -6), ground: 0 }, ease: 'inOut' },
    ],
    hits: [t0 + f(8)], cancel: t0 + f(28), end: t0 + f(34), settle: [t0 + f(4), t0 + f(34)],
    root: (t) => ({
      fwd: 0,
      side: -s * scalarTrack([[t0 + f(4), 0], [t0 + f(8), 0.4], [t0 + f(24), 2.4, 0], [t0 + f(28), 2.6, 2]])(t),
      up: 0,
      spin: scalarTrack([[t0, 0], [t0 + f(4), 90 * s, 2], [t0 + f(24), 90 * s], [t0 + f(30), 0, 1]])(t),
    }),
  });
};
