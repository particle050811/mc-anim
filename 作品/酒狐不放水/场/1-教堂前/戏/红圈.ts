// 红圈（4:2～6:2）：她拿自己当饵站进陨石的落点，酒狐把剑升到她头顶落下来钉住两扇翅膀，陨石炸开的同一帧一记居合，头一刀真伤。
// 只总装，纯数据：时刻和走位在 红圈-走位，姿势和表情在 红圈-动作，镜头在 红圈-机位，剑在 红圈-幻影剑，烟火灯在 红圈-特效，声音在 红圈-声音。
import { starts } from './交接.ts';
import { foxFaces, foxGear, foxPoseKeys, foxYaw, herBars, herFaces, herMoveKeys, herWingKeys, trails } from './红圈-动作.ts';
import { phantoms } from './红圈-幻影剑.ts';
import { shots } from './红圈-机位.ts';
import { arts, blows, dim, gusts, healthBar, impacts, lightsAt, marks, puffs, ribbonsAt, rocks, shocks, starbursts, wind } from './红圈-特效.ts';
import { sounds } from './红圈-声音.ts';
import { cue, foxAt, frame, herAt } from './红圈-走位.ts';
import type { Act } from './类型.ts';

export const circle: Act = {
  name: '红圈', from: starts.circle, to: starts.trio,
  fox: { at: foxAt, yaw: foxYaw, poses: foxPoseKeys, faces: foxFaces, gear: foxGear, trails },
  her: { at: herAt, bars: herBars, moves: herMoveKeys, wings: herWingKeys, faces: herFaces, cuts: [cue.back], gone: [[cue.smoke + 2 * frame, cue.back], [cue.eyes, cue.wide]] },
  shots, health: [[cue.hit, 0.85]], healthBar, stops: [[cue.hit, 6 * frame]], blinks: [{ out: cue.out, in: cue.in }],
  phantoms, blows, impacts, shocks, starbursts, arts, puffs, gusts, marks, rocks, wind, dim, ribbons: ribbonsAt, lights: lightsAt, sounds,
};
