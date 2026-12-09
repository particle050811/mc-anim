// 古城借刀第三版的跑、跳、落地：起跑、急刹、急转、起跳、腾空、落地（屈膝卸力、超级英雄落地、前滚翻）、蹬墙、翻越，李樱拿刀疾跑。纯函数。
// 疾跑的步态在 库/角色/疾跑.ts；这里是接在步态前后、中间的那几下（用户 12-02「移动方式还是竞走？」，第三版要 20～40 米/秒的爆发式移动：一下冲过去、刹住、再冲）。
// 着地的姿势用两节腿反解摆（footIK：脚底在髋前、髋下多少像素），ground 1 由骨架让最低的脚贴地；跪、滚这些不是脚着地的标 settle 段，编排用 着地.ts 的 settle 贴地。
// 节奏照 Linker skill（预备 6～15 帧、出手 4～6 帧）；冲刺 2～3 帧加到全速、到位前急刹（记忆 fight-choreography.md）。数都是 Agent 取的，用户没看过。
import { footIK, pxToM, sprintDuty, sprintState, type SprintOpts } from '@库/角色/疾跑.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { clamp, clamp01 } from '@engine/core/数学.ts';
import type { Joints } from './关键帧.ts';
import type { BladeAim } from './姿势库.ts';
import { f, move, scalarTrack, type Move, type RootOffset } from './招式.ts';

type Pose = Partial<Joints>;
/** 两条腿按脚底位置摆：R、L 是脚底在髋前、髋下多少像素（世界竖直里量），pitch 是这时的前倾（负 = 往前） */
export const legsTo = (pitch: number, r: readonly [number, number], l: readonly [number, number]): Pose => {
  const a = footIK(r[0], r[1]);
  const b = footIK(l[0], l[1]);
  return { pitch, legR: a.thigh - pitch, kneeR: a.knee, legL: b.thigh - pitch, kneeL: b.knee };
};
/** 一条腿按世界里的大腿角、膝弯给（换成相对躯干的） */
const legW = (pitch: number, side: 'R' | 'L', thighWorld: number, knee: number): Pose => (side === 'R' ? { legR: thighWorld - pitch, kneeR: knee } : { legL: thighWorld - pitch, kneeL: knee });

type H = { height?: number };

// ======================= 起跑 =======================
/**
 * 起跑：压低蓄力（gather，默认 9 帧）→ 一蹬（push，4 帧）。launch 是蹬出去那一刻，之后交给疾跑步态：
 * 编排从 launch 起按 `startCycles(v)` 接周期数（蹬地的左腿正好在蹬离地、右腿抬到最高），速度 2～3 帧加满。
 */
export const sprintStart = (t0: number, o: { gather?: number; push?: number } = {}) => {
  const gather = o.gather ?? f(9);
  const push = o.push ?? f(4);
  const launch = t0 + gather + push;
  const coil: Pose = {
    ...legsTo(-42, [3, 7.6], [-5, 7.6]),
    armR: -40, armRRoll: -6, elbowR: 70, armL: 35, armLRoll: 10, elbowL: 92,
    twist: -12, headPitch: 34, headYaw: 6, ground: 1, squash: 1,
  };
  const drive: Pose = {
    pitch: -45, ...legW(-45, 'R', 72, 112), ...legW(-45, 'L', -42, 6),
    armL: 88, armLRoll: 12, elbowL: 100, armR: -72, armRRoll: -4, elbowR: 75,
    twist: -16, headPitch: 40, headYaw: 0, ground: 0.4,
  };
  const m = move({
    name: '起跑', t0,
    keys: [
      { t: t0, pose: { pitch: -10, twist: 0, headYaw: 0, ground: 1 }, ease: 'out' },
      { t: t0 + gather, pose: coil, ease: 'inOut' },
      { t: launch, pose: drive, ease: 'snap' },
    ],
    hits: [launch], cancel: launch, end: launch + f(4),
    root: (t) => ({ fwd: scalarTrack([[t0, 0], [t0 + gather, -0.12], [launch, 0, 0]])(t), side: 0, up: 0, spin: 0 }),
  });
  /** 接疾跑：launch 那一刻的周期数（取小数部分即可） */
  const startCycles = (v: number, cadence?: number, height?: number) => sprintDuty(v, cadence, height) + 0.5;
  return { ...m, launch, startCycles };
};

