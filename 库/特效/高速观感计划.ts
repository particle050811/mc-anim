// 超高速打斗观感计划（纯模块，不引 react、three）：3D 破风锥（马赫气罩）、连续 3D 速度流线、轨迹动能缎带、起爆定向气爆推冲环与高速残影预设。
// 解决用户 12-04 第 7 条痛点：「用迫击炮炸自己像只飞几十米每秒，比不过原版激流 III 三叉戟」。
// 严格时间连续、确定性（零 Math.random、零逐帧跳闪），不依赖景深或动态模糊（用户 12-02 明确不做）。
// 坐标：场景坐标（Z 朝上，1 = 1 格）；时间：秒。渲染组件在 高速观感.tsx。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp, clamp01, easeOutCubic, lerp, mulberry32, smoothstep } from '../../engine/core/数学.ts';
import type { FxLight } from './动态光.tsx';
import { START_EPS, type Shock } from './冲击扭曲状态.ts';
import { Glow } from './光片项.ts';
import { hexRgb, type GlowItem, type Rgb } from './命中火花状态.ts';
import type { AfterimageOptions } from './残影状态.ts';
import { vAdd, vBasis, vLen, vMad, vNorm, vScale, vSub } from './向量.ts';

export type SpeedStyle = 'wind' | 'rocket' | 'knockback' | 'warden';

type StylePalette = { core: Rgb; mid: Rgb; edge: Rgb; light: string; tint: string };
export const SPEED_STYLES: Record<SpeedStyle, StylePalette> = {
  wind: { core: hexRgb('#f0fdff'), mid: hexRgb('#8ee8ff'), edge: hexRgb('#38b8f0'), light: '#a8ecff', tint: '#bfefff' },
  rocket: { core: hexRgb('#fff8e0'), mid: hexRgb('#ffbe58'), edge: hexRgb('#ff6f24'), light: '#ffb85c', tint: '#ffd699' },
  knockback: { core: hexRgb('#fff4e8'), mid: hexRgb('#ff9c68'), edge: hexRgb('#ff4e2a'), light: '#ffa878', tint: '#ffc8b0' },
  warden: { core: hexRgb('#e6fffa'), mid: hexRgb('#44e6d8'), edge: hexRgb('#15999e'), light: '#52e8dc', tint: '#8ef5eb' },
};

/** 高速爆发残影预设（供 <Afterimage> 使用）：5 槽密集递减，仅在高速（≥18 格/秒）显现，低速自动隐形不糊画面 */
export const HIGH_SPEED_AFTERIMAGE: Pick<AfterimageOptions, 'lags' | 'opacity' | 'minSpeed' | 'fullSpeed' | 'minGap'> & { tintMix: number } = {
  lags: [1 / 60, 2.5 / 60, 4.5 / 60, 7 / 60, 10 / 60],
  opacity: 0.5,
  tintMix: 0.24,
  minSpeed: 18,
  fullSpeed: 42,
  minGap: 0.45,
};

/** 破风锥可选项 */
export type WindConeOptions = {
  /** 锥底最大半径（格），默认 1.55 */
  radius?: number;
  /** 锥身长度（格），默认 4.8 */
  length?: number;
  /** 锥尖相对主体中心沿速度方向前移（格），默认 0.85 */
  lead?: number;
  /** 沿锥面后滑的音爆压力环数，默认 3 */
  rings?: number;
  /** 整体不透明度倍数，默认 1 */
  opacity?: number;
};

/** 3D 空间速度流线束可选项 */
export type SpeedStreakOptions = {
  /** 流线条数，默认 36 */
  count?: number;
  /** 流线分布在主体外围 [minR, maxR] 格的圆柱壳内（中心留空不挡脸），默认 [1.0, 3.8] */
  radiusRange?: readonly [number, number];
  /** 流线长度倍数，默认 1 */
  length?: number;
  /** 流线半宽（格），默认 0.022 */
  width?: number;
  /** 亮度倍数，默认 1 */
  alpha?: number;
};

