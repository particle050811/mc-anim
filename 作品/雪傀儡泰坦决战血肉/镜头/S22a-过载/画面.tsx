// S22a 过载：第 1 拍泰坦两手扒着獠牙冠和它对顶，第 2 拍南瓜脸一头撞上眼睛。裂开的巨眼里核心一拍涨一圈，獠牙一颗颗崩飞，光把南瓜脸照得惨白。
import { linearstep } from '@engine/core/数学.ts';
import { joltAt } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, spot } from '../主角.tsx';
import { SnowRamp } from '../雪坡.tsx';
import { crownYaw, pushBack, ramAt, standAt, titanAt } from './动作.ts';
import { surge } from './镜头.ts';

const [cx, , cz] = battleMountain.crown;

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const s = surge(film), stand = standAt(film), ram = joltAt(film, ramAt + 0.03, 0.2, 0.05), push = pushBack(film);
    return (
      <>
        <SnowRamp />
        <FangCrown film={film} at={battleMountain.seat} yaw={crownYaw + 5 * ram} bow={6 * push - 8 * ram} roll={-3 * ram} split={0.35 + 0.4 * s} surge={s} open={1.12 - 0.2 * ram} pupil={0.5} fangsLost={linearstep(0.1, 1.3, sec) * 9 + 4 * linearstep(0, 0.35, film - ramAt)} flare={6 + 10 * s + 10 * ram} gaze={[-12, -4]} />
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanAt(film)} damage={{ chest: 1 }} cracked={0.5 + 0.4 * s + 0.4 * linearstep(0, 0.1, film - ramAt)} ember={spot(1.2, '#ff5ac0')} glow={allLit(0.9 + 0.3 * ram)} crumbs={{ film, count: 12, wind: [-9, 0] }} />
        <IceBurst at={[cx - 13, -10, cz + 1]} sec={film - ramAt} dir={[-0.5, -0.8, 0.4]} spread={0.9} count={90} speed={[16, 70]} size={[0.3, 1.8]} from={4} gravity={16} seed={71} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