// ======================= 急刹 =======================
/** 急刹：右脚往前一伸脚跟铲地、左腿蹲下、身子后仰、两手往前张开（plant 那一刻起铲地，slide 秒后起身，recover 秒回到架势）。位移、减速由编排给 */
export const skidStop = (t0: number, o: { slide?: number; recover?: number; side?: 'R' | 'L' } = {}) => {
  const slide = o.slide ?? f(14);
  const recover = o.recover ?? f(16);
  const lean = 16;
  const front = o.side === 'L' ? 'L' : 'R';
  const legsSkid = (h: number): Pose => {
    const p = legsTo(lean, front === 'R' ? [8.8, h] : [1, h], front === 'R' ? [1, h] : [8.8, h]);
    return { ...p, legRRoll: -6, legLRoll: -6 };
  };
  const brace: Pose = {
    ...legsSkid(7.5), armR: 75, armRRoll: -35, elbowR: 30, armL: 95, armLRoll: -50, elbowL: 20,
    twist: front === 'R' ? -8 : 8, headPitch: -12, ground: 1,
  };
  const m = move({
    name: '急刹', t0,
    keys: [
      { t: t0 - f(2), pose: { pitch: -10 }, ease: 'linear' },
      { t: t0 + f(3), pose: brace, ease: 'snap' },
      { t: t0 + slide, pose: { ...legsSkid(7), armR: 68, armL: 88 }, ease: 'inOut' },
      { t: t0 + slide + recover, pose: { pitch: -6, legR: 14, kneeR: 24, legL: -4, kneeL: 18, legRRoll: -6, legLRoll: -8, armR: 40, armRRoll: -6, elbowR: 40, armL: 30, armLRoll: -8, elbowL: 50, twist: 0, headPitch: 4 }, ease: 'inOut' },
    ],
    hits: [t0], cancel: t0 + slide, end: t0 + slide + recover,
  });
  return m;
};

// ======================= 急转 =======================
/** 弯里往里倒多少度（正 = 往左倒）：速度 v 米/秒、转向角速度 yawRate 度/秒（正 = 往左拐）。照离心力往夸张里取，最多 45° */
export const bankForTurn = (v: number, yawRate: number) => 45 * Math.tanh((v * yawRate * (Math.PI / 180)) / 40);

/**
 * 急转（切向）：外侧脚往外一撑（plant），身子往弯里倒、胸和头先转过去，一蹬（push）转到新方向。
 * dir 往哪边拐、angle 拐多少度；root.spin、root.bank 给转身和侧倾（侧倾用 库/角色/侧倾.tsx 的 Banked，绕脚底）。
 */
export const cutTurn = (t0: number, dir: 'L' | 'R', angle = 90, o: { plant?: number; push?: number } = {}) => {
  const plant = o.plant ?? f(4);
  const push = o.push ?? f(5);
  const s = dir === 'L' ? 1 : -1;
  const outer = dir === 'L' ? 'R' : 'L';
  const lean = -24;
  const plantPose: Pose = {
    pitch: lean,
    ...(outer === 'R' ? { ...legW(lean, 'R', 18, 46), legRRoll: -32, ...legW(lean, 'L', 52, 96) } : { ...legW(lean, 'L', 18, 46), legLRoll: -32, ...legW(lean, 'R', 52, 96) }),
    twist: 26 * s, headYaw: 40 * s,
    armR: dir === 'L' ? 46 : -28, armRRoll: dir === 'L' ? -42 : -6, elbowR: 70,
    armL: dir === 'L' ? -28 : 46, armLRoll: dir === 'L' ? -6 : -42, elbowL: 70,
    ground: 1,
  };
  const pushPose: Pose = {
    pitch: -30,
    ...(outer === 'R' ? { ...legW(-30, 'R', -30, 10), legRRoll: -12, ...legW(-30, 'L', 70, 110) } : { ...legW(-30, 'L', -30, 10), legLRoll: -12, ...legW(-30, 'R', 70, 110) }),
    twist: 6 * s, headYaw: 6 * s, ground: 0.4,
  };
  const spin = scalarTrack([[t0, 0], [t0 + plant * 0.5, angle * 0.15 * s], [t0 + plant + push, angle * s, 2]]);
  const bank = scalarTrack([[t0 - f(2), 0], [t0 + plant, 32 * s, 2], [t0 + plant + push + f(4), 0]]);
  return move({
    name: '急转', t0,
    keys: [
      { t: t0, pose: plantPose, ease: 'snap' },
      { t: t0 + plant + push, pose: pushPose, ease: 'snap' },
    ],
    hits: [t0], cancel: t0 + plant + push, end: t0 + plant + push + f(4),
    root: (t) => ({ fwd: 0, side: 0, up: 0, spin: spin(t), bank: bank(t) }),
  });
};

