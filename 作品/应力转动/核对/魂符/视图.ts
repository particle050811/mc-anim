// 魂符核对的视图表（纯数据，段.ts 也读）：一秒一个视图。坐标照场景约定（Z 朝上：x 东、y 北、z 上，单位格），fov 是竖直视角（度）。
// 摆法照旧项目 镜头/6-3-下坠/物品预览.tsx 的「物品并排」：李樱站着当比例尺，两枚魂符竖着、正面朝机位，各 1 格见方、中心离地 0.9 格。
import type { CheckShot } from '@engine/段/核对段.ts';

export type View = CheckShot & { name: string; note?: string };

export const views: readonly View[] = [
  { name: '并排', eye: [0.9, -4.5, 1.4], target: [0.9, 0, 0.9], fov: 32, note: '左起：李樱（比例尺）、空魂符、有女仆（魔力纹每 0.1 秒换一帧）' },
  { name: '近看', eye: [1.5, -1.7, 0.95], target: [1.5, 0, 0.9], fov: 30, note: '左：空，右：有女仆' },
];
