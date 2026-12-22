// 各镜头用哪个地形包、站在哪里。舞台取自 选点.ts。决战的舞台把泰坦放在原点、巨山放在画面右边（+x），镜头都在 −y 那一侧，全片左右不越轴。
// 两个包是同一片雪谷：雪谷血肉里长着血肉重铸自己长出来的肉山，雪谷封山里同一座山埋进了雪（sourcing/worlds/雪谷血肉.toml）。
import type { V3 } from '@engine/core/坐标.ts';
import type { TerrainUse } from '../手书/镜头.ts';
import type { Stage } from '../手书/舞台.ts';
import { mountain as spots, stages as spotStages } from './选点.ts';

/** 从地形里挖掉的（游戏坐标，两端都含）。全片共用一份：放映只在开头取一次地形，按镜头换会晚一帧 */
const carved = [
  // 山顶收尖的 14 格，平出獠牙冠的坐面
  { from: [-446, 252, -4790], to: [-386, 318, -4728] },
  // S08 主角左前那块孤零零的血肉块，挡住画面左下角
  { from: [-324, 94, -4728], to: [-324, 94, -4728] },
];
export const fleshLand: TerrainUse = { pack: '雪谷血肉', far: 460, heightRange: [-16, 208], cutouts: carved };
/** 封山以后的雪山 */
export const snowLand: TerrainUse = { pack: '雪谷封山', far: 460, heightRange: [-16, 240] };

/** 血肉巨山（场景坐标，没摆动时）：山脚中心；seat 是獠牙冠的底（埋进坐面一米半）；crown 是巨眼中心 */
export const mountain = { base: spots.base, seat: [spots.crown[0], spots.crown[1], spots.crown[2] - 2.5] as V3, crown: [spots.crown[0], spots.crown[1], spots.crown[2] + 13] as V3 };
export { wideKnoll } from './选点.ts';
/** 血浪（S12）：站在决战那片平地上，面朝巨山，前面七十米开阔，浪从山那边压过来 */
const wave: Stage = { at: spotStages.battle.at, heading: spotStages.battle.heading - 90 };
export const stages = { ...spotStages, wave };
