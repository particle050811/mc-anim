// 对射（2:2～4:2，一镜到底）：远的怎么变近。她拿弓压着射，酒狐被顶得往后退；她抽空朝天射一支红箭召陨石，酒狐才腾出手亮出八把剑；她去打剑，他脚下空了，冲进来，十字劈开大火球，顺着扎在她翅膀上的那把剑瞬步到她跟前。这里只总装，纯数据。
import { smoothstep01 } from '@engine/core/数学.ts';
import { b, blinks, starts } from './交接.ts';
import { foxFaces, foxPoseKeys, herFaceKeys, herMoveKeys, herWingKeys, spin, trails } from './对射-动作.ts';
import { shots } from './对射-机位.ts';
import { phantoms } from './对射-幻影剑.ts';
import { arts, blows, bursts, gusts, impacts, lightsAt, marks, puffs, ribbonsAt, shocks, sounds } from './对射-特效.ts';
import { cue, eyesOn, foxAt, herAt } from './对射-走位.ts';
import { progress } from './小工具.ts';
import type { Act } from './类型.ts';

export const salvo: Act = {
  name: '对射', from: starts.salvo, to: starts.circle,
  // 箭到眼前才拔刀
  fox: { at: foxAt, poses: foxPoseKeys, faces: foxFaces, trails, eyesOn, spin, gear: (t) => ({ hold: t < cue.parry - 0.06 ? 'none' : 'R', weapon: 'dual', sheaths: true, loneSheath: true, mask: true }) },
  her: { at: herAt, bars: [{ start: starts.salvo, dest: starts.salvo + 0.4, pose: '悬停' }], moves: herMoveKeys, wings: herWingKeys, faces: herFaceKeys },
  shots,
  phantoms, blinks: [{ out: blinks.toHer[0], in: blinks.toHer[1] }],
  // 只有拔刀磕开头一支停一下：后面箭来得密，停了就赶不上瞬步那一刻
  blows, stops: [[cue.parry, 2 / 60]],
  bursts, shocks, impacts, arts, puffs, gusts, marks, ribbons: ribbonsAt, lights: lightsAt, sounds,
  // 开头亮出来的血条，这里半秒淡掉
  healthBar: (t) => 1 - smoothstep01(progress(t, starts.salvo, b(2, 3))),
};
