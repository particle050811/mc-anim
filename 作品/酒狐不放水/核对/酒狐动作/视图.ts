// 酒狐打斗姿势核对：一排六个关键姿态，正面斜看一张、侧面一张（纯数据，段.ts 也读）。
import type { CheckShot } from '@engine/段/核对段.ts';
import { foxPoses, type FoxPoseName } from '../../角色/酒狐姿势.ts';

export type View = CheckShot & { name: string; poses: readonly FoxPoseName[]; yaw: number };
const names = Object.keys(foxPoses) as FoxPoseName[];
const rows = Array.from({ length: Math.ceil(names.length / 6) }, (_, i) => names.slice(i * 6, i * 6 + 6));
/** 一排里相邻两个隔多远 */
export const gap = 2.7;
export const views: readonly View[] = rows.flatMap((poses): View[] => [
  { name: `斜前：${poses.join('、')}`, poses, yaw: 145, eye: [0, -27, 2.4], target: [0, 0, 0.9], fov: 19 },
  { name: `侧面：${poses.join('、')}`, poses, yaw: 90, eye: [0, -27, 2.4], target: [0, 0, 0.9], fov: 19 },
]);
