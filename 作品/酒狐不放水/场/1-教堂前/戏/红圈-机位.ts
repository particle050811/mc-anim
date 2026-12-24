// 红圈的三个镜头（纯函数）。镜 1 接着对射最后那一刻的机位往后退，领着那道烟退到红圈边上，远处的陷阱一直留在画面右后方；镜 2 是她抬头看见的；镜 3 在南边看着两个人，酒狐在左、她在右、陨石从上面压下来，挨刀以后跟着往右走，停在三柱开头的机位上。
import type { V3 } from '@engine/core/坐标.ts';
import { b, meteorSpot } from './交接.ts';
import { cue, frame, meteorAt, slowest } from './红圈-走位.ts';
import { cam, groundY, spline } from './小工具.ts';
import type { Shot } from './类型.ts';

type At = readonly [x: number, y: number, up: number];
const rig = (pos: At, tgt: At, fov: number, roll = 0) => cam([pos[0], pos[1], groundY + pos[2]], [tgt[0], tgt[1], groundY + tgt[2]], fov, roll);

const bait = spline([
  [b(4, 2), rig([55.95, -107.66, 1.62], [59.22, -102.15, 1.22], 25.9)], [cue.cut, rig([55.7, -108.1, 1.64], [59.0, -102.5, 1.2], 26.5)],
  [cue.back, rig([45.1, -118.6, 2.05], [48.6, -110.6, 1.2], 38)], [cue.in + 5 * frame, rig([44.6, -119, 2.05], [47.9, -111.1, 1.15], 39)], [cue.eyes, rig([44.75, -118.5, 1.95], [47.7, -111.1, 1.2], 38)],
]);
/** 她的眼睛：从眼睛的高度仰头，陨石在正中 */
const lookUp = (t: number) => { const eye: V3 = [meteorSpot[0], meteorSpot[1] - 0.1, groundY + 1.62]; return cam(eye, meteorAt(t), 42); };
const pinned = spline([
  [cue.wide, rig([45.8, -118.2, 1.6], [46.75, -111.3, 1.85], 43)], [cue.sheathed, rig([45.75, -117.8, 1.55], [46.65, -111.3, 1.95], 44)], [slowest, rig([45.9, -117.3, 1.5], [46.75, -111.3, 2.05], 46)],
  [cue.hit + 6 * frame, rig([46.1, -117.2, 1.5], [47.05, -111.2, 2.05], 46)], [cue.hit + 15 * frame, rig([49.3, -117.7, 1.55], [50, -110.6, 1.6], 43)], [b(6, 2), rig([54.6, -117.2, 1.6], [53.1, -109.7, 1.15], 39)],
]);
export const shots: readonly Shot[] = [
  { name: '2甲 烟飘进红圈', from: b(4, 2), cam: bait },
  { name: '2乙 她抬头看见剑尖', from: cue.eyes, cam: lookUp },
  { name: '2丙 陨石炸和刀到是同一帧', from: cue.wide, cam: pinned },
];
