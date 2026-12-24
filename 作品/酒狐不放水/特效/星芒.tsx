// 金色星芒 `Starbursts`：画 星芒项.ts 的每一下，放在场景坐标那层。
// 一下分四样：中心过曝的一团、头几帧就到位的十来根长刺、几百条越飞越慢的火星（刚炸开时从中心连出去，随后尾巴离开中心）、慢慢往下掉的余烬。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32 } from '@engine/core/数学.ts';
import { unitOnSphere } from '@库/特效/拔刀剑剑技/共用.ts';
import { vMad, vNorm } from '@库/特效/向量.ts';
import type { Starburst } from './星芒项.ts';
import { Streaks, type Streak } from './火星条.tsx';
import { gold } from './颜色.ts';

/** 炸完全部灭掉要多久（秒） */
export const starburstSec = 1.1;

export const streaksOf = ({ sec: from, at: born, dir, strength, color = gold, drift, seed }: Starburst, sec: number): Streak[] => {
  const age = sec - from;
  if (age < -1e-6 || age >= starburstSec) return [];
  const at = drift ? vMad(born, drift, (1 - Math.exp(-5 * age)) / 5) : born;
  const rand = mulberry32(seed * 7919 + 13), out: Streak[] = [], size = 3.6 * strength ** 1.1, thick = Math.sqrt(strength), aim = dir && vNorm(dir);
  /** 越飞越慢，再往下坠一点 */
  const fly = (d: V3, reach: number, k: number, fall: number, t: number): V3 => { const s = Math.max(0, t), p = vMad(at, d, reach * (1 - Math.exp(-k * s))); return [p[0], p[1], p[2] - fall * s * s]; };
  const direction = (): V3 => { const u = unitOnSphere(rand); return aim ? vNorm(vMad(u, aim, 0.95)) : u; };
  const flash = clamp01(1 - age / 0.2);
  if (flash > 0) out.push({ a: at, b: at, w: size * (0.42 + 0.2 * (1 - flash)), heat: 0.5, alpha: 0.7 * flash ** 1.4, color, round: true });
  for (let i = 0; i < 14; i++) {
    const d = direction(), reach = size * lerp(0.55, 1.25, rand()), life = lerp(0.07, 0.15, rand());
    if (age < life) out.push({ a: at, b: vMad(at, d, reach * Math.min(1, 0.55 + age / 0.05)), w: 0.05 * thick, heat: 1, alpha: 1 - (age / life) ** 2, color });
  }
  const count = Math.round(170 + 150 * Math.min(2.4, strength));
  for (let i = 0; i < count; i++) {
    const d = direction(), reach = size * lerp(0.22, 1.05, rand() ** 0.9), k = lerp(8, 17, rand()), lag = lerp(0.03, 0.085, rand()), life = lerp(0.18, 0.55, rand() ** 1.5), w = thick * (0.017 + 0.036 * rand() ** 2), u = age / life;
    if (u < 1) out.push({ a: fly(d, reach, k, 2.4, age - lag), b: fly(d, reach, k, 2.4, age + 0.012), w: w * (1 - 0.35 * u), heat: 1 - 0.85 * u ** 1.2, alpha: (1 - u) ** 0.55, color });
  }
  const embers = Math.round(46 * Math.min(2, strength));
  for (let i = 0; i < embers; i++) {
    const d = direction(), reach = size * lerp(0.3, 0.95, rand()), life = lerp(0.5, starburstSec, rand()), u = age / life, w = 0.014 + 0.014 * rand(), flicker = 0.7 + 0.3 * Math.sin(age * 40 * (0.6 + rand()) + rand() * 6);
    if (u < 1) out.push({ a: fly(d, reach, 4.2, 3.2, age - 0.03), b: fly(d, reach, 4.2, 3.2, age), w, heat: 0.7 * (1 - u), alpha: (1 - u) * flicker, color });
  }
  // 过曝的那一团最后画，盖在火星的根上
  if (flash > 0) out.push({ a: at, b: at, w: size * 0.34 * (0.55 + 0.45 * flash), heat: 1, alpha: flash ** 0.7, color, round: true });
  return out;
};

export const Starbursts: React.FC<{ items: readonly Starburst[]; sec: number }> = ({ items, sec }) => <Streaks items={items.flatMap((s) => streaksOf(s, sec))} />;
