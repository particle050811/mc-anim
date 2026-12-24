// 裂缝核对的视图表（纯数据，段.ts 也读）：一个视图把一道裂缝从头放到尾，亮线、撑开、停、合上、喷出来。坐标照场景约定（Z 朝上，格），原点在酒狐脚下，她朝 −Y 看镜头。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp } from '@engine/core/数学.ts';
import { sequenceViews, type CheckShot } from '@engine/段/核对段.ts';
import type { FoxPoseName } from '../../角色/酒狐姿势.ts';
import type { Rift } from '../../特效/裂缝项.ts';

/** 酒狐怎么站：手伸进洞里、站在旁边当比例尺、从洞里钻过去（t 那一刻脚底在哪；过了洞面的那半截切掉） */
export type Standing = { at: readonly [number, number]; reach?: boolean; through?: (t: number) => V3; pose?: FoxPoseName };
export type View = CheckShot & { name: string; note: string; length: number; rift: Rift; fox?: Standing };

const beats = { line: 0.15, open: 0.2, close: 1.1 } as const;
/** 抽刀那道：在她左手边，洞面斜朝着她和镜头，顶端往她歪 12 度。身体坐标 左 0.62、前 0.02、高 1.27 */
export const drawRift: Rift = { at: [0.62, -0.02, 1.27], normal: [-0.93, -0.3, -0.2], up: [-0.208, 0, 0.978], tall: 0.425, ...beats, ground: 0, beyond: 1, seed: 3 };
const standing: Rift = { at: [0.2, 0.9, 1.5], normal: [-0.35, -0.93, 0], up: [0.12, 0, 1], tall: 1.15, wide: 0.72, ...beats, ground: 0, seed: 5 };
const doorway: Rift = { ...standing, at: [0, 0, 1.2], tall: 1.2, wide: 0.8 };
const lying: Rift = { at: [0, 0, 0.03], normal: [0, 0, 1], up: [1, 0.25, 0], tall: 1.15, wide: 0.78, line: 0.12, open: 0.24, close: 1.1, drawn: 0.1, ground: 0, seed: 7 };

export const views: readonly View[] = [
  { name: '抽刀大小：正片的角度', note: '半高 0.425 格，0.2 秒撑开，1.1 秒合上', length: 1.8, eye: [0.28, -1.7, 1.26], target: [0.31, 0, 1.31], fov: 40, rift: drawRift, fox: { at: [0, 0], reach: true } },
  { name: '抽刀大小：正对着', note: '', length: 1.8, eye: [0.62 - 0.93 * 2.1, -0.02 - 0.3 * 2.1, 1.27 - 0.2 * 2.1], target: [0.62, -0.02, 1.27], fov: 40, rift: drawRift },
  { name: '抽刀大小：背面', note: '', length: 1.8, eye: [1.9, 1.5, 1.6], target: [0.62, -0.02, 1.27], fov: 40, rift: drawRift, fox: { at: [0, 0], reach: true } },
  { name: '钻人大小：竖着', note: '半高 1.15、半宽 0.72 格', length: 1.8, eye: [-0.4, -5.2, 1.6], target: [-0.1, 0, 1.4], fov: 40, rift: standing, fox: { at: [-1.5, 0] } },
  { name: '钻人大小：平躺在地上', note: '线是刀划出来的，用 0.1 秒', length: 1.8, eye: [-1.2, -4.6, 2.6], target: [0, 0, 0.4], fov: 40, rift: lying, fox: { at: [-1.7, 0.6] } },
  { name: '划不开', note: '基岩上只亮一道细线', length: 0.8, eye: [-1.2, -4.6, 2.6], target: [0, 0, 0.4], fov: 40, rift: { ...lying, line: 0.1, open: undefined, close: undefined, drawn: 0.06 }, fox: { at: [-1.7, 0.6] } },
  { name: '从竖着的洞里钻出来', note: '还在洞那边的半截齐齐切掉', length: 1.4, eye: [-2.6, -4.4, 1.5], target: [-0.1, -0.3, 1.1], fov: 40, rift: doorway, fox: { at: [0, 0], pose: 'leap', through: (t) => { const k = clamp01((t - 0.3) / 0.8), s = lerp(-1.2, 1.4, k); return [-0.35 * s, -0.93 * s, 0.25]; } } },
  { name: '从平躺的洞里掉下去', note: '', length: 1.4, eye: [-1.2, -4.6, 2.2], target: [0, 0, 0.7], fov: 40, rift: lying, fox: { at: [0, 0], pose: 'tuck', through: (t) => [0, 0, lerp(1.5, -2.2, clamp01((t - 0.3) / 0.75) ** 1.4)] } },
];
export const sequence = sequenceViews(views);
