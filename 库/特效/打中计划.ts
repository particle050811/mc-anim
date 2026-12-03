// 打中那一下（纯模块）：按种类、强度分档配齐一整套 —— 核心闪光（白热、1～3 帧）带星芒 → 照亮周围（FxLight）→ 几百颗发光火星（火星.ts）→ 折射球扩成带亮边的冲击环（冲击扭曲状态.ts）
//   → 打在人、刀、盾上的碎屑方块和烟（原版 poof）→ 最重的几下加黑白反色帧、屏幕放射裂纹。画在 打中.tsx、反色帧.tsx、屏幕裂纹叠层.tsx；扭曲交给 ShockDistortion，灯交给 FxLightPool，震屏交给 shakeCam。
// 档：强度 < 0.8 轻、< 1.5 中、< 2.5 重、≥ 2.5 终结（同 借刀/戏 的 HitEvent，0.3 轻击 ～ 3 爆炸）。终结才默认带反色帧（原片 11:26.1～26.2 最重那一下）和屏幕裂纹（原片 8:11.8、11:25.6）。
// 量级照原片同类镜头（0:43.5 刀砍人一蓬暗红碎块、0:48.6 满屏金火星、6:47.07 箭撞木板白核 + 星芒 + 透明亮边球）：用户 12-02「重点关注人家的粒子效果、光特效，还有打斗的反馈」。
// 坐标：场景坐标（Z 朝上，1 = 1 格）；时间：秒，和画面同一个钟；开始时刻留 1e-6 秒容差（命中那一帧要算进去）。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp, clamp01, lerp, mulberry32 } from '../../engine/core/数学.ts';
import type { FxLight } from './动态光.tsx';
import { START_EPS, shockEndSec, type Shock } from './冲击扭曲状态.ts';
import { hexRgb, type GlowItem, type Rgb } from './命中火花状态.ts';
import { serverSendParticles, type ParticleSpawn } from './原版粒子状态.ts';
import { sparkEndSec, sparksGlows, sparkStatesAt, type SparkEmitter, type SparkPalette } from './火星.ts';
import { vAdd, vBasis, vDot, vMad, vNorm, vScale, vSub } from './向量.ts';
import type { Impact } from './震屏.ts';

/** blade 刀砍人；parry 刀磕箭；clash 刀对爪、对拳（两边硬碰）；strike 拳脚打人；shield 打在护盾上；warden 打在、扎进监守者；cleave 刀劈炮弹；impact 人砸地、撞墙（尘多火星少） */
export type HitBurstKind = 'blade' | 'parry' | 'clash' | 'strike' | 'shield' | 'warden' | 'cleave' | 'impact';
export type HitTier = 'light' | 'medium' | 'heavy' | 'finisher';
export type InvertMode = 'invert' | 'threshold';

export type HitBurstOptions = {
  kind: HitBurstKind;
  at: V3;
  sec: number;
  /** 0.3～3 */
  strength: number;
  /** 打击方向（力往哪边推） */
  dir?: V3;
  /** 挨打那一面朝外的法线（火星主要往这边反弹），不给 = −dir */
  normal?: V3;
  /** 地面高度（场景 z）：火星、碎屑落在这里弹、余烬躺在这里 */
  ground?: number;
  seed?: number;
  /** 反色帧、屏幕裂纹：不给按档（终结才有） */
  invert?: boolean;
  cracks?: boolean;
  /** 火星数量倍数（同一下的几处一起打时调少），默认 1 */
  sparkScale?: number;
  /** 只管这一下的反色帧序列（一帧一个）；不给照档：终结档六帧 invert×2、threshold×2、invert×2 */
  invertFrames?: readonly InvertMode[];
  /** 屏幕裂纹留几秒，默认 0.6 */
  cracksSec?: number;
  /** 屏幕裂纹黑线粗几倍（白边不跟着粗，越粗越黑），默认 1 */
  cracksWidth?: number;
  /** 暗红碎块（blade、strike 两种默认有）：false 不出 */
  debris?: boolean;
  /** 只管这一下的灯（不给照档）：亮度倍数、照多远（格）、褪多快（秒） */
  light?: { scale?: number; distance?: number; decaySec?: number };
  /** 闪光整组（白热核心、外圈、光晕、星芒）的大小倍数，默认 1：身子落地、撞墙这种不是打出来的光，场景可以压小，免得一团白光把人吞掉 */
  flash?: number;
};

