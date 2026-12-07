// 真实雪原血肉世界：底图用真实 Minecraft 1.20.1 地形包 雪原血肉-1207（VoxelWorld），
// 上层精确叠加 1×1×1 Biomancy 2「血肉上山」真实体素山体、渐进山谷血肉侵蚀、踏雪净土与第四幕雪山活埋！
import React, { useMemo } from 'react';
import { useBlockGlow, useSelfLight, useTerrainLightGain } from '@engine/light/光照配比.ts';
import { BlockAssembly, type PlacedBlock } from '@engine/model/方块拼搭.tsx';
import { VoxelWorld } from '@engine/voxel/世界.tsx';
import { useImportedTerrain, type LandmarkCutout } from '@engine/voxel/导入地形.ts';
import type { Cam } from '@engine/core/机位.ts';
import { clamp, mulberry32 } from '@engine/core/数学.ts';
import { groundGameY, snowBlockCell, snowFleshOrigin, snowFleshPack } from './雪原血肉坐标.ts';
import { snowFleshTerrainView, SNOW_FLESH_FAR_M } from './雪原血肉视图.ts';
import { getBiomancyMountainData } from './血肉上山体素.ts';

const noCutouts: LandmarkCutout[] = [];

export type RealSnowFleshWorldProps = {
  cam: Cam;
  /** 血肉侵蚀阶段：0=纯净雪原，1=表层恶脉爬坡，2=山谷重度侵蚀，3=完整 Biomancy 血肉上山巨岳！ */
  corruptionStage: 0 | 1 | 2 | 3;
  /** 雪傀儡泰坦踏雪净土推进半径（围绕 [796, -574]，0=关闭，用于第三、四幕白雪收复失地） */
  snowPurifyRadius?: number;
  /** 第四幕雪山活埋封山进度（0~1：分 4 波厚雪壳严丝合缝盖成巍峨雪山！） */
  burialProgress?: number;
  /** 视距（格），默认 460 */
  farM?: number;
  /** 地形底光倍率（默认 1.0） */
  terrainGain?: number;
  /** 是否在第二幕山脚净土 (784, 594) 围一圈低矮血肉断崖唇边增强绝境感 */
  showPitRim?: boolean;
};

// 预先算好山谷可被踏雪净土复雪的 1×1×1 格（按距泰坦脚下 [796, 574] 距离排序）
type SnowTileRec = { dist: number; block: PlacedBlock };
let cachedPurifyTiles: SnowTileRec[] | null = null;
const getPurifyTiles = (): SnowTileRec[] => {
  if (cachedPurifyTiles) return cachedPurifyTiles;
  const rng = mulberry32(314159);
  const list: SnowTileRec[] = [];
  for (let gz = 532; gz <= 616; gz += 1) {
    for (let gx = 762; gx <= 838; gx += 1) {
      const dist = Math.hypot(gx - 796, gz - 574) + (rng() - 0.5) * 8;
      if (dist > 62) continue;
      const gy = Math.floor(groundGameY(gx, gz));
      const state = rng() < 0.86 ? 'minecraft:snow_block' : 'minecraft:packed_ice';
      list.push({ dist, block: { state, 位: snowBlockCell(gx, gy + 2, gz), brightness: 1.0 } });
    }
  }
  list.sort((a, b) => a.dist - b.dist);
  cachedPurifyTiles = list;
  return list;
};

