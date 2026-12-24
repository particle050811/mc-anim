// 对射（2:2～4:2，一镜到底）：远的怎么变近。她拿弓压着射，酒狐被顶得往后退；她抽空朝天射一支红箭召陨石，酒狐才腾出手亮出八把剑；她去打剑，他脚下空了，冲进来，十字劈开大火球，顺着扎在她翅膀上的那把剑瞬步到她跟前。这里只总装，纯数据。
import { blinks, starts } from './交接.ts';
import { foxFaces, foxPoseKeys, herFaceKeys, herMoveKeys, herWingKeys, trails } from './对射-动作.ts';
import { shots } from './对射-机位.ts';
import { phantoms } from './对射-幻影剑.ts';
import { bursts, glowsAt, gusts, impacts, lightsAt, marks, puffs, ribbonsAt, shocks, sounds, blows } from './对射-特效.ts';
import { cue, eyesOn, foxAt, herAt } from './对射-走位.ts';
import type { Act } from './类型.ts';

export const salvo: Act = {
  name: '对射', from: starts.salvo, to: starts.circle,
  // 箭到眼前才拔刀
  fox: { at: foxAt, poses: foxPoseKeys, faces: foxFaces, trails, eyesOn, gear: (t) => ({ hold: t < cue.parry - 0.06 ? 'none' : 'R', weapon: 'dual', sheaths: true, loneSheath: true, mask: true }) },
  her: { at: herAt, bars: [{ start: starts.salvo, dest: starts.salvo + 0.4, pose: '悬停' }], moves: herMoveKeys, wings: herWingKeys, faces: herFaceKeys },
  shots,
  phantoms, blinks: [{ out: blinks.toHer[0], in: blinks.toHer[1] }],
  // 只有拔刀磕开头一支停一下：后面箭来得密，停了就赶不上瞬步那一刻
  blows, stops: [[cue.parry, 2 / 60]],
  bursts, shocks, impacts, puffs, gusts, marks, ribbons: ribbonsAt, glows: glowsAt, lights: lightsAt, sounds,
};