// ======================= 起跳、腾空 =======================
/** 腾空时的几种形：团身（翻跟头，上身往前卷、同 姿势库 poses.tuck）、跨步（跳远那样一前一后）、舒展、下落（腿往下探、手张开找平衡）。
 *  手都举过水平，roll 正才是往外张（见 姿势库.ts 文件头） */
export const airPoses = {
  tuck: { pitch: -26, headPitch: 6, legR: 120, kneeR: 104, legL: 108, kneeL: 108, legRRoll: -10, legLRoll: -10, armR: 48, armRRoll: 10, elbowR: 104, armL: 56, armLRoll: 12, elbowL: 98, ground: 0 },
  stride: { pitch: -12, headPitch: 14, legR: 82, kneeR: 40, legL: -18, kneeL: 92, armR: -30, armRRoll: -10, elbowR: 40, armL: 140, armLRoll: 18, elbowL: 30, twist: -10, ground: 0 },
  spread: { pitch: 6, headPitch: 10, legR: 30, kneeR: 40, legL: -20, kneeL: 30, armR: 104, armRRoll: 38, elbowR: 24, armL: 114, armLRoll: 46, elbowL: 18, ground: 0 },
  fall: { pitch: -8, headPitch: -6, legR: 36, kneeR: 34, legL: 22, kneeL: 26, armR: 118, armRRoll: 30, elbowR: 26, armL: 124, armLRoll: 34, elbowL: 24, ground: 0 },
} satisfies Record<string, Pose>;

/**
 * 起跳：左脚落下一撑（plant 4 帧）、两腿一齐一压（右脚不悬在身后：真人蹲跳两腿一齐蹲，.agents/memory/画面/方块人姿势.md）、蹬直（push 4 帧），右膝往上顶、两臂往上甩。launch 起人离地（ground 0），之后接腾空的形。
 * armSwing 两臂从身后往前上甩的幅度（1 = 甩到 165°/155° 举过头顶，默认；0.4 上下只甩到身前斜下）：往下跳、平着跃过去的别举过头顶（用户 12-05 第 8 条嫌诡异）
 */
export const jumpTakeoff = (t0: number, o: { plant?: number; push?: number; armSwing?: number } = {}) => {
  const plant = o.plant ?? f(4);
  const push = o.push ?? f(4);
  const launch = t0 + plant + push;
  const swing = clamp(o.armSwing ?? 1, 0, 1);
  // 两手微微往外张 10°：举过水平 roll 正才是往外（见 姿势库.ts 文件头）
  const outRoll = (arm: number) => (arm > 90 ? 10 : -10);
  return {
    ...move({
      name: '起跳', t0,
      keys: [
        { t: t0, pose: { pitch: -8, ...legW(-8, 'L', 28, 22), ...legW(-8, 'R', 24, 28), armR: -55, armL: -60, elbowR: 40, elbowL: 40, armRRoll: -8, armLRoll: -8, ground: 1 }, ease: 'out' },
        { t: t0 + plant, pose: { pitch: -12, ...legW(-12, 'L', 18, 48), ...legW(-12, 'R', 14, 52), armR: -70, armL: -72 }, ease: 'inOut' },
        { t: launch, pose: { pitch: -14, ...legW(-14, 'L', -18, 6), ...legW(-14, 'R', 85, 105), armR: -70 + 235 * swing, armL: -72 + 227 * swing, elbowR: 35, elbowL: 35, armRRoll: outRoll(-70 + 235 * swing), armLRoll: outRoll(-72 + 227 * swing), headPitch: 22, ground: 0 }, ease: 'snap' },
      ],
      hits: [launch], cancel: launch, end: launch + f(4), air: [launch, Infinity],
    }),
    launch,
  };
};