/** 轨迹动能缎带可选项 */
export type DashRibbonOptions = {
  /** 回溯时长（秒），默认 0.14 */
  lengthSec?: number;
  /** 缎带半宽（格），默认 0.42 */
  width?: number;
  /** 不透明度倍数，默认 1 */
  opacity?: number;
};

/** 一段高速冲刺 / 火箭跳 / 被打飞轨迹 */
export type SpeedDashSpec = {
  /** 生效时间窗（秒） */
  t0: number;
  t1: number;
  /** 任意时刻主体中心位置（场景坐标，建议取胸口/躯干中心，约脚底 + 1.0 格） */
  posAt: (t: number) => V3;
  /** 起效速率（格/秒），默认 22 */
  minSpeed?: number;
  /** 拉满速率（格/秒），默认 58 */
  fullSpeed?: number;
  /** 配色风格，默认 'wind' */
  style?: SpeedStyle;
  /** 3D 破风锥（false 关闭） */
  cone?: boolean | WindConeOptions;
  /** 3D 速度流线束（false 关闭） */
  streaks?: boolean | SpeedStreakOptions;
  /** 轨迹动能缎带（false 关闭） */
  ribbon?: boolean | DashRibbonOptions;
  /** 整体强度倍数，默认 1 */
  intensity?: number;
  seed?: number;
};

/** 起爆瞬间的定向气爆推冲环（迫击炮火箭跳脚下起爆、爆冲起步、重击掀飞） */
export type BoostShockRingSpec = {
  /** 起爆时刻（秒） */
  sec: number;
  /** 起爆点（场景坐标） */
  at: V3;
  /** 推进方向（人物起飞/爆冲方向，内部自动归一化） */
  dir: V3;
  /** 主推进环最大半径（格），默认 5.8 */
  radius?: number;
  /** 持续时长（秒），默认 0.42 */
  durationSec?: number;
  /** 同轴环数（1～4），默认 3 */
  rings?: number;
  /** 配色风格，默认 'rocket' */
  style?: SpeedStyle;
  /** 强度倍数，默认 1 */
  intensity?: number;
  /** 动态光倍数，默认同 intensity：机位贴着起爆点时单把灯压下去（金色灯会把两边的深板岩照成砂岩色），环照样亮 */
  light?: number;
  seed?: number;
};

export type DashKinematics = {
  pos: V3;
  vel: V3;
  dir: V3;
  speed: number;
  /** 按速度与时间窗淡入淡出后的总强度 0～1.5 */
  power: number;
};

const sampleVel = (posAt: (t: number) => V3, t: number, t0: number, t1: number): { pos: V3; vel: V3 } => {
  const dt = 1 / 120;
  const p = posAt(t);
  const ta = Math.max(t0, t - dt);
  const tb = Math.min(t1, t + dt);
  const span = Math.max(1e-5, tb - ta);
  const pa = posAt(ta);
  const pb = posAt(tb);
  return { pos: p, vel: [(pb[0] - pa[0]) / span, (pb[1] - pa[1]) / span, (pb[2] - pa[2]) / span] };
};

/** 计算高速轨迹在 sec 的运动学状态；不在时间窗内或速率不够返回 null */
export const dashKinematicsAt = (spec: SpeedDashSpec, sec: number): DashKinematics | null => {
  if (sec < spec.t0 - START_EPS || sec > spec.t1 + START_EPS) return null;
  const t = clamp(sec, spec.t0, spec.t1);
  const { pos, vel } = sampleVel(spec.posAt, t, spec.t0, spec.t1);
  const speed = vLen(vel);
  const minS = spec.minSpeed ?? 22;
  const fullS = Math.max(minS + 1, spec.fullSpeed ?? 58);
  const speedK = smoothstep(minS, fullS, speed);
  if (speedK <= 0.005) return null;
  const span = Math.max(1e-3, spec.t1 - spec.t0);
  const fadeEdge = Math.min(0.06, span * 0.2);
  const edgeIn = smoothstep(spec.t0, spec.t0 + fadeEdge, t);
  const edgeOut = smoothstep(spec.t1, spec.t1 - fadeEdge, t);
  const power = speedK * edgeIn * edgeOut * (spec.intensity ?? 1);
  if (power <= 0.005) return null;
  return { pos, vel, dir: vNorm(vel), speed, power };
};

