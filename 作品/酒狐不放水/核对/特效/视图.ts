// 特效核对的视图表（纯数据，段.ts 也读）：一秒一个视图，一秒里那一种特效从头放两三遍，酒狐站在旁边当比例尺。坐标照场景约定（Z 朝上，单位格），原点在地面上。
import type { CheckShot } from '@engine/段/核对段.ts';

export type EffectName = 'arcs' | 'lines' | 'looks' | 'stream' | 'burst' | 'hit' | 'whirl' | 'whirlRun' | 'trail';
export type View = CheckShot & { name: string; note: string; effect: EffectName; /** 酒狐站在哪，不给就不画 */ fox?: readonly [number, number] };

export const views: readonly View[] = [
  { name: '大圆弧刀光', note: 'cutArc：每 0.5 秒一刀，半径 3 格', effect: 'arcs', eye: [0, -13, 3.6], target: [0, 0, 3.5], fov: 40, fox: [0, 0] },
  { name: '斩线', note: 'cutLine：每 0.5 秒一下，半宽 0.2 格', effect: 'lines', eye: [0, -13, 3], target: [0, 0, 2.8], fov: 40, fox: [0, 0] },
  { name: '六种质感', note: '从上到下：blade、wind、comet、fire、beam、bolt，半宽 0.35 格', effect: 'looks', eye: [0, -11, 3], target: [0, 0, 3], fov: 40, fox: [-5.4, 0] },
  { name: '跑成一道流光', note: 'dashStream：八字形来回，最快 40 格每秒', effect: 'stream', eye: [0, -17, 4], target: [0, 0, 2.6], fov: 42 },
  { name: '星芒', note: '每 0.5 秒一下：strength 1 四面八方、strength 1 往右喷', effect: 'burst', eye: [0, -11, 2.6], target: [0, 0, 2.2], fov: 42, fox: [0, 0.6] },
  { name: '砍中一下', note: 'cutLine + cutArc + 星芒 strength 2', effect: 'hit', eye: [0, -17, 4], target: [0, 0, 3.2], fov: 42, fox: [0, 0.6] },
  { name: '旋风：站着', note: 'radius 1.5、height 3.4，从 0 秒起', effect: 'whirl', eye: [0, -8.5, 1.9], target: [0, 0, 1.7], fov: 42 },
  { name: '旋风：跑起来', note: '同一团，26 格每秒往右跑，镜头跟着', effect: 'whirlRun', eye: [-2, -8.5, 1.9], target: [-1.5, 0, 1.5], fov: 46 },
  { name: '刀迹', note: 'ColorTrail：每 0.5 秒一刀，右手紫、左手蓝，照真实刀位', effect: 'trail', eye: [-1.6, -5.6, 1.7], target: [0, 0, 1.15], fov: 38 },
];
