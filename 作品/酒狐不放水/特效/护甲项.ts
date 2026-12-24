// 连着黑曜石柱时亚波伦身上那层护甲，这一刻亮成什么样 `planArmor`。只从柱子、打中、她在不在场这些现成的数据推，编排改了它跟着变。画在 护甲.tsx。纯数据、纯函数。
// 游戏里（诡厄巫法 Apostle.isMonolithPower）只有两态：有柱子连着就罩着，一根不剩就没了。明暗是本片加的，给观众看懂规则、再看出破绽：
// - 只有地上那几根时，碎一根暗一档，全碎就灭，灭了才砍得动她；
// - 基岩底下还藏着一根时，地上碎一根照样暗一档，全碎了退到靴子那一圈就停，不灭；再挨没伤的刀，从靴子窜满全身又退下去；她再借力时重新爬满。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { Pillar } from './柱群项.ts';

type Span = readonly [from: number, to: number];
/** 刀落在护甲上的一下：打在哪、过了几秒、多重 */
export type ArmorHit = { at: V3; age: number; power: number };
export type ArmorLook = {
  /** 亮到她身高的几成（0 脚底、1 帽顶）。底下亮 gain、上头亮 above，倍率按画面数值算，1 = 贴图原色 */
  front: number;
  gain: number;
  above: number;
  /** 那条线正在走的时候，线上再加多少 */
  edge: number;
  /** 靴子那一圈再加多少 */
  boots: number;
  hits: readonly ArmorHit[];
  /** 纹路滚到哪，单位是贴图的宽、高 */
  scroll: readonly [u: number, v: number];
  /** 被世界斩的白线劈成两半：断口亮起来以后几秒、剥落了几成、从头剥到完要几秒；断面过 at 这一点、朝 normal */
  cut?: { age: number; peel: number; sec: number; at: V3; normal: V3 };
};

export type ArmorSource = {
  /** 立在地面上的柱子，几轮的都放在一起 */
  pillars: readonly Pillar[];
  /** 她不在场的几段 */
  gone: readonly Span[];
  blows: readonly { t: number; who: string; kind: string; strength: number; at?: V3 }[];
  /** 每个镜头从几时开始 */
  shotStarts: readonly number[];
  her: (t: number) => V3;
  /** 数据里没写落点的那几下打在哪 */
  contactAt: (t: number) => V3;
  /** 靴子那一圈再加多少：她低头看脚下、镜头找到脚底那条线的时候 */
  boots: (t: number) => number;
  /** 整身收掉几成：她呲牙的时候，脸要比护甲先看到 */
  hush: (t: number) => number;
  /** 藏着的那根又把全身罩满：从几时开始往上爬 */
  refill: number;
  /** 纹路滚动、窜上退下都照这个钟走（全场定住时它也停），和一个镜头贴着她看的时刻：左右来回的那一下在这时候正好停在头上，近景里只见它往上爬 */
  clock: (t: number) => number;
  steadyAt: number;
  /** 世界斩的白线几时穿过她、过哪一点、断面朝哪边 */
  slash: { sec: number; at: V3; normal: V3 };
};

/** 平时、碎到只剩一根、藏着一根而地上还没立起来时的亮度。断柱那几镜她只有一百来像素高，档差小了看不出暗 */
const calm = 0.7, last = 0.26, faint = 0.25;
/** 线是柱子顶出来 0.2 秒以后开始连，再过 0.2 秒连实（同 柱群.tsx）；护甲跟着从脚亮到帽顶 */
const linkDelay = 0.2, riseSec = 0.2;
/** 全碎那一下亮回来一点，再从帽顶往脚灭完：原版最多再撑 10 刻 */
const dying = 0.45, dieSec = 0.5;
const peelSec = 0.45, hitSec = 0.45;
/** 同时最多几下在亮：着色器里按这个数留位子 */
export const maxHits = 6;
const decay = (age: number, tau: number) => (age < 0 ? 0 : Math.exp(-age / tau));

type Round = { from: number; to: number; breaks: number[] };
/** 一轮：从第一根连上，到这一轮的最后一根碎掉 */
const roundsOf = (pillars: readonly Pillar[]): Round[] => {
  const out: Round[] = [];
  for (const p of [...pillars].sort((a, b) => a.riseAt - b.riseAt)) {
    const from = p.riseAt + linkDelay, to = p.breakAt ?? Infinity, now = out.at(-1);
    if (now && from < now.to) { now.to = Math.max(now.to, to); now.breaks.push(to); } else out.push({ from, to, breaks: [to] });
  }
  for (const r of out) r.breaks.sort((a, b) => a - b);
  return out;
};

/** 藏在基岩底下那根几时起连着她：就是她离场那一趟去藏的。头一趟「走之前立过柱子、回来时一根不剩」的，回来那一刻起就罩着。前后相接的几段算一趟 */
const hiddenFrom = (pillars: readonly Pillar[], gone: readonly Span[]): number => {
  const trips: [number, number][] = [];
  for (const [from, to] of [...gone].sort((a, b) => a[0] - b[0])) { const now = trips.at(-1); if (now && from <= now[1] + 0.02) now[1] = Math.max(now[1], to); else trips.push([from, to]); }
  const cleared = ([from, to]: Span) => { const before = pillars.filter((p) => p.riseAt < from); return before.length > 0 && before.every((p) => (p.breakAt ?? Infinity) <= to); };
  return trips.find(cleared)?.[1] ?? Infinity;
};

/** 藏着一根、地上全碎以后：纹退到身高几成（靴子那一圈）、那一圈多亮；退下去、挨刀窜上来、窜满停多久、她再借力时爬满各要几秒 */
const ankle = 0.13, ankleGain = 0.55, sinkSec = 0.5, jumpSec = 0.1, holdSec = 0.35, refillSec = 0.35;
/** 中间快、两头 0：线正在走的时候才亮 */
const moving = (k: number) => 4 * k * (1 - k);

