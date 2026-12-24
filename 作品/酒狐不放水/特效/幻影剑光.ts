// 一把幻影剑身子以外的光（纯函数）：身上一层冷蓝的晕、飞的时候柄尾拖的尾巴、亮出来那一下、扎进去那一下、碎掉。剑身是库里的网格，在暗红的天底下发暗，晕和灯加在外面；别去调亮剑身，再亮就加成一根白针。
// 给的是这一刻的位置和过了几秒，时刻由 场/1-教堂前/幻影剑项.ts 算。碎成 16 颗星点照重锋（EntityAbstractSummonedSword.burst），残片是自己加的，光有星点看不出是剑碎了。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, smoothstep } from '@engine/core/数学.ts';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import type { Flare, FlareTex } from '@库/特效/拔刀剑剑技/闪光状态.ts';
import { rngFor, sparkGlows, type SparkBirth, unitOnSphere, vAdd, vAddScaled, vCross, vNorm, vRotate, vScale } from '@库/特效/拔刀剑剑技/共用.ts';
import { Band } from './逐帧件.ts';
import type { Ribbon } from './流光项.ts';
import { blue, hues, white } from './颜色.ts';

/** 剑尖、柄尾离护手几格（模型没缩的时候） */
export const swordTip = 2.25, swordPommel = 1.49;

/** 每帧现造的闪光片，用类的来由见 逐帧件.ts */
export class Flash implements Flare {
  readonly tex: FlareTex;
  readonly at: V3;
  readonly size: number;
  readonly rot: number;
  readonly color: Rgb;
  readonly alpha: number;
  readonly bias: number;
  constructor(tex: FlareTex, at: V3, size: number, rot: number, color: Rgb, alpha: number, bias = 0.4) {
    this.tex = tex;
    this.at = at;
    this.size = size;
    this.rot = rot;
    this.color = color;
    this.alpha = alpha;
    this.bias = bias;
  }
}
export type Lights = { glows: GlowItem[]; flares: Flare[]; ribbons: Ribbon[] };
export const noLights = (): Lights => ({ glows: [], flares: [], ribbons: [] });
const shine = (x: number) => (x <= 0 || x >= 1 ? 0 : (1 - x) ** 1.4);

