// 炼狱结界在这一场里的样子：线照 特效/结界身.tsx 画，里头烧人的火照 特效/炼狱火.tsx 画，在哪、多大都问 她的结界.ts。用户 12-22：它是烧人的结界，不是挡刀的龟壳，刀进得来，进来就挨烧。
import React from 'react';
import { CageBody } from '../../特效/结界身.tsx';
import { CageFire } from '../../特效/炼狱火.tsx';
import type { CageBurn } from '../../特效/炼狱火项.ts';
import { cageStateAt, stillBeats } from './她的结界.ts';
import { spellSec } from './戏/蓄势.ts';

/** 谁闯进来了写在 burns。火和火星走停拍的那只钟，结界自己跟着她走真的秒，所以问的时候换回来 */
export const Cage: React.FC<{ t: number; burns: readonly CageBurn[] }> = ({ t, burns }) => {
  const still = spellSec(t), stateAt = (sec: number) => cageStateAt(t + sec - still);
  return <><CageBody stateAt={stateAt} beats={stillBeats} sec={still} /><CageFire burns={burns} shapeAt={stateAt} sec={still} /></>;
};
