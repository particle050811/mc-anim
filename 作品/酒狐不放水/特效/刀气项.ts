// 飞出去的刀气（纯函数）：一道立着的月牙从刀上飞到打中的地方，返回这一刻的带子，直接放进 ribbons。剑技自带的月牙（SwordArt 的 drive）是平躺着飞的，从正面、背后看只剩一条线，所以另画这一道；要声音、灯、扫起来的灰就把 arcDrive 也放进 arts。
// 十字斩：两道同时到，先出的慢、后出的追上，角度 −62 和 28（`crossArcs`）。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerpV, rad } from '@engine/core/数学.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import { vAddScaled, vDist, vNorm, vSub } from '@库/特效/拔刀剑剑技/共用.ts';
import type { Ribbon } from './流光项.ts';
import { hues, type Hue, white } from './颜色.ts';
import { Band } from './逐帧件.ts';

export type FlyingArc = {
  /** 几时离手、几时打到（场里的秒） */
  sec: number;
  hit: number;
  /** 从哪飞到哪 */
  from: V3;
  to: V3;
  /** 顺着飞的方向看，月牙斜几度：0 平躺，90 立着 */
  roll: number;
  /** 弧的半径、最宽处的半宽（格），默认 2.3、0.26 */
  radius?: number;
  width?: number;
  hue?: Hue;
  alpha?: number;
  /** 打到以后接着往前飞几格才散完，默认 1.2；要穿过去就给大 */
  past?: number;
  seed?: number;
};
/** 打到以后散几秒 */
const spent = 0.12;
const points = Array.from({ length: 17 }, (_, i) => (i / 8 - 1) * 1.15);
/** 一道立着的月牙，身后跟两道淡的 */
export const flyingArc = ({ sec, hit, from, to, roll, radius = 2.3, width = 0.26, hue = hues.white, alpha = 1, past = 1.2, seed = Math.round(sec * 60) }: FlyingArc, t: number): Ribbon[] => {
  if (t <= sec || t >= hit + spent) return [];
  const d = vNorm(vSub(to, from)), over = clamp01((t - hit) / spent), k = clamp01((t - sec) / (hit - sec)), centre = lerpV(from, to, k), a = rad(roll), flat = vNorm([d[1], -d[0], 0]), side: V3 = [flat[0] * Math.cos(a), flat[1] * Math.cos(a), Math.sin(a)], grow = Math.min(1, (t - sec) / 0.05) * (1 + 0.25 * over), step = vDist(from, to) / (hit - sec);
  const arc = (back: number, r: number, w: number, look: Hue, strength: number, i: number): Ribbon => new Band(
    points.map((x): V3 => { const across = r * grow * Math.sin(x), along = past * over - back - 0.65 * r * (1 - Math.cos(x)); return [centre[0] + side[0] * across + d[0] * along, centre[1] + side[1] * across + d[1] * along, centre[2] + side[2] * across + d[2] * along]; }),
    points.map((x) => w * Math.cos(x * 1.25) ** 0.7 + 0.01), 'blade', look, strength * alpha * (1 - over) ** 1.3, seed + i, i ? 0.6 : 1, 14);
  const lag = (n: number) => Math.min(k * vDist(from, to), step * n);
  return [arc(0, radius, width, hue, 1, 0), ...[1, 2].map((i) => arc(lag(0.022 * i), radius * (1 - 0.1 * i), width * 0.42, hues.blue, 0.5 / i, i))];
};
/** 十字斩的两道：secs 是竖的、横的各几时离手，同一刻打到 */
export const crossArcs = ({ secs, ...rest }: Omit<FlyingArc, 'sec' | 'roll' | 'seed'> & { secs: readonly [number, number] }): readonly [FlyingArc, FlyingArc] => [{ ...rest, sec: secs[0], roll: -62 }, { ...rest, sec: secs[1], roll: 28 }];
/** 同一道刀气的声音、灯，和剑技自带的那片薄月牙。它的位置按环心算，往后让一个半径，前沿才和上面那道对齐 */
export const arcDrive = ({ sec, hit, from, to, roll, radius = 2.3 }: FlyingArc): SwordArt => {
  const dir = vNorm(vSub(to, from)), big = radius * 1.08;
  return { kind: 'drive', drive: { sec, from: vAddScaled(from, dir, -big), dir, roll, speed: vDist(from, to) / (hit - sec), radius: big, lifeSec: hit - sec + 0.05, color: white, intensity: 0.55 } };
};
