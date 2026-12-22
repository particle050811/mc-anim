// 地形导览：选点里每个舞台一秒，用正片同类镜头的机位、白天的光，只看地形。纯数据，段.ts、地形视图.ts 也读。
import type { Cam } from '@engine/core/机位.ts';
import { fleshLand, mountain, snowLand, stages, wideKnoll } from '../../地点/舞台表.ts';
import { clearSnow, mixLook } from '../../手书/布光.ts';
import type { Shot, TerrainUse } from '../../手书/镜头.ts';
import { offStage, stageCam, stageLook } from '../../手书/舞台.ts';

const walkCam: Cam = { pos: [0, -4.3, 1.18], tgt: [0, 0, 1.42], lens: 46 };
const faceCam: Cam = { pos: [0, -7.1, 1.15], tgt: [0, 0, 1.56], lens: 42 };
const wideCam: Cam = { pos: [0, -22, 6], tgt: [0, 200, 84], lens: 23.5 };
const reach = offStage(stages.battle, mountain.base)[0];

type Spot = { stage: keyof typeof stages; cam: Cam; note: string; land?: TerrainUse; golem?: { at: [number, number, number]; scale: number; yaw: number } };
const beside = { at: [0, 0, 0] as [number, number, number], scale: 1, yaw: 90 }, facing = { ...beside, yaw: 180 };
export const spots: readonly Spot[] = [
  { stage: 'walk1', cam: walkCam, note: '净雪', golem: beside },
  { stage: 'walk2', cam: walkCam, note: '初染', golem: beside },
  { stage: 'walk3', cam: walkCam, note: '侵蚀', golem: beside },
  { stage: 'walk4', cam: walkCam, note: '深处', golem: beside },
  { stage: 'standoff', cam: faceCam, note: '对峙', golem: facing },
  { stage: 'wall', cam: faceCam, note: '肉墙前', golem: facing },
  { stage: 'lookup', cam: { pos: [-0.75, -3.1, 0.35], tgt: [-0.95, 0, 1.75], lens: 40 }, note: '仰视山顶', golem: { ...beside, yaw: 160 } },
  { stage: 'wide', cam: wideCam, note: '肉山全景', golem: { at: [...wideKnoll], scale: 1, yaw: 180 } },
  { stage: 'wide', cam: wideCam, note: '封山，同一机位', land: snowLand, golem: { at: [...wideKnoll], scale: 1, yaw: 0 } },
  { stage: 'battle', cam: { pos: [17, -47, 2.4], tgt: [1, 0, 29], lens: 23 }, note: '泰坦低机位仰拍', golem: { at: [0, 0, 0], scale: 25.6, yaw: 0 } },
  { stage: 'battle', cam: { pos: [-78, -72, 30], tgt: [reach * 0.52, 0, 62], lens: 23 }, note: '泰坦和肉山', golem: { at: [0, 0, 0], scale: 25.6, yaw: 90 } },
];

const daylight = mixLook(clearSnow, { fog: { near: 200, far: 900, max: 0.5 }, focus: { dist: 60, depth: 900, blur: 0 }, ink: { fadeFrom: 40, fadeTo: 300 }, grade: { vignette: 0.2, aberration: 0 } });
export const shots: readonly Shot[] = spots.map(({ stage, cam, note, land = fleshLand }, i) => ({
  key: `${stage}-${note}`,
  start: i,
  end: i + 1,
  terrain: { ...land, far: 900 },
  stage: stages[stage],
  frame: () => ({ cam: stageCam(stages[stage], cam), look: stageLook(stages[stage], daylight), near: 0.1, far: 1300 }),
}));
