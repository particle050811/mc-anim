// 同一批镜头按相同顺序走两遍，先看种子取样，再看原存档。世界坐标由两个包共有的原点换算。
import { gameToScene, type V3 } from '@engine/core/坐标.ts';
import { lerpV } from '@engine/core/数学.ts';
import type { CamPose } from '../../地点/主世界/飞行机位.ts';

export const packs = ['种子-主世界植被', '主世界-116-存档'] as const;
export const origin = [24576, 64, -4096] as const;
const shotSec = 2;
type Shot = { name: string; from: V3; to: V3; look: V3; lens: number; far: number };
const shots: Shot[] = [
  { name: '森林', from: [9060, 102, -3864], to: [9074, 95, -3873], look: [9090, 75, -3910], lens: 28, far: 144 },
  { name: '繁花森林', from: [10170, 83.2, -3735], to: [10173, 82.6, -3737], look: [10178, 80.5, -3742], lens: 27, far: 92 },
  { name: '向日葵平原', from: [9352, 78.4, -2732], to: [9349, 77.8, -2735], look: [9341, 76.3, -2738], lens: 30, far: 104 },
  { name: '平原', from: [8920, 75.5, -5380], to: [8927, 74, -5385], look: [8945, 70.5, -5401], lens: 30, far: 148 },
  { name: '河岸', from: [10842, 119, -7864], to: [10858, 110, -7877], look: [10878, 63, -7921], lens: 32, far: 178 },
  { name: '海滩', from: [37559, 79, -1045], to: [37547, 74, -1055], look: [37523, 63, -1027], lens: 30, far: 140 },
  { name: '山地草甸', from: [7048, 205, -5448], to: [7044, 202, -5456], look: [7034, 197, -5464], lens: 28, far: 128 },
  { name: '樱花林', from: [7492, 364, -8179], to: [7473, 358, -8174], look: [7423, 344, -8145], lens: 26, far: 150 },
];
export const duration = shotSec * shots.length * packs.length;

export const viewAt = (sec: number) => {
  const index = Math.floor(sec / shotSec);
  const source = Math.floor(index / shots.length);
  const i = index % shots.length;
  const shot = shots[i]!;
  const cam: CamPose = {
    pos: gameToScene(lerpV(shot.from, shot.to, sec / shotSec - index), origin),
    tgt: gameToScene(shot.look, origin),
    lens: shot.lens,
  };
  return { cam, far: shot.far, name: shot.name, index: i, source, pack: packs[source]! };
};
