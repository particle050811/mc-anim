// 爆炸（纯模块）：铁魔法苦力怕迫击炮、炸自己起飞、炮把羊毛罩炸开都用它。用户 12-01「迫击炮没有把方块擦掉，也没有方块飞溅，就好像没有炸一样」，12-02 要光、粒子到《设身处地10》0:48 那一下的量级。
// 一层层（时间从命中那一刻算）：1～2 帧的小白热核 + 放射光芒（亮主要靠动态光把周围照亮，不拿一个大光盘盖住画面）→ 动态光照亮几十米（橙黄，0.5 秒褪、余烬一闪一闪）
// → 冲击扭曲（一团折射球扩成环）+ 铁魔法 blastwave 地面环 → 方块真的炸掉（breakEvent：方块崩碎计划.ts 的 sphere，调用处并进自己那份崩碎计划：几百块大小混着、往上一个锥面飞开 10～25 格、
// 一部分碎渣拖 0.3～0.65 秒金色亮线）→ 火（加色，白黄 → 橙 → 红，0.1～0.25 秒胀开就碎，比闪光晚一帧起）碎成火星和余烬、转成黑烟往上翻，地上一柱浅色尘、一圈尘浪（烟尘计划.ts，等闪光过去再起）
// → 火星甩成亮线、余烬慢慢落，几十颗发光小点在空中飘 1～2 秒慢慢暗（原片 0:48～49 的发光圆点）。原版 explosion 火球（照 TNT 的撒法）默认不画了（vanilla）。
// size 是原版的爆炸威力（TNT 4、苦力怕 3）：扭曲环 2 × size 格、地面环 1.5 × size、坑半径默认 0.7 × size、火胀到 0.62 × size、尘浪推到 3 × size、尘柱翻到 1.5 × size 高。
// 坐标：场景坐标（Z 朝上，格）；时间：秒。画在 爆炸.tsx；扭曲交给 ShockDistortion（plan.shocks），震屏 plan.impacts 交给机位，动态光 explosionLights 交给画布的 FxLightPool。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp, clamp01, lerp, mulberry32 } from '../../engine/core/数学.ts';
import { mountainSphereBreak, type RimTiltOptions, type SphereBreak } from './方块崩碎预设.ts';
import { START_EPS, type Shock } from './冲击扭曲状态.ts';
import type { FxLight } from './动态光.tsx';
import { hexRgb, sparkPresets, type GlowItem, type HitSpark, type Rgb } from './命中火花状态.ts';
import { Glow } from './光片项.ts';
import { serverSendParticles, type ParticleSpawn } from './原版粒子状态.ts';
import { dustColors, dustColumn, dustRing, fireBurst, puffsEndSec, smokePlume, type Puff } from './烟尘计划.ts';
import type { Impact } from './震屏.ts';

export type ExplosionOptions = {
  at: V3;
  sec: number;
  /** 爆炸威力（原版：TNT 4、苦力怕 3），默认 4 */
  size?: number;
  /** 地面高度（场景 z），默认 at 的高度：地面环、尘浪、尘柱贴着它 */
  ground?: number;
  /** 尘柱、黑烟、尘浪要不要，默认要 */
  smoke?: boolean;
  seed?: number;
  /** 炸掉方块的坑半径（格），默认 0.7 × size；0 = 不碎方块（半空里炸） */
  crater?: number;
  /** 坑心，默认 at 正下方贴地（ground + 0.3） */
  craterAt?: V3;
  /** 尘的颜色（sRGB），默认古城深板岩灰 */
  dustColor?: Rgb;
  /** 动态光亮度倍数，默认 1 */
  light?: number;
  /** 拖金色亮线的碎渣有几成（默认 1 = 40 × size 颗）：镜头贴着小炮跑的，几十道亮线扫满画 */
  trails?: number;
  /** 原版 explosion 火球贴图要不要（照 TNT 的撒法），默认不要 */
  vanilla?: boolean;
  /** 余烬（火里出来慢慢落的）和发光小点留几成（0～1），默认 1。接连几发炸在同一处的，余烬叠起来铺满半个画面 */
  embers?: number;
  /** 爆炸量级档位：normal 保持原样（兼容旧段）；mountain 是爆墙级（方块崩碎预设.ts 文件头）：TNT 量级的坑（半径最大 3.6）、坑沿压斜块、火和冲击比 normal 大一点 */
  tier?: 'normal' | 'mountain';
  /** mountain 档炸坑竖直压扁系数（默认 0.7，防止坑挖穿古城底板） */
  verticalScale?: number;
  /** mountain 档坑沿压斜翘起方块配置（传 false 关闭） */
  rimTilt?: RimTiltOptions | boolean;
};

