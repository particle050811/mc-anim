// S18a 对峙：左边泰坦的背影，右边整座血肉巨山，中间暴雪和飞起的碎块。第 2 拍巨山从两侧甩出触手、泰坦猛地举手，地上的大冰块跟着掀起来。
import { clamp01 } from '@engine/core/数学.ts';
import { titanRaise, type Stand, type TitanPose } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow, Spindrift } from '../../冰雪/暴风雪.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { slam } from '../../冰雪/力度.ts';
import { battleMountain, onMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { Tentacle, whipPath } from '../../血肉/触手.tsx';
import { allLit, eyeBeat } from '../主角.tsx';

const stand: Stand = { at: [0, 0, 0], yaw: 72 };
const beat = beatAt(18, 2);
/** 触手长在山的左右两道轮廓上，衬着天才看得清。绕山的方位、离山脚多高、多长、甩向（水平）、早晚 */
const arms = [
  [128, 92, 96, [-1, 0.1], 0],
  [160, 58, 104, [-1, -0.15], 0.5],
  [-172, 26, 92, [-0.9, -0.3], 0.2],
  [-62, 96, 88, [0.55, -0.8], 0.7],
  [-48, 56, 96, [0.75, -0.65], 0.3],
] as const;

/** 举手：拍前沉下去、手往后收，拍点上整只往上一挣 */
const raise = (film: number): TitanPose => {
  const up = slam(film, beat, { wind: 0.3, over: 0.2 }), pose = titanRaise(film, stand, 'right', clamp01(up));
  return { ...pose, squash: (pose.squash ?? 0) + 0.05 * up, tilt: [-7 * up, 0], pitch: [pose.pitch![0], pose.pitch![1] - 2 * up, pose.pitch![2] - 5 * up] };
};

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const lash = slam(film, beat, { wind: 0.3, over: 0.22 });
    const erupt = film - beat + 0.03;
    return (
      <>
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={raise(film)} glow={allLit(eyeBeat(film))} />
        <FangCrown film={film} at={battleMountain.seat} yaw={-52} bow={14 + 8 * lash} gaze={[-10, -20]} glow={1.4} flare={16 * lash} />
        {arms.map(([angle, height, long, [x, y], phase], i) => (
          <Tentacle key={i} film={film} ink={20 + i} seed={i + 3} radius={[6.4, 1.5]} cell={1.8} path={whipPath(film, onMountain('battle', angle, height, -7), { length: long * (0.74 + 0.26 * lash), cell: 1.8, lean: [x * (0.12 + 0.62 * lash), y * (0.12 + 0.62 * lash), 0], swing: [0.16 * x, 0.16 * y, 0], phase, curl: 0.9 - 0.5 * lash })} belly={[-x, -y, 0]} />
        ))}
        <IceBurst at={[battleMountain.base[0] * 0.36, 4, 6]} sec={0.3 + sec * 0.45} dir={[-0.2, 0, 1]} spread={0.7} count={90} speed={[22, 95]} size={[0.9, 7]} from={16} gravity={5} seed={21} />
        <IceBurst at={[34, -12, 0]} sec={erupt} dir={[0.25, 0, 1]} spread={0.55} count={16} speed={[70, 130]} size={[4.5, 13]} from={16} gravity={24} drag={1.9} seed={33} reach={8} />
        <IceBurst at={[34, -10, 0]} sec={erupt} dir={[0.2, 0, 1]} spread={0.75} count={90} speed={[36, 140]} size={[1, 4.5]} from={18} gravity={24} drag={1.9} seed={34} />
        <Spindrift at={[40, -6, 0]} film={film} span={75} height={34} size={0.3} swirl={9} count={1300} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
