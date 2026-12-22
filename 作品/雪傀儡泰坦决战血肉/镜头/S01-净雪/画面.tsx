// S01 净雪：主角侧拍走路。
import { walkPose } from '../../角色/姿势.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { groundUnder } from '../../地点/脚下.ts';
import { Hero } from '../主角.tsx';
import { walkX } from '../漫行机位.ts';

const ground = groundUnder('walk1');

const picture: ShotPicture = {
  content: ({ clock }) => {
    const x = walkX(clock, beatAt(1));
    return <Hero at={[x, 0, ground(Math.floor(x), 0)]} yaw={90} pose={walkPose(clock.film)} />;
  },
};
export default picture;
