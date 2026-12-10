// 第 3 句祭坛背后的天和地：地是 地形.ts 铺的那片（和第 1 句同一片地），天是三维画布后面的一张 2D 画布。
// 雾与天幕算法统一复用 地点/原版天地.tsx（原版 1.20.1 柱形地形雾 + 球形天幕雾）。不画太阳（镜头朝北，白天的太阳在南边天上），云不画（同第 1 句）。
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { filmScale } from '@engine/三渲二/像素.ts';
import { buildVanillaTerrainMeshes, createVanillaTerrainFog, hexToRgb, renderVanillaSkyCanvas, vanillaSkyColorAt } from '../../地点/原版天地.tsx';
import { AltarTerrainBlocks } from './地形.ts';
import { terrainFog, skyDomeHeight, skyColor, renderDistance, fogColor } from './参数.ts';
import type { CameraRig } from './编排.ts';

const { makeMaterial } = createVanillaTerrainFog({
  start: terrainFog.start,
  end: terrainFog.end,
  initialColorHex: fogColor,
  cacheKey: 'mc柱形雾-祭坛',
});

// 一个渲染页面只建一次（几十万个面）
let meshCache: THREE.Mesh[] | null = null;
const terrainMesh = () => {
  if (!meshCache) {
    const biomeBlocks = AltarTerrainBlocks();
    meshCache = [
      ...buildVanillaTerrainMeshes(biomeBlocks.plains, 'minecraft:plains', makeMaterial, '祭坛地形', '祭坛地形里不该有半透明、发光的方块'),
      ...buildVanillaTerrainMeshes(biomeBlocks.cherryGrove, 'minecraft:cherry_grove', makeMaterial, '祭坛地形', '祭坛地形里不该有半透明、发光的方块'),
    ];
  }
  return meshCache;
};

/** 祭坛四周的地（场景坐标，放在三渲二画布里） */
export const AltarTerrain: React.FC = () => {
  const meshes = useMemo(terrainMesh, []);
  return (
    <group>
      {meshes.map((m) => (
        <primitive key={m.name} object={m} />
      ))}
    </group>
  );
};

/** 天的一格多大（成片像素）：和全片 像素N 一样 6，天的渐变一格一格地变 */
const skyCellPx = 6;
const skyRgb = hexToRgb(skyColor);
const fogRgb = hexToRgb(fogColor);

/** 透视镜头后面的天：一张成片分辨率的 2D 画布，每 天格 见方一格，按这一格中心的视线仰角取色 */
export const AltarSky: React.FC<{ cameraRig: CameraRig; width: number; height: number }> = ({ cameraRig, width: width, height: height }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawWidth = width * filmScale, drawHeight = height * filmScale;
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    renderVanillaSkyCanvas({
      canvas,
      cameraRig,
      width,
      height,
      drawWidth,
      drawHeight,
      skyCellPx,
      colorAt: (elevation) => vanillaSkyColorAt(elevation, skyRgb, fogRgb, skyDomeHeight, renderDistance),
    });
  });
  return <canvas ref={ref} width={drawWidth} height={drawHeight} style={{ position: 'absolute', left: 0, top: 0, width: width, height: height }} />;
};
