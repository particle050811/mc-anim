// 亚波伦挨着砍也不当回事的小动作、几样会动的招（纯数据、纯函数）。小动作是一整套动作带表情，给个起点就能摊进一段戏的 moves、faces：
//   const g = herGesture('dust', b(13, 1)); her: { moves: [...g.moves], faces: [...g.faces] }
// 每套都从演出系统的姿势（free）起、回到 free；接着砍不停也不用等它做完，下一套的起点直接排在 until 以后就行。
import { clamp01, smoothstep01 } from '@engine/core/数学.ts';
import { herFaces, type HerFaceKey } from './亚波伦表情.ts';
import { cheekPose, herPoses, stance, touchAt, type HerKey, type HerPose, type Spot, type Stance } from './亚波伦招式.ts';

export type HerGesture = { moves: HerKey[]; faces: HerFaceKey[]; /** 收回来的时刻 */ until: number };
/** 离起点几秒、摆成什么（函数给的是离起点几秒）、怎么过去 */
type Beat = readonly [number, HerKey['pose'], HerKey['ease']?];
/** 离起点几秒、换成什么脸、几秒换过去 */
type Look = readonly [number, HerFaceKey['face'], number?];
type Script = { beats: readonly Beat[]; looks: readonly Look[] };

/** 右手自然提着杖、左手做小动作时，两套之间都一样的那部分 */
const idle = { hand: [0.46, 0.04, 1.02], axis: [0.34, 0.3, 0.89] } as const satisfies Pick<Stance, 'hand' | 'axis'>;
const swing = (p: HerPose, lift: number, side: number): HerPose => ({ ...p, hair: { pos: [lift, side] } });
const dustIn = stance({ ...idle, torso: { turn: -8, side: 4 }, look: [24, -18, 7], left: [0.13, 0.22, 1.31], elbowL: [-0.4, 0.55, -1] }), dustOut = stance({ ...idle, torso: { turn: -2, side: 2 }, look: [22, -14, 5], left: [0.31, 0.25, 1.2], elbowL: [-0.2, 0.6, -1] });
const brimPull = stance({ ...idle, torso: { bend: 4, turn: 6, side: 2 }, look: [4, -24, -5], left: [-0.2, 0.33, 1.62], elbowL: [-1, 0.2, -0.5], hat: 8 }), brimLift = stance({ ...idle, torso: { bend: -4, turn: 10 }, look: [-4, 3, -6], left: [-0.23, 0.29, 1.74], elbowL: [-1, 0.2, -0.5], hat: -3 });
const nailsFar = stance({ ...idle, torso: { bend: -5, turn: 14 }, look: [-14, -9, 6], left: [-0.26, 0.5, 1.36], elbowL: [-0.7, -0.1, -1] }), nailsBlow = stance({ ...idle, torso: { bend: 5, turn: 10 }, look: [-10, -16, -2], left: [-0.15, 0.34, 1.34], elbowL: [-0.6, -0.2, -1] });
const yawnPeak = stance({ ...idle, torso: { bend: -14, turn: 8 }, look: [6, 18, 9], left: [-0.16, 0.24, 1.43], elbowL: [-1, 0, -0.6], shift: [0, 0, 0.03] }), yawnDone = stance({ ...idle, torso: { bend: 7, turn: 2 }, look: [0, -14, -4], left: [-0.3, 0.26, 1.06], shift: [0, 0, -0.03] });
/** 仰着头打哈欠，手还在掸袖子 */
const yawnDust = { near: stance({ ...idle, torso: { bend: -9, turn: -8, side: 3 }, look: [10, 13, 9], left: [0.13, 0.22, 1.27], elbowL: [-0.4, 0.55, -1] }), far: stance({ ...idle, torso: { bend: -11, turn: -3, side: 2 }, look: [8, 16, 10], left: [0.3, 0.25, 1.16], elbowL: [-0.2, 0.6, -1] }) };
const hairIn = stance({ ...idle, torso: { bend: -3, turn: -10 }, look: [14, -4, 10], left: [-0.22, 0.14, 1.52], elbowL: [-1, 0.3, -0.3] }), hairOut = stance({ ...idle, torso: { bend: -6, turn: 4 }, look: [-6, 8, -9], left: [-0.56, -0.12, 1.5], elbowL: [-0.6, -0.3, -1] });
const dozeDown = stance({ ...idle, torso: { bend: 12, side: 3 }, look: [6, -30, 9], left: [-0.22, 0.12, 0.96] }), dozeUp = stance({ ...idle, torso: { bend: -7 }, look: [0, 5, 0], left: [-0.3, 0.2, 1.04] });
const shrug = stance({ torso: { bend: -5 }, look: [0, 3, 13], hand: [0.56, 0.18, 1.2], axis: [0.5, 0.16, 0.85], left: [-0.56, 0.2, 1.22], elbow: [0.2, -0.6, -1], elbowL: [-0.2, -0.6, -1], shift: [0, 0, 0.03] });
/** 头左右晃着，指尖一下一下戳腮帮子 */
const teasing = (t: number) => cheekPose([0, -2, 8 * Math.sin(2 * Math.PI * 1.05 * (t - 0.62) + 0.6)], 0.018 * Math.max(0, Math.sin(2 * Math.PI * 2.1 * (t - 0.62))));
const { bored, side, calm } = herFaces;

