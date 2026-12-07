// 雪原血肉-1207 地形视图声明（纯模块）：供 VoxelWorld 渲染与各段 地形视图.ts 在 Node 里算加载计划共用同一份参数。
import type * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import { LevelParams } from '@engine/core/渲染级别.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { importedPlanWorld } from '@engine/voxel/加载计划.ts';
import type { TerrainCanvasView } from '@engine/voxel/地形视图.ts';
import { snowFleshOrigin, snowFleshPack } from './雪原血肉坐标.ts';

export const snowFleshWorld = importedPlanWorld(snowFleshPack);
export const snowFleshHeightRange: [number, number] = [0 - snowFleshOrigin[1], 220 - snowFleshOrigin[1]];
export const SNOW_FLESH_FAR_M = 460;

/** 为任意机位构造雪原血肉-1207 真实地形视图（供渲染和段加载计划复用） */
export const snowFleshTerrainView = (cam: Cam, farM = SNOW_FLESH_FAR_M, canvas = '主'): TerrainCanvasView => ({
  canvas,
  world: snowFleshWorld,
  place: (camera: THREE.PerspectiveCamera, aspect: number) => {
    placeCamera(camera, cam, aspect, { near: 0.25, far: Math.max(680, farM + 180) });
    return [...cam.pos];
  },
  farM,
  pixel: LevelParams.视频.pixel,
  heightRange: snowFleshHeightRange,
});
