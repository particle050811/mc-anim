// 真实雪原血肉世界：底图用真实 Minecraft 1.20.1 地形包 雪原血肉-1207（VoxelWorld），
// 上层精确叠加 1×1×1 Biomancy 2「血肉上山」真实体素山体、渐进山谷血肉侵蚀、踏雪净土与第四幕雪山活埋！
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useBlockGlow, useSelfLight, useTerrainLightGain } from '@engine/light/光照配比.ts';
import { assemblyMeshes, type PlacedBlock } from '@engine/model/方块拼搭.tsx';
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

// 为 BlockAssembly 烘烤原版 Minecraft 面朝向明暗（顶 1.0、南北 0.80、东西 0.62、底 0.48）+ 真实 4 级四角环境光遮蔽（AO）！
// 解决纯雪块/暗红血肉块在柔和光照下棱角糊在一起的问题，让每一格 1×1×1 方块阶梯棱角分明、层次立体！
const bakeMinecraftFaceShadeAndAo = (meshes: readonly THREE.Mesh[], blocks: readonly PlacedBlock[]) => {
  const solid = new Set<string>();
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!;
    if (b.state.includes('veins') || b.state.includes('spike') || b.state.includes('bloom') || b.state.includes('chain')) continue;
    const [x, y, z] = b.位;
    solid.add(`${x},${y},${z}`);
  }
  const has = (x: number, y: number, z: number) => solid.has(`${x},${y},${z}`);

  for (const mesh of meshes) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const g = mesh.geometry;
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const nor = g.getAttribute('normal') as THREE.BufferAttribute;
    const col = g.getAttribute('color') as THREE.BufferAttribute;
    if (!pos || !nor || !col) continue;

    // 逐四边形（每 4 顶点一面）计算原版方向明暗 + 邻格角落 AO
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const nx = Math.round(nor.getX(i));
      const ny = Math.round(nor.getY(i));
      const nz = Math.round(nor.getZ(i));

      // 原版方向明暗（折到线性光强感，拉开顶面、南/北面、东/西面的清晰棱角对比！）
      const faceShade = nz > 0 ? 1.0 : nz < 0 ? 0.44 : ny !== 0 ? 0.78 : 0.56;

      // 计算该顶点贴靠的空气侧格坐标，检查切平面两个正交方向的 3 个相邻方块算出原版 4 级角落 AO
      const ax = Math.floor(px + nx * 0.1);
      const ay = Math.floor(py + ny * 0.1);
      const az = Math.floor(pz + nz * 0.1);
      let occ = 0;
      if (nz !== 0) {
        const dx = px - Math.floor(px) > 0.5 ? 1 : -1;
        const dy = py - Math.floor(py) > 0.5 ? 1 : -1;
        const s1 = has(ax + dx, ay, az) ? 1 : 0;
        const s2 = has(ax, ay + dy, az) ? 1 : 0;
        const c = has(ax + dx, ay + dy, az) ? 1 : 0;
        occ = s1 && s2 ? 3 : s1 + s2 + c;
      } else if (ny !== 0) {
        const dx = px - Math.floor(px) > 0.5 ? 1 : -1;
        const dz = pz - Math.floor(pz) > 0.5 ? 1 : -1;
        const s1 = has(ax + dx, ay, az) ? 1 : 0;
        const s2 = has(ax, ay, az + dz) ? 1 : 0;
        const c = has(ax + dx, ay, az + dz) ? 1 : 0;
        occ = s1 && s2 ? 3 : s1 + s2 + c;
      } else if (nx !== 0) {
        const dy = py - Math.floor(py) > 0.5 ? 1 : -1;
        const dz = pz - Math.floor(pz) > 0.5 ? 1 : -1;
        const s1 = has(ax, ay + dy, az) ? 1 : 0;
        const s2 = has(ax, ay, az + dz) ? 1 : 0;
        const c = has(ax, ay + dy, az + dz) ? 1 : 0;
        occ = s1 && s2 ? 3 : s1 + s2 + c;
      }
      const ao = occ === 3 ? 0.52 : 1.0 - occ * 0.15;
      // 微弱高度层微差（每 1 格 1.5% 节奏）进一步增强纯白雪阶可读性
      const k = faceShade * ao;
      // 线性光空间里按平方折算，使 sRGB 呈现真正像原版光影的清爽棱面反差
      const lin = k * k * 0.85 + k * 0.15;
      col.setXYZ(i, col.getX(i) * lin, col.getY(i) * lin, col.getZ(i) * lin);
    }
    col.needsUpdate = true;
  }
};