/** 一颗火星或余烬：出生、位置、初速度（格/秒）、阻力（1/秒）、重力（格/秒²）、活多久、宽（格）、拖尾秒数（亮线长 = 速度 × 这个）、颜色从 hot 褪到 cool、闪的频率 */
export class Ember {
  readonly sec: number;
  readonly p: V3;
  readonly v: V3;
  readonly drag: number;
  readonly gravity: number;
  readonly life: number;
  readonly width: number;
  readonly streak: number;
  readonly hot: Rgb;
  readonly cool: Rgb;
  readonly flicker: number;
  readonly phase: number;
  readonly floor: number;
  constructor(sec: number, p: V3, v: V3, drag: number, gravity: number, life: number, width: number, streak: number, hot: Rgb, cool: Rgb, flicker: number, phase: number, floor: number) {
    this.sec = sec;
    this.p = p;
    this.v = v;
    this.drag = drag;
    this.gravity = gravity;
    this.life = life;
    this.width = width;
    this.streak = streak;
    this.hot = hot;
    this.cool = cool;
    this.flicker = flicker;
    this.phase = phase;
    this.floor = floor;
  }
}

export type ExplosionPlan = {
  at: V3;
  sec: number;
  size: number;
  ground: number;
  shocks: Shock[];
  /** 给 VanillaParticles（size 传 particleScale）；vanilla 关着时是空的 */
  particles: ParticleSpawn[];
  particleScale: number;
  /** 给 Blastwave：at、命中秒、size */
  blastwave: { at: V3; sec: number; size: number };
  sparks: HitSpark[];
  /** 建议的震屏 */
  impacts: Impact[];
  /** 炸坑：并进画布的崩碎计划（planBreaks 的 events）；不碎方块时 null */
  breakEvent: SphereBreak | null;
  /** 火（烟尘团.tsx 的 FirePuffs，加色） */
  fire: Puff[];
  /** 烟尘团（DustPuffs）：黑烟、浅色的尘柱和尘浪 */
  puffs: Puff[];
  /** 火星（快、亮线）和火碎出来的余烬（慢、一闪一闪） */
  embers: Ember[];
  /** 炸完在空中飘的发光小点（1～2 秒慢慢暗） */
  floaters: Ember[];
  /** 起爆那一下的放射光芒 */
  rays: Ray[];
  light: number;
  /** 最后一样东西散完 */
  endSec: number;
};

/** 一道放射光芒：方向、多长（格）、多宽、几秒褪完 */
export class Ray {
  readonly dir: V3;
  readonly len: number;
  readonly width: number;
  readonly life: number;
  constructor(dir: V3, len: number, width: number, life: number) {
    this.dir = dir;
    this.len = len;
    this.width = width;
    this.life = life;
  }
}

const FLASH_CORE = hexRgb('#fff6e4');
const RAY = hexRgb('#fff0c4');
const FIRE = hexRgb('#ffb24a');
const SPARK_HOT = hexRgb('#ffe9a8');
const SPARK_COOL = hexRgb('#ff7418');
const EMBER_HOT = hexRgb('#ffb347');
const EMBER_COOL = hexRgb('#c2320a');
const FLOAT_HOT = hexRgb('#ffdc8c');
const FLOAT_COOL = hexRgb('#ff8a3a');

const unit = (rand: () => number): V3 => {
  const z = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), r * Math.sin(a), z];
};

