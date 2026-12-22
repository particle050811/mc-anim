// S18a 对峙：先只摆主角，等组件。
import { beatSquash, sway } from '../../手书/摆动.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { Ink } from '../../手书/画布.tsx';
import { SnowGolem } from '../../角色/雪傀儡.tsx';

const picture: ShotPicture = {
  content: ({ clock }) => {
    const a = sway(clock.film), h = sway(clock.film, { delay: 0.05 });
    return (
      <Ink id={5} weight={1} reach={2}>
        <SnowGolem at={[0, 0, 0]} yaw={90} scale={25.6} pose={{ roll: [a * 4, a * 3, h * 2], squash: beatSquash(clock.film) }} />
      </Ink>
    );
  },
};
export default picture;
