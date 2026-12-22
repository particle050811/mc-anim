// 地形里那座肉山的外表面离山轴多远（含副塔）。表是 anim world flank 从「雪谷血肉」包里量出来的（山面.生成.ts），换了包版本、山变了才要重量。
// 往山上插东西用 肌理.ts 的 mountainRadius：它在这层上面盖了肌束，是看得见的外皮。
import { clamp, lerp } from '@engine/core/数学.ts';
import { flankLayerM, flankRows } from './山面.生成.ts';

const radii = flankRows.map((row) => Array.from({ length: row.length / 2 }, (_, k) => parseInt(row.slice(k * 2, k * 2 + 2), 36) / 4));
/** angle 度（场景坐标，逆时针，0 = +x），height 离山脚几米；角和高各线性插值，低于山脚、高过坐面的取头尾那一层 */
export const terrainRadius = (angle: number, height: number): number => {
  const turns = radii[0]!.length, a = (((angle % 360) + 360) % 360) / (360 / turns), left = Math.floor(a);
  const level = clamp(height / flankLayerM, 0, radii.length - 1), low = Math.floor(level), high = Math.min(low + 1, radii.length - 1);
  const at = (row: number) => lerp(radii[row]![left % turns]!, radii[row]![(left + 1) % turns]!, a - left);
  return lerp(at(low), at(high), level - low);
};