// ======================= 落地 =======================
/** 屈膝卸力：落地（t0）前两腿往下探，落地后 5 帧蹲到最深（膝 110° 上下、身子前折），再站起（28 帧回到架势） */
export const landAbsorb = (t0: number, o: { depth?: number } = {}) => {
  const d = clamp(o.depth ?? 1, 0, 1.4);
  const deep = 10 - 3.6 * d;
  return move({
    name: '落地-卸力', t0,
    keys: [
      { t: t0 - f(3), pose: { ...airPoses.fall }, ease: 'inOut' },
      { t: t0, pose: { ...legsTo(-12, [2.5, 11.2], [-1.5, 11.4]), armR: 100, armL: 104, ground: 1 }, ease: 'linear' },
      { t: t0 + f(5), pose: { ...legsTo(-38, [2, deep], [-1, deep]), armR: 52, armRRoll: -18, elbowR: 30, armL: 56, armLRoll: -22, elbowL: 34, headPitch: 32 }, ease: 'snap' },
      { t: t0 + f(10), pose: { ...legsTo(-34, [2, deep + 0.6], [-1, deep + 0.6]) }, ease: 'inOut' },
      { t: t0 + f(28), pose: { pitch: -6, legR: 14, kneeR: 24, legL: -4, kneeL: 18, armR: 40, armRRoll: -6, elbowR: 40, armL: 30, armLRoll: -8, elbowL: 50, headPitch: 4 }, ease: 'inOut' },
    ],
    hits: [t0], cancel: t0 + f(10), end: t0 + f(28),
  });
};

/**
 * 超级英雄落地：落地 3 帧砸成三点着地（右膝、右拳着地，左脚在前，身子折到 70°），头先低着、16 帧时猛地抬起看前方，40 帧起身、62 帧站好。
 * 落地起整招按最低处贴地（settle 段）。
 */
export const landHero = (t0: number) => {
  const impact: Pose = {
    pitch: -70, ...legW(-70, 'R', 0, 90), ...legW(-70, 'L', 60, 95), legLRoll: -8, legRRoll: 2,
    armR: 70, armRRoll: 4, elbowR: 5, armL: -50, armLRoll: -35, elbowL: 20, twist: -10, headPitch: 22, headYaw: 4, ground: 0,
  };
  return move({
    name: '落地-超级英雄', t0,
    keys: [
      { t: t0 - f(3), pose: { ...airPoses.fall, pitch: -20, ...legW(-20, 'R', 20, 30), ...legW(-20, 'L', 50, 60) }, ease: 'inOut' },
      { t: t0 + f(3), pose: impact, ease: 'snap' },
      { t: t0 + f(13), pose: { headPitch: 18 }, ease: 'inOut' },
      { t: t0 + f(17), pose: { headPitch: 72, armL: -42 }, ease: 'snap' },
      { t: t0 + f(40), pose: { ...impact, headPitch: 70, armL: -40 }, ease: 'inOut' },
      { t: t0 + f(62), pose: { pitch: -8, legR: 16, kneeR: 26, legL: -4, kneeL: 20, legLRoll: -6, legRRoll: -6, armR: 44, armRRoll: -8, elbowR: 40, armL: 30, armLRoll: -10, elbowL: 50, twist: 0, headPitch: 6, ground: 0 }, ease: 'inOut' },
    ],
    hits: [t0 + f(3)], cancel: t0 + f(30), end: t0 + f(62), settle: [t0, t0 + f(62)],
  });
};

