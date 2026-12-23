// 亚波伦的出手表：哪一发、什么时候打到、打到哪（纯数据，声音也从这里取）。写打到的时刻，出手的时刻按各法术自己的飞行时间倒推。
// 用户在上一部定过、这里照守：法术从杖尖出手，每个法术连着放，不是一个一个点名。
import type { V3 } from '@engine/core/坐标.ts';
import { getSpellMeta } from '@库/法术/演出/元表.ts';
import { spellDuration, type SpellOptions } from '@库/法术/演出/接口.ts';
import { groundY } from '../../地点/教堂外/战场.ts';
import { apollyonAt, apollyonYaw, b, foxAt, slashSpot, vanishSec } from './走位.ts';

export type Cast = { id: string; sec: number; target: V3; seed: number; options?: SpellOptions; /** 画到这一刻为止 */ end?: number; /** 目标跟着酒狐走 */ track?: boolean; /** 这一发出不出声：一片连着放的，隔几发响一声 */ loud?: boolean };
/** 杖尖大概在哪（纯模块里没有骨骼，画面用真的那一份）：身前右手边 */
export const wandNear = (t: number): V3 => {
  const p = apollyonAt(t), a = (apollyonYaw(t) * Math.PI) / 180;
  return [p[0] - Math.sin(a) * 0.9 + Math.cos(a) * 0.5, p[1] + Math.cos(a) * 0.9 + Math.sin(a) * 0.5, p[2] + 1.5];
};
let seed = 40;
type Opt = { off?: readonly [number, number, number?]; at?: V3; options?: SpellOptions; end?: number; track?: boolean; loud?: boolean };
/** 打到 hit 这一刻落在酒狐当时的位置旁边 off 格（往东、往北、往上） */
const land = (id: string, hit: number, o: Opt = {}): Cast => {
  const f = foxAt(hit), [dx, dy, dz = 0] = o.off ?? [0, 0], target: V3 = o.at ?? [f[0] + dx, f[1] + dy, f[2] + dz], meta = getSpellMeta(id);
  let sec = hit - 0.4;
  for (let i = 0; i < 4; i++) sec = hit - (spellDuration(meta, wandNear(sec), target, o.options).hitSec ?? 0);
  return { id, sec, target, seed: (seed += 7), options: o.options, end: o.end, track: o.track, loud: o.loud ?? true };
};
const fast = { highSpeed: 5 } as const;
const row = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

