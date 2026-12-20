// 林地拉升交代断面，随光沉入虚空。两边用同一条曲线，切段只换高程基准，过洞后追到熔岩海。
import { gameToScene, sceneToGame, type V3 } from '@engine/core/坐标.ts';
import { fovToLens, lensToFov, lerpRig, rigSpline, type Cam, type SplineKey } from '@engine/core/机位.ts';
import { deg, lerp, smoothstep } from '@engine/core/数学.ts';
import { forestHeight, netherHeight, planeShift, stageDelta } from './贯通时序.ts';
export { roofHit, roofLead } from './贯通时序.ts';

const aspect = 16 / 9;
const shot = (sec: number, eye: V3, aim: V3, fov: number, roll: number): SplineKey =>
  [sec, { pos: gameToScene(eye), tgt: gameToScene(aim), lens: fovToLens(fov, aspect), roll }];
const high = (sec: number, eye: V3, aim: V3, fov: number, roll: number): SplineKey =>
  shot(sec - stageDelta, [eye[0], eye[1] + planeShift, eye[2]], [aim[0], aim[1] + planeShift, aim[2]], fov, roll);
const chase = (sec: number, eye: V3, lead: number, fov: number, roll: number): SplineKey => {
  const h = netherHeight(sec);
  return shot(sec, [eye[0], h + eye[1], eye[2]], [0, h + lead, 0], fov, roll);
};

const approach: SplineKey[] = [
  high(2.76, [132,264,-151], [-20,-82,14], 62, -2.3),
  high(3.03, [149,345,-166], [-24,-117,16], 61, -1.7),
  high(3.23, [147,386,-161], [-15,-157,11], 60, -.7),
  high(3.43, [121,328,-137], [-6,-199,5], 61, .9),
  high(3.66, [78,143,-90], [0,-272,0], 65, 4.2),
  high(3.85, [49,-83,-54], [0,-361,0], 70, 8.6),
  high(4.04, [34,-342,-30], [0,-550,0], 75, 10.4),
  high(4.23, [24,-594,-16], [0,-714,0], 74, 6.1),
  chase(-1.49, [20,111,-7], 17, 70, 2.2),
  chase(-1.36, [18.8,54,-1.8], 5, 65, -1.6),
  chase(-1.25, [17.8,30,1.8], 1.4, 60, -4.1),
  chase(-1.08, [14,19,4.7], -.4, 55, -6.7),
  chase(-.914, [9.33,13.86,4.94], -1.5, 53, -8.3),
  chase(-.8, [5.47,12.15,3.39], -1.34, 58, -9),
  shot(-.705, [3.34,87.37,2.05], [-1.28,71.63,-.31], 61, -6),
  shot(-.608, [1.85,80.32,.96], [-2.84,58.26,-.97], 67, -1),
  shot(-.50, [.63,65.1,.03], [-5.41,42.55,-3.04], 72, 4),
  shot(-.422, [1.7,53.51,-.53], [-5.72,33.06,-4.13], 74, 5),
  shot(-.322, [10.47,42.17,-1.23], [-2.93,28.2,-4.63], 70, .7),
  shot(-.202, [27.95,30.45,-2.19], [-2.8,21.22,-6.8], 64, -6.7),
  shot(-.096, [37.97,25.44,.08], [-3.58,15.56,-6.63], 60, -11.7),
  shot(0, [36.6,23,1.32], [-3.6,12.7,-6], 59, -13),
  shot(.48, [23.88,14.9,6.1], [-3,10.65,-2.1], 59, -6),
  shot(.91, [16.1,5.2,7.7], [-1.7,8.8,-.7], 56, 2),
  shot(1.15, [15.3,3.3,7.4], [-1,7.4,-1.7], 59, -5),
  shot(1.29, [14.7,2.4,7.9], [-.5,8.7,-.67], 68, -9),
  shot(1.348, [14.25,1.94,8.08], [-.17,7.6,-.22], 68, -8.8),
];

export function roofRig(sec: number, ground: readonly SplineKey[]) {
  const chaseRig = rigSpline(approach, sec);
  if (sec <= 1.12) return chaseRig;
  return lerpRig(chaseRig, rigSpline(ground, sec), smoothstep(1.12, 1.29, sec), { lensMode: '对数' });
}

// 在视野内同时保留坑口和向下延伸的光束。画幅最大的几十帧之后压低视线，再俯冲。
export function earthPursuit(sec: number, ground: readonly SplineKey[]): Cam {
  const original = rigSpline(ground, sec, { endMode: '停' });
  const [x,y,z] = sceneToGame(original.pos);
  const span = Math.hypot(x,z);
  const surface = Math.atan2(y, span);
  const tip = Math.atan2(y - forestHeight(sec), span);
  const pitch = lerp(surface, tip, .555);
  const fov = Math.max(lensToFov(original.lens, aspect), deg(tip - surface) * 1.15 + 7);
  const level: Cam = { ...original, tgt: gameToScene([0,y - span * Math.tan(pitch),0]), lens: fovToLens(fov, aspect) };
  const rising = lerpRig(original, level, smoothstep(1.404, 1.654, sec), { lensMode: '对数' });
  if (sec <= 2.83) return rising;
  const chaseRig = rigSpline(approach, sec - stageDelta);
  const lower = ([a,b,c]: V3): V3 => [a,b,c-planeShift];
  const dive: Cam = { ...chaseRig, pos: lower(chaseRig.pos), tgt: lower(chaseRig.tgt) };
  return lerpRig(rising, dive, smoothstep(2.83, 3.2, sec), { lensMode: '对数' });
}
