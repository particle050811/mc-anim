// S01 净雪：主角侧拍走路。
import { walkPose } from '../../角色/姿势.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { groundUnder } from '../../地点/脚下.ts';
import { StepPuff } from '../../冰雪/踏雪.tsx';
import { beatAt, beatPhase, beatSec } from '../../手书/节拍.ts';
import { Hero } from '../主角.tsx';
import { walkX } from '../漫行机位.ts';

const ground = groundUnder('walk1');

const picture: ShotPicture = {
  content: ({ clock }) => {
    const x = walkX(clock, beatAt(1));
    const z = ground(Math.floor(x), 0);
    return (
      <>
        <Hero at={[x, 0, z]} yaw={90} pose={walkPose(clock.film)} />
        <StepPuff at={[x, -0.1, z + 0.55]} sec={beatPhase(clock.film) * beatSec} />
      </>
    );
  },
};
export default picture;
