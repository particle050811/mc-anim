// S06 肉块：十几只血肉块，正中那只大的第 3 拍张嘴。
import { facePose } from '../../角色/姿势.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { BlobLine } from '../../生物/布景/敌阵.tsx';
import { groundUnder } from '../../地点/脚下.ts';
import { Hero } from '../主角.tsx';

const ground = groundUnder('standoff');

const picture: ShotPicture = {
  content: ({ clock }) => (
    <>
      <Hero at={[0, 0, 0]} yaw={180} pose={facePose(clock.film)} />
      <BlobLine film={clock.film} ground={ground} openAt={beatAt(6, 3)} />
    </>
  ),
};
export default picture;
