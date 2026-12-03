// 爆炸（纯模块）：铁魔法苦力怕迫击炮、炸自己起飞、炮把羊毛罩炸开都用它。用户 12-01「迫击炮没有把方块擦掉，也没有方块飞溅，就好像没有炸一样」，12-02 要光、粒子到《设身处地10》0:48 那一下的量级。
// 一层层（时间从命中那一刻算）：白热闪光（0.1 秒）→ 动态光照亮几十米（橙黄，0.5 秒褪、余烬一闪一闪）→ 冲击扭曲（一团折射球扩成环）+ 铁魔法 blastwave 地面环
// → 方块真的炸掉（breakEvent：方块崩碎计划.ts 的 sphere，调用处并进自己那份崩碎计划，碎块几百上千块、带真实贴图、落地弹、再碎）
// → 火球热烟往外鼓、褪成黑烟往上飘，一柱尘往上翻、一圈尘浪贴地推开（烟尘计划.ts）→ 火星往外甩成亮线、余烬慢慢落。原版 explosion 火球（照 TNT 的撒法）默认不画了（vanilla）。
// size 是原版的爆炸威力（TNT 4、苦力怕 3）：扭曲环 2 × size 格、地面环 1.5 × size、坑半径默认 0.7 × size、尘浪推到 3 × size、尘柱翻到 2.2 × size 高。
// 坐标：场景坐标（Z 朝上，格）；时间：秒。画在 爆炸.tsx；扭曲交给 ShockDistortion（plan.shocks），震屏 plan.impacts 交给机位，动态光 explosionLights 交给画布的 FxLightPool。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp01, lerp, mulberry32 } from '../../engine/core/数学.ts';
import type { SphereBreak } from './方块崩碎计划.ts';
import { START_EPS, type Shock } from './冲击扭曲状态.ts';
import type { FxLight } from './动态光.tsx';
import { hexRgb, sparkPresets, type GlowItem, type HitSpark, type Rgb } from './命中火花状态.ts';
import { Glow } from './光片项.ts';
import { serverSendParticles, type ParticleSpawn } from './原版粒子状态.ts';
import { dustColors, dustColumn, dustRing, fireballPuffs, puffsEndSec, type Puff } from './烟尘计划.ts';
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
  /** 原版 explosion 火球贴图要不要（照 TNT 的撒法），默认不要 */
  vanilla?: boolean;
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
  /** 烟尘团：火球、黑烟、尘柱、尘浪 */
  puffs: Puff[];
  /** 火星（快、亮线）和余烬（慢、一闪一闪） */
  embers: Ember[];
  light: number;
  /** 最后一样东西散完 */
  endSec: number;
};

const FLASH_CORE = hexRgb('#fff4dc');
const FIRE = hexRgb('#ffb24a');
const FIRE_DEEP = hexRgb('#ff6a1e');
const SPARK_HOT = hexRgb('#fff0b8');
const SPARK_COOL = hexRgb('#ff5a14');
const EMBER_HOT = hexRgb('#ffb347');
const EMBER_COOL = hexRgb('#c2320a');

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
  const crater = o.crater ?? 0.7 * size;
  const craterAt: V3 = o.craterAt ?? [o.at[0], o.at[1], ground + 0.3];
  const dustColor = o.dustColor ?? dustColors.deepslate;
  const breakEvent: SphereBreak | null = crater > 0 ? { kind: 'sphere', sec: o.sec, center: craterAt, radius: crater, seed: seed * 7 + 3, dustColor } : null;
  const puffs: Puff[] = [...fireballPuffs({ sec: o.sec, at: o.at, radius: 0.55 * size, count: Math.round(26 + 7 * size), floor: ground, seed })];
  if (o.smoke ?? true) {
    puffs.push(...dustColumn({ sec: o.sec + 0.02, at: [o.at[0], o.at[1], ground], height: 2.2 * size, radius: 0.5 * size, count: Math.round(36 + 10 * size), color: dustColor, floor: ground, seed: seed + 1 }));
    puffs.push(...dustRing({ sec: o.sec + 0.03, at: [o.at[0], o.at[1], ground], radius: 3 * size, height: 0.28 * size, count: Math.round(34 + 9 * size), color: dustColor, floor: ground, seed: seed + 2 }));
  }
  // 火星：往外甩、偏上，越飞越慢、往下掉，亮线长跟着速度；余烬：慢、飘、一闪一闪地落
  const er = mulberry32(seed * 3373 + 41);
  const embers: Ember[] = [];
  const sparkCount = Math.round(160 + 80 * size);
  for (let i = 0; i < sparkCount; i++) {
    const d = unit(er);
    const dir: V3 = [d[0], d[1], Math.abs(d[2]) * 0.8 + 0.15];
    const n = Math.hypot(...dir);
    const sp = (22 + 40 * er() * er()) * Math.sqrt(k);
    embers.push(
      new Ember(o.sec + 0.03 * er(), [o.at[0] + d[0] * 0.3 * size * er(), o.at[1] + d[1] * 0.3 * size * er(), o.at[2] + Math.abs(d[2]) * 0.2 * size * er()], [(dir[0] / n) * sp, (dir[1] / n) * sp, (dir[2] / n) * sp], 1.8 + 2.2 * er(), 16, 0.35 + 1.0 * er(), (0.022 + 0.03 * er()) * Math.sqrt(k), 0.028 + 0.02 * er(), SPARK_HOT, SPARK_COOL, 0, 0, ground),
    );
  }
  const emberCount = Math.round(50 + 25 * size);
  for (let i = 0; i < emberCount; i++) {
    const d = unit(er);
    const sp = (3 + 8 * er()) * Math.sqrt(k);
    embers.push(
      new Ember(o.sec + 0.05 + 0.25 * er(), [o.at[0] + d[0] * 0.5 * size * er(), o.at[1] + d[1] * 0.5 * size * er(), o.at[2] + Math.abs(d[2]) * 0.4 * size * er()], [d[0] * sp, d[1] * sp, Math.abs(d[2]) * sp + 2 + 3 * er()], 1.1 + 0.8 * er(), 3.5 + 3 * er(), 1.3 + 1.8 * er(), (0.03 + 0.035 * er()) * Math.sqrt(k), 0, EMBER_HOT, EMBER_COOL, 7 + 9 * er(), er() * 6.28, ground),
    );
  }
  const light = o.light ?? 1;
  const endSec = Math.max(o.sec + 3, puffsEndSec(puffs), ...embers.map((e) => e.sec + e.life));
  return {
    at: o.at,
    sec: o.sec,
    size,
    ground,
    shocks: [
      { at: o.at, sec: o.sec, radius: 2 * size, ringSec: clamp01(0.25 + 0.025 * size), strength: 1.25, chroma: 0.18, blur: 0.08, sphereFrac: 0.3 },
      { at: o.at, sec: o.sec + 0.06, radius: 3 * size, ringSec: 0.5, strength: 0.6, chroma: 0.1 },
    ],
    particles,
    particleScale: size / 4,
    blastwave: { at: [o.at[0], o.at[1], ground], sec: o.sec, size: 1.5 * size },
    sparks: [{ ...sparkPresets.blast, at: o.at, sec: o.sec, size: 0.55 * size, count: 18, seed: seed * 17 + 5 }],
    impacts: [{ sec: o.sec, strength: 0.03 * Math.min(1.3, Math.sqrt(size / 4)), durationSec: 0.55, freq: 16 }],
    breakEvent,
    puffs,
    embers,
    light,
    endSec,
  };
};

