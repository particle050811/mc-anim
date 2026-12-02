// 爆炸（纯模块，给铁魔法苦力怕迫击炮这类用）：一下闪光 + 火球（原版 explosion 粒子，照 TNT 的 HugeExplosionSeedParticle：8 刻里每刻在 ±size 格里撒 6 个，
// 越晚撒的越小）+ 一圈 poof 烟 + 往外甩的橙色火花 + 冲击扭曲（一圈大的、紧跟一圈淡的）+ 铁魔法的 blastwave 地面环（苦力怕迫击炮.tsx 的 Blastwave）。方块碎块不在这里。
// size 是原版的爆炸威力（TNT 4、苦力怕 3）：扭曲环跑到 2 × size 格，地面环 1.5 × size 格（铁魔法迫击炮 5 × 1.2 = 6 就是 size 4），粒子位置的散布照 size，粒子大小按 size / 4 放大。
// 坐标：场景坐标（Z 朝上，格）；时间：秒（粒子的出生刻 = 秒 × 20）。画在 爆炸.tsx；扭曲交给 ShockDistortion（plan.shocks）。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp01, lerp, mulberry32 } from '../../engine/core/数学.ts';
import { START_EPS, type Shock } from './冲击扭曲状态.ts';
import { hexRgb, sparkPresets, type GlowItem, type HitSpark } from './命中火花状态.ts';
import { serverSendParticles, type ParticleSpawn } from './原版粒子状态.ts';
import type { Impact } from './震屏.ts';

export type ExplosionOptions = {
  at: V3;
  sec: number;
  /** 爆炸威力（原版：TNT 4、苦力怕 3），默认 4 */
  size?: number;
  /** 地面环贴在哪个高度（场景 z），默认 at 的高度 */
  ground?: number;
  /** 要不要那圈 poof 烟，默认要 */
  smoke?: boolean;
  seed?: number;
};

export type ExplosionPlan = {
  at: V3;
  sec: number;
  size: number;
  shocks: Shock[];
  /** 给 VanillaParticles（size 传 particleScale） */
  particles: ParticleSpawn[];
  particleScale: number;
  /** 给 Blastwave：at、命中秒、size */
  blastwave: { at: V3; sec: number; size: number };
  sparks: HitSpark[];
  /** 建议的震屏 */
  impacts: Impact[];
};

export const explosionFx = (o: ExplosionOptions): ExplosionPlan => {
  const size = o.size ?? 4;
  const seed = o.seed ?? 1;
  // 出生刻往前挪 START_EPS：命中那一帧算出来的刻带浮点误差时第 0 刻也画得出
  const tick0 = (o.sec - START_EPS) * 20;
  const rand = mulberry32(seed * 5651 + 9);
  const particles: ParticleSpawn[] = [];
  // HugeExplosionSeedParticle：寿命 8 刻，每刻 6 个 explosion，位置 ±(随机 − 随机) × 4，xd = 年龄 / 寿命（explosion 的半边长 2 × (1 − xd × 0.5)）
  for (let age = 0; age < 8; age++) {
    for (let i = 0; i < 6; i++) {
      const offset: V3 = [(rand() - rand()) * size, (rand() - rand()) * size, (rand() - rand()) * size * 0.7];
      particles.push({ kind: 'explosion', 刻: tick0 + age, p: [o.at[0] + offset[0], o.at[1] + offset[1], o.at[2] + offset[2]], v: [age / 8, 0, 0], seed: seed * 1009 + age * 7 + i });
    }
  }
  if (o.smoke ?? true) particles.push(...serverSendParticles('poof', tick0, o.at, 24, [size * 0.25, size * 0.25, size * 0.15], 0.35, seed * 13 + 1));
  const ground = o.ground ?? o.at[2];
  return {
    at: o.at,
    sec: o.sec,
    size,
    shocks: [
      { at: o.at, sec: o.sec, radius: 2 * size, ringSec: clamp01(0.25 + 0.025 * size), strength: 1.1, chroma: 0.15, blur: 0.06, sphereFrac: 0.3 },
      { at: o.at, sec: o.sec + 0.06, radius: 2.8 * size, ringSec: 0.45, strength: 0.5, chroma: 0.1 },
    ],
    particles,
    particleScale: size / 4,
    blastwave: { at: [o.at[0], o.at[1], ground], sec: o.sec, size: 1.5 * size },
    sparks: [{ ...sparkPresets.blast, at: o.at, sec: o.sec, size: 0.55 * size, count: 18, seed: seed * 17 + 5 }],
    impacts: [{ sec: o.sec, strength: 0.03 * Math.min(1.3, Math.sqrt(size / 4)), durationSec: 0.55, freq: 16 }],
  };
};

const FLASH_CORE = hexRgb('#ffc979');
const FLASH_HALO = hexRgb('#ff7a26');

/** 这一秒的闪光：头 0.1 秒一团亮核，光晕 0.22 秒褪掉 */
export const explosionGlows = (plan: ExplosionPlan, sec: number): GlowItem[] => {
  const tau = Math.max(0, sec - plan.sec);
  if (sec - plan.sec < -START_EPS || tau >= 0.22) return [];
  const out: GlowItem[] = [];
  const bias = 0.5 * plan.size;
  if (tau < 0.1) out.push({ a: plan.at, w: lerp(0.75, 0.5, tau / 0.1) * plan.size, color: FLASH_CORE, alpha: (1 - tau / 0.1) ** 1.5, hot: 0.55, bias });
  out.push({ a: plan.at, w: lerp(1.3, 1.8, tau / 0.22) * plan.size, color: FLASH_HALO, alpha: 0.38 * (1 - tau / 0.22) ** 2, bias });
  return out;
};
