// 红圈的三个镜头（纯函数）。镜 1 接着对射最后那一刻的机位往后退，领着那道烟退到红圈边上，远处的陷阱一直留在画面右后方；镜 2 是她抬头看见的；镜 3 在南边看着两个人，酒狐在左、她在右、陨石从上面压下来，挨刀以后跟着往右走，末尾接上三柱开头的机位和速度。
import { b } from './交接.ts';
import { cue, frame, gazeAt, herEye, slowest } from './红圈-走位.ts';
import { cam, groundY, progress, spline } from './小工具.ts';
import { pillarsCam } from './三柱-机位.ts';
import type { Shot } from './类型.ts';

type At = readonly [x: number, y: number, up: number];
const rig = (pos: At, tgt: At, fov: number, roll = 0) => cam([pos[0], pos[1], groundY + pos[2]], [tgt[0], tgt[1], groundY + tgt[2]], fov, roll);

const bait = spline([
  [b(4, 2), rig([56.45, -108.02, 1.61], [58.92, -102.12, 1.16], 26.1)], [cue.cut, rig([55.9, -108.6, 1.64], [57.8, -102.6, 1.16], 28)],
  [cue.back, rig([45.1, -118.6, 2.05], [48.6, -110.6, 1.2], 38)], [cue.in + 5 * frame, rig([44.7, -118.7, 2.05], [47.9, -111.1, 1.2], 38)], [cue.eyes, rig([44.95, -117.7, 1.95], [47.6, -111.1, 1.3], 38)],
]);
/** 她的眼睛：从眼睛的高度仰头，视角慢慢收，陨石越压越大 */
const lookUp = (t: number) => { const d = gazeAt(t); return cam(herEye, [herEye[0] + d[0], herEye[1] + d[1], herEye[2] + d[2]], 43 - 5 * progress(t, cue.eyes, cue.wide)); };
const pinned = spline([
  [cue.wide, rig([45.8, -118.2, 1.6], [46.75, -111.3, 1.85], 43)], [cue.tug[0], rig([46.15, -117.1, 1.5], [46.95, -111.3, 1.45], 41)], [cue.raise, rig([46.1, -116.9, 1.45], [46.9, -111.3, 1.6], 42)], [slowest, rig([46, -116.9, 1.45], [46.8, -111.3, 2.1], 46)],
  [cue.hit + 6 * frame, rig([46.2, -116.9, 1.45], [47.05, -111.2, 2.1], 46)], [cue.hit + 15 * frame, rig([49.3, -117.7, 1.55], [50, -110.6, 1.6], 43)], [b(6, 2), pillarsCam(b(6, 2))], [b(6, 2) + 1e-3, pillarsCam(b(6, 2) + 1e-3)],
]);
export const shots: readonly Shot[] = [
  { name: '2甲 烟飘进红圈', from: b(4, 2), cam: bait },
  { name: '2乙 她抬头看见剑尖', from: cue.eyes, cam: lookUp },
  { name: '2丙 陨石炸和刀到是同一帧', from: cue.wide, cam: pinned },
];
