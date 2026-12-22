// S07 同类：被血肉吞掉的雪傀儡，第 1、2 拍一起歪头。
import { facePose } from '../../角色/姿势.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { headTilt, VictimLine } from '../../生物/布景/敌阵.tsx';
import { groundUnder } from '../../地点/脚下.ts';
import { Hero } from '../主角.tsx';

const ground = groundUnder('standoff');

const picture: ShotPicture = {
  content: ({ clock }) => (
    <>
      <Hero at={[0, 0, 0]} yaw={180} pose={facePose(clock.film)} />
      <VictimLine film={clock.film} ground={ground} tilt={headTilt(clock.film, beatAt(7))} />
    </>
  ),
};
export default picture;
