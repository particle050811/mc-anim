// 边城下坠几镜读的地形（地形.ts 的 useFallTerrain 和加载计划共用）：主世界底包（存档 + 存档外照抄，engine/voxel/主世界地形.ts）
import { importedPlanWorld } from '@engine/voxel/加载计划.ts';
import { overworldPackName } from '../../../地点/主世界/主世界116.ts';

export const fallPack = overworldPackName;
export const fallTerrainWorld = importedPlanWorld(fallPack);