export const explosionFx = (o: ExplosionOptions): ExplosionPlan => {
  const size = o.size ?? 4;
  const seed = o.seed ?? 1;
  const ground = o.ground ?? o.at[2];
  const k = size / 4;
  const rand = mulberry32(seed * 5651 + 9);
  // 原版火球（可选）：HugeExplosionSeedParticle 8 刻里每刻 6 个，越晚撒的越小
  const particles: ParticleSpawn[] = [];
  if (o.vanilla) {
    const tick0 = (o.sec - START_EPS) * 20;
    for (let age = 0; age < 8; age++)
      for (let i = 0; i < 6; i++) {
        const offset: V3 = [(rand() - rand()) * size, (rand() - rand()) * size, (rand() - rand()) * size * 0.7];
        particles.push({ kind: 'explosion', 刻: tick0 + age, p: [o.at[0] + offset[0], o.at[1] + offset[1], o.at[2] + offset[2]], v: [age / 8, 0, 0], seed: seed * 1009 + age * 7 + i });
      }
    particles.push(...serverSendParticles('poof', tick0, o.at, 24, [size * 0.25, size * 0.25, size * 0.15], 0.35, seed * 13 + 1));
  }
  const isMountain = o.tier === 'mountain';
  // mountain 档（爆墙级）：坑到 TNT 量级，给大了也按 3.6 收
  const crater = isMountain ? Math.min(o.crater ?? clamp(size * 0.75, 2.2, 3.4), 3.6) : (o.crater ?? 0.7 * size);
  const craterAt: V3 = o.craterAt ?? [o.at[0], o.at[1], ground + 0.3];
  const dustColor = o.dustColor ?? dustColors.deepslate;
  const trailRatio = o.trails ?? 1;
  // 一部分碎渣拖金色亮线，各拖 0.3～0.65 秒（原片 0:48.6～49.4 一直有）。尘都等闪光那两帧过去再起：贴着灯的尘被白光一照就是一团白
  const breakEvent: SphereBreak | null =
    crater > 0
      ? isMountain
        ? mountainSphereBreak({
            preset: 'mortarBig',
            sec: o.sec,
            center: craterAt,
            radius: crater,
            ...(o.verticalScale !== undefined ? { verticalScale: o.verticalScale } : {}),
            ...(o.rimTilt !== undefined ? { rimTilt: o.rimTilt } : {}),
            maxDebris: Math.round(Math.min(170, 40 * size)),
            chips: Math.round(Math.min(320, 75 * size)),
            maxParticles: Math.round(Math.min(2000, 450 * size)),
            seed: seed * 7 + 3,
            dustColor,
            trails: trailRatio > 0 ? { count: Math.round(6 * size * trailRatio), dur: 0.4, color: [1, 0.82, 0.38], width: 0.024, fall: 1.1, includeDebris: true } : undefined,
            dustDelay: 0.05,
          })
        : { kind: 'sphere', sec: o.sec, center: craterAt, radius: crater, seed: seed * 7 + 3, dustColor, trails: { count: Math.round(40 * size * trailRatio), dur: 0.5, width: 0.035, fall: 1 }, dustDelay: 0.05 }
      : null;
  const fireRadius = (isMountain ? 0.72 : 0.62) * size;
  const fire = fireBurst({ sec: o.sec, at: o.at, radius: fireRadius, count: Math.round((isMountain ? 19 : 16) + (isMountain ? 4.5 : 4) * size), floor: ground, seed });
  const puffs: Puff[] = [...smokePlume({ sec: o.sec, at: o.at, radius: (isMountain ? 0.64 : 0.55) * size, count: Math.round((isMountain ? 29 : 26) + (isMountain ? 8 : 7) * size), floor: ground, seed: seed + 3 })];
  if (o.smoke ?? true) {
    puffs.push(...dustColumn({ sec: o.sec + 0.07, at: [o.at[0], o.at[1], ground], height: (isMountain ? 1.8 : 1.5) * size, radius: (isMountain ? 0.52 : 0.45) * size, count: Math.round((isMountain ? 28 : 24) + (isMountain ? 7 : 6) * size), color: dustColor, floor: ground, seed: seed + 1 }));
    puffs.push(...dustRing({ sec: o.sec + 0.06, at: [o.at[0], o.at[1], ground], radius: (isMountain ? 3.5 : 3) * size, height: (isMountain ? 0.3 : 0.25) * size, count: Math.round((isMountain ? 52 : 44) + (isMountain ? 12 : 10) * size), color: dustColor, floor: ground, seed: seed + 2 }));
  }
  // 火星：往外甩、偏上，越飞越慢、往下掉，亮线长跟着速度；余烬：火碎了的时候（0.1～0.3 秒）从火里出来，慢、飘、一闪一闪地落
  const er = mulberry32(seed * 3373 + 41);
  const embers: Ember[] = [];
  const sparkCount = Math.round(120 + 40 * size);
  for (let i = 0; i < sparkCount; i++) {
    const d = unit(er);
    const dir: V3 = [d[0], d[1], Math.abs(d[2]) * 0.8 + 0.15];
    const n = Math.hypot(...dir);
    const sp = ((isMountain ? 25 : 22) + (isMountain ? 44 : 40) * er() * er()) * Math.sqrt(k);
    embers.push(
      new Ember(
        o.sec + 0.03 * er(),
        [o.at[0] + d[0] * (isMountain ? 0.45 : 0.3) * size * er(), o.at[1] + d[1] * (isMountain ? 0.45 : 0.3) * size * er(), o.at[2] + Math.abs(d[2]) * 0.25 * size * er()],
        [(dir[0] / n) * sp, (dir[1] / n) * sp, (dir[2] / n) * sp],
        1.8 + 2.2 * er(),
        16,
        (isMountain ? 0.42 : 0.35) + (isMountain ? 1.05 : 1.0) * er(),
        (0.022 + 0.03 * er()) * Math.sqrt(k) * (isMountain ? 0.92 : 1),
        (isMountain ? 0.03 : 0.028) + 0.02 * er(),
        SPARK_HOT,
        SPARK_COOL,
        0,
        0,
        ground,
      ),
    );
  }
  // 留几成（embers）：照样一颗颗算完再只收前面那几颗，后面的火星、光芒取的随机数和默认一样
  const keep = clamp01(o.embers ?? 1);
  const emberCount = Math.round(60 + 20 * size);
  for (let i = 0; i < emberCount; i++) {
    const d = unit(er);
    const r = fireRadius * Math.sqrt(er());
    const sp = (2 + 6 * er()) * Math.sqrt(k);
    const e = new Ember(o.sec + 0.1 + 0.2 * er(), [o.at[0] + d[0] * r, o.at[1] + d[1] * r, o.at[2] + Math.abs(d[2]) * r * 0.7], [d[0] * sp, d[1] * sp, Math.abs(d[2]) * sp + 1 + 2.5 * er()], 1.2 + 0.8 * er(), 4 + 3 * er(), 1.0 + 1.4 * er(), (0.025 + 0.03 * er()) * Math.sqrt(k), 0, EMBER_HOT, EMBER_COOL, 7 + 9 * er(), er() * 6.28, ground);
    if (i < Math.round(emberCount * keep)) embers.push(e);
  }
  // 发光小点：炸完以后散在火和尘里、慢慢往上飘，1～2 秒一闪一闪地暗下去（重力取负 = 往上浮）
  const floaters: Ember[] = [];
  const floatCount = Math.round(30 + 6 * size);
  for (let i = 0; i < floatCount; i++) {
    const a = er() * Math.PI * 2;
    const rr = (0.5 + 1.7 * Math.sqrt(er())) * size * 0.8;
    const sp = 0.25 + 0.9 * er();
    const b = er() * Math.PI * 2;
    const e = new Ember(o.sec + 0.15 + 0.4 * er(), [o.at[0] + Math.cos(a) * rr, o.at[1] + Math.sin(a) * rr, ground + 0.6 + (0.3 + 1.2 * er()) * size], [Math.cos(b) * sp, Math.sin(b) * sp, 0.2 + 0.4 * er()], 0.6, -0.25, 1.1 + 1.1 * er(), (0.05 + 0.05 * er()) * Math.sqrt(k), 0, FLOAT_HOT, FLOAT_COOL, 2.5 + 2.5 * er(), er() * 6.28, ground);
    if (i < Math.round(floatCount * keep)) floaters.push(e);
  }
  // 放射光芒：偏水平、往上开，长短不一，细（粗了像几根光棍）
  const rays: Ray[] = Array.from({ length: Math.round(14 + 3 * size) }, () => {
    const a = er() * Math.PI * 2, z = -0.1 + 0.95 * er() * er();
    const h = Math.sqrt(1 - z * z);
    return new Ray([Math.cos(a) * h, Math.sin(a) * h, z], (1.4 + 3.2 * er()) * k, (0.025 + 0.035 * er()) * Math.sqrt(k), 0.06 + 0.07 * er());
  });
  const light = o.light ?? 1;
  const endSec = Math.max(o.sec + 3, puffsEndSec(puffs), puffsEndSec(fire), ...embers.map((e) => e.sec + e.life), ...floaters.map((e) => e.sec + e.life));
  return {
    at: o.at,
    sec: o.sec,
    size,
    ground,
    shocks: isMountain
      ? [
          { at: o.at, sec: o.sec, radius: 2.4 * size, ringSec: clamp01(0.27 + 0.025 * size), strength: 1.3, chroma: 0.18, blur: 0.03, sphereFrac: 0.3, rim: 0.22, rimColor: [1, 0.86, 0.62] },
          { at: o.at, sec: o.sec + 0.06, radius: 3.6 * size, ringSec: 0.52, strength: 0.66, chroma: 0.11, rim: 0.1, rimColor: [1, 0.78, 0.45] },
        ]
      : [
          { at: o.at, sec: o.sec, radius: 2 * size, ringSec: clamp01(0.25 + 0.025 * size), strength: 1.25, chroma: 0.18, blur: 0.025, sphereFrac: 0.3 },
          { at: o.at, sec: o.sec + 0.06, radius: 3 * size, ringSec: 0.5, strength: 0.6, chroma: 0.1 },
        ],
    particles,
    particleScale: size / 4,
    blastwave: { at: [o.at[0], o.at[1], ground], sec: o.sec, size: (isMountain ? 1.8 : 1.5) * size },
    sparks: [{ ...sparkPresets.blast, at: o.at, sec: o.sec, size: (isMountain ? 0.64 : 0.55) * size, count: isMountain ? 22 : 18, seed: seed * 17 + 5 }],
    impacts: [{ sec: o.sec, strength: (isMountain ? 0.034 : 0.03) * Math.min(1.4, Math.sqrt(size / 4)), durationSec: isMountain ? 0.6 : 0.55, freq: 16 }],
    breakEvent,
    fire,
    puffs,
    embers,
    floaters,
    rays,
    light,
    endSec,
  };
};

