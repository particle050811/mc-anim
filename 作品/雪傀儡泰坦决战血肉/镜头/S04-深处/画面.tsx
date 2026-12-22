// S04 深处：全是血肉，近处肉柱剪影，黑暗里一双双红眼。
import { walkPose } from '../../角色/姿势.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { DeepScene } from '../../生物/布景/漫行.tsx';
import { groundUnder } from '../../地点/脚下.ts';
import { Hero } from '../主角.tsx';
import { walkX } from '../漫行机位.ts';

const ground = groundUnder('walk4');

const picture: ShotPicture = {
  content: ({ clock, frame }) => {
    const x = walkX(clock, beatAt(4));
    return (
      <>
        {/* 路上有半坑，照着落脚第 4 拍整只掉出画外；脚本来就拍不到，一直走平 */}
        <Hero at={[x, 0, 0]} yaw={90} pose={walkPose(clock.film)} gain={1.15} />
        <DeepScene film={clock.film} frame={frame} heroX={x} ground={ground} />
      </>
    );
  },
};
export default picture;