type KindStyle = {
  core: string;
  halo: string;
  light: string;
  palette: SparkPalette;
  sparks: number;
  spread: number;
  speed: number;
  debris?: readonly string[];
  debrisCount: number;
  smoke: number;
  rays: number;
};
// 暗红碎块：原片 0:43.5 刀砍在人身上那一蓬；幽匿青：监守者身上；拳脚打人碎块多、火星少
const DAMAGE = ['#420505', '#5e0a0a', '#781010', '#931818'] as const;
const SCULK = ['#062b30', '#0b4047', '#0f5a61', '#1c7f86'] as const;
const STYLES: Record<HitBurstKind, KindStyle> = {
  blade: { core: '#ffffff', halo: '#cfe6ff', light: '#d8e8ff', palette: 'steel', sparks: 0.8, spread: 55, speed: 1, debris: DAMAGE, debrisCount: 1, smoke: 0, rays: 6 },
  parry: { core: '#ffffff', halo: '#c4e2ff', light: '#e6f0ff', palette: 'steel', sparks: 1, spread: 50, speed: 1.1, debrisCount: 0, smoke: 0, rays: 6 },
  clash: { core: '#fffaf0', halo: '#ffd890', light: '#ffd48c', palette: 'gold', sparks: 1.25, spread: 70, speed: 1.15, debrisCount: 0, smoke: 0, rays: 8 },
  strike: { core: '#ffffff', halo: '#fff0dc', light: '#fff0d8', palette: 'steel', sparks: 0.45, spread: 60, speed: 0.8, debris: DAMAGE, debrisCount: 1.3, smoke: 0, rays: 4 },
  shield: { core: '#effcff', halo: '#58c4ff', light: '#4fb2ff', palette: 'electric', sparks: 0.9, spread: 70, speed: 0.9, debrisCount: 0, smoke: 0, rays: 6 },
  warden: { core: '#eafffb', halo: '#29d3c4', light: '#38dccb', palette: 'sculk', sparks: 0.8, spread: 60, speed: 0.9, debris: SCULK, debrisCount: 0.8, smoke: 0, rays: 5 },
  cleave: { core: '#ffffff', halo: '#ffd9a8', light: '#ffe0b0', palette: 'steel', sparks: 1.1, spread: 45, speed: 1.2, debrisCount: 0, smoke: 0, rays: 6 },
  impact: { core: '#fff6e8', halo: '#ffe2bc', light: '#ffe6c8', palette: 'steel', sparks: 0.35, spread: 75, speed: 0.8, debrisCount: 0, smoke: 1, rays: 0 },
};

type TierParams = {
  sparks: number;
  flash: number;
  flashFrames: number;
  halo: number;
  haloSec: number;
  light: number;
  lightDist: number;
  lightDecay: number;
  shock: number;
  shockStrength: number;
  rim: number;
  speed: readonly [number, number];
  life: readonly [number, number];
  debris: number;
  smoke: number;
  shake: number;
  shakeSec: number;
  stopFrames: number;
  /** 贴脸的镜头：光晕半径最多占画面高的比例（闪光、星芒跟着一起缩）；冲击环跑满时半径最多占的比例 */
  screen: number;
  shockScreen: number;
};
// 每档：火星颗数、核心闪光半宽（格）和停几帧、光晕、灯（three 点光源亮度、照多远、褪多快）、冲击环、火星速度和寿命、碎块、poof、建议的震屏和打击停顿（Linker 打戏 skill：轻 4～6、中 8～12、重 15～20 帧，这里取偏短的一头）
export const TIERS: Record<HitTier, TierParams> = {
  light: { sparks: 120, flash: 0.13, flashFrames: 1, halo: 0.55, haloSec: 0.12, light: 6, lightDist: 7, lightDecay: 0.07, shock: 1.4, shockStrength: 1.2, rim: 0.22, speed: [6, 26], life: [0.2, 0.55], debris: 30, smoke: 3, shake: 0.003, shakeSec: 0.06, stopFrames: 3, screen: 0.09, shockScreen: 0.2 },
  medium: { sparks: 260, flash: 0.2, flashFrames: 2, halo: 0.85, haloSec: 0.16, light: 13, lightDist: 9, lightDecay: 0.1, shock: 2.4, shockStrength: 1.3, rim: 0.3, speed: [7, 34], life: [0.25, 0.75], debris: 90, smoke: 6, shake: 0.006, shakeSec: 0.12, stopFrames: 6, screen: 0.13, shockScreen: 0.28 },
  heavy: { sparks: 450, flash: 0.3, flashFrames: 2, halo: 1.3, haloSec: 0.2, light: 26, lightDist: 12, lightDecay: 0.14, shock: 3.8, shockStrength: 1.45, rim: 0.38, speed: [8, 42], life: [0.3, 0.95], debris: 170, smoke: 10, shake: 0.012, shakeSec: 0.3, stopFrames: 10, screen: 0.17, shockScreen: 0.38 },
  finisher: { sparks: 800, flash: 0.48, flashFrames: 3, halo: 2.1, haloSec: 0.28, light: 55, lightDist: 18, lightDecay: 0.2, shock: 6.8, shockStrength: 1.6, rim: 0.5, speed: [10, 55], life: [0.35, 1.2], debris: 320, smoke: 18, shake: 0.022, shakeSec: 0.5, stopFrames: 16, screen: 0.24, shockScreen: 0.55 },
};

