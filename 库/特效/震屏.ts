// 震屏和打击停顿（纯模块，段.ts、编排也能引）。都是时间的纯函数：同一秒算出来一样，不靠上一帧。
// 震屏：一串冲击叠起来，返回这一秒机位的偏移（位置、看点、roll）。每个冲击头一下最猛（命中那一帧就是峰值），之后按 (1 − u)² 褪、按频率叠平滑噪声；
//   强度按「画面晃多少」给（占画面高的比例），换算成转角时按这台机位的焦距算，所以长焦、广角晃得一样多。转为主、平移为辅（平移是转动的 translate 倍）。
//   dir（场景向量）投到画面上就是头一下镜头甩的方向：镜头往 dir 偏，画面里的东西往反方向跳。
// 打击停顿：墙上时间 → 动作时间，停住的那几帧动作时间不走，之后接上。
import type { V3 } from '../../engine/core/坐标.ts';
import { lensToFov, sightDir, type Cam } from '../../engine/core/机位.ts';
import { clamp, lerp, mulberry32, rad, smootherstep01 } from '../../engine/core/数学.ts';

export type Impact = {
  sec: number;
  /** 峰值：画面晃多少（占画面高的比例）。轻击 0.004、重击 0.015、爆炸 0.03 */
  strength: number;
  /** 冲击方向（场景坐标），不给就按种子随机 */
  dir?: V3;
  /** 几秒晃完；不给按强度：0.004 → 0.05 秒（3 帧），0.015 → 0.33，0.02 以上 0.45～0.5 */
  durationSec?: number;
  /** 抖动频率（Hz），默认 22 */
  freq?: number;
  /** roll 峰值（度），默认 强度 × 40 */
  rollDeg?: number;
  /** 镜头平移占转动的比例，默认 0.15 */
  translate?: number;
  seed?: number;
};

export const shakePresets = {
  light: { strength: 0.004, durationSec: 0.05 },
  heavy: { strength: 0.015, durationSec: 0.4 },
  explosion: { strength: 0.03, durationSec: 0.55, freq: 16 },
} as const satisfies Record<string, Omit<Impact, 'sec'>>;

export const impactDurationSec = (i: Impact) => i.durationSec ?? clamp(0.05 + (i.strength - 0.004) * 25, 0.05, 0.5);

// 格点上的随机数（-1～1），两格之间五次缓动插：一维平滑噪声
const latticeValue = (i: number, seed: number) => mulberry32(Math.imul(i, 0x27d4eb2d) ^ Math.imul(seed + 0x165667b1, 0x9e3779b1))() * 2 - 1;
const smoothNoise = (x: number, seed: number) => {
  const i = Math.floor(x);
  return lerp(latticeValue(i, seed), latticeValue(i + 1, seed), smootherstep01(x - i));
};

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: V3): V3 => {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};

/** 机位在画面上的右、上两个方向（场景坐标，算进 roll） */
const screenAxes = (cam: Cam): { right: V3; up: V3 } => {
  const forward = sightDir(cam);
  const flat = Math.abs(forward[2]) > 0.999;
  const right0 = flat ? ([1, 0, 0] as V3) : unit(cross(forward, [0, 0, 1]));
  const up0 = cross(right0, forward);
  const r = rad(cam.roll ?? 0);
  const [c, s] = [Math.cos(r), Math.sin(r)];
  return { right: [right0[0] * c + up0[0] * s, right0[1] * c + up0[1] * s, right0[2] * c + up0[2] * s], up: [up0[0] * c - right0[0] * s, up0[1] * c - right0[1] * s, up0[2] * c - right0[2] * s] };
};

export type ShakeOffset = { pos: V3; tgt: V3; roll: number };

