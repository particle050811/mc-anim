// S05 肉畜：前方黑暗里一排血肉牛、猪、羊、鸡。
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { HerdLine } from '../../生物/布景/敌阵.tsx';
import { heroAct, heroVsHerd } from '../../生物/主角的戏.ts';
import { groundUnder } from '../../地点/脚下.ts';
import { Hero } from '../主角.tsx';

const ground = groundUnder('faceoff');

const picture: ShotPicture = {
  content: ({ clock }) => (
    <>
      <Hero at={[0, 0, 0]} yaw={180} pose={heroAct(clock.film, beatAt(5), heroVsHerd)} />
      <HerdLine film={clock.film} start={beatAt(5)} ground={ground} />
    </>
  ),
};
export default picture;