export const tierOf = (strength: number): HitTier => (strength < 0.8 ? 'light' : strength < 1.5 ? 'medium' : strength < 2.5 ? 'heavy' : 'finisher');

type Ray = { angle: number; length: number; width: number };
export type HitBurstPlan = {
  kind: HitBurstKind;
  tier: HitTier;
  at: V3;
  sec: number;
  strength: number;
  dir: V3;
  normal: V3;
  ground?: number;
  seed: number;
  core: Rgb;
  halo: Rgb;
  flash: { w: number; frames: number; haloW: number; haloSec: number; maxScreen: number };
  rays: Ray[];
  sparks: SparkEmitter[];
  /** 一道亮线一闪（刀劈开炮弹的切口、刀刃擦过的那一道）：from → to，sec 起 durationSec 秒褪掉 */
  streaks: { from: V3; to: V3; sec: number; durationSec: number; w: number }[];
  /** 碎屑方块：借火星的轨迹（阻力小、重力大、弹一下），size、颜色按序号 */
  debris?: { emitter: SparkEmitter; colors: readonly string[]; size: readonly [number, number] };
  smoke: ParticleSpawn[];
  shocks: Shock[];
  light: { at: V3; color: string; peak: number; distance: number; decaySec: number; afterglow: string; afterglowSec: number };
  invert?: { sec: number; frames: readonly InvertMode[]; threshold: number };
  cracks?: { sec: number; seed: number; durationSec: number; scale: number; width?: number };
  /** 建议的震屏、打击停顿（调用方自己决定用不用） */
  impacts: Impact[];
  hitStopSec: number;
  end: number;
};

