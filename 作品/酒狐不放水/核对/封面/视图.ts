// 封面候选的视图表（纯数据，段.ts 也读）：正片的哪一刻、从哪拍。坐标是场景坐标（x 东、y 北、z 上，地面 z = 7）。
// 封面 4:3 取这张 16:9 正中那块，16:9 用整张，所以要紧的东西都放在正中四分之三里。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { cam } from '../../场/1-教堂前/戏/小工具.ts';

export type View = { name: string; /** 场里的秒 */ t: number; cam: Cam };
type Row = readonly [name: string, frame: number, pos: V3, tgt: V3, fov: number, roll?: number];
const rows: readonly Row[] = [
  ['酒狐脸（拼图左半）', 973 + 205, [6.95, -121.5, 8.1], [5.6, -120.98, 8.5], 48],
  ['亚波伦呲牙（拼图右半）', 1791 + 241, [51.1, -129.35, 8.4], [52.5, -129.0, 8.78], 60],
  ['交手同框', 944, [61.5, -108.4, 8.4], [54, -111.5, 8.38], 17.5],
  ['甩面具开裂缝', 973 + 158, [7.45, -121.3, 8.0], [5.5, -120.52, 8.42], 44],
  ['站在裂开的世界边上', 3428 + 370, [33.5, -130.0, 7.95], [44, -128.35, 8.45], 60],
  ['抽刀出裂缝', 973 + 212, [7.3, -121.35, 7.95], [5.5, -120.75, 8.42], 42],
];
/** 秒数错开正片的帧（万分之几秒），两两也错开：画面.tsx 按它认是哪个视图 */
export const views: readonly View[] = rows.map(([name, frame, pos, tgt, fov, roll], i) => ({ name, t: frame / 60 + 0.0004 + i * 2e-5, cam: cam(pos, tgt, fov, roll) }));
