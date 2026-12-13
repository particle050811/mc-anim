import { bowAt,bowLightAt,bowMaskAt,HeavenBow } from '../长弓.tsx';
import { Relic } from '../神弓.tsx';
import { classicCells,marrowCells,splitCells } from './像素弓臂.ts';

const original=()=>classicCells(bowAt(0),bowMaskAt(0));
function edition(limbs:typeof original):typeof HeavenBow{
  return function PixelBow({sec,draw=0,charge=0,phase=0}){
    return <Relic time={sec} draw={draw} charge={charge} limbs={limbs} {...bowLightAt(sec,phase)}/>;
  };
}
export const bows={ '原纹':edition(original),'星髓':edition(marrowCells),'断星':edition(splitCells),'星银':HeavenBow };