export const planHitBurst = (o: HitBurstOptions): HitBurstPlan => {
  const tier = tierOf(o.strength);
  const T = TIERS[tier];
  const S = STYLES[o.kind];
  const seed = o.seed ?? 1;
  const rand = mulberry32((seed >>> 0) * 7919 + 17);
  const dir = vNorm(o.dir ?? [0, 0, -1]);
  const normal = vNorm(o.normal ?? vScale(dir, -1));
  // 档内再按强度微调大小（同一档里 0.8 和 1.4 也要分得出）
  const k = clamp(o.strength / ({ light: 0.55, medium: 1.15, heavy: 2, finisher: 3 } as const)[tier], 0.7, 1.3);
  const flashScale = o.flash ?? 1;
  const flashW = T.flash * k * flashScale;
  const rayCount = S.rays + (tier === 'heavy' ? 2 : tier === 'finisher' ? 4 : 0);
  const rays: Ray[] = Array.from({ length: rayCount }, (_, i) => ({
    angle: ((i + 0.3 * rand()) / rayCount) * Math.PI * 2,
    length: flashW * lerp(4, 8, rand() ** 0.7) * (i % 2 ? 0.55 : 1),
    width: flashW * lerp(0.05, 0.08, rand()),
  }));
  // 火星：主锥往法线那边反弹，带一点打击方向；再加一小撮全向的细火星，让接触点四周也有
  const sparkCount = Math.round(T.sparks * S.sparks * k * (o.sparkScale ?? 1));
  const main = vNorm(vMad(normal, dir, 0.35));
  const sparks: SparkEmitter[] = [
    {
      sec: o.sec,
      at: o.at,
      count: Math.round(sparkCount * 0.8),
      dir: main,
      spread: S.spread,
      focus: 0.3,
      speed: [T.speed[0] * S.speed, T.speed[1] * S.speed],
      drag: 4.5,
      gravity: 14,
      ground: o.ground,
      bounce: 0.38,
      life: T.life,
      ember: tier === 'light' ? [0.15, 0.35] : [0.3, tier === 'finisher' ? 1.4 : 0.9],
      width: 0.012 + 0.006 * k * (tier === 'finisher' ? 1.6 : tier === 'heavy' ? 1.3 : 1),
      palette: S.palette,
      seed: seed * 31 + 1,
    },
    {
      sec: o.sec,
      at: o.at,
      count: Math.round(sparkCount * 0.2),
      dir: normal,
      spread: 160,
      focus: 0,
      speed: [T.speed[0] * 0.5, T.speed[1] * 0.6],
      drag: 7,
      gravity: 10,
      ground: o.ground,
      life: [T.life[0] * 0.6, T.life[1] * 0.6],
      ember: [0.1, 0.25],
      width: 0.009,
      palette: S.palette,
      shutter: 1 / 60,
      seed: seed * 31 + 2,
    },
  ];
  // 重档、终结再撒一把慢慢飘的光点（原片 0:48.7～48.9 炸开以后满屏飘着的金色亮点，大小不一、0.3 秒后还亮着）：慢、几乎不受重力、活 1～2.6 秒；
  // 小的一大把、大的一小把（大的颜色暗一点、几乎不拖尾，像焦外的光斑）
  if (tier === 'heavy' || tier === 'finisher') {
    const fin = tier === 'finisher';
    const n = S.sparks * (o.sparkScale ?? 1);
    const mote = (count: number, speed: number, life: number, width: number, heat: number, shutter: number, salt: number): SparkEmitter => ({
      sec: o.sec,
      at: o.at,
      count: Math.round(count * n),
      dir: main,
      spread: 130,
      focus: 0,
      speed: [1.5, speed],
      drag: 2.2,
      gravity: 1,
      life: [0.9, life],
      width,
      heat,
      shutter,
      palette: S.palette,
      seed: seed * 31 + salt,
    });
    sparks.push(mote(fin ? 260 : 110, fin ? 12 : 8, fin ? 2.6 : 1.9, 0.026, 0.85, 1 / 120, 6), mote(fin ? 50 : 20, fin ? 7 : 5, fin ? 2.2 : 1.6, 0.05, 0.72, 1 / 400, 7));
  }
  const debrisCount = Math.round(T.debris * S.debrisCount * k);
  const debris =
    S.debris && debrisCount > 0 && o.debris !== false
      ? {
          emitter: {
            sec: o.sec,
            at: o.at,
            count: debrisCount,
            dir: vNorm(vMad(dir, normal, 0.25)),
            spread: 42,
            focus: 0.35,
            speed: [3 * k, (tier === 'finisher' ? 19 : tier === 'heavy' ? 14 : 10) * k] as const,
            drag: 0.55,
            gravity: 12,
            ground: o.ground,
            bounce: 0.3,
            life: [1.3, 2.4] as const,
            ember: [0.5, 1.1] as const,
            seed: seed * 31 + 3,
          },
          colors: S.debris,
          size: [0.03, tier === 'light' ? 0.07 : 0.1] as const,
        }
      : undefined;
  const tick0 = (o.sec - START_EPS) * 20;
  const smokeCount = Math.round(T.smoke * S.smoke);
  const smoke = smokeCount > 0 ? serverSendParticles('poof', tick0, vMad(o.at, normal, 0.15), smokeCount, [0.15 * k, 0.15 * k, 0.12 * k], 0.06 * k, seed * 31 + 4) : [];
  const halo = hexRgb(S.halo);
  const shocks: Shock[] = [
    {
      at: o.at,
      sec: o.sec,
      radius: T.shock * k,
      strength: T.shockStrength,
      sphereSec: (T.flashFrames + 1) / 60,
      sphereFrac: 0.4,
      ringFrac: 0.2,
      chroma: tier === 'light' ? 0.14 : tier === 'medium' ? 0.17 : 0.21,
      blur: tier === 'light' ? 0.03 : tier === 'medium' ? 0.05 : 0.08,
      rim: T.rim,
      rimColor: halo,
      maxScreen: T.shockScreen,
    },
  ];
  if (tier === 'heavy' || tier === 'finisher') shocks.push({ at: o.at, sec: o.sec + 0.05, radius: T.shock * k * 1.6, ringSec: 0.4, strength: 0.75, chroma: 0.14, rim: T.rim * 0.4, rimColor: halo, maxScreen: T.shockScreen * 1.6 });
  // 反色帧：原片 11:26.13～26.27 是 30 帧片里连着 5 帧黑白、差不多每帧翻一次黑白；我们 60 帧，两帧一翻、翻三次（0.1 秒）
  const invert = (o.invert ?? tier === 'finisher') ? { sec: o.sec + 1 / 60, frames: o.invertFrames ?? (['invert', 'invert', 'threshold', 'threshold', 'invert', 'invert'] as const), threshold: 0.3 } : undefined;
  const cracks = (o.cracks ?? tier === 'finisher') ? { sec: o.sec, seed: seed * 31 + 5, durationSec: o.cracksSec ?? 0.6, scale: k, ...(o.cracksWidth !== undefined ? { width: o.cracksWidth } : {}) } : undefined;
  const light = {
    at: vMad(o.at, normal, 0.5),
    color: S.light,
    peak: T.light * k * (o.light?.scale ?? 1),
    distance: o.light?.distance ?? T.lightDist * k,
    decaySec: o.light?.decaySec ?? T.lightDecay,
    afterglow: '#ff9a4a',
    afterglowSec: T.life[1] * 1.2,
  };
  const plan: HitBurstPlan = {
    kind: o.kind,
    tier,
    at: o.at,
    sec: o.sec,
    strength: o.strength,
    dir,
    normal,
    ground: o.ground,
    seed,
    core: hexRgb(S.core),
    halo,
    flash: { w: flashW, frames: T.flashFrames, haloW: T.halo * k * flashScale, haloSec: T.haloSec, maxScreen: T.screen * flashScale },
    rays,
    sparks,
    streaks: [],
    debris,
    smoke,
    shocks,
    light,
    invert,
    cracks,
    impacts: [{ sec: o.sec, strength: T.shake * k, durationSec: T.shakeSec, dir }],
    hitStopSec: T.stopFrames / 60,
    end: 0,
  };
  plan.end = hitBurstEnd(plan);
  return plan;
};

