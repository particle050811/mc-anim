// 舞台坐标：镜头里的位置按画面写，x 往画面右、y 往画面里、z 往上，原点是舞台中心的地面；落在地形的哪里、朝哪边由选点（地点/选点.ts）定。
// 换地形、挪位置只改选点，镜头和画面不用动。血肉巨山、泰坦这些跟地形走的大东西直接用场景坐标，放在画面的 world 里。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import type { Look } from './布光.ts';

/** at：舞台原点的场景坐标；heading：画面里侧朝场景哪边（度，0 = 场景 +y 北，90 = 场景 −x 西，逆时针转） */
export type Stage = { at: V3; heading: number };
export const sceneStage: Stage = { at: [0, 0, 0], heading: 0 };

const turn = (stage: Stage, [x, y, z]: V3): V3 => {
  const c = Math.cos(rad(stage.heading)), s = Math.sin(rad(stage.heading));
  return [x * c - y * s, x * s + y * c, z];
};
/** 舞台上的点 → 场景坐标 */
export const onStage = (stage: Stage, p: V3): V3 => {
  const [x, y, z] = turn(stage, p);
  return [x + stage.at[0], y + stage.at[1], z + stage.at[2]];
};
/** 场景坐标 → 舞台上的点 */
export const offStage = (stage: Stage, p: V3): V3 => {
  const [x, y] = turn({ at: stage.at, heading: -stage.heading }, [p[0] - stage.at[0], p[1] - stage.at[1], 0]);
  return [x, y, p[2] - stage.at[2]];
};
/** 舞台上的方向 → 场景里的方向 */
export const stageDir = turn;

/** 机位、灯位、光向一起从舞台换到场景 */
export const stageCam = (stage: Stage, cam: Cam): Cam => ({ ...cam, pos: onStage(stage, cam.pos), tgt: onStage(stage, cam.tgt) });
export const stageLook = (stage: Stage, look: Look): Look => ({
  ...look,
  sun: { ...look.sun, dir: turn(stage, look.sun.dir) },
  ...(look.kick ? { kick: { ...look.kick, dir: turn(stage, look.kick.dir) } } : {}),
  ...(look.sky.moon ? { sky: { ...look.sky, moon: { ...look.sky.moon, dir: turn(stage, look.sky.moon.dir) } } } : {}),
  ...(look.lamps ? { lamps: look.lamps.map((lamp) => ({ ...lamp, pos: onStage(stage, lamp.pos) })) } : {}),
  ...(look.dapple?.edge ? { dapple: { ...look.dapple, edge: { ...look.dapple.edge, at: onStage(stage, look.dapple.edge.at), dir: turn(stage, look.dapple.edge.dir) } } } : {}),
  ...(look.fog.low ? { fog: { ...look.fog, low: { ...look.fog.low, base: look.fog.low.base + stage.at[2] } } } : {}),
});
