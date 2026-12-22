// 各镜头用哪个地形包、站在哪里。舞台取自 选点.ts。决战的舞台把泰坦放在原点、巨山放在画面右边（+x），镜头都在 −y 那一侧，全片左右不越轴。
// 两个包是同一片雪谷：雪谷血肉里长着血肉重铸自己长出来的肉山，雪谷封山里同一座山埋进了雪（sourcing/worlds/雪谷血肉.toml）。
import { deg } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { TerrainUse } from '../手书/镜头.ts';
import type { Stage } from '../手书/舞台.ts';

/** 山顶收尖的 14 格切掉，平出獠牙冠的坐面（游戏坐标，两端都含） */
const crownSeat = [{ from: [-446, 252, -4790], to: [-386, 318, -4728] }];
export const fleshLand: TerrainUse = { pack: '雪谷血肉', far: 460, heightRange: [-16, 208], cutouts: crownSeat };
/** 封山以后的雪山 */
export const snowLand: TerrainUse = { pack: '雪谷封山', far: 460, heightRange: [-16, 240] };

/** 血肉巨山（场景坐标，没摆动时）：山脚中心；seat 是獠牙冠坐的那一层；crown 是巨眼中心 */
export const mountain = { base: [-415.4, 662.6, 30] as V3, seat: [-415.4, 662.6, 188] as V3, crown: [-415.4, 662.6, 203] as V3 };

const facing = (at: V3, to: V3): Stage => ({ at, heading: deg(Math.atan2(to[1] - at[1], to[0] - at[0])) });
const plain: Stage = { at: [-278, 672, 28], heading: 180 };

export const stages = {
  walk1: plain,
  walk2: plain,
  walk3: plain,
  walk4: plain,
  standoff: plain,
  wall: plain,
  wide: { at: [-415, 463, 40], heading: 0 },
  lookup: { at: [-415, 520, 40], heading: 0 },
  /** 决战：原点是泰坦脚下，+x 指着巨山 */
  battle: facing(plain.at, mountain.base),
} satisfies Record<string, Stage>;
