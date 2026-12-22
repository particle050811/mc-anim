// 镜头表 → 段的地形视图：加载计划在 Node 里照它逐帧挑区段。和放映（放映.tsx）读同一个 Shot.frame，机位、视距、光向两边一致。
// 单独一个文件：它要引体素地形，段.ts 引的镜头表得保持轻（手书/镜头.ts）。
import type * as THREE from 'three';
import { LevelParams } from '@engine/core/渲染级别.ts';
import { placeCamera, sceneToThree } from '@engine/core/three换算.ts';
import { importedPlanWorld } from '@engine/voxel/加载计划.ts';
import { defineTerrainView, type TerrainWorld } from '@engine/voxel/地形视图.ts';
import { clockIn, shotAt, type Shot } from './镜头.ts';

const worlds = new Map<string, TerrainWorld>();
const worldOf = (pack: string) => {
  let world = worlds.get(pack);
  if (!world) worlds.set(pack, (world = importedPlanWorld(pack)));
  return world;
};

/** 镜头表 → 段的地形视图。startSec 是这一段在全片时间上的起点 */
export const shotTerrainView = (page: { width: number; height: number }, shots: readonly Shot[], startSec: number) =>
  defineTerrainView({
    width: page.width,
    height: page.height,
    at: (sec) => {
      const film = startSec + sec;
      const shot = shotAt(shots, film);
      if (!shot.terrain) return [];
      const frame = shot.frame(clockIn(shot, film));
      const dir = sceneToThree(frame.look.sun.dir).normalize();
      return [
        {
          canvas: '主',
          world: worldOf(shot.terrain.pack),
          place: (camera: THREE.PerspectiveCamera, aspect: number) => {
            placeCamera(camera, frame.cam, aspect, { near: frame.near ?? 0.1, far: frame.far ?? 900 });
            return [...frame.cam.pos];
          },
          farM: shot.terrain.far,
          pixel: LevelParams.视频.pixel,
          heightRange: shot.terrain.heightRange,
          shadowLightDir: [dir.x, -dir.z, dir.y],
        },
      ];
    },
  });
