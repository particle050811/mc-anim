// S02 初染：雪地上爬出零星的血肉，远处的牛第 3 拍转过头来。
import { walkPose } from '../../角色/姿势.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { StainScene } from '../../生物/布景/漫行.tsx';
import { groundUnder } from '../../地点/脚下.ts';
import { Hero } from '../主角.tsx';
import { walkX } from '../漫行机位.ts';

const ground = groundUnder('walk2');

const picture: ShotPicture = {
  content: ({ clock, frame }) => {
    const x = walkX(clock, beatAt(2));
    return (
      <>
        <Hero at={[x, 0, ground(Math.floor(x), 0)]} yaw={90} pose={walkPose(clock.film)} />
        <StainScene film={clock.film} frame={frame} heroX={x} ground={ground} trees={false} />
      </>
    );
  },
};
export default picture;