/** 这一秒的机位偏移：pos、tgt 加到机位上（场景坐标，格），roll 加到机位的 roll 上（度）。aspectRatio 是画面宽高比（换焦距用），默认 16:9 */
export const cameraShake = (cam: Cam, sec: number, impacts: readonly Impact[], aspectRatio = 16 / 9): ShakeOffset => {
  let ax = 0;
  let ay = 0;
  let roll = 0;
  let translate = 0;
  let weight = 0;
  const halfTan = Math.tan(rad(lensToFov(cam.lens, aspectRatio)) / 2);
  const axes = screenAxes(cam);
  impacts.forEach((impact, index) => {
    const duration = impactDurationSec(impact);
    // 开始时刻留 1e-6 秒容差：帧时刻相减的浮点误差，命中那一帧要算进去
    if (sec - impact.sec < -1e-6 || sec - impact.sec >= duration) return;
    const tau = Math.max(0, sec - impact.sec);
    const env = (1 - tau / duration) ** 2;
    const seed = impact.seed ?? index * 7919 + 17;
    const phase = (impact.freq ?? 22) * tau;
    // 头一下的方向：dir 投到画面上；投出来太短（几乎顺着视线）或没给就按种子随机
    let kx = 0;
    let ky = 0;
    if (impact.dir) {
      kx = impact.dir[0] * axes.right[0] + impact.dir[1] * axes.right[1] + impact.dir[2] * axes.right[2];
      ky = impact.dir[0] * axes.up[0] + impact.dir[1] * axes.up[1] + impact.dir[2] * axes.up[2];
    }
    const kLength = Math.hypot(kx, ky);
    if (kLength < 0.2 * Math.hypot(...(impact.dir ?? [0, 0, 0])) || kLength < 1e-9) {
      const a = mulberry32(seed)() * Math.PI * 2;
      [kx, ky] = [Math.cos(a), Math.sin(a)];
    } else [kx, ky] = [kx / kLength, ky / kLength];
    const kick = Math.cos(2 * Math.PI * phase);
    // 晃的角度（弧度）：画面高 2·tan(半视角) 上的比例换成转角
    const angle = Math.atan(2 * impact.strength * halfTan) * env;
    ax += angle * (kx * kick * 0.75 + smoothNoise(phase, seed + 1) * 0.5);
    ay += angle * (ky * kick * 0.75 + smoothNoise(phase, seed + 2) * 0.5);
    roll += (impact.rollDeg ?? impact.strength * 40) * env * smoothNoise(phase, seed + 3);
    translate += (impact.translate ?? 0.15) * angle;
    weight += angle;
  });
  if (weight === 0) return { pos: [0, 0, 0], tgt: [0, 0, 0], roll: 0 };
  const dist = Math.hypot(cam.tgt[0] - cam.pos[0], cam.tgt[1] - cam.pos[1], cam.tgt[2] - cam.pos[2]);
  const { right, up } = axes;
  const turnX = Math.tan(ax) * dist;
  const turnY = Math.tan(ay) * dist;
  // 平移跟着转动的方向走（平均的比例）
  const k = translate / weight;
  const pos: V3 = [(right[0] * turnX + up[0] * turnY) * k, (right[1] * turnX + up[1] * turnY) * k, (right[2] * turnX + up[2] * turnY) * k];
  const tgt: V3 = [pos[0] + right[0] * turnX + up[0] * turnY, pos[1] + right[1] * turnX + up[1] * turnY, pos[2] + right[2] * turnX + up[2] * turnY];
  return { pos, tgt, roll };
};

/** 震过的机位；这一秒没有冲击时原样返回同一个对象 */
export const shakeCam = (cam: Cam, sec: number, impacts: readonly Impact[], aspectRatio = 16 / 9): Cam => {
  const o = cameraShake(cam, sec, impacts, aspectRatio);
  if (o.roll === 0 && o.tgt.every((v) => v === 0) && o.pos.every((v) => v === 0)) return cam;
  const shaken: Cam = { pos: [cam.pos[0] + o.pos[0], cam.pos[1] + o.pos[1], cam.pos[2] + o.pos[2]], tgt: [cam.tgt[0] + o.tgt[0], cam.tgt[1] + o.tgt[1], cam.tgt[2] + o.tgt[2]], lens: cam.lens };
  if (cam.roll !== undefined || o.roll !== 0) shaken.roll = (cam.roll ?? 0) + o.roll;
  return shaken;
};

/** 一次停顿：墙上时间 sec 起停 holdSec 秒；rate 是停顿里动作走多快（默认 0 = 停住，0.25 = 慢到四分之一） */
export type HitStop = { sec: number; holdSec: number; rate?: number };

const checkStops = (stops: readonly HitStop[]) => {
  for (let i = 1; i < stops.length; i++) {
    if (stops[i]!.sec < stops[i - 1]!.sec + stops[i - 1]!.holdSec) throw new Error(`打击停顿重叠或没按时间排：第 ${i} 个（${stops[i]!.sec} 秒）开始时第 ${i - 1} 个还没停完`);
  }
};

/** 打击停顿：墙上时间 t（秒）→ 动作用的时间。停顿里动作按 rate 走，停完接着走，比墙上时间慢 Σ(1 − rate)·holdSec。停顿要按时间排、不许重叠 */
export const hitStop = (t: number, stops: readonly HitStop[]): number => {
  checkStops(stops);
  let lost = 0;
  for (const s of stops) lost += (1 - (s.rate ?? 0)) * clamp(t - s.sec, 0, s.holdSec);
  return t - lost;
};

/** 反过来：动作时间 a 落在墙上第几秒（停住时取停顿开始那一刻）。编排按动作时间写的事件（出声、出特效）用它换到墙上时间 */
export const actionToWallSec = (a: number, stops: readonly HitStop[]): number => {
  checkStops(stops);
  let lost = 0;
  for (const s of stops) {
    const actionAtStart = s.sec - lost;
    if (a <= actionAtStart) return a + lost;
    const rate = s.rate ?? 0;
    if (a <= actionAtStart + rate * s.holdSec) return s.sec + (a - actionAtStart) / rate;
    lost += (1 - rate) * s.holdSec;
  }
  return a + lost;
};