export const planArmor = (source: ArmorSource): ((t: number) => ArmorLook | null) => {
  const { pillars, gone, blows, shotStarts, her, contactAt, boots, hush, refill, clock, steadyAt, slash } = source, rounds = roundsOf(pillars), hidden = hiddenFrom(pillars, gone);
  const within = ([from, to]: Span, t: number) => t >= from && t < to;
  // 往下退要等镜头切到能看见她的地方；切点太远就过一会儿自己退
  const drainFrom = (sec: number, wait: number) => { const next = shotStarts.find((s) => s > sec); return next !== undefined && next < sec + 0.8 ? next + 0.15 : sec + wait; };
  // 真砍中的不算：那时候身上没有护甲
  const landed = blows.filter((x) => x.who === 'her' && x.kind !== 'hurt').map((x) => ({ t: x.t, at: x.at ?? contactAt(x.t), power: Math.min(1.6, 1 + 0.35 * x.strength), jolt: 0.3 * clamp01(x.strength - 1.2) }));
  const steady = clock(steadyAt);
  /** 全碎以后罩着身高的几成（0 = 只剩靴子，1 = 全身）：先退下去，挨一下窜满再退，她借力时爬满不再退 */
  const climbed = (t: number, emptied: number): number => {
    const s = clock(t), up = (from: number, sec: number) => smoothstep01((s - clock(from)) / sec), sunk = 1 - up(drainFrom(emptied, 0.1), sinkSec);
    const jumps = landed.filter((x) => x.t > emptied && x.t <= t).map((x) => up(x.t, jumpSec) * (1 - up(drainFrom(x.t, holdSec), sinkSec)));
    return Math.max(sunk, up(refill, refillSec), ...jumps);
  };
  // 线一穿过去就断开；要是接着切了一镜给她近景，断口的白光重来一遍，剥落也等到那一镜再走，不然观众看不到。她被光吞掉之前剥完
  const cutAt = slash.sec, leaves = gone.find(([from]) => from >= cutAt)?.[0] ?? Infinity, seenAt = shotStarts.findLast((s) => s > cutAt && s < leaves - 0.2) ?? cutAt, cutSec = Math.min(peelSec, leaves - seenAt);

  /** 只看柱子：亮到哪、多亮 */
  const base = (t: number): Pick<ArmorLook, 'front' | 'gain' | 'above' | 'edge'> | null => {
    const backed = t >= hidden, round = rounds.findLast((r) => t >= r.from);
    if (!round || (backed && round.to <= hidden)) return backed ? { front: 1.1, gain: faint, above: faint, edge: 0 } : null;
    const age = t - round.from, down = t - round.to;
    if (!backed && down >= dieSec) return null;
    if (!backed && down >= 0) return { front: 1.1 * (1 - smoothstep01(down / dieSec)), gain: dying, above: 0, edge: 0.9 };
    if (backed && down >= 0) {
      const k = climbed(t, round.to), since = t >= refill ? calm : last, flash = 0.35 * decay(down, 0.12);
      // 窜上来那几下比平时亮，退到底只留靴子一圈
      const struck = landed.some((x) => x.t > round.to && x.t <= t) && t < refill ? 1 : since;
      return { front: lerp(ankle, 1.1, k), gain: lerp(ankleGain, struck, k) + flash, above: 0, edge: 0.9 * moving(k) };
    }
    const { breaks } = round, step = breaks.length > 1 ? (calm - last) / (breaks.length - 1) : 0;
    const fallen = breaks.reduce((n, at) => n + smoothstep01((t - at) / 0.12), 0), flash = breaks.reduce((v, at) => Math.max(v, decay(t - at, 0.12)), 0);
    const surge = age < riseSec ? 1 : 1 - smoothstep01((age - riseSec) / 0.3);
    return { front: 1.1 * clamp01(age / riseSec), gain: lerp(calm - step * fallen, 1, surge) + 0.35 * flash, above: backed ? faint : 0, edge: age < riseSec ? 0.9 : 0 };
  };

  return (t) => {
    if (t >= seenAt + cutSec || gone.some((s) => within(s, t))) return null;
    const now = base(t);
    if (!now) return null;
    const here = her(t), recent = landed.filter((x) => t >= x.t && t < x.t + hitSec);
    // 刀一下接一下的时候底子压暗，每一下的爆亮才跳得出来
    const busy = clamp01((landed.reduce((n, x) => n + smoothstep01((1 - Math.abs(x.t - t)) / 0.6), 0) - 1) / 3);
    const s = clock(t), jolt = recent.reduce((v, x) => v + x.jolt * decay(t - x.t, 0.12), 0);
    return {
      ...now, gain: (now.gain * (1 - 0.28 * busy) + jolt) * (1 - hush(t)), boots: boots(t),
      // 落点跟着她走：砍完她还会动
      hits: recent.slice(-maxHits).map((x) => { const then = her(x.t); return { at: [x.at[0] + here[0] - then[0], x.at[1] + here[1] - then[1], x.at[2] + here[2] - then[2]], age: t - x.t, power: x.power }; }),
      // 照原版的公式：一刻加 0.02、0.01，合每秒 0.4、0.2。往上爬，左右来回三个贴图宽
      scroll: [3 * Math.cos(0.4 * (s - steady)), 0.2 * s],
      cut: t >= cutAt ? { age: t - (t < seenAt ? cutAt : seenAt), peel: clamp01((t - seenAt) / cutSec), sec: cutSec, at: slash.at, normal: slash.normal } : undefined,
    };
  };
};
