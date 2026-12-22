// 血肉巨山在各个舞台上的位置，和它跟着拍子的摆动。山是地形包里真长出来的，摆动在着色器里做（手书/受光.ts 的 heave），插在山上的东西跟着一起动。
import type { V3 } from '@engine/core/坐标.ts';
import { deg, rad } from '@engine/core/数学.ts';
import type { Look } from '../手书/布光.ts';
import { beatSquash, sway } from '../手书/摆动.ts';
import { offStage, stageDir } from '../手书/舞台.ts';
import { mountainRadius } from './山面.ts';
import { mountain, stages } from './舞台表.ts';

export type StageName = keyof typeof stages;
export type MountainSpot = { base: V3; seat: V3; crown: V3 };
/** 山脚中心、獠牙冠坐面、巨眼中心在这个舞台上的坐标 */
export const mountainOn = (stage: StageName): MountainSpot => ({
  base: offStage(stages[stage], mountain.base),
  seat: offStage(stages[stage], mountain.seat),
  crown: offStage(stages[stage], mountain.crown),
});
export const battleMountain = mountainOn('battle');

/** 山顶摆到哪边了 −1～1：比人慢半步、冲得更过，和主角反着来 */
export const mountainSway = (film: number) => sway(film, { flip: true, lead: 0.34, overshoot: 0.24 });
/** 山跟着拍子横着摆：amount 是山顶摆几米，近景给小些；swell 是拍点上往外鼓几米 */
export const mountainHeave = (stage: StageName, film: number, amount = 4, swell = 0.8): NonNullable<Look['heave']> => ({
  at: mountain.base,
  tall: mountain.crown[2] - mountain.base[2],
  inner: 40,
  outer: 78,
  shift: stageDir(stages[stage], [amount * mountainSway(film), 0, 0]),
  swell: -swell * (beatSquash(film, 1)),
});

/** 山面上的点（这个舞台的坐标）：angle 是绕山轴的方位（舞台坐标，度，0 = 画面右，−90 = 朝镜头），height 离山脚几米，out 往外多少米 */
export const onMountain = (stage: StageName, angle: number, height: number, out = 0): V3 => {
  const { base } = mountainOn(stage), r = mountainRadius(angle + stages[stage].heading, height) + out;
  return [base[0] + r * Math.cos(rad(angle)), base[1] + r * Math.sin(rad(angle)), base[2] + height];
};
/** 把舞台上的点沿离轴的方向推到山面上，埋进去一点 */
export const snapToMountain = (stage: StageName) => ([x, y, z]: V3): V3 => {
  const { base } = mountainOn(stage);
  return onMountain(stage, deg(Math.atan2(y - base[1], x - base[0])), z - base[2], -1.2);
};
