// 切镜怎么过。切口表按全片秒数写，跨段的切口两边都查得到；表里没有的就是踩着拍子直接切，动作接动作。
// 用户 12-22：「大部分场景都是一闪白光切场景的，有没有更多样更自然的切场景方法」。挑法是跟着画面里正在发生的事走：
// 漫行往右走，近处的树干、肉柱就从右往左掠过；冰锥往右射，镜头跟着往右甩；断了胳膊，大雪把画面吞掉。连着两个切口不用同一种。
// 真有东西在发光、爆开的切口用 卡点.ts 的 glowIn，压黑用 blackOut、fromBlack，写在镜头文件里，不进这张表。
import { clamp01, easeInOutSine, lerp, smoothstep } from '@engine/core/数学.ts';
import type { Look } from './布光.ts';
import { beatAt } from './节拍.ts';

type Wipe = NonNullable<Look['wipe']>;
type Way = readonly [number, number];
type Tones = Wipe['tones'];
type CutLook = Pick<Look, 'wipe' | 'whip'>;
/** at 是切口，from、to 是从切口前几秒管到切口后几秒 */
type Cut = { at: number; from: number; to: number; look: (sec: number) => CutLook };

/** 镜头.ts 的 shotAt 切镜时早到不足半帧就算到了，这里照同一条线分前后 */
const halfFrame = 1 / 120;
/** 画面半宽，画面高算 1 */
const halfWide = 8 / 9;

/** 一整块东西匀速从镜头前过去：cover 秒从一边盖到另一边，盖满 hold 秒，切口在正中 */
const sweep = (at: number, kind: 'slab' | 'chunks' | 'gale', [wx, wy]: Way, tones: Tones, { cover = 0.24, hold = 0.05, grid = 0, rag, soft = 0.001, seed }: { cover?: number; hold?: number; grid?: number; rag: number; soft?: number; seed: number }): Cut => {
  const n = Math.hypot(wx, wy), way: Way = [wx / n, wy / n], half = Math.abs(way[0]) * halfWide + Math.abs(way[1]) * 0.5;
  const speed = (2 * half + rag + soft) / cover, long = half + rag + soft + (speed * hold) / 2;
  // 整块出了画面再多走一截，掉在后面的碎块也走干净
  const out = (long + half + 0.7) / speed;
  return { at, from: -out, to: out, look: (t) => ({ wipe: { kind, tones, way, front: speed * t + long, back: speed * t - long, grid, rag, soft, seed } }) };
};

/** 从中间往四周炸开，露出后面的画面；前一镜要先压黑 */
const burst = (at: number, tones: Tones, { open = 0.55, grid, rag, seed }: { open?: number; grid: number; rag: number; seed: number }): Cut => ({
  at, from: -halfFrame, to: open,
  look: (t) => ({ wipe: { kind: 'burst', tones, way: [1, 0], front: 9, back: lerp(-0.5 * rag, 1.7 + rag, 1 - (1 - clamp01(t / open)) ** 2.4), grid, rag, soft: 0.001, seed } }),
});

/** 上下合拢再张开。tall 0 是眼皮，大于 0 是两排咬在一起的牙；line 是合在哪条高度（画面中心为 0，往上为正）；open 给 null 就咬死不张开，镜头自己接着压黑 */
const bite = (at: number, tones: Tones, { shut, open, line = 0, bow = 0, tall = 0, tooth = 1, grid = 0, soft = 0.001 }: { shut: number; open: number | null; line?: number; bow?: number; tall?: number; tooth?: number; grid?: number; soft?: number }): Cut => {
  const wide = (0.53 + tall / 2 + Math.abs(line) + soft) / (1 - bow);
  // 眼皮是软边，合到头再多压一点，中间才不漏缝
  const gap = (k: number) => lerp(tall > 0 ? 0 : -0.04 - soft, wide, k);
  return {
    at, from: -shut, to: open ?? 0.5,
    look: (t) => ({ wipe: { kind: 'jaws', tones, way: [line, tooth], front: gap(t < 0 ? 1 - (1 + t / shut) ** 2 : open === null ? 0 : easeInOutSine(clamp01(t / open - 0.08))), back: bow, grid, rag: tall, soft, seed: 1 } }),
  };
};

/** 风雪越刮越密把画面吞掉，再散开 */
const haze = (at: number, tones: Tones, { rise, clear }: { rise: number; clear: number }): Cut => ({
  at, from: -rise, to: clear,
  look: (t) => ({ wipe: { kind: 'haze', tones, way: [0.97, -0.24], front: t < 0 ? smoothstep(-rise, -0.03, t) : 1 - smoothstep(0.02, clear, t), back: t * 0.8, grid: 0, rag: 0, soft: 0.001, seed: 7 } }),
});

