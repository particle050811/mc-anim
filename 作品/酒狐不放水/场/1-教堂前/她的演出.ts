// 亚波伦这一场的骨骼动作：全场.ts 里的站位和动作安排交给共用的演出系统，得出每一刻的姿势和杖尖。要用角色组件，所以和纯数据分开放。
import type { V3 } from '@engine/core/坐标.ts';
import { definePerformance } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { holdWandPose } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { withCastingHem } from '@库/角色/亚波伦/空中施法袍摆.ts';
import { herTrack } from '../../角色/亚波伦招式.ts';
import { herFaceTrack } from '../../角色/亚波伦表情.ts';
import { actionSec, apollyonAt, apollyonCuts, apollyonYaw, casts, foxAt, herBars, herFaces, herMoves } from './全场.ts';
import { slashAt } from './戏/世界斩.ts';

const perform = definePerformance({
  timeline: [...herBars], 位: apollyonAt, yaw: apollyonYaw, breakpoints: apollyonCuts, swingTimes: casts.map((c) => c.sec),
  target: (t): V3 => { const p = foxAt(Math.min(t, slashAt)); return [p[0], p[1], p[2] + 1]; },
  lean: { perSpeed: 0.7, perAccel: 0.09, limit: 24, 窗: 0.12 }, dragSettings: { perSpeed: 1.5, perAccel: 0.12, limit: 34, jitterPerSpeed: 0.4, shakeMax: 5, shakeFreq: 5, 窗: 0.12 },
});
const faceAt = herFaceTrack(herFaces), moveAt = herTrack(herMoves);
/** 这一刻她的样子，摊给 <GirlYaBoLun holdWand />。招式、表情盖在演出系统的姿势上 */
export const girlAt = (t: number) => {
  const a = actionSec(t), { props } = perform.在(a);
  return { ...props, bonePose: { ...moveAt(a, withCastingHem(props)), ...faceAt(t) } };
};
export const wandTipAt = (t: number): V3 => holdWandPose(girlAt(t)).tip;
