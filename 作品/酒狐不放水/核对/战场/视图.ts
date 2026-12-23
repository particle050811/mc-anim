// 战场核对的视图表（纯数据，段.ts 也读）：一秒一个视图。坐标照场景约定（Z 朝上：x 东、y 北、z 上，单位格），和教堂网格同一套，基岩顶面 z 7。
import type { CheckShot } from '@engine/段/核对段.ts';

export type View = CheckShot & {
  name: string;
  note?: string;
  /** 世界斩出刀后几秒；cover 是槽里星空还剩多少 */
  slash?: number;
  cover?: number;
  /** 压暗多少 */
  dim?: number;
  /** 柱子裂开多少 */
  split?: number;
};

export const views: readonly View[] = [
  { name: '从南边高处看战场', eye: [96.3, -214.6, 58.4], target: [46, -112, 10], fov: 44 },
  { name: '站在战场中间看教堂', eye: [30.4, -160.3, 9.2], target: [44, -90, 22], fov: 56 },
  { name: '空腔里的黑曜石柱', eye: [47.1, -132.6, -6.9], target: [52.5, -129, -4.4], fov: 62 },
  { name: '蓄势：全场压暗', eye: [17.2, -131.6, 11.3], target: [120, -129, 9], fov: 50, dim: 1 },
  { name: '出刀 0.08 秒：白线', eye: [17.2, -131.6, 11.3], target: [120, -129, 9], fov: 50, dim: 0.9, slash: 0.08 },
  { name: '出刀 0.4 秒：撑开', eye: [17.2, -131.6, 11.3], target: [120, -129, 9], fov: 50, dim: 0.4, slash: 0.4 },
  { name: '出刀 1.0 秒：收窄', eye: [17.2, -131.6, 14.3], target: [120, -129, 4], fov: 50, slash: 1.0 },
  { name: '高处看断面盖着星空', eye: [24.6, -156.8, 36.2], target: [66, -128, 0], fov: 50, slash: 3 },
  { name: '星空褪到一半', eye: [24.6, -156.8, 36.2], target: [66, -128, 0], fov: 50, slash: 9, cover: 0.5 },
  { name: '褪完，露出方块', eye: [24.6, -156.8, 36.2], target: [66, -128, 0], fov: 50, slash: 12, cover: 0, split: 1 },
  { name: '无尽拔刀剑', eye: [30.2, -121.4, 9.2], target: [30.2, -118, 9.1], fov: 34 },
];
