// S13 裂缝：地缝底，它歪倒在残雪里，南瓜裂了一道，旁边半颗心一闪一闪。
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { Ink } from '../../手书/画布.tsx';
import { Hearts, heartSpot } from '../../角色/红心.tsx';
import { CreviceSet, faintHeart, FallenHero, headLift, ShakenSnow } from '../../生物/布景/地缝.tsx';

const picture: ShotPicture = {
  content: ({ clock, frame }) => (
    <>
      <CreviceSet film={clock.film} frame={frame} />
      <Ink id={5} weight={1} reach={2}>
        <FallenHero film={clock.film} twitch={beatAt(13, 3)} />
      </Ink>
      <ShakenSnow film={clock.film} twitch={beatAt(13, 3)} />
    </>
  ),
  overlay: ({ clock, frame, page }) => {
    // 头抬起来时心跟着往上让，不压在南瓜上
    const lift = headLift(clock.film, beatAt(13, 3));
    const { at, scale } = heartSpot(frame.cam, [0.95 + 0.34 * lift, 0, 1.62 + 0.2 * lift], page);
    return <Hearts film={clock.film} hearts={[{ fill: 'half' }]} at={at} pixel={(scale * 0.36) / 9} tilt={-8} opacity={0.35 + 0.65 * faintHeart(clock.film)} />;
  },
};
export default picture;
