// S23a 独臂：背影。只剩左臂的泰坦站在大雪里，对面残破的巨山又睁开眼；第 2 拍它往前倒下去。
import { clamp01, smoothstep } from '@engine/core/数学.ts';
import { titanFall, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow, Spindrift } from '../../冰雪/暴风雪.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, spot } from '../主角.tsx';
import { SnowRamp } from '../雪坡.tsx';
import { pressAt } from '../S20b-光束/镜头.ts';

const stand: Stand = { at: pressAt, yaw: 82 };

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => (
    <>
      <SnowRamp />
      <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanFall(film, stand, clamp01((film - beatAt(23, 2)) / 0.62), 'left')} damage={{ broken: true, chest: 0.5 }} cracked={1.5} ember={spot(0.6, '#ff7ac8')} glow={{ ...allLit(0.8), crack: spot(1) }} crumbs={{ film, count: 12 }} />
      <FangCrown film={film} at={battleMountain.seat} yaw={-70} split={0.5} ruin={1} ruinSide={1} open={0.15 + 0.75 * smoothstep(0.12, 0.42, sec)} fangsLost={14} gaze={[-4, -6]} glow={0.8} />
      <Spindrift at={[pressAt[0] - 20, -14, pressAt[2]]} film={film} span={50} height={22} size={0.2} swirl={6} count={900} />
      <NearSnow film={film} />
    </>
  ),
};
export default picture;
