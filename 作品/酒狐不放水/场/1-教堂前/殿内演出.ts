// 第二镜（教堂里）她的骨骼和史蒂夫：给一版安排（戏/殿内-共用.ts 的 HallCut），返回每一刻的样子。正片用选中的那一版，核对段一版版换着用。要用角色组件，所以和纯数据分开放。
import type { V3 } from '@engine/core/坐标.ts';
import { definePerformance } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { herFaceAt } from '../../角色/亚波伦表情.ts';
import { slideOf } from '../../角色/亚波伦骨架.ts';
import { herTrack } from '../../角色/亚波伦招式.ts';
import { wearMoves } from '../../角色/亚波伦着装.ts';
import { foxAt } from './全场.ts';
import type { HallCut } from './戏/殿内-共用.ts';

const build = ({ her }: HallCut) => {
  const perform = definePerformance({
    timeline: [{ start: -1, pose: '站立' }], 位: her.at, breakpoints: her.cuts ?? [], yaw: her.yaw, target: (t): V3 => { const p = foxAt(t); return [p[0], p[1], p[2] + 1]; },
    lean: { perSpeed: 0.7, perAccel: 0.09, limit: 24, 窗: 0.12 }, dragSettings: { perSpeed: 1.5, perAccel: 0.12, limit: 34, jitterPerSpeed: 0.4, shakeMax: 5, shakeFreq: 5, 窗: 0.12 },
  });
  const faceAt = herFaceAt(her.faces), moveAt = herTrack(her.moves);
  return (t: number) => {
    const { props } = perform.在(t), bones = moveAt(t, { ...props.bonePose, slide: { pos: [props.gripOffset ?? 0] } }, props.pose), posed = { ...props, gripOffset: slideOf(bones), bonePose: bones };
    return wearMoves(posed, bones, faceAt(t));
  };
};
const built = new Map<HallCut, ReturnType<typeof build>>();
/** 这一刻她的样子，摊给 <GirlYaBoLun holdWand /> */
export const hallGirlAt = (cut: HallCut, t: number) => {
  let at = built.get(cut);
  if (!at) built.set(cut, (at = build(cut)));
  return at(t);
};