const scripts = {
  /** 掸肩：两下，第二下完了斜眼瞥过去（1.15 秒） */
  dust: { beats: [[0, 'free'], [0.2, dustIn, 'out'], [0.24, dustIn], [0.33, dustOut, 'snap'], [0.4, dustOut], [0.5, dustIn], [0.59, dustOut, 'snap'], [0.76, dustOut], [1.15, 'free']], looks: [[0.05, 'down', 0.12], [0.6, 'side', 0.1], [1.12, 'calm', 0.15]] },
  /** 打着哈欠掸袖子，掸完斜一眼：看穿第一镜（1.4 秒） */
  yawnDust: { beats: [[0, 'free'], [0.26, yawnDust.near, 'inOut'], [0.32, yawnDust.near], [0.42, yawnDust.far, 'snap'], [0.5, yawnDust.far], [0.62, yawnDust.near], [0.72, yawnDust.far, 'snap'], [0.84, yawnDust.far], [1, dustOut], [1.08, dustOut], [1.4, 'free']], looks: [[0.06, 'yawn', 0.2], [0.86, 'bored', 0.16], [1.02, { ...side, lid: 0.42 }, 0.1], [1.4, 'calm', 0.15]] },
  /** 整帽檐：压低，闭一下眼，再往上一推（1.35 秒） */
  brim: { beats: [[0, 'free'], [0.24, 'brim', 'out'], [0.32, 'brim'], [0.5, brimPull], [0.72, brimPull], [0.86, brimLift, 'out'], [0.98, brimLift], [1.35, 'free']], looks: [[0.34, 'closed', 0.12], [0.78, { ...side, lid: 0.4 }, 0.1], [1.32, 'calm', 0.15]] },
  /** 看指甲：伸远了看、转一下、吹一口（1.8 秒） */
  nails: { beats: [[0, 'free'], [0.28, 'nails', 'out'], [0.55, 'nails'], [0.75, nailsFar], [1.0, nailsFar], [1.16, nailsBlow], [1.36, nailsBlow], [1.8, 'free']], looks: [[0.1, { ...bored, look: [-0.5, -0.8] }, 0.15], [1.12, { ...bored, lid: 0.6, look: [-0.4, -0.9], mouth: 'gasp' }, 0.08], [1.36, 'bored', 0.12], [1.75, 'calm', 0.15]] },
  /** 打哈欠（1.6 秒） */
  yawn: { beats: [[0, 'free'], [0.36, 'yawn'], [0.8, yawnPeak], [0.98, yawnPeak], [1.24, yawnDone], [1.3, yawnDone], [1.6, 'free']], looks: [[0.1, 'yawn', 0.28], [1.06, 'bored', 0.2], [1.58, 'calm', 0.15]] },
  /** 撩头发（1.05 秒） */
  hairFlip: { beats: [[0, 'free'], [0.2, hairIn, 'out'], [0.27, hairIn], [0.38, swing(hairOut, 26, -22), 'snap'], [0.56, swing(hairOut, 6, -4)], [0.68, hairOut], [1.05, 'free']], looks: [[0.06, 'closed', 0.12], [0.36, 'smirk', 0.1], [1.0, 'calm', 0.15]] },
  /** 站着打瞌睡，头一点惊醒（1.9 秒） */
  doze: { beats: [[0, 'free'], [1.15, dozeDown], [1.22, dozeDown], [1.32, dozeUp, 'snap'], [1.5, dozeUp], [1.9, 'free']], looks: [[0.05, 'bored', 0.4], [0.5, 'closed', 0.35], [1.24, 'calm', 0.05], [1.5, 'bored', 0.2], [1.88, 'calm', 0.15]] },
  /** 摊手耸肩：就这？（1.0 秒） */
  shrug: { beats: [[0, 'free'], [0.2, shrug, 'out'], [0.6, shrug], [1, 'free']], looks: [[0.05, 'bored', 0.12], [0.36, 'smirk', 0.12], [0.98, 'calm', 0.15]] },
  /** 呲牙：把杖递给蛛腿，两手指着自己的腮帮子晃，再把杖接回来（2.6 秒） */
  grin: { beats: [[0, 'free'], [0.24, 'handOver', 'out'], [0.3, 'handOver'], [0.34, 'handedOver', 'linear'], [0.6, teasing, 'out'], [1.95, teasing], [2.18, 'handedOver', 'out'], [2.24, 'handedOver'], [2.28, 'handOver', 'linear'], [2.6, 'free']], looks: [[0.05, 'bored', 0.12], [0.44, 'grin', 0.1], [2.02, 'smirk', 0.12], [2.55, 'calm', 0.15]] },
} as const satisfies Record<string, Script>;
export type HerGestureName = keyof typeof scripts;
/** 各套自己多长（秒） */
export const gestureSec = (name: HerGestureName): number => scripts[name].beats[scripts[name].beats.length - 1]![0];
/** 从 t0 开始做一套小动作；sec 给总长就整套匀着变快变慢 */
export const herGesture = (name: HerGestureName, t0: number, sec = gestureSec(name)): HerGesture => {
  const { beats, looks }: Script = scripts[name], pace = sec / gestureSec(name), moving = new Map<HerKey['pose'], HerKey['pose']>();
  // 会动的姿势换成这一遍自己的钟；同一个函数换出来还是同一个，前后两个关键点才认得出是接着做
  for (const [, pose] of beats) if (typeof pose === 'function') moving.set(pose, (t: number) => pose((t - t0) / pace));
  return { moves: beats.map(([t, pose, ease]) => ({ t: t0 + t * pace, pose: moving.get(pose) ?? pose, ease })), faces: looks.map(([t, face, take]) => ({ t: t0 + t * pace, face, sec: take })), until: t0 + sec };
};

