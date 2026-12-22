// S03 侵蚀：大半是血肉，右边一汪酸液，它身后留着白雪脚印。
import { walkPose } from '../../角色/姿势.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt, beatPhase, beatSec } from '../../手书/节拍.ts';
import { creepTop } from '../../生物/补光.ts';
import { RotScene } from '../../生物/布景/漫行.tsx';
import { groundUnder } from '../../地点/脚下.ts';
import { StepPuff } from '../../冰雪/踏雪.tsx';
import { Hero } from '../主角.tsx';
import { walkX } from '../漫行机位.ts';

const ground = groundUnder('walk3');
/** 走过的脚印：一拍一个，切进来以前 7 步就有 */
const prints = Array.from({ length: 12 }, (_, i) => ({ x: (i - 7) * 0.42 - 0.05, y: i % 2 ? 0.1 : -0.1, at: beatAt(3, i - 6) }));

const picture: ShotPicture = {
  content: ({ clock, frame }) => {
    const x = walkX(clock, beatAt(3));
    return (
      <>
        <Hero at={[x, 0, ground(Math.floor(x), 0) + creepTop]} yaw={90} pose={walkPose(clock.film)} />
        <StepPuff at={[x, 0, ground(Math.floor(x), 0) + creepTop]} sec={beatPhase(clock.film) * beatSec} />
        <RotScene film={clock.film} frame={frame} heroX={x} ground={ground} prints={prints} />
      </>
    );
  },
};
export default picture;
