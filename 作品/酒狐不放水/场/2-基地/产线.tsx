// 4-02 产线开动：一拍一个机位，聚变堆点火 → 线缆上的光从控制器跑出去 → 灌注器、收集器墙、压缩机、中子活化器、装配矩阵 → 终焉工作台上催化剂一颗颗蹦出来。
// 机器和线都是基地里真接上的（用户 12-22）；线上跑的光、灯跟着亮起来是演出加的。机位抄 核对/基地 给用户看过的那几处，加了推拉。
import React, { useMemo } from 'react';
import { fovToLens, type Cam } from '@engine/core/机位.ts';
import { gameToScene, type V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { hexRgb, type GlowItem } from '@库/特效/命中火花状态.ts';
import catalystPng from 'asset:贴图/物品/无尽/infinity_catalyst';
import { barAt as b } from '../../配乐/雨爱.ts';
import { baseData } from '../../地点/基地/场景.tsx';
import type { AeColor } from '../../地点/基地/线路.ts';
import { ItemCard } from '../../物品/物品片.tsx';
import { BaseCanvas, page } from './画布.tsx';

type P = readonly [number, number, number];
type View = { from: number; eye: readonly [P, P]; at: readonly [P, P]; fov: number };
const views: readonly View[] = [
  { from: b(21, 2), eye: [[0.5, 10.7, 5.4], [0.5, 10, 3.9]], at: [[0.5, 9.2, -2], [0.5, 9.1, -2]], fov: 68 },
  { from: b(22, 0), eye: [[8.4, 14.8, -4.6], [6, 13.8, -6.2]], at: [[-2.6, 9.6, -14.4], [-3.6, 9.4, -14.4]], fov: 74 },
  { from: b(22, 1), eye: [[-6.9, 8.4, 0.1], [-9.4, 8, -0.7]], at: [[-20, 8.1, -1.4], [-21, 8, -1.2]], fov: 70 },
  { from: b(22, 2), eye: [[4.6, 11.8, -13.2], [1.6, 11.2, -14.6]], at: [[-0.6, 9, -20], [-0.9, 9.2, -20]], fov: 70 },
  { from: b(22, 3), eye: [[9.8, 9.6, -6.4], [11.4, 8.8, -8.4]], at: [[21, 7.8, -8.4], [21, 7.8, -8.8]], fov: 72 },
  { from: b(23, 0), eye: [[-11, 16.4, -3.8], [-13, 15.8, -2.2]], at: [[-21.5, 14.3, 4], [-21.5, 14.1, 4]], fov: 72 },
  { from: b(23, 1), eye: [[8.4, 14.6, -4.8], [5.8, 13, -7]], at: [[-4.5, 8, -16.5], [-5, 8.2, -16.5]], fov: 70 },
  { from: b(23, 2), eye: [[2.6, 10.6, -14.8], [1, 9.4, -16.6]], at: [[-0.6, 8, -19.6], [-0.6, 7.7, -19.6]], fov: 60 },
];
const start = b(21, 2), end = b(24), spark = b(21, 3);
const viewAt = (t: number) => { let i = 0; while (i + 1 < views.length && views[i + 1]!.from <= t + 1e-6) i++; return i; };
const camAt = (t: number): Cam => {
  const i = viewAt(t), v = views[i]!, k = easeOutCubic(clamp01((t - v.from) / ((views[i + 1]?.from ?? end) - v.from))), mix = (p: readonly [P, P]) => gameToScene([0, 1, 2].map((j) => lerp(p[0][j]!, p[1][j]!, k))) as V3;
  return { pos: mix(v.eye), tgt: mix(v.at), lens: fovToLens(v.fov, page.width / page.height) };
};

const aeHex: Partial<Record<AeColor, string>> = { white: '#f2f2f2', orange: '#ffa24a', magenta: '#e26bd8', light_blue: '#6fd0ff', yellow: '#ffe85c', lime: '#9dff5c', pink: '#ff9fc4', cyan: '#48e0e0', purple: '#b06bff', blue: '#5c86ff', brown: '#c08a58', green: '#5cd65c', red: '#ff5c5c', black: '#8a8aa0', fluix: '#b48cff' };
/** 控制器正中（游戏坐标） */
const controller: P = [0.5, 10.4, -12.5];
type Cell = { at: V3; dist: number; color: ReturnType<typeof hexRgb>; big: boolean; along: V3 };
/** 从控制器往外，光在线上每秒跑多少格、每隔多久发一波 */
const pulse = { speed: 34, every: 0.21306, length: 2.6 } as const;
const cableCells = (): Cell[] => [...baseData().lines.cells.values()].map((c) => {
  const g: P = [c.x + 0.5, c.y + 0.5, c.z + 0.5], n = Object.keys(c.links), x = n.some((d) => d === 'east' || d === 'west'), z = n.some((d) => d === 'north' || d === 'south');
  return { at: gameToScene(g) as V3, dist: Math.abs(g[0] - controller[0]) + Math.abs(g[1] - controller[1]) + Math.abs(g[2] - controller[2]), color: hexRgb(c.kind.family === 'ae' ? (aeHex[c.kind.color] ?? '#b48cff') : c.kind.family === 'mek' && c.kind.type === 'mechanical_pipe' ? '#4aa8ff' : '#6dffb0'), big: c.kind.family === 'ae' && c.kind.dense, along: x ? [0.46, 0, 0] : z ? [0, 0.46, 0] : [0, 0, 0.46] };
});
const runningLight = (cells: readonly Cell[], t: number): GlowItem[] => cells.flatMap((c) => {
  const head = (t - spark) * pulse.speed - c.dist;
  if (head < 0) return [];
  const u = (head % (pulse.speed * pulse.every)) / pulse.length, alpha = (u < 1 ? (1 - u) ** 1.6 : 0) * 1.1 + 0.05;
  return [{ a: [c.at[0] - c.along[0], c.at[1] - c.along[1], c.at[2] - c.along[2]] as V3, b: [c.at[0] + c.along[0], c.at[1] + c.along[1], c.at[2] + c.along[2]] as V3, w: c.big ? 0.27 : 0.17, color: c.color, alpha, hot: 0.4, bias: 0.35 }];
});

/** 终焉工作台顶面正中（游戏坐标），催化剂从这里往镜头蹦 */
const table: P = [-0.6, 8.1, -19.4];
const poppedAt = (i: number) => b(23, 2) + 0.05 + i * 0.046;

export const ProductionLine: React.FC<{ t: number }> = ({ t }) => {
  const cells = useMemo(cableCells, []), v = viewAt(t), lit = smoothstep01(clamp01((t - spark + 0.12) / 0.25)), beat = ((t - start) / (b(0, 1) - b(0))) % 1, thump = Math.exp(-beat * 7);
  const popped = v === views.length - 1 ? Array.from({ length: 18 }, (_, i) => i).filter((i) => t >= poppedAt(i)) : [];
  return (
    <BaseCanvas rig={camAt(t)} mood="indoor" sec={t} fusion={lit * (0.86 + 0.2 * thump)} exposure={0.32 + 0.58 * lit + 0.12 * lit * thump} light={{ block: 1.2 + 5.3 * lit + 1.6 * thump * lit, glow: 0.12 + 0.95 * lit + 0.5 * thump * lit, floor: 0.08 + 0.34 * lit }}>
      <GlowQuads items={runningLight(cells, t)} />
      <pointLight position={gameToScene([0.5, 9.4, -2]) as V3} color="#ff9a5c" intensity={60 * lit * (0.8 + 0.6 * thump)} distance={22} decay={1.6} />
      {popped.map((i) => {
        const age = t - poppedAt(i), a = i * 2.4, g = gameToScene(table) as V3, r = 0.5 + (i % 4) * 0.22;
        return <ItemCard key={i} file={catalystPng} at={[g[0] + Math.cos(a) * r * age * 2.2, g[1] - age * 2.4 + Math.sin(a) * r * age, g[2] + 0.35 + 2.9 * age - 3.4 * age * age]} turn={t * 5 + i} size={0.42 * easeOutCubic(clamp01(age / 0.09))} frame={t * 10 + i} />;
      })}
    </BaseCanvas>
  );
};
