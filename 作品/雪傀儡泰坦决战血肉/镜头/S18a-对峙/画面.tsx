// S18a 对峙：左边泰坦的背影，右边整座血肉巨山，中间暴雪和飞起的碎块。第 2 拍巨山甩出触手、泰坦抬手。
import { smoothstep } from '@engine/core/数学.ts';
import { titanRaise, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow, Spindrift } from '../../冰雪/暴风雪.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { battleMountain, onMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { Tentacle, whipPath } from '../../血肉/触手.tsx';
import { allLit, eyeBeat } from '../主角.tsx';

const stand: Stand = { at: [0, 0, 0], yaw: 72 };
/** 触手：绕山的方位、离山脚多高、多长、早晚 */
const arms = [[-168, 30, 70, 0], [-140, 58, 62, 0.5], [-112, 24, 74, 0.2], [-60, 48, 58, 0.7], [-20, 34, 64, 0.35]] as const;

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const lash = smoothstep(beatAt(18, 2) - 0.14, beatAt(18, 2) + 0.04, film);
    return (
      <>
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanRaise(film, stand, 'right', smoothstep(beatAt(18, 2) - 0.12, beatAt(18, 2) + 0.05, film))} glow={allLit(eyeBeat(film))} />
        <FangCrown film={film} at={battleMountain.seat} yaw={-52} bow={14} gaze={[-10, -20]} glow={1.4} flare={10 * lash} />
        {arms.map(([angle, height, long, phase], i) => (
          <Tentacle key={i} film={film} ink={20 + i} seed={i + 3} radius={[4.8, 1.1]} cell={1.6} path={whipPath(film, onMountain('battle', angle, height, -6), { length: long * (0.7 + 0.3 * lash), cell: 1.6, lean: [-0.25 - 0.35 * lash, -0.15, 0], swing: [0.32, 0, 0], phase })} belly={[-1, 0, 0]} />
        ))}
        <IceBurst at={[battleMountain.base[0] * 0.4, 8, 14]} sec={0.35 + sec * 0.5} dir={[-0.3, 0, 1]} spread={0.7} count={120} speed={[18, 95]} size={[0.6, 4.2]} from={14} gravity={5} seed={21} />
        <Spindrift at={[40, -6, 0]} film={film} span={75} height={34} size={0.3} swirl={9} count={1300} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
