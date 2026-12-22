// S13 裂缝：地缝底，它歪倒在残雪里，南瓜裂了一道，旁边半颗心一闪一闪。
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { Ink } from '../../手书/画布.tsx';
import { Hearts, heartSpot } from '../../角色/红心.tsx';
import { CreviceSet, faintHeart, FallenHero } from '../../生物/布景/地缝.tsx';

const picture: ShotPicture = {
  content: ({ clock, frame }) => (
    <>
      <CreviceSet film={clock.film} frame={frame} />
      <Ink id={5} weight={1} reach={2}>
        <FallenHero film={clock.film} twitch={beatAt(13, 3)} />
      </Ink>
    </>
  ),
  overlay: ({ clock, frame, page }) => {
    const { at, scale } = heartSpot(frame.cam, [0.95, 0, 1.62], page);
    return <Hearts film={clock.film} hearts={[{ fill: 'half' }]} at={at} pixel={(scale * 0.36) / 9} tilt={-8} opacity={0.35 + 0.65 * faintHeart(clock.film)} />;
  },
};
export default picture;