/** 这一刻的 3D 破风锥状态（供 高速观感.tsx 画双层透明马赫锥与滑动气浪环） */
export type WindConeState = {
  apex: V3;
  dir: V3;
  right: V3;
  up: V3;
  radius: number;
  length: number;
  power: number;
  speed: number;
  phase: number;
  style: SpeedStyle;
  rings: { dist: number; radius: number; alpha: number }[];
};

export const windConeStateAt = (spec: SpeedDashSpec, sec: number): WindConeState | null => {
  if (spec.cone === false) return null;
  const kin = dashKinematicsAt(spec, sec);
  if (!kin) return null;
  const opt: WindConeOptions = typeof spec.cone === 'object' ? spec.cone : {};
  const style = spec.style ?? 'wind';
  const speedFactor = clamp(kin.speed / 50, 0.75, 1.85);
  const length = (opt.length ?? 4.8) * (0.75 + 0.45 * speedFactor);
  // 速度越快马赫角越锐利，锥体略收窄拉长，更有破音障的速度张力
  const radius = (opt.radius ?? 1.55) * (1.08 - 0.14 * clamp01((kin.speed - 35) / 55));
  const lead = opt.lead ?? 0.85;
  const apex = vMad(kin.pos, kin.dir, lead);
  const [right, up] = vBasis(kin.dir);
  const ringCount = Math.max(0, Math.min(4, opt.rings ?? 3));
  const flowRate = 3.2 + 0.045 * kin.speed;
  const seed = spec.seed ?? 17;
  const rings: WindConeState['rings'] = [];
  for (let i = 0; i < ringCount; i++) {
    const raw = (sec - spec.t0) * flowRate + i / Math.max(1, ringCount) + ((seed * 0.137) % 1);
    const u = ((raw % 1) + 1) % 1;
    const dist = lerp(0.35, length * 0.92, u);
    const r = radius * lerp(0.45, 1.32, u ** 0.82);
    const alpha = Math.sin(Math.PI * u) * kin.power * (opt.opacity ?? 1) * 0.85;
    if (alpha > 0.01) rings.push({ dist, radius: r, alpha });
  }
  return {
    apex,
    dir: kin.dir,
    right,
    up,
    radius,
    length,
    power: kin.power * (opt.opacity ?? 1),
    speed: kin.speed,
    phase: (sec - spec.t0) * (6 + 0.09 * kin.speed),
    style,
    rings,
  };
};