const ShadedBlockAssembly: React.FC<{
  blocks: readonly PlacedBlock[];
  biome?: string;
  /** 叠加体素层相对底图 VoxelWorld 的深度偏移，彻底消除斜坡共面 Z-fighting 闪烁（层越靠上绝对值越大） */
  depthBias?: number;
}> = ({ blocks, biome = 'minecraft:snowy_slopes', depthBias = -2 }) => {
  const { meshes, ownedMats } = useMemo(() => {
    const out = assemblyMeshes(blocks, { biome });
    bakeMinecraftFaceShadeAndAo(out, blocks);
    // 克隆材质避免篡改 engine 共享材质缓存，并开启 polygonOffset 彻底杜绝与底图方块六面共面闪烁！
    const cloned: THREE.Material[] = [];
    for (const m of out) {
      if (Array.isArray(m.material)) {
        m.material = m.material.map((mat) => {
          const c = mat.clone();
          c.polygonOffset = true;
          c.polygonOffsetFactor = depthBias;
          c.polygonOffsetUnits = depthBias * 2;
          cloned.push(c);
          return c;
        });
      } else {
        const c = m.material.clone();
        c.polygonOffset = true;
        c.polygonOffsetFactor = depthBias;
        c.polygonOffsetUnits = depthBias * 2;
        m.material = c;
        cloned.push(c);
      }
    }
    return { meshes: out, ownedMats: cloned };
  }, [blocks, biome, depthBias]);
  useEffect(
    () => () => {
      meshes.forEach((m) => m.geometry.dispose());
      ownedMats.forEach((mat) => mat.dispose());
    },
    [meshes, ownedMats],
  );
  return (
    <group>
      {meshes.map((m) => (
        <primitive key={m.name} object={m} />
      ))}
    </group>
  );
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
  useSelfLight(0.03);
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

      {corruptionStage >= 1 && burialProgress < 0.9 && (
        <ShadedBlockAssembly blocks={mountainData.valleyVeins} biome="minecraft:snowy_slopes" depthBias={-1} />
      )}
      {corruptionStage >= 2 && burialProgress < 0.88 && (
        <ShadedBlockAssembly blocks={mountainData.valleyFlesh} biome="minecraft:snowy_slopes" depthBias={-2} />
      )}
      {corruptionStage >= 3 && burialProgress < 0.92 && (
        <ShadedBlockAssembly blocks={mountainData.fleshMountain} biome="minecraft:snowy_slopes" depthBias={-3} />
      )}
      {showPitRim && pitRim.length > 0 && <ShadedBlockAssembly blocks={pitRim} biome="minecraft:snowy_slopes" depthBias={-3} />}
      {purifyBlocks.length > 0 && <ShadedBlockAssembly blocks={purifyBlocks} biome="minecraft:snowy_slopes" depthBias={-4} />}

      {burialStageCount >= 1 && <ShadedBlockAssembly blocks={mountainData.burialBands[0]!} biome="minecraft:snowy_slopes" depthBias={-5} />}
      {burialStageCount >= 2 && <ShadedBlockAssembly blocks={mountainData.burialBands[1]!} biome="minecraft:snowy_slopes" depthBias={-5} />}
      {burialStageCount >= 3 && <ShadedBlockAssembly blocks={mountainData.burialBands[2]!} biome="minecraft:snowy_slopes" depthBias={-5} />}
      {burialStageCount >= 4 && <ShadedBlockAssembly blocks={mountainData.burialBands[3]!} biome="minecraft:snowy_slopes" depthBias={-5} />}
    </group>
  );
};
