// 炼狱结界在这一场里的样子：她瞬移回来就张开，一直绕着她，里头烧着火；世界斩劈到时灭掉。用户 12-22：它是烧人的结界，不是挡刀的龟壳，刀进得来，进来就挨烧。
import React from 'react';
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import { CageFire, type CageShape } from '../../特效/炼狱火.tsx';
import { cageRise, type CageBurn } from '../../特效/炼狱火项.ts';
import { RevelationCageGlow } from '@库/特效/炼狱结界辉线.tsx';
import { apollyonAt, cageAt } from './全场.ts';
import { b } from './戏/交接.ts';
import { spellSec } from './戏/蓄势.ts';
import { slashAt } from './戏/世界斩.ts';

export const Cage: React.FC<{ t: number }> = ({ t }) => {
  const t0 = b(8, 1);
  if (t < t0 || t >= slashAt + 0.5 || (t >= b(17, 2.6) && t < b(20))) return null;
  const k = easeOutCubic(clamp01((t - t0) / 0.5)), p = apollyonAt(t);
  // 离镜头近的几镜压暗，免得线糊住人
  const close = cageAt(t) ?? (t >= b(11, 1.7) && t < b(17, 2.6) ? 0.3 : 0.7);
  return <group position={[p[0], p[1], p[2] + 1.1]}><RevelationCageGlow sec={spellSec(t)} radiusFactor={3.4 * k} opacity={close * k * (t < slashAt ? 1 : 1 - (t - slashAt) / 0.5)} thicknessScale={0.4} /></group>;
};

/** 结界这一刻在哪、多大、转到哪，和上面画线的是同一套数 */
const shapeAt = (t: number): CageShape => { const p = apollyonAt(t); return { center: [p[0], p[1], p[2] + cageRise], factor: 3.4 * easeOutCubic(clamp01((t - b(8, 1)) / 0.5)), spinSec: spellSec(t) }; };
/** 有东西闯进来才有的火 */
export const CageFlames: React.FC<{ t: number; burns: readonly CageBurn[] }> = ({ t, burns }) => <CageFire burns={burns} shapeAt={shapeAt} sec={spellSec(t)} />;