/** 这一刻的 3D 空间速度流线束（连续平滑运动，零逐帧跳闪；返回主画面光片 + 少量泛光光片） */
export const speedStreaksGlows = (spec: SpeedDashSpec, sec: number): { glows: Glow[]; bloom: Glow[] } => {
  const glows: Glow[] = [];
  const bloom: Glow[] = [];
  if (spec.streaks === false) return { glows, bloom };
  const kin = dashKinematicsAt(spec, sec);
  if (!kin) return { glows, bloom };
  const opt: SpeedStreakOptions = typeof spec.streaks === 'object' ? spec.streaks : {};
  const count = opt.count ?? 36;
  const [rMin, rMax] = opt.radiusRange ?? [1.0, 3.8];
  const lenMul = opt.length ?? 1;
  const baseW = opt.width ?? 0.022;
  const alphaMul = opt.alpha ?? 1;
  const pal = SPEED_STYLES[spec.style ?? 'wind'];
  const [right, up] = vBasis(kin.dir);
  const rand = mulberry32((spec.seed ?? 31) * 6151 + 13);
  const speedScale = clamp(kin.speed / 45, 0.7, 2.2);
  const travelSpan = (7.5 + 4.5 * speedScale) * lenMul;
  const leadAhead = 2.0 + 1.2 * speedScale;
  for (let i = 0; i < count; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = lerp(rMin, rMax, Math.sqrt(rand()));
    const phase0 = rand();
    const rate = (2.6 + 1.8 * rand()) * (0.7 + 0.55 * speedScale);
    const segLen = (2.4 + 3.2 * rand()) * speedScale * lenMul;
    const w = baseW * (0.65 + 0.85 * rand());
    const bright = (0.45 + 0.55 * rand()) * alphaMul;
    const hot = rand() < 0.35 ? 0.85 : 0.35;
    const raw = (sec - spec.t0) * rate + phase0;
    const u = ((raw % 1) + 1) % 1;
    // 头尾平滑淡入淡出：杜绝循环折返跳变
    const env = smoothstep(0, 0.18, u) * smoothstep(1, 0.72, u);
    const alpha = env * kin.power * bright;
    if (alpha <= 0.015) continue;
    const radialOffset = vAdd(vScale(right, Math.cos(ang) * rad), vScale(up, Math.sin(ang) * rad));
    const headAlong = leadAhead - u * travelSpan;
    const tailAlong = headAlong - segLen * (0.7 + 0.3 * env);
    const head = vMad(vAdd(kin.pos, radialOffset), kin.dir, headAlong);
    const tail = vMad(vAdd(kin.pos, radialOffset), kin.dir, tailAlong);
    const color = i % 3 === 0 ? pal.core : pal.mid;
    glows.push(new Glow(tail, head, w, color, alpha, hot));
    if (i % 4 === 0 && alpha > 0.2) {
      bloom.push(new Glow(tail, head, w * 2.8, pal.mid, alpha * 0.24, 0.2));
    }
  }
  return { glows, bloom };
};

/** 轨迹动能缎带采样点：沿运动历史回溯，用于构建双交叉流光缎带网格 */
export type RibbonSample = { p: V3; side: V3; up: V3; width: number; alpha: number; u: number };
export const dashRibbonSamples = (spec: SpeedDashSpec, sec: number, steps = 14): { samples: RibbonSample[]; style: SpeedStyle; phase: number } | null => {
  if (spec.ribbon === false) return null;
  const kin = dashKinematicsAt(spec, sec);
  if (!kin) return null;
  const opt: DashRibbonOptions = typeof spec.ribbon === 'object' ? spec.ribbon : {};
  const lengthSec = opt.lengthSec ?? 0.14;
  const halfW = opt.width ?? 0.42;
  const op = (opt.opacity ?? 1) * kin.power;
  const samples: RibbonSample[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0 = 头部（当前主体后缘），1 = 尾部
    const t = Math.max(spec.t0, sec - u * lengthSec);
    const { pos, vel } = sampleVel(spec.posAt, t, spec.t0, spec.t1);
    const dir = vLen(vel) > 1e-4 ? vNorm(vel) : kin.dir;
    const [side, up] = vBasis(dir);
    // 头部微退 0.25 格不挡脸，往后先展宽再收尖
    const p = i === 0 ? vMad(pos, dir, -0.25) : pos;
    const width = halfW * (1 - 0.72 * u * u) * smoothstep(0, 0.12, u + 0.08);
    const alpha = op * (1 - u) ** 1.35 * smoothstep(0, 0.15, u + 0.05);
    samples.push({ p, side, up, width, alpha, u });
  }
  return { samples, style: spec.style ?? 'wind', phase: (sec - spec.t0) * 14 };
};

/** 气爆推冲环这一刻的 3D 环与推进喷流光片状态 */
export type BoostRingSlice = {
  center: V3;
  dir: V3;
  right: V3;
  up: V3;
  innerR: number;
  outerR: number;
  alpha: number;
  color: Rgb;
  coreColor: Rgb;
  phase: number;
};

