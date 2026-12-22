// 各镜头用哪个地形包、站在哪里。舞台取自 选点.ts；没有选点以前先用旧包 雪原血肉-1207 的雪坡顶着，好让镜头先能出图。
// 决战的舞台把泰坦放在原点、巨山放在画面右边（+x），镜头都在 −y 那一侧，全片左右不越轴。
import { deg } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { TerrainUse } from '../手书/镜头.ts';
import type { Stage } from '../手书/舞台.ts';

export const fleshLand: TerrainUse = { pack: '雪原血肉-1207', far: 460, heightRange: [0, 160] };
/** 封山以后的雪山 */
export const snowLand: TerrainUse = fleshLand;

/** 血肉巨山：山脚中心、獠牙冠的中心（没摆动时） */
export const mountain = { base: [1010, -560, 80] as V3, crown: [1010, -560, 240] as V3 };

const slope: Stage = { at: [864, -574, 88], heading: 0 };
const facing = (at: V3, to: V3): Stage => ({ at, heading: deg(Math.atan2(to[1] - at[1], to[0] - at[0])) });

export const stages = {
  walk1: slope,
  walk2: slope,
  walk3: slope,
  walk4: slope,
  standoff: slope,
  wall: slope,
  wide: slope,
  lookup: slope,
  /** 决战：原点是泰坦脚下，+x 指着巨山 */
  battle: facing(slope.at, mountain.base),
} satisfies Record<string, Stage>;

/** 巨山山脚、獠牙冠在决战舞台上的位置 */
const reach = Math.hypot(mountain.base[0] - stages.battle.at[0], mountain.base[1] - stages.battle.at[1]);
export const battleMountain = { base: [reach, 0, mountain.base[2] - stages.battle.at[2]] as V3, crown: [reach, 0, mountain.crown[2] - stages.battle.at[2]] as V3 };
