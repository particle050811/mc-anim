// 放映：按全片时间挑出当前镜头，把它的机位、布光交给手书画布，再挂地形和这一镜的画面。一个段一块画布，切镜不换画布，地形缓存接着用。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { LevelParams } from '@engine/core/渲染级别.ts';
import { rad } from '@engine/core/数学.ts';
import { sceneToThree } from '@engine/core/three换算.ts';
import { VoxelWorld } from '@engine/voxel/世界.tsx';
import { useImportedTerrain, type LandmarkCutout } from '@engine/voxel/导入地形.ts';
import { HandCanvas } from './画布.tsx';
import { clockIn, shotAt, type Shot, type ShotClock, type ShotFrame } from './镜头.ts';

export type SceneProps = { clock: ShotClock; frame: ShotFrame };
/** 一个镜头的画面：content 用舞台坐标，world 用场景坐标（血肉巨山、泰坦），overlay 是盖在上面的二维层（红心） */
export type ShotPicture = { content?: React.FC<SceneProps>; world?: React.FC<SceneProps>; overlay?: React.FC<SceneProps & { page: { width: number; height: number } }>; clearPlants?: number[][] };

const noCutouts: LandmarkCutout[] = [];

const Terrain: React.FC<{ shot: Shot; frame: ShotFrame; cutouts: LandmarkCutout[]; clearPlants?: number[][] }> = ({ shot, frame, cutouts, clearPlants }) => {
  const use = shot.terrain!;
  const terrain = useImportedTerrain(use.pack, cutouts);
  if (!terrain) return null;
  const dir = sceneToThree(frame.look.sun.dir).normalize();
  return (
    <VoxelWorld
      worldKey={`导入:${use.pack}`}
      source={terrain.source}
      center={[...frame.cam.pos]}
      pixel={LevelParams.视频.pixel}
      far={use.far}
      heightRange={use.heightRange}
      shadowLightDir={[dir.x, -dir.z, dir.y]}
      {...(clearPlants ? { clearPlants } : {})}
    />
  );
};

export const ShotReel: React.FC<{ width: number; height: number; film: number; shots: readonly Shot[]; pictures: Readonly<Record<string, ShotPicture>>; cutouts?: LandmarkCutout[] }> = ({ width, height, film, shots, pictures, cutouts = noCutouts }) => {
  const shot = shotAt(shots, film);
  const clock = clockIn(shot, film);
  const frame = shot.frame(clock);
  const picture = pictures[shot.key];
  if (!picture) throw new Error(`放映：镜头 ${shot.key} 没有画面`);
  const { content: Content, world: World, overlay: Overlay } = picture;
  return (
    <AbsoluteFill style={{ background: '#000000' }}>
      <HandCanvas width={width} height={height} cam={frame.cam} look={frame.look} sec={film} clip={{ ...(frame.near ? { near: frame.near } : {}), ...(frame.far ? { far: frame.far } : {}) }}>
        {shot.terrain && <Terrain key={shot.terrain.pack} shot={shot} frame={frame} cutouts={cutouts} {...(picture.clearPlants ? { clearPlants: picture.clearPlants } : {})} />}
        {World && <World key={`${shot.key}-world`} clock={clock} frame={frame} />}
        {Content && (
          <group key={shot.key} position={shot.stage.at} rotation={[0, 0, rad(shot.stage.heading)]}>
            <Content clock={clock} frame={frame} />
          </group>
        )}
      </HandCanvas>
      {Overlay && <Overlay clock={clock} frame={frame} page={{ width, height }} />}
    </AbsoluteFill>
  );
};
