// S11 一颗雪球：它甩出雪球；切成巨眼特写，雪球在眼边溅成一小点白，眼珠转过来盯住镜头。
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { throwPose } from '../../角色/姿势.ts';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { mountainOn } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { Ink } from '../../手书/画布.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { crownEye, FangCrown } from '../../血肉/獠牙冠.tsx';
import { Hero } from '../主角.tsx';
import { closeEye, eyeCut } from './镜头.ts';

const { seat } = mountainOn('lookup');
const release = beatAt(11) + 0.3;
const snowballHit = eyeCut + 0.1;

const picture: ShotPicture = {
  content: ({ clock: { film } }) => {
    if (film < eyeCut) {
      const t = Math.max(0, film - release);
      return (
        <>
          <Hero at={[-0.35, 0.35, 0]} yaw={176} pose={throwPose(film, release)} />
          <FangCrown film={film} at={seat} yaw={(Math.atan2(seat[0], seat[1]) * -180) / Math.PI} bow={22} gaze={[4, -22]} glow={1.5} />
          {t > 0 && (
            <Ink id={20} weight={1} reach={2} unit={0.3}>
              <mesh position={[lerp(0.02, -3.4, t / 0.35), 1.15 + 11 * t, 1.75 + 6.5 * t]} rotation={[t * 14, t * 9, 0]} castShadow>
                <boxGeometry args={[0.24, 0.24, 0.24]} />
                <meshStandardMaterial color="#ffffff" />
              </mesh>
            </Ink>
          )}
        </>
      );
    }
    const turn = smoothstep(beatAt(11, 3) - 0.09, beatAt(11, 3) + 0.03, film);
    return (
      <>
        <FangCrown film={film} at={[closeEye[0], closeEye[1] - crownEye[1] - 4, closeEye[2] - crownEye[2]]} gaze={[-36 + 32 * turn, -14 + 4 * turn]} pupil={1.35 - 0.8 * turn} open={0.96 + 0.16 * turn} flare={8 * turn} />
        <IceBurst at={[closeEye[0] - 7.5, closeEye[1] - 9, closeEye[2] + 4.5]} sec={film - snowballHit} dir={[-0.4, -1, 0.2]} spread={1} count={36} speed={[5, 20]} size={[0.16, 0.7]} from={0.4} gravity={16} life={0.9} seed={11} />
      </>
    );
  },
};
export default picture;