/** 这一下画到几秒为止（不含） */
export const hitBurstEnd = (p: HitBurstPlan) =>
  Math.max(
    p.sec + p.flash.haloSec,
    p.sec + p.light.afterglowSec,
    ...p.sparks.map(sparkEndSec),
    p.debris ? sparkEndSec(p.debris.emitter) : 0,
    p.smoke.length ? p.sec + 1.2 : 0,
    ...p.shocks.map(shockEndSec),
    ...p.streaks.map((x) => x.sec + x.durationSec),
    p.cracks ? p.cracks.sec + p.cracks.durationSec : 0,
  );

/** 在一下打中上再加几股火星、几道亮线（交锋.ts、护盾裂纹.ts 用：沿刀刃一溜、一大扇、一圈），重算画到几秒 */
export const withExtras = (p: HitBurstPlan, sparks: readonly SparkEmitter[], streaks: HitBurstPlan['streaks'] = []): HitBurstPlan => {
  const q: HitBurstPlan = { ...p, sparks: [...p.sparks, ...sparks], streaks: [...p.streaks, ...streaks] };
  q.end = hitBurstEnd(q);
  return q;
};

/** 画面的右、上两个方向（场景坐标）：星芒贴着画面摆；不给就按法线取一个面。eye、forward、tanHalf（竖直半视角的正切）给了才按画面封顶大小 */
export type ViewAxes = { right: V3; up: V3; eye?: V3; forward?: V3; tanHalf?: number };

// 贴脸的镜头（正片里刀磕箭离镜头不到 1 格）：按世界尺寸画的闪光、光晕会糊满整屏，所以按画面高封顶——
// 闪光、光晕、星芒整组按 flash.maxScreen 一起缩；火星、余烬、光点半径最多占画面高的 0.7%，亮线 1.2%（贴着镜头飞过的不糊成一大团）。远镜头不放大，照透视
const SPARK_SCREEN = 0.007;
const STREAK_SCREEN = 0.012;
/** 这一点所在深度上画面有多高（格）；不知道镜头就不封顶 */
const screenHeightAt = (view: ViewAxes | undefined, at: V3) =>
  view?.eye && view.forward && view.tanHalf ? 2 * Math.max(0.05, vDot(vSub(at, view.eye), view.forward)) * view.tanHalf : Infinity;
