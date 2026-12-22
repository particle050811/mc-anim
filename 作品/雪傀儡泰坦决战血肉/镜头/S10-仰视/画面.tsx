// S10 仰视：右下角它仰着头的背影，头边两颗红心，左上是山顶那只眼睛往下看。
import { facePose } from '../../角色/姿势.ts';
import { Hearts, heartSpot } from '../../角色/红心.tsx';
import { mountainOn } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { Hero } from '../主角.tsx';

const { seat } = mountainOn('lookup');
/** 眼睛朝镜头这边低头看 */
const yaw = (Math.atan2(seat[0], seat[1]) * -180) / Math.PI;

const picture: ShotPicture = {
  content: ({ clock: { film } }) => {
    const pose = facePose(film);
    return (
      <>
        <Hero at={[0, 0, 0]} yaw={172} pose={{ ...pose, pitch: [-2, -4, -20] }} />
        <FangCrown film={film} at={seat} yaw={yaw} bow={22} gaze={[4, -22]} glow={1.5} open={1.05} flare={4} />
      </>
    );
  },
  overlay: ({ clock, frame, page }) => {
    const { at, scale } = heartSpot(frame.cam, [0.62, 0, 2.35], page);
    return <Hearts film={clock.film} hearts={[{ fill: 'full' }, { fill: 'full' }]} at={at} pixel={(scale * 0.3) / 9} tilt={6} hop={2.4} />;
  },
};
export default picture;