/** 拿杖尖点住对方的刀：t0 点上去，到 t1 一直点着（刀动杖尖跟着动），松开时往旁边一拨。target 是场景里的点，离她 0.8～1.6 格 */
export const herPin = (target: Spot, t0: number, t1: number): HerGesture => {
  const pin = touchAt(target), flick = stance({ torso: { bend: 2, turn: 12 }, look: [0, -6, 3], hand: [0.44, 0.36, 1.2], axis: [0.62, 0.62, 0.48], slide: 0.3, left: [-0.14, -0.24, 0.98], elbowL: [-1, -0.4, 0] });
  return {
    moves: [{ t: t0 - 0.24, pose: 'free' }, { t: t0 - 0.08, pose: 'castWind', ease: 'out' }, { t: t0, pose: pin, ease: 'snap' }, { t: t1, pose: pin }, { t: t1 + 0.1, pose: flick, ease: 'snap' }, { t: t1 + 0.24, pose: flick }, { t: t1 + 0.6, pose: 'free' }],
    faces: [{ t: t0 - 0.2, face: 'bored', sec: 0.12 }, { t: t0 + 0.12, face: 'down', sec: 0.1 }, { t: t1 - 0.05, face: 'side', sec: 0.1 }, { t: t1 + 0.55, face: calm, sec: 0.15 }], until: t1 + 0.6,
  };
};

// ── 转着的招 ──
/** 杖在手里转：t0 到 t1 转 turns 圈（负的反着转）。side 在身子右边像车轮那样竖着转，front 在身前转成一面盾，箭和火球都弹开。两头慢中间快，收在竖直的地方 */
export const twirl = (t0: number, t1: number, turns = 2, plane: 'side' | 'front' = 'side') => (t: number): HerPose => {
  const a = 2 * Math.PI * turns * smoothstep01(clamp01((t - t0) / (t1 - t0))), c = Math.cos(a), s = Math.sin(a), bob = 0.02 * Math.sin(2 * a);
  return plane === 'side'
    ? stance({ torso: { turn: 12, side: -3 + 2 * s }, look: [-4, 0, 3], hand: [0.54, 0.2 + bob, 1.16], axis: [0.12, s, c], elbow: [0.7, -0.6, -0.6], left: [-0.26, 0.04, 0.98], elbowL: [-1, -0.4, 0.1] })
    : stance({ torso: { bend: 6, turn: -22 }, hip: -8, look: [0, -4], hand: [0.14, 0.62, 1.2 + bob], axis: [s, 0.12, c], elbow: [0.8, 0, -0.7], left: [-0.36, 0.0, 1.04], legs: [12, 24, -14, 22] });
};
/** 抡杖回身：整个人转一圈，杖和蛛腿都甩开。返回这一下的几个关键点，hit 是杖扫过正前方的那一刻；dir 1 往她左边转、−1 往右 */
export const spinStrike = (hit: number, dir: 1 | -1 = 1): HerKey[] => {
  const t0 = hit - 0.3, t1 = hit + 0.02, [wind, end] = dir > 0 ? (['sweepWind', 'sweepEnd'] as const) : (['backhandWind', 'backhandEnd'] as const);
  const around = (t: number): HerPose => {
    const k = clamp01((t - t0) / (t1 - t0)), deg = -dir * 360 * k * k * (1.6 - 0.6 * k), held = herPoses[wind];
    return { ...held, limbs: herPoses.spread.limbs!, MAllBody: { rot: [8 * Math.sin(Math.PI * k), ((deg + 540) % 360) - 180, 0], pos: [0, 2 * Math.sin(Math.PI * k), 0] }, hair: { pos: [34 * Math.sin(Math.PI * k), -dir * 30 * Math.sin(Math.PI * k)] } };
  };
  return [{ t: t0 - 0.16, pose: 'free' }, { t: t0, pose: around, ease: 'out' }, { t: t1, pose: around }, { t: t1 + 0.07, pose: end, ease: 'snap' }, { t: t1 + 0.24, pose: end }, { t: t1 + 0.6, pose: 'free' }];
};