export const boostRingSlicesAt = (spec: BoostShockRingSpec, sec: number): BoostRingSlice[] => {
  const tau = sec - spec.sec;
  const dur = spec.durationSec ?? 0.42;
  if (tau < -START_EPS || tau >= dur) return [];
  const t = Math.max(0, tau);
  const dir = vNorm(spec.dir);
  const [right, up] = vBasis(dir);
  const maxR = spec.radius ?? 5.8;
  const ringCount = clamp(Math.round(spec.rings ?? 3), 1, 4);
  const pal = SPEED_STYLES[spec.style ?? 'rocket'];
  const k = spec.intensity ?? 1;
  const out: BoostRingSlice[] = [];
  for (let i = 0; i < ringCount; i++) {
    const delay = i * 0.028;
    const rt = t - delay;
    const rDur = dur * (0.72 + 0.14 * i);
    if (rt < 0 || rt >= rDur) continue;
    const u = rt / rDur;
    const grow = easeOutCubic(u);
    // 第 0 环沿推进方向高速冲前，中环跟进，外环靠后反冲撑开（拉大轴向层次，与起爆火核拉开距离）
    const axial = i === 0 ? lerp(0.55, maxR * 1.08, grow) : i === 1 ? lerp(0.2, maxR * 0.55, grow) : lerp(-0.1, maxR * 0.18, grow);
    const outerR = maxR * (0.58 + 0.34 * i) * lerp(0.28, 1.0, grow);
    const thickness = outerR * lerp(0.26, 0.11, u);
    const innerR = Math.max(0.05, outerR - thickness);
    // 前 2 帧微缓起，避开与爆炸白热核重叠过曝
    const alpha = smoothstep(0, 0.032, rt) * clamp01(1 - u) ** 1.3 * (1 - 0.12 * i) * k;
    if (alpha <= 0.015) continue;
    out.push({
      center: vMad(spec.at, dir, axial),
      dir,
      right,
      up,
      innerR,
      outerR,
      alpha,
      color: i === 0 ? pal.core : i === 1 ? pal.mid : pal.edge,
      coreColor: pal.core,
      phase: rt * 18 + i * 2.1,
    });
  }
  return out;
};

/** 气爆推冲环附带的定向火光喷流丝（主画面光片 + 泛光光片） */
export const boostRingGlows = (spec: BoostShockRingSpec, sec: number): { glows: Glow[]; bloom: Glow[] } => {
  const glows: Glow[] = [];
  const bloom: Glow[] = [];
  const tau = sec - spec.sec;
  const dur = (spec.durationSec ?? 0.42) * 0.85;
  if (tau < -START_EPS || tau >= dur) return { glows, bloom };
  const t = Math.max(0, tau);
  const u = t / dur;
  const dir = vNorm(spec.dir);
  const [right, up] = vBasis(dir);
  const maxR = spec.radius ?? 5.8;
  const pal = SPEED_STYLES[spec.style ?? 'rocket'];
  const k = spec.intensity ?? 1;
  const rand = mulberry32((spec.seed ?? 53) * 4999 + 7);
  // 核心爆冲闪光（极克制，与 ExplosionFx 叠加时绝不糊成大白球）
  if (t < 0.045) {
    const fk = 1 - t / 0.045;
    glows.push(new Glow(spec.at, undefined, 0.25 + 0.18 * fk, pal.core, 0.55 * fk * k, 0.7, 0.3));
    bloom.push(new Glow(spec.at, undefined, 0.55 + 0.25 * fk, pal.mid, 0.22 * fk * k, 0.25));
  }
  // 定向喷流丝：一半沿推进锥面射出，一半贴反冲面放射展开
  const rayCount = 18;
  for (let i = 0; i < rayCount; i++) {
    const ang = rand() * Math.PI * 2;
    const forward = i < 11;
    const spread = forward ? lerp(0.18, 0.68, rand()) : lerp(0.85, 1.35, rand());
    const radial = vAdd(vScale(right, Math.cos(ang)), vScale(up, Math.sin(ang)));
    const rayDir = vNorm(vAdd(vScale(dir, forward ? 1 : -0.35), vScale(radial, spread)));
    const reach = maxR * (forward ? 1.18 : 0.92) * (0.58 + 0.65 * rand());
    const life = dur * (0.45 + 0.52 * rand());
    if (t >= life) continue;
    const ru = t / life;
    const headD = reach * easeOutCubic(ru);
    const tailD = headD * lerp(0.18, 0.8, ru);
    const a = vMad(spec.at, rayDir, tailD);
    const b = vMad(spec.at, rayDir, headD);
    const w = (0.022 + 0.02 * rand()) * (1 - 0.5 * ru);
    const alpha = (1 - ru) ** 1.35 * 0.65 * k;
    glows.push(new Glow(a, b, w, i % 3 === 0 ? pal.core : pal.mid, alpha, 0.6 * (1 - ru), 0.2));
    if (i % 4 === 0) bloom.push(new Glow(a, b, w * 2.5, pal.mid, alpha * 0.18, 0.15));
  }
  return { glows, bloom };
};