/** 这一秒的闪光：头 0.12 秒一团白热的亮核，火球的橙光 0.45 秒褪掉（主画面，测深度） */
export const explosionGlows = (plan: ExplosionPlan, sec: number): GlowItem[] => {
  const tau = Math.max(0, sec - plan.sec);
  if (sec - plan.sec < -START_EPS || tau >= 0.45) return [];
  const out: GlowItem[] = [];
  const bias = 0.6 * plan.size;
  if (tau < 0.09) {
    const u = tau / 0.09;
    out.push({ a: plan.at, w: lerp(0.42, 0.3, u) * plan.size, color: FLASH_CORE, alpha: (1 - u) ** 1.4, hot: 0.9, bias });
  }
  const u = tau / 0.45;
  out.push({ a: [plan.at[0], plan.at[1], plan.at[2] + 0.3 * plan.size * u], w: lerp(0.55, 1.0, u) * plan.size, color: tau < 0.08 ? FIRE : FIRE_DEEP, alpha: 0.4 * (1 - u) ** 2.2, hot: 0.15 * (1 - u), bias });
  return out;
};

/** 泛光那一层（泛光光片.tsx 的 BloomGlowQuads）：闪光外面一大圈柔光，0.3 秒褪 */
export const explosionBloom = (plan: ExplosionPlan, sec: number): GlowItem[] => {
  const tau = Math.max(0, sec - plan.sec);
  if (sec - plan.sec < -START_EPS || tau >= 0.3) return [];
  const u = tau / 0.3;
  return [
    { a: plan.at, w: lerp(0.9, 1.4, u) * plan.size, color: FIRE, alpha: 0.42 * (1 - u) ** 1.8, hot: 0.2 * (1 - u) },
    { a: plan.at, w: 0.32 * plan.size, color: FLASH_CORE, alpha: tau < 0.07 ? 0.8 * (1 - tau / 0.07) : 0, hot: 1 },
  ];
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

const lightColor = (tau: number) => (tau < 0.06 ? '#fff0d2' : tau < 0.25 ? '#ffb468' : '#ff8a3c');

/** 这一秒的动态光（交给画布的 FxLightPool）：闪那一下最亮，0.05 秒的快褪接 0.4 秒的慢褪；后面余烬那盏一闪一闪地暗下去 */
export const explosionLights = (plan: ExplosionPlan, sec: number): FxLight[] => {
  const tau = sec - plan.sec;
  if (tau < -START_EPS || tau >= 1.6) return [];
  const t = Math.max(0, tau);
  const k = (plan.size / 4) * plan.light;
  const main = (0.62 * Math.exp(-t / 0.05) + 0.38 * Math.exp(-t / 0.38)) * 340 * k;
  const at: V3 = [plan.at[0], plan.at[1], Math.max(plan.at[2], plan.ground + 0.6 * plan.size * 0.25)];
  const out: FxLight[] = [];
  if (main > 0.5) out.push({ at, color: lightColor(t), intensity: main, distance: 16 * plan.size, decay: 1.2 });
  const embersOn = clamp01((t - 0.15) / 0.2) * clamp01((1.6 - t) / 1.0);
  const flick = 0.75 + 0.25 * Math.sin(t * 31) * Math.sin(t * 17 + 1.1);
  if (embersOn > 0) out.push({ at: [plan.at[0], plan.at[1], plan.ground + 0.8], color: '#ff7a2a', intensity: 9 * k * embersOn * flick, distance: 5 * plan.size, decay: 1.4 });
  return out;
};
