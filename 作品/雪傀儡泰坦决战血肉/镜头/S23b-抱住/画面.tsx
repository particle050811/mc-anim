// S23b 抱住：它用剩下那条枝条手死死抱住核心，脸贴着眼睛，霜从它身上爬满整个獠牙冠，南瓜里的光在变暗。
import { linearstep } from '@engine/core/数学.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../演出/放映.tsx';
import { FleshBody } from '../../血肉/肉身.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, spot } from '../主角.tsx';
import { SnowRamp } from '../雪坡.tsx';
import { crownYaw, lightLeft, squeezeAt, stand, titanAt } from './动作.ts';

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const left = lightLeft(film), squeeze = squeezeAt(film);
    return (
      <>
        <SnowRamp />
        <FleshBody film={film} stage="battle" pulse={0.35 * left} frost={0.5 * linearstep(0.1, 1.2, sec)} />
        <FangCrown film={film} at={battleMountain.seat} yaw={crownYaw} split={0.45} ruin={1} ruinSide={1} open={0.95 - 0.12 * squeeze} fangsLost={14} frost={linearstep(0.1, 1.2, sec)} frostFrom={[-0.8, -0.5, 0.3]} gaze={[-14, 0]} glow={0.45} />
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanAt(film)} damage={{ broken: true, chest: 0.5 }} cracked={1.5} ember={spot(0.35 * left, '#ff7ac8')} glow={{ ...allLit(0.95 * left), crack: spot(0.8 * left) }} crumbs={{ film, count: 8 }} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
