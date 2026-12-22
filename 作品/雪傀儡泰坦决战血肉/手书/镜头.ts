// 分镜的骨架：全片是一串镜头，每个镜头在全片时间上占一段 [start, end)，用纯函数给出那一刻的机位和布光。
// 画面（画布.tsx 摆相机）和地形加载计划（段的 地形视图.ts）读同一个函数，算出来的区段才对得上。
// 镜头文件在 镜头/<名>/镜头.ts（纯模块）和 镜头/<名>/画面.tsx（摆角色、特效）。
import type * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import { LevelParams } from '@engine/core/渲染级别.ts';
import { placeCamera, sceneToThree } from '@engine/core/three换算.ts';
import { importedPlanWorld } from '@engine/voxel/加载计划.ts';
import { defineTerrainView, type TerrainWorld } from '@engine/voxel/地形视图.ts';
import type { Look } from './布光.ts';

export type ShotClock = {
  /** 镜内秒 */
  sec: number;
  /** 离镜头结束还有几秒 */
  left: number;
  /** 0～1 */
  k: number;
  /** 全片秒，摆动、风雪、拍点按它算 */
  film: number;
};
export type ShotFrame = { cam: Cam; look: Look; near?: number; far?: number };
/** 用哪个地形包：far 是画到多远（米） */
export type TerrainUse = { pack: string; far: number; heightRange: [number, number] };
export type Shot = {
  /** 编号加短名，如 S05-血肉家畜；同时是 镜头/ 下的目录名 */
  key: string;
  start: number;
  end: number;
  terrain: TerrainUse | null;
  frame: (clock: ShotClock) => ShotFrame;
};

export const clockIn = (shot: Shot, film: number): ShotClock => {
  const sec = film - shot.start;
  return { sec, left: shot.end - film, k: Math.min(1, Math.max(0, sec / (shot.end - shot.start))), film };
};

/** 全片第 film 秒在哪个镜头里；切点上算后一个。都不在就报错，免得悄悄出黑帧 */
export const shotAt = (shots: readonly Shot[], film: number): Shot => {
  for (let i = shots.length - 1; i >= 0; i--) if (film >= shots[i]!.start - 1e-6) return shots[i]!;
  return shots[0]!;
};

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
