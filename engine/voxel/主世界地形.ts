// 主世界地形：主世界镜头（6-2-4、6-2-5、6-2-6、6-3）统一的体素来源，读合成的世界底包 主世界-116（anim world bake-far，.agents/memory/决策/0018-统一渲染存档格式.md）：
// 存档里的区段原样，存档外照抄（用户 11-21 定从 L3 起，同暮色），交界修正和粗级补水面、海草、地面草（粗级补色.ts）烘焙时做好，这里只按航线包读（导入地形.ts），不再读远景网格。
// 本作品的挖框、整平仍在读包时做（导入地形.ts 的 cutouts、flattenAreas），基地小岛和边城各挖各的，缓存键带 editName 分开。用法：
//   const 地形 = useOverworldTerrain(包, 挖框, 整平, 改动名);   // 取到之前是 null（已 delayRender 拦着截图）
//   <体素世界 键={地形.key} 来源={地形.source} 远={地形.farM} 高度={地形.heightRange} … />
//   地形.位置([x, y, z])    // 游戏坐标 → 场景坐标
//   基地屋里看窗外的镜头：雾和最远距离换成 `overworldWindowView`（理由见下），别的主世界镜头照 6-2-5 的雾、远 = 地形.farM
import { useMemo } from 'react';
import { useImportedTerrain, type LandmarkCutout, type FlattenArea } from './导入地形.ts';
import type { V3 } from '../model/parts.tsx';
import type { VoxelSource } from './生成.ts';

export const overworldPack = '主世界-116';
// 看得到多远画多远：6-2-5 的雾浓到一半在 38～45 km（地点/边城/6-2-5/编排.ts 的 `visibility`），体素世界默认 24 km（lib/渲染级别.ts）会在雾还淡处截断，所以主世界镜头用 40 km
export const overworldFarM = 40000;
// 基地窗外（基地屋里朝东窗、南窗看海）：体素世界只画到 30 km（`<VoxelWorld far={overworldWindowView.farM} … />`，不用 地形.远），远雾（`<FlightFog far={overworldWindowView.farM} />`）在 30 km 拉满成天色。
// 为什么不画远：修整包只保证窗外 30°～240° 的 30 km 里是海，再往外是陆地，场景描述（归档的 v.md）写的窗外是「一直铺到天边淡淡的海雾里」。
// 30 km（用户 11-16 定）：比过 30/20/15/10 km，20 km 少了远处的山头；30 km 外露出地平线的陆地挡云挖成方块的事已在 engine/light/大气/云.ts 修掉。
// 能见度 12 km 只管投影远端（开着 Photon 大气时材质的雾换成远雾，exp² 不起作用）。
export const overworldWindowView = { visibility: 12000, farM: 30000 };

export type OverworldTerrain = {
  key: string; // 体素世界的缓存键
  source: VoxelSource;
  heightRange: [number, number]; // 场景 z 的范围，给 体素世界 的 高度
  farM: number;
  位置: (gamePos: number[]) => V3;
};

const noCutouts: LandmarkCutout[] = [];
const noFlatten: FlattenArea[] = [];
// `挖掉`、`平整`：导入地形上要挖掉的地标、要整平的地（见 导入地形.ts），各帧同一个数组；`改动名` 并进缓存键，改动不同的来源不能共用缓存（边城整平、竖井挖开见 地点/边城/6-3-下坠/地形.ts）
export const useOverworldTerrain = (packName = overworldPack, cutouts: LandmarkCutout[] = noCutouts, flattenAreas: FlattenArea[] = noFlatten, editName = ''): OverworldTerrain | null => {
  const imported = useImportedTerrain(packName, cutouts, flattenAreas);
  // 体素世界按来源对象认，各帧要同一个
  return useMemo(() => (imported ? { key: `${imported.key}${editName ? `+${editName}` : ''}`, source: imported.source, heightRange: imported.heightRange, farM: overworldFarM, 位置: imported.位置 } : null), [imported, editName]);
};