const capWidth = (g: GlowItem, view: ViewAxes | undefined, frac: number): GlowItem => {
  const cap = frac * Math.min(screenHeightAt(view, g.a), g.b ? screenHeightAt(view, g.b) : Infinity);
  return g.w > cap ? { ...g, w: cap } : g;
};

/** 闪光那几样：核心（白热）和外面一圈、星芒归 core；光晕（大、淡）归 halos，单独再给夜幕泛光那一路 */
const flashGlows = (p: HitBurstPlan, t: number, view: ViewAxes | undefined) => {
  const fit = Math.min(1, (p.flash.maxScreen * screenHeightAt(view, p.at)) / p.flash.haloW);
  const bias = 0.4 + p.flash.w * fit;
  const hold = p.flash.frames / 60;
  const core: GlowItem[] = [];
  const halos: GlowItem[] = [];
  // 核心闪光：停 frames 帧满亮（白热、略涨），之后 0.05 秒缩成一半、褪掉
  const coreK = t < hold ? 1 : clamp01(1 - (t - hold) / 0.05);
  if (coreK > 0) {
    const w = p.flash.w * fit * (t < hold ? 1 + 0.25 * (t / hold) : lerp(0.5, 1.25, coreK));
    core.push({ a: p.at, w, color: p.core, alpha: 1.6 * coreK ** 1.2, hot: 1, bias });
    core.push({ a: p.at, w: w * 1.7, color: p.halo, alpha: 0.4 * coreK, hot: 0.2, bias });
  }
  // 光晕：大、淡，haloSec 褪掉
  const haloK = clamp01(1 - t / p.flash.haloSec);
  if (haloK > 0) halos.push({ a: p.at, w: p.flash.haloW * fit * (0.85 + 0.3 * (1 - haloK)), color: p.halo, alpha: 0.24 * haloK ** 1.6, hot: 0, bias });
  // 星芒：贴着画面，hold + 2 帧里缩短、慢慢转
  const raySec = hold + 2 / 60;
  if (t < raySec && p.rays.length) {
    const [e1, e2] = view ? [view.right, view.up] : vBasis(p.normal);
    const rk = 1 - t / raySec;
    for (const r of p.rays) {
      const ang = r.angle + t * 1.5;
      const d = vAdd(vScale(e1, Math.cos(ang)), vScale(e2, Math.sin(ang)));
      const len = r.length * fit * (0.35 + 0.65 * rk ** 0.7);
      core.push({ a: vMad(p.at, d, len * 0.05), b: vMad(p.at, d, len), w: r.width * fit * (0.5 + 0.5 * rk), color: p.core, alpha: 1.2 * rk, hot: 0.9, bias });
    }
  }
  return { core, halos, bias };
};

const live = (p: HitBurstPlan, sec: number) => sec - p.sec >= -START_EPS && sec < p.end;

/** 闪光、星芒、光晕这一刻的光片 */
export const hitBurstFlashGlows = (p: HitBurstPlan, sec: number, view?: ViewAxes): GlowItem[] => {
  if (!live(p, sec)) return [];
  const { core, halos } = flashGlows(p, Math.max(0, sec - p.sec), view);
  return [...core, ...halos];
};

/** 亮线、火星这一刻的光片：飞散的小东西，画布可以让贴着镜头的淡掉（闪光不淡：贴脸那一下的闪光是要的） */
export const hitBurstBitGlows = (p: HitBurstPlan, sec: number, view?: ViewAxes): GlowItem[] => {
  if (!live(p, sec)) return [];
  const { bias } = flashGlows(p, Math.max(0, sec - p.sec), view);
  const out: GlowItem[] = [];
  for (const x of p.streaks) {
    const u = (sec - x.sec) / x.durationSec;
    if (u < -START_EPS || u >= 1) continue;
    const k = 1 - Math.max(0, u);
    const line = capWidth({ a: x.from, b: x.to, w: x.w * (0.6 + 0.4 * k), color: p.core, alpha: 1.5 * k, hot: 1, bias }, view, STREAK_SCREEN);
    // 外面那圈淡光照原来是亮线的 4 倍粗（亮线封了顶就跟着缩）
    out.push(line, { ...line, w: (line.w * 4) / (0.6 + 0.4 * k), color: p.halo, alpha: 0.35 * k, hot: 0 });
  }
  const sparks = sparksGlows(p.sparks, sec);
  out.push(...(view?.eye ? sparks.map((g) => capWidth(g, view, SPARK_SCREEN)) : sparks));
  return out;
};

