// 红圈的幻影剑（纯数据、纯函数）：对射交过来的四把跟在酒狐肩后，升到她头顶；她抬头那一镜一根接一根添到十二把，围着陨石一圈剑尖冲着她；刀尖一压全落下来，四把钉穿两扇翅膀，八把插在她东边、北边，居合以后一把把碎。
// 换镜的时候剑也换位置：她头顶那一圈在她眼里和在旁边看不是同一种摆法，中间隔着切镜，看不出来。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerpV, rad, smoothstep01 } from '@engine/core/数学.ts';
import { meteorSpot, onGround, starts } from './交接.ts';
import { keptAt } from './对射-幻影剑.ts';
import { cue, foxAt, frame as f, gazeAt, herEye } from './红圈-走位.ts';
import { add, norm, row } from './小工具.ts';
import type { BladePose, Phantom } from './类型.ts';

/** 剑尖离护手几格（照 幻影剑项.ts） */
const reach = 2.25 * 0.5;
const ease = (t: number, a: number, z: number) => smoothstep01(clamp01((t - a) / (z - a)));

// ── 肩后 ──
const degs = [-63, -22, 22, 63];
/** 离正上方 deg 度的一格，yaw 是人朝哪 */
const fan = (deg: number, base: V3, yaw: number, t: number): BladePose => {
  const s = Math.sin(rad(deg)), c = Math.cos(rad(deg)), [x, y] = [Math.cos(rad(yaw)), Math.sin(rad(yaw))], out = 0.6 + 0.05 * Math.sin(t * 5 + deg * 0.1);
  return { at: add(base, x * s * out * 1.15 + y * 0.42, y * s * out * 1.15 - x * 0.42, 1.3 + c * out), dir: norm([x * s + y * 0.22, y * s - x * 0.22, c * 0.95 + 0.12]), roll: deg };
};
/** 从对射交过来的样子收拢到自己这套；瞬步时在后头追过去，比人晚几帧到 */
const shoulder = (i: number) => (t: number): BladePose => {
  const there = foxAt(starts.circle), given = keptAt(i)(starts.circle), base = t < cue.out ? foxAt(t) : lerpV(foxAt(cue.out - 1e-3), foxAt(cue.in + 1e-3), ease(t, cue.out, cue.in + 4 * f)), mine = fan(degs[i]!, base, t < cue.out ? -57 : -75, t), k = ease(t, starts.circle, starts.circle + 0.3);
  return { at: lerpV(add(base, given.at[0] - there[0], given.at[1] - there[1], given.at[2] - there[2]), mine.at, k), dir: norm(lerpV(given.dir, mine.dir, k)), roll: mine.roll };
};
// ── 她头顶 ──
const spot = onGround(meteorSpot);
const crown = (i: number, t: number): BladePose => { const a = rad(45 + 90 * i + 50 * (t - cue.over)), c = Math.cos(a), s = Math.sin(a); return { at: add(spot, c * 0.72, s * 0.72, 3.25), dir: norm([-c * 0.2, -s * 0.2, -1]), roll: 90 * i }; };
/** 升过去：先往她那边平着掉头，再剑尖朝下 */
const rising = (i: number) => (t: number): BladePose => {
  if (t < cue.rise) return shoulder(i)(t);
  const from = shoulder(i)(cue.rise), to = crown(i, t), u = clamp01((t - cue.rise - i * f) / (cue.over - cue.rise - 3 * f)), k = smoothstep01(u), p = lerpV(from.at, to.at, k), level = norm([to.at[0] - from.at[0], to.at[1] - from.at[1], 0.5]);
  return { at: add(p, 0, 0, 0.7 * Math.sin(Math.PI * k)), dir: norm(k < 0.5 ? lerpV(from.dir, level, k * 2) : lerpV(level, to.dir, k * 2 - 1)), roll: 90 * i };
};

