// S10 仰视：右下角它仰着头的背影，头边两颗红心，左上是山顶那只眼睛低头盯着它，两边的视线对上。第 3 拍那颗头往下一探，獠牙张开，瞳孔缩成一条线。
import { smoothstep } from '@engine/core/数学.ts';
import { facePose } from '../../角色/姿势.ts';
import { Hearts, heartSpot } from '../../角色/红心.tsx';
import { mountainOn } from '../../地点/巨山.ts';
import { sway } from '../../手书/摆动.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { hitPulse } from '../../手书/节拍.ts';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { Spores } from '../../生物/孢子.tsx';
import { Hero } from '../主角.tsx';
import { loomBeat } from './镜头.ts';

const { seat } = mountainOn('lookup');
/** 冠朝镜头这边 */
const yaw = (Math.atan2(seat[0], seat[1]) * -180) / Math.PI;

const picture: ShotPicture = {
  content: ({ clock: { film }, frame }) => {
    const pose = facePose(film, { amount: 0.8 }), loom = smoothstep(loomBeat - 0.1, loomBeat, film), hit = hitPulse(film, loomBeat, 0.16), beat = sway(film, { flip: true, delay: 0.03 });
    return (
      <>
        <Hero at={[0, 0, 0]} yaw={172} pose={{ ...pose, pitch: [-3 - 3 * hit, -5 - 3 * hit, -24 - 6 * loom], headYaw: 20 }} />
        <FangCrown film={film} at={seat} yaw={yaw} bow={20 + 9 * loom + 2 * beat} roll={3 * beat} gaze={[15, -22 + 5 * loom]} glow={1.5} pupil={1.15 - 0.75 * loom} open={1 + 0.14 * loom} flare={4 + 16 * loom + 12 * hit} />
        <Spores film={film} cam={frame.cam} center={[-0.6, 1.5, 2]} size={[9, 8, 6]} count={150} snow={0.45} seed={4} />
      </>
    );
  },
  overlay: ({ clock, frame, page }) => {
    const { at, scale } = heartSpot(frame.cam, [-0.3, 0, 2.3], page);
    return <Hearts film={clock.film} hearts={[{ fill: 'full' }, { fill: 'full' }]} at={at} pixel={(scale * 0.27) / 9} tilt={-8} hop={2.6} />;
  },
};
export default picture;
