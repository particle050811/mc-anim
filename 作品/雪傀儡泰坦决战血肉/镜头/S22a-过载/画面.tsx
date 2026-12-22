// S22a 过载：裂开的巨眼里核心一拍涨一圈，獠牙一颗颗崩飞；泰坦的南瓜脸贴得很近，被光照得惨白。
import { linearstep } from '@engine/core/数学.ts';
import { titanPress, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, spot } from '../主角.tsx';
import { surge } from './镜头.ts';

const [cx, , cz] = battleMountain.crown;
const stand: Stand = { at: [cx - 41, 2, cz - 40], yaw: 62 };

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const s = surge(film);
    return (
      <>
        <FangCrown film={film} at={battleMountain.seat} yaw={-34} split={0.35 + 0.4 * s} surge={s} open={1.12} pupil={0.5} fangsLost={linearstep(0.1, 1.3, sec) * 12} flare={6 + 14 * s} gaze={[-12, -4]} />
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanPress(film, stand, 'left', [cx - 14, 6, cz - 4], [-1, -0.1, 0.1])} damage={{ chest: 1 }} cracked={0.6 + 0.6 * s} ember={spot(1.2, '#ff5ac0')} glow={allLit(0.9)} crumbs={{ film, count: 12, wind: [-9, 0] }} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
