// 亚波伦这一场的骨骼动作：全场.ts 里的站位和动作安排交给共用的演出系统，得出每一刻的姿势，再盖上近身的招式和表情，算出杖尖、弓口、翅骨的梢在哪。要用角色组件，所以和纯数据分开放。
import type { V3 } from '@engine/core/坐标.ts';
import { lerpV } from '@engine/core/数学.ts';
import { definePerformance } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { holdWandPose, type WandPose } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { vAdd, vNorm, vScale, vSub } from '@库/特效/拔刀剑剑技/共用.ts';
import { herTrack, type HerPose } from '../../角色/亚波伦招式.ts';
import { herFaceAt } from '../../角色/亚波伦表情.ts';
import { bowLine, type BowLine } from '../../角色/亚波伦拉弓.ts';
import { limbTips, slideOf, toScene, wandLine, type Finger, type Side } from '../../角色/亚波伦骨架.ts';
import { wearMoves } from '../../角色/亚波伦着装.ts';
import { actionSec, apollyonAt, apollyonCuts, apollyonYaw, casts, foxAt, herBars, herFaces, herMoves, herWings } from './全场.ts';
import { slashAt } from './戏/世界斩.ts';

const perform = definePerformance({
  timeline: [...herBars], 位: apollyonAt, yaw: apollyonYaw, breakpoints: apollyonCuts, swingTimes: casts.map((c) => c.sec),
  target: (t): V3 => { const p = foxAt(Math.min(t, slashAt)); return [p[0], p[1], p[2] + 1]; },
  lean: { perSpeed: 0.7, perAccel: 0.09, limit: 24, 窗: 0.12 }, dragSettings: { perSpeed: 1.5, perAccel: 0.12, limit: 34, jitterPerSpeed: 0.4, shakeMax: 5, shakeFreq: 5, 窗: 0.12 },
});
const faceAt = herFaceAt(herFaces), moveAt = herTrack(herMoves, herWings);
/** 她这一刻飞得多快（格/秒）：翅膀迎着风弯。换场、瞬移那一跳不算 */
const flying = (a: number): V3 => { const ago = Math.max(a - 0.1, ...apollyonCuts.filter((c) => c <= a)), sec = a - ago; return sec < 1e-3 ? [0, 0, 0] : vScale(vSub(apollyonAt(a), apollyonAt(ago)), 1 / Math.max(sec, 0.05)); };
/** 同一刻一帧里要问好几遍（画她、每一发法术的出手点、打中点），算过的留着 */
const remember = <T,>(f: (t: number) => T) => { const seen = new Map<number, T>(); return (t: number): T => { let v = seen.get(t); if (v === undefined) seen.set(t, (v = f(t))); return v; }; };

/** 动作的钟到 a 这一刻：演出系统的姿势盖上招式。袍摆在这以后算，才让得开招式里抬起来的腿 */
const posedAt = remember((a: number) => {
  const { props } = perform.在(a), bones = moveAt(a, { ...props.bonePose, slide: { pos: [props.gripOffset ?? 0] } }, props.pose, flying(a));
  return { ...props, gripOffset: slideOf(bones), bonePose: bones };
});
/** 这一刻她的样子，摊给 <GirlYaBoLun holdWand /> */
export const girlAt = remember((t: number) => { const posed = posedAt(actionSec(t)); return wearMoves(posed, posed.bonePose, faceAt(t)); });
/** 杖这一刻在场景里：杖尖、杖头的芯、杖尾、从尾到尖的方向。脱手浮着时按浮着的地方算 */
export const wandAt = remember((t: number): WandPose => {
  const posed = posedAt(actionSec(t)), bones: HerPose = posed.bonePose;
  if (!((bones.carry?.pos?.[6] ?? 0) > 0)) return holdWandPose(posed);
  const line = wandLine(bones), [tip, tail] = [toScene(line.tip, bones, posed.pose), toScene(line.tail, bones, posed.pose)];
  // 杖头的芯在杖尾到杖尖这条线的 27.5 / 31 处（库/物品/下界魔杖.tsx）
  return { tip, tail, core: lerpV(tail, tip, 27.5 / 31), axis: vNorm(vSub(tip, tail)) };
});
export const wandTipAt = (t: number): V3 => wandAt(t).tip;
/** 天启长弓这一刻在场景里：握把、弓口（箭从这里出去）、箭往哪飞、上弓臂朝哪。弓在手里的那一段才作数（亚波伦机枪箭.ts 的 from 到 to） */
export const bowAt = remember((t: number): BowLine => {
  const { bonePose, pose } = posedAt(actionSec(t)), bones: HerPose = bonePose, line = bowLine(bones), put = (p: V3) => toScene(p, bones, pose), grip = put(line.grip), way = (d: V3) => vNorm(vSub(put(vAdd(line.grip, d)), grip));
  return { grip, mouth: put(line.mouth), dir: way(line.dir), up: way(line.up) };
});
export const bowMouthAt = (t: number): V3 => bowAt(t).mouth;
/** 六根翅骨的梢这一刻在场景里哪儿：limbTipsAt(t).R.outer。L、R 是她的左右手边 */
export const limbTipsAt = (t: number): Record<Side, Record<Finger, V3>> => {
  const { bonePose, pose } = posedAt(actionSec(t)), bones: HerPose = bonePose, tips = limbTips(bones), put = (p: V3) => toScene(p, bones, pose);
  return { L: { outer: put(tips.L.outer), middle: put(tips.L.middle), inner: put(tips.L.inner) }, R: { outer: put(tips.R.outer), middle: put(tips.R.middle), inner: put(tips.R.inner) } };
};