// ── 她眼里 ──
const count = 12;
/** 第几格（从正右往上数，一格 30 度）：四把老的先占住四角，添的顺着一圈补 */
const slots = { kept: [1, 4, 7, 10], more: [5, 6, 8, 9, 11, 0, 2, 3] } as const;
export const bornAt = (k: number) => cue.eyes + (2 + 2.9 * k) * f;
/** 围着视线一圈，剑尖朝里、冲着她；添的从远处亮出来、七帧里扎到跟前（在眼前亮，那颗星会糊掉半边画面）；最后三帧整圈往她脸上落 */
const ringed = (slot: number, born = -1) => (t: number): BladePose => {
  const d = gazeAt(t), up: V3 = [0, -d[2], d[1]], a = rad(slot * (360 / count) + 15 + 9 * (t - cue.eyes)), [c, s] = [Math.cos(a), Math.sin(a)], fall = clamp01((t - cue.press + 2 * f) / (4 * f)) ** 2, deep = (2.05 - 0.95 * fall) * (1 + 2.6 * (1 - ease(t, born, born + 7 * f))), wide = 1 + 2.6 * (1 - ease(t, born, born + 7 * f));
  const tip = add(herEye, d[0] * deep + (c * 0.86 + up[0] * s * 0.47) * wide, d[1] * deep + up[1] * s * 0.47 * wide, d[2] * deep + up[2] * s * 0.47 * wide), n = norm([-c * 0.74, -0.74 * s * up[1] - 0.67 * d[1], -0.74 * s * up[2] - 0.67 * d[2]]);
  return { at: add(tip, -n[0] * reach, -n[1] * reach, -n[2] * reach), dir: n, roll: slot * 30 };
};

// ── 落下来 ──
type Landing = { at: V3; dir: V3; hit: number; end: number };
/** 钉翅膀的四把穿过翅骨的哪一点：靠镜头那扇（南）两把、里头那扇（北）两把，照骨骼量的。柄往外倒，从镜头看全在她身子右边（剑发的光隔着人也透得出来，藏在她身后的会像扎在她身上） */
export const pierced: readonly V3[] = ([[48.92, -111.76, 0.42], [48.6, -111.47, 0.48], [49.02, -110.42, 0.42], [48.8, -110.53, 0.45]] as const).map(([x, y, z]) => onGround([x, y, z]));
export const pins: readonly Landing[] = pierced.map((p, i) => { const dir = norm(([[-0.2, 0.2, -1], [-0.1, 0.1, -1], [-0.26, -0.14, -1], [-0.2, -0.08, -1]] as const)[i]! as unknown as V3), down = (p[2] - spot[2]) / -dir[2]; return { at: add(p, dir[0] * down, dir[1] * down, dir[2] * down), dir, hit: cue.pinned + (i % 2 ? -f : 0), end: cue.hit + (2 + i * 2.5) * f }; });
/** 其余八把沿着红圈插一溜：北、东、东南，西边留给居合，正南留给镜头。圈里只剩她和钉着的翅膀。碎的时候离镜头近的先碎，趁打中那几帧的亮光 */
const others: readonly Landing[] = [118, 94, 46, 26, 4, -20, -43, -66].map((deg, i) => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return { at: add(spot, 2.6 * c, 2.6 * s, 0), dir: norm([-0.1 * c, -0.1 * s, -1]), hit: cue.wide + (7 + i * 0.8) * f, end: cue.hit + (3 + (7 - i) * 1.6) * f }; });
const falling = (l: Landing, high: number): BladePose => ({ at: add(l.at, -l.dir[0] * high, -l.dir[1] * high, -l.dir[2] * high), dir: l.dir });
const landed = (l: Landing, high: number): Phantom['stages'] => [{ from: cue.wide - 1e-4, how: 'free', pose: () => falling(l, high) }, { from: cue.wide + 3 * f, how: 'fly' }, { from: l.hit, how: 'stuck', at: l.at, dir: l.dir }];

export const phantoms: readonly Phantom[] = [
  ...pins.map((l, i): Phantom => ({ id: `肩后${i}`, born: starts.circle, end: l.end, quiet: i % 2 === 1, stages: [{ from: starts.circle, how: 'free', pose: rising(i) }, { from: cue.eyes - 1e-4, how: 'free', pose: ringed(slots.kept[i]!) }, ...landed(l, 4.4 + 0.15 * i)] })),
  ...others.map((l, i): Phantom => ({ id: `圈${i}`, born: bornAt(i), end: l.end, quiet: i % 3 !== 0, stages: [{ from: bornAt(i), how: 'free', pose: ringed(slots.more[i]!, bornAt(i)) }, ...landed(l, 3.7 + 0.12 * i)] })),
];