/** 闪光、星芒、光晕、火星这一刻的光片 */
export const hitBurstGlows = (p: HitBurstPlan, sec: number, view?: ViewAxes): GlowItem[] => [...hitBurstFlashGlows(p, sec, view), ...hitBurstBitGlows(p, sec, view)];

/** 光晕那几片（大、淡的圆点）：画面拿去再进一份夜幕泛光 */
export const hitBurstHalos = (p: HitBurstPlan, sec: number, view?: ViewAxes): GlowItem[] => (live(p, sec) ? flashGlows(p, Math.max(0, sec - p.sec), view).halos : []);

/** 这一刻的灯：闪光那一下（第一帧满亮、之后指数褪），重的几下再留一点暖色余光（火星、余烬照的） */
export const hitBurstLights = (p: HitBurstPlan, sec: number): FxLight[] => {
  const tau = sec - p.sec;
  if (tau < -START_EPS || sec >= p.end) return [];
  const t = Math.max(0, tau);
  const L = p.light;
  const k = t < 1 / 60 ? 1 : Math.exp(-(t - 1 / 60) / L.decaySec);
  const out: FxLight[] = [];
  if (k > 0.01) out.push({ at: L.at, color: L.color, intensity: L.peak * k, distance: L.distance, decay: 2 });
  if (p.tier !== 'light') {
    const a = clamp01(1 - t / L.afterglowSec);
    if (a > 0.02) out.push({ at: L.at, color: L.afterglow, intensity: L.peak * 0.12 * a, distance: L.distance * 0.6, decay: 2 });
  }
  return out;
};

export type DebrisCube = { p: V3; size: number; axis: V3; angle: number; color: string };
/** 碎屑方块这一刻：位置照火星的轨迹，大小、颜色、翻滚轴按序号；落地以后停转、最后 0.3 秒缩没 */
export const hitBurstDebrisAt = (p: HitBurstPlan, sec: number): DebrisCube[] => {
  if (!p.debris) return [];
  const { emitter, colors, size } = p.debris;
  const out: DebrisCube[] = [];
  for (const s of sparkStatesAt(emitter, sec)) {
    if (!s) continue;
    const r = mulberry32(emitter.seed * 977 + s.index * 131 + 7);
    const base = lerp(size[0], size[1], r() ** 1.5);
    const axis = vNorm([r() - 0.5, r() - 0.5, r() - 0.5]);
    const spin = lerp(8, 22, r());
    const spinAge = s.landAge !== null ? Math.min(s.age, s.landAge) : s.age;
    const shrink = clamp01((s.death - s.age) / 0.3);
    out.push({ p: s.p, size: base * shrink, axis, angle: spin * spinAge, color: colors[Math.floor(r() * colors.length)]! });
  }
  return out;
};

/** 原版 poof 烟（给 VanillaParticles）：只取还在冒的 */
export const hitBurstSmoke = (plans: readonly HitBurstPlan[], sec: number): ParticleSpawn[] => plans.flatMap((p) => (sec >= p.sec - START_EPS && sec < p.sec + 1.2 ? p.smoke : []));

export type InvertState = { mode: InvertMode; threshold: number };
/** 黑白反色帧：这一刻落在哪一帧（按 60 帧算），没有给 null。几下同时有时取最早开始的那一下 */
export const invertFrameAt = (plans: readonly HitBurstPlan[], sec: number): InvertState | null => {
  for (const p of plans) {
    if (!p.invert) continue;
    const f = Math.floor((sec - p.invert.sec) * 60 + 1e-6);
    if (f >= 0 && f < p.invert.frames.length) return { mode: p.invert.frames[f]!, threshold: p.invert.threshold };
  }
  return null;
};

/** 几下打中的冲击、建议震屏并起来 */
export const hitBurstShocks = (plans: readonly HitBurstPlan[]): Shock[] => plans.flatMap((p) => p.shocks);
export const hitBurstImpacts = (plans: readonly HitBurstPlan[]): Impact[] => plans.flatMap((p) => p.impacts);
/** 还在演的几下 */
export const activeBursts = (plans: readonly HitBurstPlan[], sec: number) => plans.filter((p) => sec >= p.sec - START_EPS - 1 / 120 && sec < p.end);

