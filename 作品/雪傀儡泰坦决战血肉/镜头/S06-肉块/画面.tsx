// S06 肉块：十几只血肉块，正中那只大的第 3 拍张嘴。
import type { ShotPicture } from '../../演出/放映.tsx';
import { beatAt } from '../../演出/节拍.ts';
import { BlobLine } from '../../生物/布景/敌阵.tsx';
import { heroAct, heroVsGiant } from '../../生物/主角的戏.ts';
import { groundUnder } from '../../地点/脚下.ts';
import { Hero } from '../主角.tsx';

const ground = groundUnder('faceoff');

const picture: ShotPicture = {
  content: ({ clock }) => (
    <>
      <Hero at={[0, 0, 0]} yaw={180} pose={heroAct(clock.film, beatAt(6), heroVsGiant)} />
      <BlobLine film={clock.film} start={beatAt(6)} ground={ground} openAt={beatAt(6, 3)} />
    </>
  ),
};
export default picture;
