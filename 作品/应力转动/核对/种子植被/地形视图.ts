import { LevelParams } from '@engine/core/渲染级别.ts';
import { importedPlanWorld } from '@engine/voxel/加载计划.ts';
import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { flightTerrainView } from '../../地点/主世界/飞行机位.ts';
import { SUN_OW_DIR } from '../../地点/主世界/主世界日向.ts';
import { packs, viewAt } from './机位.ts';
import seg from './段.ts';

const worlds = packs.map((pack) => importedPlanWorld(pack));
export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (sec, clock) => {
    const { cam, far, pack, source } = viewAt(sec);
    return [flightTerrainView({ canvas: pack, world: worlds[source]!, cam, aspect: seg.width / seg.height, clock,
      farM: far, pixel: LevelParams.视频.pixel, shadowLightDir: SUN_OW_DIR })];
  },
});
