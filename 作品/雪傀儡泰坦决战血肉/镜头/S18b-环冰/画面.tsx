// S18b 环冰：泰坦周身悬着十几根巨型冰锥，尖都朝右；背景里巨山的触手举着酸液团也对准了它。第 4 拍冰锥一齐后缩蓄力。
import { clamp01, easeOutCubic, linearstep } from '@engine/core/数学.ts';
import { titanPush, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow, Spindrift } from '../../冰雪/暴风雪.tsx';
import { IceRing } from '../../冰雪/冰锥.tsx';
import { battleMountain, onMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { aimPath, Tentacle } from '../../血肉/触手.tsx';
import { allLit, eyeBeat } from '../主角.tsx';

const stand: Stand = { at: [0, 0, 0], yaw: 40 };
/** 触手：绕山的方位、离山脚多高、扬多高、早晚 */
const arms = [[-176, 8, 56, 0], [-150, 20, 66, 0.6], [160, 14, 62, 0.3], [-128, 40, 74, 0.8]] as const;

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => (
    <>
      <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanPush(film, stand, 'left', battleMountain.crown, 1)} glow={allLit(eyeBeat(film))} crumbs={{ film, wind: [6, 0] }} />
      <IceRing center={[-2, 0, 31]} aim={[battleMountain.base[0] - 20, 0, 74]} film={film} pull={easeOutCubic(clamp01((film - beatAt(18, 4)) / 0.16))} />
      {arms.map(([angle, height, high, phase], i) => (
        <Tentacle key={i} film={film} ink={20 + i} seed={i + 3} radius={[6, 2]} cell={1.6} tip="acid" acid={10} path={aimPath(film, onMountain('battle', angle, height, -6), [4, 0, 34], { height: high, cell: 1.6, phase, strike: 0.25 * linearstep(0.6, 1.2, sec) })} belly={[-1, 0, 0]} />
      ))}
      <Spindrift at={[-6, -16, 0]} film={film} span={60} height={18} size={0.18} swirl={6} count={1000} />
      <NearSnow film={film} />
    </>
  ),
};
export default picture;