const rayHead = (r: Ray, tau: number) => r.len * Math.min(1, 0.35 + tau / 0.025);

/** 这一秒的闪光（主画面，测深度）：1～2 帧的小白热核，放射光芒第 0 帧就有三四成长、0.025 秒长满，0.06～0.13 秒褪完 */
export const explosionGlows = (plan: ExplosionPlan, sec: number): GlowItem[] => {
  const t = sec - plan.sec;
  if (t < -START_EPS || t >= 0.2) return [];
  const tau = Math.max(0, t);
  const out: GlowItem[] = [];
  const k = plan.size / 4;
  const bias = 0.6 * plan.size;
  if (tau < 0.035) out.push(new Glow(plan.at, undefined, 0.1 + 0.14 * k, FLASH_CORE, 1 - 0.5 * (tau / 0.035), 1, bias));
  for (const r of plan.rays) {
    const u = tau / r.life;
    if (u >= 1) continue;
    const head = rayHead(r, tau);
    const tail = Math.max(0.12, head * (0.1 + 0.6 * u));
    const a: V3 = [plan.at[0] + r.dir[0] * tail, plan.at[1] + r.dir[1] * tail, plan.at[2] + r.dir[2] * tail];
    const b: V3 = [plan.at[0] + r.dir[0] * head, plan.at[1] + r.dir[1] * head, plan.at[2] + r.dir[2] * head];
    out.push(new Glow(a, b, r.width * (1 - 0.5 * u), RAY, (1 - u) ** 1.5, 0.9 * (1 - u), bias));
  }
  return out;
};

