// 山面离山轴多远。先用等效半径顶着，等地形那边按方向量的表。
import { lerp } from '@engine/core/数学.ts';

const table = [[0, 62], [22, 56], [30, 55], [54, 47], [70, 44], [94, 35], [114, 29], [124, 25], [138, 22], [150, 19], [160, 16]] as const;
/** angle 度（场景坐标，逆时针，0 = +x），height 离山脚几米 */
export const mountainRadius = (_angle: number, height: number): number => {
  const i = Math.max(1, table.findIndex(([h]) => h >= height)), a = table[i - 1]!, b = table[i]!;
  return height >= 160 ? 16 : lerp(a[1], b[1], Math.max(0, (height - a[0]) / (b[0] - a[0])));
};