/** 气爆推冲环动态光（交给画布的 FxLightPool） */
export const boostRingLights = (specs: readonly BoostShockRingSpec[], sec: number): FxLight[] => {
  const out: FxLight[] = [];
  for (const s of specs) {
    const tau = sec - s.sec;
    const dur = s.durationSec ?? 0.42;
    if (tau < -START_EPS || tau >= dur) continue;
    const t = Math.max(0, tau);
    const pal = SPEED_STYLES[s.style ?? 'rocket'];
    const r = s.radius ?? 5.8;
    const k = s.light ?? s.intensity ?? 1;
    const intensity = (210 * Math.exp(-t / 0.035) + 75 * Math.exp(-t / 0.18)) * k;
    if (intensity > 1) out.push({ at: vMad(s.at, vNorm(s.dir), 0.5), color: pal.light, intensity, distance: r * 4.5, decay: 1.3 });
  }
  return out;
};

/** 气爆推冲环的冲击扭曲（交给 ShockDistortion） */
export const boostRingShocks = (specs: readonly BoostShockRingSpec[]): Shock[] =>
  specs.flatMap((s): Shock[] => {
    const pal = SPEED_STYLES[s.style ?? 'rocket'];
    const r = s.radius ?? 5.8;
    const k = s.intensity ?? 1;
    return [
      { at: s.at, sec: s.sec, radius: r * 1.45, ringSec: 0.28, strength: 1.35 * k, chroma: 0.18, blur: 0.045, sphereFrac: 0.28, rim: 0.36, rimColor: pal.mid },
      { at: vMad(s.at, vNorm(s.dir), r * 0.35), sec: s.sec + 0.04, radius: r * 2.0, ringSec: 0.36, strength: 0.72 * k, chroma: 0.12, rim: 0.2, rimColor: pal.core },
    ];
  });

/** 辅助构造器：从一条现成的路径快速包出火箭跳高速特效（破风锥 + 速度流线 + 动能缎带 + 起爆定向推冲环） */
export const rocketJumpFxSpec = (o: {
  t0: number;
  t1: number;
  blastAt: V3;
  launchDir: V3;
  posAt: (t: number) => V3;
  radius?: number;
  intensity?: number;
  seed?: number;
}): { dash: SpeedDashSpec; boost: BoostShockRingSpec } => {
  const seed = o.seed ?? 71;
  const k = o.intensity ?? 1;
  return {
    dash: {
      t0: o.t0,
      t1: o.t1,
      posAt: o.posAt,
      minSpeed: 16,
      fullSpeed: 48,
      style: 'rocket',
      cone: { radius: 1.75, length: 5.8, lead: 0.95, rings: 3, opacity: 1.05 },
      streaks: { count: 44, radiusRange: [1.0, 4.2], length: 1.25, width: 0.025, alpha: 1.05 },
      ribbon: { lengthSec: 0.16, width: 0.48, opacity: 1.0 },
      intensity: k,
      seed,
    },
    boost: {
      sec: o.t0,
      at: o.blastAt,
      dir: o.launchDir,
      radius: o.radius ?? 6.2,
      durationSec: 0.44,
      rings: 3,
      style: 'rocket',
      intensity: k,
      seed: seed + 19,
    },
  };
};
