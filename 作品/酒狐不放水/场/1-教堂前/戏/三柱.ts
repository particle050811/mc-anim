// 三柱（6:2～9:0）：她立起三根黑曜石柱，锁链拴在身上，刀砍不动了；酒狐看见刀磕到柱子她身上的纹就闪，一刀次元斩三根全裂，链子回抽了她一下；她学会了看剑，带着剑化烟钻进地里。
// 只总装，纯数据：时刻和走位在 三柱-走位，姿势和表情在 三柱-动作，镜头在 三柱-机位，打中和特效在 三柱-特效、三柱-画面。
import { starts } from './交接.ts';
import { foxFaceKeys, foxGear, foxPoseKeys, herBars, herFaceKeys, herMoveKeys, herWingKeys, trails } from './三柱-动作.ts';
import { shots } from './三柱-机位.ts';
import { arts, blows, gusts, impacts, lights, marks, phantoms, pillars, puffs, ribbons, stops } from './三柱-特效.ts';
import { sounds } from './三柱-声音.ts';
import { cue, foxAt, foxYaw, herAt, herLook, herYaw, ownChains } from './三柱-走位.ts';
import type { Act } from './类型.ts';

const inSpans = (spans: readonly (readonly [number, number])[], t: number) => spans.some(([p, q]) => t >= p && t < q);

export const trio: Act = {
  name: '三柱', from: starts.trio, to: starts.dual,
  fox: { at: foxAt, yaw: foxYaw, poses: foxPoseKeys, faces: foxFaceKeys, gear: foxGear, trails },
  her: { at: herAt, bars: herBars, moves: herMoveKeys, wings: herWingKeys, faces: herFaceKeys, lookAt: herLook, yaw: herYaw, gone: [[cue.smoke, starts.dual + 0.01]] },
  shots, blows, stops, pillars, phantoms, blinks: [{ out: cue.out, in: cue.in }],
  health: [[cue.lash, 0.7]],
  // 刀磕柱子以后、断了以后的链子要抖、要甩，换成 三柱-画面.tsx 自己画
  links: (t) => (inSpans(ownChains, t) ? 0 : 1),
  arts, ribbons, puffs, impacts, gusts, marks, lights, sounds,
};