const opening: Cast[] = [
  land('fireball', b(1, 0.4), { off: [2.6, 0.5], options: fast }), land('fireball', b(1, 1), { options: fast }), land('fireball', b(1, 1.5), { off: [-2.5, 1.5], options: fast, loud: false }),
  ...row(3, (i) => land('ice_spike', b(1, 2) + i * 0.09, { off: [-1.5 + i * 1.8, 1.4 - i * 0.9], options: fast, loud: i === 0 })),
  ...row(3, (i) => land('sword', b(1, 2.8) + i * 0.1, { off: [1.6 - i * 2, 1.2], options: fast, loud: i === 0 })),
  land('wither_skull', b(2, 0.2), { off: [-2.4, -1.4], options: fast }), land('wither_skull', b(2, 1), { options: fast, loud: false }), land('lavaball', b(2, 1.5), { off: [2.2, -2.2], options: fast }), land('fireball', b(2, 2.1), { off: [2.4, 1.5, -1], options: fast }),
];
const melee: Cast[] = [
  land('razor_wind', b(3, 2.1), { off: [0.4, -0.4, 0.9], options: fast }), land('razor_wind', b(3, 2.3), { off: [-1.2, -1.6, 0.9], options: fast, loud: false }),
  ...row(4, (i) => land('ice_spike', b(4, 1.2) + i * 0.16, { off: [i % 2 ? 1.8 : -1.8, -1.2 - i * 0.4], options: fast, loud: i % 2 === 0 })),
  land('fireball', b(4, 2.6), { off: [2.4, 0.8], options: fast }),
];
const rain: Cast[] = [
  { id: 'arrow_rain', sec: b(5, 0), target: [40, -124, groundY], seed: 11, loud: true }, { id: 'arrow_rain', sec: b(5, 2), target: [47, -118, groundY], seed: 12, loud: true }, { id: 'arrow_rain', sec: b(6, 0.5), target: [38, -119, groundY], seed: 13 },
  { id: 'meteor_shower', sec: b(4, 3.6), target: [42, -122, groundY], seed: 21, loud: true }, { id: 'meteor_shower', sec: b(5, 1.6), target: [36, -128, groundY], seed: 22, loud: true }, { id: 'meteor_shower', sec: b(5, 3.2), target: [49, -114, groundY], seed: 23 },
  ...row(5, (i) => land('lavaball', b(5, 0.9) + i * 0.38, { off: [i % 2 ? 2.8 : -2.4, 1.6, -1], options: fast, loud: i % 2 === 0 })),
];
const cage: Cast[] = [
  ...[0.8, 1.05, 1.9, 2.15, 2.9, 3.15].map((beat, i) => land(i % 2 ? 'wither_skull' : 'fireball', b(10, beat), { off: [i % 2 ? 1.2 : -1, 0.9, 0.8], options: fast, loud: i % 2 === 0, end: b(10, beat) + 0.34 })),
  ...row(4, (i) => land('ice_spike', b(11, 0) + i * 0.07, { off: [-1.6 + i * 1.1, 0.8, 0.6], options: fast, loud: i === 0 })),
  // 挨着砍照样放：不管打不打得着，慢悠悠一发接一发
  land('ice_spike', b(13, 1.6), { off: [1.4, -0.9, 0.6], options: fast }), land('razor_wind', b(13, 3.4), { off: [1.6, 1.2, 0.8], options: fast }), land('ice_spike', b(14, 1.4), { off: [-1.2, 1.5, 0.5], options: fast }), land('fireball', b(14, 2.6), { off: [1.8, -0.8, 0.6], options: fast }),
];
const pestering: Cast[] = [
  ...row(6, (i) => land(['lavaball', 'fireball', 'ice_spike', 'fireball', 'lavaball', 'sword'][i]!, b(20, 0.3 + i), { off: [i % 2 ? 1.6 : -1.4, 1.9], options: fast })),
  ...row(9, (i) => land(['fireball', 'lavaball', 'ice_spike'][i % 3]!, b(24, 0.2 + i * 0.9), { off: [i % 2 ? 2.6 : -2.6, i % 3 ? -1.8 : 1.6], options: fast, loud: i % 2 === 0 })),
  { id: 'meteor_shower', sec: b(24, 1), target: [38, -150, groundY], seed: 31, loud: true },
  ...row(13, (i) => land(['ice_spike', 'fireball', 'lavaball'][i % 3]!, b(26, 0.6 + i * 1.05), { off: [i % 2 ? 1.2 : -1.6, i % 2 ? 2.6 : -2.8, 0.6], options: fast, loud: i % 2 === 0 })),
];
/** 蓄势前她把会的全倒出来：在天上压成一大片，抽空那一小节整片停住，世界斩把它们从中间断开 */
const everything: Cast[] = [
  ...row(46, (i): Cast => {
    const id = ['fireball', 'lavaball', 'wither_skull', 'ice_spike', 'sword', 'bombardment', 'soul_bolt', 'magic_bolt', 'stellar'][i % 9]!;
    return { id, sec: b(31, 0) + (i * 0.72) / 46 + (i % 3) * 0.16, target: [slashSpot[0] + 3.4 - (i % 4), slashSpot[1] + ((i * 7) % 11) - 5, groundY + 0.4 + (i % 5) * 0.9], seed: 200 + i * 3, loud: i % 4 === 0, options: i % 3 ? undefined : { highSpeed: 2 }, end: b(33, 0) + 0.3 };
  }),
  { id: 'meteor_shower', sec: b(31, 0.4), target: [36, -124, groundY], seed: 41, end: b(33, 0) + 0.3, loud: true }, { id: 'meteor_shower', sec: b(31, 1), target: [33, -135, groundY], seed: 42, end: b(33, 0) + 0.3 },
  { id: 'arrow_rain', sec: b(31, 1.6), target: [35, -130, groundY], seed: 43, end: b(33, 0) + 0.3, loud: true }, { id: 'hail', sec: b(31, 0.6), target: [40, -126, groundY], seed: 44, end: b(33, 0) + 0.3 },
  ...row(5, (i): Cast => ({ id: 'meteor_shower', sec: b(31, 0.2) + i * 0.16, target: [44 - i * 3.4, -129 + (i % 2 ? 9 : -9) + i, groundY], seed: 60 + i, end: b(33, 0) + 0.3 })),
  ...row(3, (i): Cast => ({ id: 'arrow_rain', sec: b(31, 1.2) + i * 0.24, target: [33 + i * 4, -129 + (i - 1) * 7, groundY], seed: 70 + i, end: b(33, 0) + 0.3 })),
];
export const casts: readonly Cast[] = [...opening, ...melee, ...rain, ...cage, ...pestering, ...everything].map((c) => ({ ...c, end: c.sec < vanishSec && c.sec > b(4, 3) ? Math.min(c.end ?? Infinity, b(8, 1.4)) : c.end })).sort((x, y) => x.sec - y.sec);

/** 法术的钟：抽空那一小节慢到几乎停住，重拍一到接着走 */
const freeze = [b(32, 0.2), b(33, 0)] as const;
export const spellSec = (t: number): number => (t <= freeze[0] ? t : t < freeze[1] ? freeze[0] + (t - freeze[0]) * 0.04 : freeze[0] + (freeze[1] - freeze[0]) * 0.04 + (t - freeze[1]));