/** 泛光那一层（泛光光片.tsx 的 BloomGlowQuads）：核外面一小圈柔光（0.04 秒）、光芒的柔光、飘着的发光小点的光晕 */
export const explosionBloom = (plan: ExplosionPlan, sec: number): GlowItem[] => {
  const t = sec - plan.sec;
  if (t < -START_EPS) return [];
  const tau = Math.max(0, t);
  const out: GlowItem[] = [];
  const k = plan.size / 4;
  if (tau < 0.04) out.push(new Glow(plan.at, undefined, 0.2 + 0.2 * k, FIRE, 0.35 * (1 - tau / 0.04), 0.4));
  for (const r of plan.rays) {
    const u = tau / r.life;
    if (u >= 1) continue;
    const head = rayHead(r, tau);
    const b: V3 = [plan.at[0] + r.dir[0] * head, plan.at[1] + r.dir[1] * head, plan.at[2] + r.dir[2] * head];
    out.push(new Glow(plan.at, b, r.width * 3, RAY, 0.3 * (1 - u), 0.3));
  }
  for (const e of plan.floaters) {
    const ft = sec - e.sec;
    if (ft < -START_EPS || ft >= e.life) continue;
    const u = Math.max(0, ft) / e.life;
    out.push(new Glow(emberPos(e, Math.max(0, ft)), undefined, e.width * 4, e.hot, 0.18 * (1 - u) ** 1.3, 0.2));
  }
  return out;
};

