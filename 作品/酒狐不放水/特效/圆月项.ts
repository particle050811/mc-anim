// 圆月斩（纯函数）：原地转一整圈，一层套一层的大弧，外圈撕出几个尖；转满那一刻砍到，再往外推开、淡掉。照拔刀剑的水月。
// 带子放进 ribbons；灯放进 lights；声音、扫开的花瓣用 moonArt（放 arts）、moonGust（放 gusts）。角度：场景里的度，0 朝东、90 朝北。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInQuad, easeOutCubic, lerp, mulberry32, rad } from '@engine/core/数学.ts';
import { vAdd, vCross, vMad, vNorm, vRotate, vScale } from '@库/特效/向量.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import type { Ribbon, RibbonLook } from './流光项.ts';
import { hues, lamps, type Hue, white } from './颜色.ts';
import type { Gust } from './花瓣项.ts';
import { Band, Lamp } from './逐帧件.ts';

export type MoonRing = {
  /** 几时起刀、几时转满一圈（砍到的那一刻），隔 8～12 帧 */
  sec: number;
  hit: number;
  /** 圈的中心：她腰那么高 */
  at: V3;
  /** 最外那道弧的半径（格），默认 3.4 */
  radius?: number;
  /** 从哪个方向起刀、往哪边转（1 逆时针，−1 顺时针） */
  from?: number;
  turn?: 1 | -1;
  /** 圈歪几度、朝哪边低：机位平着看，朝镜头那边低一点才看得出是个圈。默认往南低 12 度 */
  tilt?: number;
  low?: number;
  /** 转满以后再往外推几格，默认 1.3 */
  push?: number;
  seed?: number;
};
/** 宽往固定的方向摊的带子。圈的宽斜着往外上方摊，像个浅碗：离镜头近的半边薄，不糊住人，远的半边宽 */
class Flat extends Band {
  readonly spread: readonly V3[];
  constructor(spread: readonly V3[], ...rest: ConstructorParameters<typeof Band>) {
    super(...rest);
    this.spread = spread;
  }
}
/** 砍到以后往外推、淡掉各几秒 */
const pushing = 12 / 60, fading = 12 / 60;
/** 几层弧：半径、半宽是最外那道的几成，尾巴拖几度，差几度起头 */
const layers: readonly { r: number; w: number; tail: number; late: number; hue: Hue; alpha: number; look: RibbonLook }[] = [
  { r: 1, w: 0.085, tail: 330, late: 0, hue: hues.white, alpha: 1, look: 'blade' },
  { r: 0.83, w: 0.07, tail: 250, late: 24, hue: hues.blue, alpha: 0.9, look: 'blade' },
  { r: 0.66, w: 0.05, tail: 290, late: 52, hue: hues.white, alpha: 0.75, look: 'blade' },
  { r: 1.13, w: 0.035, tail: 200, late: 12, hue: hues.blue, alpha: 0.8, look: 'wind' },
  { r: 0.5, w: 0.03, tail: 180, late: 70, hue: hues.blue, alpha: 0.6, look: 'wind' },
];
const frame = ({ from = 0, turn = 1, tilt = 12, low = 270 }: MoonRing) => {
  const up = vRotate([0, 0, 1], [-Math.sin(rad(low)), Math.cos(rad(low)), 0], rad(tilt)), n = vScale(up, turn), e1 = vNorm(vMad([Math.cos(rad(from)), Math.sin(rad(from)), 0], up, -(Math.cos(rad(from)) * up[0] + Math.sin(rad(from)) * up[1])));
  return { n, e1, e2: vCross(n, e1), up };
};
/** 这一刻头转到几度、往外推了几格、还剩几成亮 */
const stage = ({ sec, hit, push = 1.3 }: MoonRing, t: number) => {
  const after = t - hit;
  return { head: 360 * clamp01((t - sec) / (hit - sec)) ** 0.85, out: after > 0 ? push * easeOutCubic(clamp01(after / (pushing + fading))) : 0, left: after <= 0 ? 1 : (1 - 0.25 * clamp01(after / pushing)) * (1 - easeInQuad(clamp01((after - pushing) / fading))) };
};
export const moonRing = (ring: MoonRing, t: number): Ribbon[] => {
  const { sec, hit, at, radius = 3.4, seed = Math.round(ring.sec * 71) } = ring;
  if (t <= sec || t >= hit + pushing + fading) return [];
  const { e1, e2, up } = frame(ring), { head, out, left } = stage(ring, t), rand = mulberry32(seed), closed = clamp01((t - hit) / 0.05);
  const spot = (deg: number, r: number): V3 => vMad(vMad(at, e1, r * Math.cos(rad(deg))), e2, r * Math.sin(rad(deg)));
  /** 宽往哪边摊：从圈心往外，再抬起 rise 度 */
  const lean = (deg: number, rise: number): V3 => vAdd(vScale(vAdd(vScale(e1, Math.cos(rad(deg))), vScale(e2, Math.sin(rad(deg)))), Math.cos(rad(rise))), vScale(up, Math.sin(rad(rise))));
  const arc = (r: number, w: number, a0: number, a1: number, hue: Hue, alpha: number, look: RibbonLook, k: number): Ribbon[] => {
    if (a1 - a0 < 8) return [];
    const n = Math.max(6, Math.ceil((a1 - a0) / 6)), turns = Array.from({ length: n + 1 }, (_, i) => lerp(a0, a1, i / n));
    return [new Flat(turns.map((a) => lean(a, 38)), turns.map((a) => spot(a, r + out)), w * (1 - 0.35 * (1 - left)), look, hue, alpha * left, seed + k, k === 0 ? 1 : 0.6)];
  };
  // 转满以后每层都接成整圈：各层的头错开，接缝不在一处
  const bands = layers.flatMap(({ r, w, tail, late, hue, alpha, look }, i) => { const a1 = head - late * (1 - closed) + (i * 77 + 40) * closed; return arc(radius * r, radius * w, Math.max(0, a1 - lerp(tail, 372, closed)), a1, hue, alpha, look, i); });
  // 几缕细的，长短、里外不一
  for (let i = 0; i < 7; i++) {
    const r = radius * lerp(0.58, 1.24, rand()), tail = lerp(50, 150, rand()), a1 = head - lerp(0, 90, rand()) + 60 * closed;
    bands.push(...arc(r, radius * lerp(0.008, 0.02, rand()), Math.max(0, a1 - tail), a1, i % 2 ? hues.blue : hues.white, 0.75, 'wind', 10 + i));
  }
  // 外圈撕出来的尖：刀尖转到哪，哪儿甩出去一片，往外弯、越往头越细
  for (let i = 0; i < 7; i++) {
    const a = 28 + i * 50 + 16 * rand(), long = lerp(0.2, 0.42, rand()), age = clamp01((head - a) / 40);
    if (age <= 0) continue;
    const reach = easeOutCubic(age), along = Array.from({ length: 13 }, (_, j) => j / 12), turnAt = (u: number) => a - 40 + 54 * u * reach;
    bands.push(new Flat(along.map((u) => lean(turnAt(u), 20)), along.map((u) => spot(turnAt(u), radius * (0.98 + long * reach * u ** 2.4) + out * (1 + 0.5 * u))), along.map((u) => radius * 0.05 * Math.sin(Math.PI * u ** 0.75) + 0.002), 'blade', i % 3 ? hues.white : hues.blue, 0.9 * left, seed + 30 + i, 0.5));
  }
  return bands;
};
/** 跟着刀尖转的一盏灯，砍到那一刻中间再亮一下 */
export const moonLamps = (ring: MoonRing, t: number): Lamp[] => {
  const { sec, hit, at, radius = 3.4 } = ring;
  if (t <= sec || t >= hit + pushing + fading) return [];
  const { e1, e2 } = frame(ring), { head, left } = stage(ring, t), a = rad(head);
  return t < hit ? [new Lamp(vAdd(vMad(vMad(at, e1, radius * 0.8 * Math.cos(a)), e2, radius * 0.8 * Math.sin(a)), [0, 0, 0.3]), lamps.fox, 9, radius * 2.6)] : [new Lamp(vAdd(at, [0, 0, 0.6]), lamps.fox, 4 + 12 * Math.exp(-(t - hit) / 0.06) * left, radius * 3)];
};
/** 声音和刀刃那一层薄的月牙。整圈的弧在 动作声.ts 里出一声重的破风 */
export const moonArt = (ring: MoonRing): SwordArt => {
  const { n, e1 } = frame(ring), { sec, hit, at, radius = 3.4 } = ring;
  return { kind: 'arc', arc: { sec, center: at, normal: n, from: e1, sweepDeg: 360, radius: radius * 1.02, band: 0.3, sweepSec: hit - sec, lifeSec: hit - sec + 0.14, intensity: 0.7, color: white, sparks: 16 } };
};
/** 砍到那一刻贴着地往外推一圈花瓣 */
export const moonGust = ({ hit, at, radius = 3.4 }: MoonRing): Gust => ({ sec: hit, at, radius: radius * 1.7, power: 0.7, kind: 'ring' });
