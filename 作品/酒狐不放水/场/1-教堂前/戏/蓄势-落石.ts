// 蓄势里酒狐躲开的两块陨石。头一块照着胸口来，酒狐往北让半步，擦着右手边砸在身后；第二块从天上照着刚让过去的那个地方落，酒狐往回一沉，从头顶过去，也砸在身后，炸开的火正好跟着全场停在半空。
// 飞着、炸着的都走 spellSec 那只钟（停拍以后停住），所以不交给 全场.ts 的 rocks、puffs，画在 蓄势-画面.tsx。纯数据。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, mulberry32 } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { planHitBurst, type HitBurstPlan } from '@库/特效/打中计划.ts';
import { dustRing, fireBurst, smokePlume, type Puff } from '@库/特效/烟尘计划.ts';
import { Lamp } from '../../../特效/逐帧件.ts';
import type { FireRock } from '../../../特效/火陨石项.ts';
import { b } from './交接.ts';
import { near } from './蓄势-机位.ts';
import { groundY } from './小工具.ts';

export type Miss = {
  rock: FireRock;
  /** 擦过酒狐身边、砸在地上的时刻 */
  pass: number;
  hit: number;
  /** 砸在哪 */
  at: V3;
};
const at = (frame: number) => b(31) + frame / 60;
/** from 出手、to 砸在地上（段内第几帧），路是一条弯一点的抛物线：起点、中间往哪拐、落点。pass 走到几成时擦过去 */
const miss = (from: number, to: number, path: readonly [V3, V3, V3], size: number, pass: number, seed: number): Miss => {
  const [p, q, r] = path, t0 = at(from), hit = at(to);
  return {
    rock: { from: t0, to: hit, size, seed, at: (sec) => { const u = (sec - t0) / (hit - t0), w = 1 - u; return [0, 1, 2].map((i) => w * w * p[i]! + 2 * u * w * q[i]! + u * u * r[i]!) as unknown as V3; } },
    pass: t0 + pass * (hit - t0), hit, at: r,
  };
};
export const misses: readonly Miss[] = [
  miss(46, 72, [near(15.2, 1.2, 2.8), near(4, 2.2, 3), near(-1.9, -1, 0.1)], 1, 0.85, 3141),
  miss(62, 95, [near(10, 7, 10.5), near(3.6, 2.8, 5.4), near(-2.7, -1.3, 0.1)], 1.35, 0.78, 3157),
];

/** 砸在地上炸开：火、黑烟、贴地的一圈尘，再加火星和碎块 */
export const missPuffs: readonly Puff[] = misses.flatMap(({ hit, at: p, rock }, i) => [
  ...fireBurst({ sec: hit, at: [p[0], p[1], p[2] + 0.4], radius: 1.1 * rock.size, count: 16 + 10 * i, floor: groundY, seed: rock.seed }),
  ...smokePlume({ sec: hit + 0.03, at: [p[0], p[1], p[2] + 0.5], radius: 1.1 * rock.size, count: 14, floor: groundY, seed: rock.seed + 1 }),
  ...dustRing({ sec: hit, at: p, radius: 2.2 * rock.size, height: 0.6, count: 22, floor: groundY, seed: rock.seed + 2 }),
]);
export const missBursts: readonly HitBurstPlan[] = misses.map(({ hit, at: p, rock }, i) => planHitBurst({ kind: 'cleave', at: [p[0], p[1], p[2] + 0.3], sec: hit, strength: 1.2 + 0.5 * i, dir: [-0.5, -0.2, -1], normal: [0, 0, 1], ground: groundY, seed: rock.seed + 3, flash: 0.7, invert: false, cracks: false }));
/** 陨石自己的火光和炸开那一下的光。sec 走 spellSec 那只钟：停拍以后火光也停在那儿 */
export const missLights = (sec: number): FxLight[] => misses.flatMap(({ rock, hit, at: p }, i) => {
  if (sec < rock.from || sec > hit + 0.7) return [];
  if (sec < hit) return [new Lamp(rock.at(sec), '#ff8a3a', 34 * clamp01((sec - rock.from) / 0.08), 9)];
  return [new Lamp([p[0], p[1], p[2] + 1], i ? '#ff7a2c' : '#ff9a4a', 60 * Math.exp(-(sec - hit) / 0.16), 11)];
});
/** 溅起来的小石块，跟着爆炸往外飞；停拍以后悬在半空 */
export type Chip = { hit: number; at: V3; v: V3; size: number; spin: V3 };
export const chips: readonly Chip[] = misses.flatMap(({ hit, at: p, rock }) => {
  const rand = mulberry32(rock.seed + 9);
  return Array.from({ length: 34 }, (): Chip => {
    const a = rand() * Math.PI * 2, up = 0.35 + 0.65 * rand(), speed = (3 + 9 * rand()) * rock.size;
    return { hit, at: [p[0] + 0.3 * Math.cos(a), p[1] + 0.3 * Math.sin(a), p[2] + 0.15], v: [Math.cos(a) * speed * 0.8, Math.sin(a) * speed * 0.8, 9 * up], size: 0.05 + 0.13 * rand() ** 1.6, spin: [rand() * 14 - 7, rand() * 14 - 7, rand() * 14 - 7] };
  });
});
/** 小石块这一刻飞到哪；落了地就停在地上 */
export const chipAt = (c: Chip, sec: number): V3 => { const u = Math.max(0, sec - c.hit); return [c.at[0] + c.v[0] * u, c.at[1] + c.v[1] * u, Math.max(groundY + c.size / 2, c.at[2] + c.v[2] * u - 11 * u * u)]; };