// 第二幕山脚净土小坑的暗红血肉马蹄形断崖唇边（东/北/西三面微拢，南面完全敞开绝不挡机位！）
let cachedPitRim: readonly PlacedBlock[] | null = null;
const getPitRim = (): readonly PlacedBlock[] => {
  if (cachedPitRim) return cachedPitRim;
  const blocks: PlacedBlock[] = [];
  const seen = new Set<string>();
  const add = (gx: number, gy: number, gz: number, state: string) => {
    const k = `${gx},${gy},${gz}`;
    if (seen.has(k)) return;
    seen.add(k);
    blocks.push({ state, 位: snowBlockCell(gx, gy, gz), brightness: 0.94 });
  };
  // 净土中央 7×7 干净纯白雪地
  const baseY = Math.floor(groundGameY(784, 594));
  for (let dz = -3; dz <= 3; dz++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (Math.hypot(dx, dz) <= 3.6) {
        add(784 + dx, baseY + 1, 594 + dz, 'minecraft:snow_block');
      }
    }
  }
  // 东/北/西三面环抱的暗红血肉裂缝唇壁（高度 2~4 格，南面 dz > 2 完全敞开）
  for (let dz = -6; dz <= 2; dz++) {
    for (let dx = -6; dx <= 6; dx++) {
      const r = Math.hypot(dx, dz);
      if (r < 3.7 || r > 6.2) continue;
      const h = Math.round(2 + (r - 3.7) * 1.1);
      for (let k = 1; k <= h; k++) {
        const st = k === h && (dx + dz) % 3 === 0 ? 'biomancy:porous_primal_flesh' : 'biomancy:malignant_flesh';
        add(784 + dx, baseY + k, 594 + dz, st);
      }
    }
  }
  cachedPitRim = blocks;
  return blocks;
};

export const RealSnowFleshWorld: React.FC<RealSnowFleshWorldProps> = ({
  cam,
  corruptionStage,
  snowPurifyRadius = 0,
  burialProgress = 0,
  farM = SNOW_FLESH_FAR_M,
  terrainGain = 1.0,
  showPitRim = false,
}) => {
  const terrain = useImportedTerrain(snowFleshPack, noCutouts);
  useSelfLight(0.16);
  useBlockGlow(0.8);
  useTerrainLightGain(terrainGain);

  if (terrain && terrain.origin.some((v, i) => v !== snowFleshOrigin[i])) {
    throw new Error(`区段包 ${snowFleshPack} 原点不匹配`);
  }

  const view = snowFleshTerrainView(cam, farM);
  const mountainData = useMemo(() => getBiomancyMountainData(), []);

  // 按 4 档离散阶梯切换踏雪净土，避免每帧重建大几何
  const purifyStep = snowPurifyRadius > 2 ? Math.min(6, Math.ceil(snowPurifyRadius / 10)) : 0;
  const purifyBlocks = useMemo(() => {
    if (purifyStep === 0) return [];
    const maxR = purifyStep * 10;
    return getPurifyTiles()
      .filter((t) => t.dist <= maxR)
      .map((t) => t.block);
  }, [purifyStep]);

  const burialStageCount = clamp(Math.ceil(burialProgress * 4), 0, 4);
  const pitRim = useMemo(() => (showPitRim ? getPitRim() : []), [showPitRim]);

  return (
    <group>
      {terrain && (
        <VoxelWorld
          worldKey={terrain.key}
          source={terrain.source}
          center={[...cam.pos]}
          far={view.farM}
          pixel={view.pixel}
          heightRange={view.heightRange}
        />
      )}

      {corruptionStage >= 1 && burialProgress < 0.9 && <BlockAssembly blocks={mountainData.valleyVeins} biome="minecraft:snowy_slopes" />}
      {corruptionStage >= 2 && burialProgress < 0.88 && <BlockAssembly blocks={mountainData.valleyFlesh} biome="minecraft:snowy_slopes" />}
      {corruptionStage >= 3 && burialProgress < 0.92 && <BlockAssembly blocks={mountainData.fleshMountain} biome="minecraft:snowy_slopes" />}
      {showPitRim && pitRim.length > 0 && <BlockAssembly blocks={pitRim} biome="minecraft:snowy_slopes" />}
      {purifyBlocks.length > 0 && <BlockAssembly blocks={purifyBlocks} biome="minecraft:snowy_slopes" />}

      {burialStageCount >= 1 && <BlockAssembly blocks={mountainData.burialBands[0]!} biome="minecraft:snowy_slopes" />}
      {burialStageCount >= 2 && <BlockAssembly blocks={mountainData.burialBands[1]!} biome="minecraft:snowy_slopes" />}
      {burialStageCount >= 3 && <BlockAssembly blocks={mountainData.burialBands[2]!} biome="minecraft:snowy_slopes" />}
      {burialStageCount >= 4 && <BlockAssembly blocks={mountainData.burialBands[3]!} biome="minecraft:snowy_slopes" />}
    </group>
  );
};
