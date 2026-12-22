// S25a、S25b 山顶怎么收拾：山尖削成一块平台，南瓜埋在上面，四周的雪四米见方一块、两米一级地退台阶。削地形（镜头.ts 的 cutouts）和补雪（雪堆.tsx）用这里同一份高低。
// 镜头沿场景的对角线看山，每块雪露一明一暗两个侧面：一米一格各有各的高低，看着就是一排竖条；四米见方、只高两米，才像一块块堆起来的雪。
// 又是从山脚往上看，只看得见立面：脸前那一截往下退两级，嘴才露得出来。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { simplex2 } from '@engine/core/噪声.ts';
import { mountain, stages } from '../../地点/舞台表.ts';
import { offStage } from '../../演出/舞台.ts';
import { summitTop } from './山顶雪面.ts';

/** 游戏 y 到哪一层还留着；上面全削掉。原来的山尖太窄，南瓜一放四个角都悬在外面 */
const topBlock = 267;
/** 平台面（场景 z）。包的原点是 [0, 64, −4096]：方块 y 占场景 z 的 [y − 64, y − 63)，方块 z 占场景 y 的 [−4097 − z, −4096 − z) */
const plane = topBlock - 63;
const [axisX, axisY] = mountain.seat;
/** 南瓜放大几倍、半边多宽、场景里朝哪边（舞台上往左偏 8 度） */
export const headSize = 1.3, headHalf = 8 * headSize, headYaw = stages.wide.heading - 8;
const onTop = offStage(stages.wide, [axisX, axisY, plane]);
/** 南瓜正下方、平台面上的点（舞台坐标、场景坐标） */
export const headAt: V3 = [onTop[0] - 0.5, onTop[1] - 2.5, onTop[2]];
const c = Math.cos(rad(-headYaw)), s = Math.sin(rad(-headYaw)), back = [Math.sin(rad(-stages.wide.heading)), Math.cos(rad(stages.wide.heading))] as const;
export const headScene: V3 = [axisX - 0.5 * Math.cos(rad(stages.wide.heading)) - 2.5 * back[0], axisY - 0.5 * Math.sin(rad(stages.wide.heading)) - 2.5 * back[1], plane];

const wide = 4, rim = 19;
const noise = simplex2(31);
/** 换到南瓜自己的方向：u 往它左手边（画面右边），v 往它身后 */
const local = (x: number, y: number) => {
  const dx = x - headScene[0], dy = y - headScene[1];
  return { u: dx * c - dy * s, v: dx * s + dy * c };
};
/** 这一点离南瓜的边多远，负的在它肚子里 */
const outside = (x: number, y: number) => {
  const { u, v } = local(x, y);
  return Math.max(Math.abs(u), Math.abs(v)) - headHalf;
};
/** 第 i、j 块雪比平台面高几米，只有双数 */
const levelOf = (i: number, j: number) => {
  const x = (i + 0.5) * wide, y = (j + 0.5) * wide, { u, v } = local(x, y);
  // 背后、画面右边背风，堆得高，裂开的那一角埋住；左前方只有薄薄一层，嘴露在外面
  const lee = Math.max(smoothstep(-0.1 * headHalf, 0.9 * headHalf, u), 0.8 * smoothstep(-0.3 * headHalf, headHalf, v));
  const level = lerp(0.6, 5.8, lee) - 0.9 * Math.max(outside(x, y), 0) + 1.3 * noise(i * 0.83, j * 0.83);
  return 2 * Math.round(Math.min(level, (rim - Math.hypot(x - axisX, y - axisY)) * 0.9 + 0.8) / 2);
};
const [i0, j0] = [Math.floor((axisX - 22) / wide), Math.floor((axisY - 22) / wide)], around = Array.from({ length: 12 * 12 }, (_, n) => [i0 + (n % 12), j0 + Math.floor(n / 12)] as const);
/** 每块雪的角（场景 x、y）和高低。南瓜正底下的不要 */
const slabs = around.map(([i, j]) => ({ x: i * wide, y: j * wide, level: levelOf(i, j), out: outside((i + 0.5) * wide, (j + 0.5) * wide) })).filter((slab) => slab.out > -5);

/** 削掉的：整个山尖，和比平台面低的那几块（多削两米，换成雪） */
export const peakCuts = [
  { from: [-446, topBlock + 1, -4790], to: [-386, 318, -4728] },
  ...slabs.filter((slab) => slab.level < 0).map(({ x, y, level }) => ({ from: [x, topBlock + 1 + level - 2, -4096 - y - wide], to: [x + wide - 1, topBlock, -4097 - y] })),
];
export type SnowColumn = { x: number; y: number; low: number; top: number };
/** 补的雪，一米一柱，正好从地形顶面起（重叠一截的话侧面和地形贴在一起，会花）。真地形比它低一大截的地方是悬崖，不补，免得成一堵墙 */
export const snowColumns: readonly SnowColumn[] = slabs.flatMap(({ x, y, level }) => {
  const left = level < 0 ? plane + level - 2 : plane;
  return Array.from({ length: wide * wide }, (_, n): SnowColumn => {
    const px = x + (n % wide) + 0.5, py = y + Math.floor(n / wide) + 0.5;
    return { x: px, y: py, low: Math.min(summitTop(px, py), left), top: plane + level };
  }).filter((p) => p.top > p.low && p.low >= left - 2 && outside(p.x, p.y) > -3);
});
