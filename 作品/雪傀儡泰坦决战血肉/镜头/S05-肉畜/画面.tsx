// S05 肉畜：前方黑暗里一排血肉牛、猪、羊、鸡。
import { facePose } from '../../角色/姿势.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { HerdLine } from '../../生物/布景/敌阵.tsx';
import { groundUnder } from '../../地点/脚下.ts';
import { Hero } from '../主角.tsx';

const ground = groundUnder('standoff');

const picture: ShotPicture = {
  content: ({ clock }) => (
    <>
      <Hero at={[0, 0, 0]} yaw={180} pose={facePose(clock.film)} />
      <HerdLine film={clock.film} ground={ground} />
    </>
  ),
};
export default picture;