/** 甩镜：way 是镜头往哪边转（右、上为正）。前一镜越甩越快，后一镜从快到稳 */
const whip = (at: number, way: Way, { out = 0.15, settle = 0.26, far = 0.6 }: { out?: number; settle?: number; far?: number } = {}): Cut => ({
  at, from: -out, to: settle,
  look: (t) => {
    const before = t < -halfFrame, long = before ? out : settle, u = before ? clamp01(1 + t / out) : clamp01(1 - t / settle);
    // 糊的长短照这一帧实际挪了多远给
    const shift = (before ? 1 : -1) * far * u ** 3, smear = (3 * far * u * u) / long / 60;
    return { whip: { shift: [way[0] * shift, way[1] * shift], smear: [way[0] * smear, way[1] * smear] } };
  },
});

const bark: Tones = ['#1c120c', '#452d1c', '#93694a'];
const flesh: Tones = ['#2a0614', '#661231', '#cf4468'];
const deepFlesh: Tones = ['#0d030b', '#2b0a20', '#b32a66'];
const blood: Tones = ['#4a0818', '#9c1836', '#e8587a'];
const gums: Tones = ['#14020a', '#5e0f28', '#b02a4c'];
const snow: Tones = ['#4f78c4', '#a5c4f2', '#eaf3ff'];
const ice: Tones = ['#3a6fc0', '#86bdf0', '#def2ff'];
const blizzard: Tones = ['#3b4c84', '#7389c0', '#c8d6f2'];

const cuts: readonly Cut[] = [
  // 漫行三处：一根云杉、一根肉柱、贴着脸过去的粗肉柱，一处比一处暗
  sweep(beatAt(2), 'slab', [-1, 0], bark, { grid: 0.24, rag: 0.05, soft: 0.1, seed: 3 }),
  sweep(beatAt(3), 'slab', [-1, 0], flesh, { grid: 0.17, rag: 0.16, soft: 0.09, seed: 11 }),
  sweep(beatAt(4), 'slab', [-1, 0], deepFlesh, { grid: 0.21, rag: 0.24, soft: 0.09, hold: 0.08, seed: 23 }),
  // 那只大肉块一口合上，再张开，面前换成了同类
  bite(beatAt(7), gums, { shut: 0.17, open: 0.3, tall: 0.3, tooth: 0.254, grid: 0.018, bow: 0.14 }),
  // 眨一下眼：墙上那只巨眼原来长在一整座山上
  bite(beatAt(9), ['#000000', '#000000', '#000000'], { shut: 0.15, open: 0.36, line: -0.05, bow: 0.42, soft: 0.07 }),
  // 血浪从下往上涌过镜头
  sweep(beatAt(12), 'chunks', [0, 1], blood, { cover: 0.2, grid: 0.055, rag: 0.4, seed: 5 }),
  // 浪头那张嘴咬死，跟着全黑
  bite(beatAt(12, 3), gums, { shut: 0.14, open: null, tall: 0.38, tooth: 0.296, grid: 0.018, bow: 0.16, line: -0.14 }),
  // 黑里一团雪炸开，泰坦站在中间
  burst(beatAt(17), snow, { grid: 0.055, rag: 0.4, seed: 9 }),
  // 横风卷着雪扫过去
  sweep(beatAt(18), 'gale', [0.97, -0.24], blizzard, { cover: 0.24, rag: 0.5, soft: 0.35, seed: 17 }),
  // 冰锥往右射，镜头跟着甩过去
  whip(beatAt(19), [1, 0]),
  // 冻碎的触手扑到镜头上
  sweep(beatAt(20), 'chunks', [-1, 0], ice, { cover: 0.18, grid: 0.07, rag: 0.6, seed: 29 }),
  // 抬头看天上的雪阵
  whip(beatAt(21), [0, 1]),
  // 断了一条胳膊，大雪把画面吞掉
  haze(beatAt(23), blizzard, { rise: 0.34, clear: 0.55 }),
];

/** 全片第 sec 秒，镜头前挡着什么、甩到哪；不在切口附近就是空的 */
export const cutLook = (sec: number): CutLook => {
  const cut = cuts.find((c) => sec >= c.at + c.from && sec < c.at + c.to);
  return cut ? cut.look(sec - cut.at) : {};
};