/** 身上的晕：scale 是模型缩到几成，glint 是这一刻亮起来几成（人要顺着它闪过去了），far 是离镜头几格，远处那颗星要跟着放大才看得见 */
export const swordHalo = (at: V3, dir: V3, scale: number, alpha: number, glint: number, far: number): Lights => {
  const tip = vAddScaled(at, dir, swordTip * scale), end = vAddScaled(at, dir, -swordPommel * scale), out = noLights();
  out.glows.push(new Glow(end, tip, scale * (0.36 + 0.3 * glint), blue, alpha * (0.2 + 0.4 * glint)), new Glow(vAddScaled(at, dir, -0.3 * scale), tip, scale * 0.05, white, alpha * (0.42 + 0.5 * glint), 0.6, 0.12));
  if (glint > 0.02) out.flares.push(new Flash('Star', at, Math.max(0.4 + 0.6 * glint, far * 0.028 * glint), 0, white, Math.min(1, 1.3 * glint), 0.8), new Flash('Halo', at, Math.max(0.5, far * 0.025) * (0.6 + 0.8 * glint), 0.7, blue, 0.55 * glint, 0.8));
  return out;
};
/** 亮出来那一下：剑心一颗小四芒星 */
export const swordBorn = (at: V3, age: number, seed: number): Lights => ({ ...noLights(), flares: age >= 0 && age < 0.14 ? [new Flash('Star', at, 0.55 + 1.6 * age, (seed % 7) * 0.1, white, shine(age / 0.14))] : [] });
/** 飞的时候拖的尾巴：path 从尾到头是护手后头那一点刚走过的路。头上收窄，接在剑身上，不比剑宽 */
export const swordTrail = (path: readonly V3[], scale: number, strength: number, seed: number): Ribbon[] => {
  const wide = (w: number) => path.map((_, i) => { const u = i / (path.length - 1); return w * scale * (0.05 + 0.95 * u ** 0.8) * (1 - 0.6 * smoothstep(0.7, 1, u)); });
  return [new Band(path, wide(0.15), 'comet', hues.blue, 0.85 * strength, seed, 0.7, 24), new Band(path, wide(0.055), 'comet', hues.white, 0.9 * strength, seed + 1, 0.3, 24)];
};
/** 扎进去那一下：一颗星、往回溅的一小把火星、扎口上撑开的一圈。tip 是剑尖扎的那一点 */
export const swordHit = (tip: V3, dir: V3, age: number, seed: number): Lights => {
  if (age < 0 || age > 0.4) return noLights();
  const r = rngFor(seed, 9), births: SparkBirth[] = Array.from({ length: 12 }, () => ({ sec: 0, p: tip, v: vAdd(vScale(dir, -(3 + 6 * r())), vScale(unitOnSphere(r), 4.5)) }));
  return {
    glows: sparkGlows(births, age, { life: 0.38, drag: 6, gravity: 10, width: 0.024, seed }),
    flares: [...(age < 0.1 ? [new Flash('Star', tip, 0.45, 0.3, white, shine(age / 0.1), 0.5)] : []), ...(age < 0.2 ? [new Flash('Halo', tip, 0.15 + 0.5 * easeOutCubic(age / 0.2), (seed % 9) * 0.4, blue, 0.75 * shine(age / 0.2), 0.5)] : [])],
    ribbons: [],
  };
};
/** 碎掉：剑身断成九截，翻着往外散、慢慢落；中间一下尖刺和一圈光，十六颗星点 */
export const swordBreak = (at: V3, dir: V3, scale: number, age: number, seed: number): Lights => {
  if (age < 0 || age > 0.6) return noLights();
  const r = rngFor(seed, 31), out = noLights(), mid = vAddScaled(at, dir, 0.4 * scale), side = vNorm(vCross(dir, [0.31, 0.17, 0.93]));
  const births: SparkBirth[] = Array.from({ length: 16 }, () => ({ sec: 0, p: vAddScaled(at, dir, lerp(-swordPommel, swordTip, r()) * scale), v: vScale(unitOnSphere(r), 3 + 6 * r()) }));
  out.glows.push(...sparkGlows(births, age, { life: 0.5, drag: 5, gravity: 7, width: 0.022, seed: seed + 3 }));
  for (let i = 0; i < 9; i++) {
    const life = 0.34 + 0.22 * r(), away = vAdd(vScale(unitOnSphere(r), 1.5 + 1.6 * r()), [0, 0, 0.9]), spin = (r() - 0.5) * 26, axis = unitOnSphere(r), long = (0.2 + 0.18 * r()) * scale, u = age / life;
    if (u >= 1) continue;
    const slow = (1 - Math.exp(-4 * age)) / 4, p = vAdd(vAddScaled(vAddScaled(at, dir, lerp(-swordPommel, swordTip, (i + 0.5) / 9) * scale), away, slow), [0, 0, -3.5 * age * age]), d = vRotate(vRotate(dir, axis, spin * age), side, spin * 0.4 * age);
    out.ribbons.push(new Band([vAddScaled(p, d, -long), p, vAddScaled(p, d, long)], 0.075 * scale * (1 - 0.5 * u), 'beam', i % 3 ? hues.white : hues.blue, (1 - u) ** 1.2, seed + i, 0.5));
  }
  // 闪光只给一点：大了糊成一团白，看不出是剑碎了
  if (age < 0.07) out.flares.push(new Flash('Star', mid, 0.5 + 2 * age, (seed % 11) * 0.5, white, 0.7 * shine(age / 0.07), 0.6));
  if (age < 0.2) out.flares.push(new Flash('Halo', mid, 0.18 + 0.5 * easeOutCubic(age / 0.2), (seed % 13) * 0.4, blue, 0.4 * shine(age / 0.2), 0.6));
  return out;
};
/** 扎上去以后剑身来回抖两下，顺着剑身挪几格 */
export const swordQuiver = (age: number) => (age < 0 || age > 0.3 ? 0 : 0.09 * Math.exp(-age / 0.05) * Math.sin(age * 120));
/** 刚亮出来几成大：冲过头一点再回来 */
export const swordGrow = (age: number) => { const x = clamp01(age / 0.1) - 1; return Math.max(0.02, 1 + x * x * (2.7 * x + 1.7)); };