// 一颗火星在 t 秒（出生后）的位置：线性阻力 + 重力的闭式解，落到地面就贴在地上
const emberPos = (e: Ember, t: number): V3 => {
  const ek = Math.exp(-e.drag * t);
  const g = (1 - ek) / e.drag;
  const fall = (e.gravity / e.drag) * (t - g);
  return [e.p[0] + e.v[0] * g, e.p[1] + e.v[1] * g, Math.max(e.floor + 0.02, e.p[2] + e.v[2] * g - fall)];
};

/** 这一秒的火星（亮线）和余烬（亮点）：GlowItem，主画面、测深度 */
export const emberGlows = (embers: readonly Ember[], sec: number): GlowItem[] => {
  const out: GlowItem[] = [];
  for (const e of embers) {
    const t = sec - e.sec;
    if (t < -START_EPS || t >= e.life) continue;
    const tau = Math.max(0, t);
    const u = tau / e.life;
    const p = emberPos(e, tau);
    const fade = (1 - u) ** 1.3;
    const flick = e.flicker > 0 ? 0.55 + 0.45 * Math.sin(e.flicker * tau + e.phase) * Math.sin(e.flicker * 0.37 * tau + 1.7 * e.phase) : 1;
    const color: [number, number, number] = [lerp(e.hot[0], e.cool[0], u), lerp(e.hot[1], e.cool[1], u), lerp(e.hot[2], e.cool[2], u)];
    const alpha = fade * Math.max(0.15, flick);
    if (e.streak > 0) {
      const q = emberPos(e, Math.max(0, tau - e.streak * (1 - 0.6 * u)));
      out.push(new Glow(q, p, e.width * (1 - 0.5 * u), color, alpha, 0.7 * (1 - u)));
    } else {
      out.push(new Glow(p, undefined, e.width, color, alpha, 0.5 * (1 - u)));
    }
  }
  return out;
};

const lightColor = (tau: number) => (tau < 0.03 ? '#fff0d2' : tau < 0.25 ? '#ffb468' : '#ff8a3c');

/** 这一秒的动态光（交给画布的 FxLightPool）：闪那一下（1～2 帧白光）最亮，0.025 秒的快褪接 0.4 秒的慢褪（暖橙）；后面余烬那盏一闪一闪地暗下去 */
export const explosionLights = (plan: ExplosionPlan, sec: number): FxLight[] => {
  const tau = sec - plan.sec;
  if (tau < -START_EPS || tau >= 1.6) return [];
  const t = Math.max(0, tau);
  const k = (plan.size / 4) * plan.light;
  const main = (0.62 * Math.exp(-t / 0.025) + 0.38 * Math.exp(-t / 0.38)) * 340 * k;
  const at: V3 = [plan.at[0], plan.at[1], Math.max(plan.at[2], plan.ground + 0.6 * plan.size * 0.25)];
  const out: FxLight[] = [];
  if (main > 0.5) out.push({ at, color: lightColor(t), intensity: main, distance: 16 * plan.size, decay: 1.2 });
  const embersOn = clamp01((t - 0.15) / 0.2) * clamp01((1.6 - t) / 1.0);
  const flick = 0.75 + 0.25 * Math.sin(t * 31) * Math.sin(t * 17 + 1.1);
  if (embersOn > 0) out.push({ at: [plan.at[0], plan.at[1], plan.ground + 0.8], color: '#ff7a2a', intensity: 9 * k * embersOn * flick, distance: 5 * plan.size, decay: 1.4 });
  return out;
};
