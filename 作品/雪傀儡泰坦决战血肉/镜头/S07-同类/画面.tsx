// S07 同类：被血肉吞掉的雪傀儡，第 1、2 拍一起歪头，之后各演各的。
import type { ShotPicture } from '../../演出/放映.tsx';
import { beatAt } from '../../演出/节拍.ts';
import { VictimLine } from '../../生物/布景/敌阵.tsx';
import { heroAct, heroVsVictims } from '../../生物/主角的戏.ts';
import { groundUnder } from '../../地点/脚下.ts';
import { Hero } from '../主角.tsx';

const ground = groundUnder('faceoff');

const picture: ShotPicture = {
  content: ({ clock }) => (
    <>
      <Hero at={[0, 0, 0]} yaw={180} pose={heroAct(clock.film, beatAt(7), heroVsVictims)} />
      <VictimLine film={clock.film} start={beatAt(7)} ground={ground} />
    </>
  ),
};
export default picture;
