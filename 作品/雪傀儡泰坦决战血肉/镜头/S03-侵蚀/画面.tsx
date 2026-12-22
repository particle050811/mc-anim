// S03 侵蚀：主角侧拍走路。
import { beatSquash, sway } from '../../手书/摆动.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { Ink } from '../../手书/画布.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { SnowGolem } from '../../角色/雪傀儡.tsx';
import { walkX } from '../漫行机位.ts';

const picture: ShotPicture = {
  content: ({ clock }) => {
    const a = sway(clock.film), h = sway(clock.film, { delay: 0.05 });
    return (
      <Ink id={5} weight={1} reach={2}>
        <SnowGolem at={[walkX(clock, beatAt(3)), 0, 0]} yaw={90} pose={{ pitch: [3 + a * 3, a * 2, h * 2], squash: beatSquash(clock.film), left: { raise: -38, swing: 24 * a }, right: { raise: -38, swing: -24 * a } }} />
      </Ink>
    );
  },
};
export default picture;
