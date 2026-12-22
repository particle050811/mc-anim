// S23b 抱住：它用剩下那条枝条手死死抱住核心，脸贴着眼睛，霜从它身上爬满整个獠牙冠，南瓜里的光在变暗。
import { linearstep } from '@engine/core/数学.ts';
import { titanHold, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, spot } from '../主角.tsx';

const [cx, , cz] = battleMountain.crown;
/** 站在眼睛左后方，脸斜对镜头，剩下的左臂从画面右边绕过来 */
const stand: Stand = { at: [cx - 20, 17, cz - 37], yaw: 38 };

const picture: ShotPicture = {
  content: ({ clock: { film, sec, k } }) => {
    const left = 1 - 0.6 * k;
    return (
      <>
        <FangCrown film={film} at={battleMountain.seat} yaw={-34} split={0.45} ruin={1} ruinSide={1} open={0.8} fangsLost={14} frost={linearstep(0.1, 1.2, sec)} frostFrom={[-0.8, -0.5, 0.3]} gaze={[-14, 0]} glow={0.45} />
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanHold(film, stand, [cx, 0, cz], 6, 'left')} damage={{ broken: true, chest: 0.5 }} cracked={1.5} ember={spot(0.35 * left, '#ff7ac8')} glow={{ ...allLit(0.8 * left), crack: spot(0.7 * left) }} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