/** 前滚翻：落地一蹲、往前扑、团身滚一圈（pitch −360°，21 帧）、蹲起，整招按最低处贴地（settle 段）。滚过去的路按不打滑算（团身半径 6 像素那一圈周长），快跑里滚的话编排的轨迹盖过它 */
export const landRoll = (t0: number, o: H = {}) => {
  const hgt = o.height ?? 1.875;
  const tuck: Pose = { legR: 125, kneeR: 145, legL: 120, kneeL: 148, armR: 70, armRRoll: 22, elbowR: 120, armL: 72, armLRoll: 24, elbowL: 118, headPitch: -32, twist: 0, ground: 0 };
  const rollLen = pxToM(2 * Math.PI * 6, hgt);
  const fwd = scalarTrack([[t0, 0], [t0 + f(4), 0.25], [t0 + f(22), 0.25 + rollLen, 0], [t0 + f(30), 0.45 + rollLen, 2]]);
  return move({
    name: '落地-前滚翻', t0,
    keys: [
      { t: t0, pose: { ...legsTo(-40, [2, 8.5], [-1, 8.5]), armR: 90, armL: 90, elbowR: 20, elbowL: 20, ground: 1 }, ease: 'out' },
      { t: t0 + f(4), pose: { pitch: -100, ...tuck, legR: 70, kneeR: 80, legL: 60, kneeL: 70, armR: 120, armL: 120 }, ease: 'inOut' },
      { t: t0 + f(10), pose: { pitch: -200, ...tuck }, ease: 'linear' },
      { t: t0 + f(16), pose: { pitch: -300, ...tuck }, ease: 'linear' },
      { t: t0 + f(22), pose: { pitch: -345, ...tuck, legR: 115, kneeR: 130, legL: 108, kneeL: 132, armR: 80, armL: 76, headPitch: 10 }, ease: 'out' },
      { t: t0 + f(30), pose: { pitch: -375, legR: 50, kneeR: 70, legL: 10, kneeL: 50, armR: 30, armL: 40, elbowR: 60, elbowL: 70, armRRoll: -6, armLRoll: -8, headPitch: 14, ground: 0 }, ease: 'inOut' },
    ],
    hits: [t0, t0 + f(10)], cancel: t0 + f(24), end: t0 + f(30), settle: [t0, t0 + f(30)],
    root: (t) => ({ fwd: fwd(t), side: 0, up: 0, spin: 0 }),
  });
};

// ======================= 蹬墙、翻越 =======================
/**
 * 蹬墙（墙在前面、右脚踩上去那一刻 t0）：右膝抬高、脚底平贴墙面，2 帧压缩（膝更弯、身子贴近墙），push（5 帧）蹬直，人往后弹开、半空转身 180°（root.spin），两手往上甩。
 * t0～push 编排用 着地.ts 的 pointAt 把右脚底钉在墙面上；腾空的弧线由编排给。
 */
export const wallKick = (t0: number, o: { turn?: number } = {}) => {
  const turn = o.turn ?? 180;
  const push = t0 + f(5);
  const spin = scalarTrack([[push - f(1), 0], [push + f(9), turn, 2]]);
  return {
    ...move({
      name: '蹬墙', t0,
      keys: [
        { t: t0 - f(5), pose: { pitch: -10, ...legW(-10, 'R', 70, 70), ...legW(-10, 'L', -20, 60), armR: -20, armRRoll: -8, elbowR: 40, armL: 50, armLRoll: -10, elbowL: 40, ground: 0 }, ease: 'inOut' },
        { t: t0, pose: { pitch: 6, ...legW(6, 'R', 112, 28), ...legW(6, 'L', -15, 70), armR: -30, armRRoll: -10, elbowR: 50, armL: 62, armLRoll: -12, elbowL: 36, headPitch: 22, ground: 0 }, ease: 'out' },
        { t: t0 + f(2), pose: { pitch: 2, ...legW(2, 'R', 124, 56), ...legW(2, 'L', -10, 84), armR: -42, armL: 40, headPitch: 26 }, ease: 'inOut' },
        { t: push, pose: { pitch: 14, ...legW(14, 'R', 96, 4), ...legW(14, 'L', -24, 40), armR: 150, armRRoll: 20, elbowR: 20, armL: 160, armLRoll: 24, elbowL: 20, headPitch: 34 }, ease: 'snap' },
        { t: push + f(9), pose: { ...airPoses.spread }, ease: 'inOut' },
      ],
      hits: [t0, push], cancel: push + f(4), end: push + f(10), air: [t0 - f(5), Infinity],
      root: (t) => ({ fwd: 0, side: 0, up: 0, spin: spin(t) }),
    }),
    push,
  };
};

/**
 * 翻越（kong vault）：t0 起跳，plant（6 帧）两手往前下探、按上墙顶，身子平着从两手上面过去、两腿收到胸前从两手间穿过，push（11 帧）推开，land（22 帧）落地。
 * plant～push 编排用 着地.ts 的 pointAt 把两手钉在墙顶上（手比墙前沿往里 0.15 米上下），之前、之后的弧线由编排接上。
 */
export const vault = (t0: number) => {
  const [plant, push, land] = [t0 + f(6), t0 + f(11), t0 + f(22)];
  return {
    ...move({
      name: '翻越', t0,
      keys: [
        { t: t0, pose: { pitch: -35, ...legW(-35, 'R', -30, 20), ...legW(-35, 'L', 60, 90), armR: 130, armL: 130, elbowR: 20, elbowL: 20, armRRoll: 6, armLRoll: 6, headPitch: 30, ground: 0 }, ease: 'out' },
        { t: plant, pose: { pitch: -75, ...legW(-75, 'R', -58, 34), ...legW(-75, 'L', -46, 50), armR: 120, armL: 120, elbowR: 6, elbowL: 6, armRRoll: 8, armLRoll: 8, headPitch: 58 }, ease: 'inOut' },
        { t: (plant + push) / 2, pose: { pitch: -58, ...legW(-58, 'R', 60, 112), ...legW(-58, 'L', 56, 116), armR: 58, armL: 58, elbowR: 4, elbowL: 4, headPitch: 46 }, ease: 'inOut' },
        { t: push, pose: { pitch: -38, ...legW(-38, 'R', 102, 136), ...legW(-38, 'L', 98, 138), armR: 8, armL: 10, elbowR: 6, elbowL: 6, armRRoll: 4, armLRoll: 4, headPitch: 34 }, ease: 'snap' },
        { t: t0 + f(16), pose: { pitch: -12, ...legW(-12, 'R', 48, 52), ...legW(-12, 'L', 36, 44), armR: 96, armRRoll: -30, elbowR: 20, armL: 104, armLRoll: -34, elbowL: 20, headPitch: 12 }, ease: 'inOut' },
        { t: land, pose: { ...airPoses.fall, pitch: -15, ...legW(-15, 'R', 25, 25), ...legW(-15, 'L', 18, 30), armR: 60, armL: 64 }, ease: 'inOut' },
      ],
      hits: [plant, push], cancel: t0 + f(18), end: land, air: [t0, land],
    }),
    plant, push, land,
  };
};

// ======================= 李樱拿刀疾跑 =======================
/**
 * 李樱拔了刀疾跑：身子压得更低（疾跑的 crouch 1：前倾多 8°、撑地屈膝多 14°），右手握刀拖在身后下方、手臂只小幅摆，左手照摆。
 * 刀的方向是身体坐标（bladeInHand）：往后下、刀尖往右外偏一点，跑起来离开腿。
 */
export const liYingBladeSprint = (loc: readonly number[], yaw: number, cycles: number, v: number, o: SprintOpts = {}): { pose: FigurePose; blade: BladeAim; stanceFoot: 'R' | 'L' | null } => {
  const s = sprintState(loc, yaw, cycles, v, { ...o, crouch: o.crouch ?? 1 });
  const fR = Math.cos(2 * Math.PI * (cycles - 0.2));
  const pose: FigurePose = {
    ...s.pose,
    armR: -50 + 7 * fR, armRRoll: -16, elbowR: 14, armRYaw: -6,
    armL: s.pose.armL * 1.1, elbowL: (s.pose.elbowL ?? 90) + 6,
    twist: (s.pose.twist ?? 0) * 0.45 - 6,
  };
  pose.headYaw = -((pose.yaw ?? 0) - yaw + (pose.twist ?? 0));
  return { pose, blade: { drawn: true, angle: 150 + 6 * fR, side: 14 }, stanceFoot: s.stanceFoot };
};

/** 起跑、急刹这些接疾跑时的权：t 在 [a, b] 里从 0 到 1（smooth），给 mixJoints 用 */
export const handoff = (t: number, a: number, b: number) => {
  const x = clamp01((t - a) / Math.max(1e-6, b - a));
  return x * x * (3 - 2 * x);
};
export type { RootOffset };
