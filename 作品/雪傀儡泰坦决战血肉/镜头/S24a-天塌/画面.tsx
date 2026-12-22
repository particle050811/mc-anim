// S24a 天塌：整片天的暴风雪卷成漏斗，四面八方的雪墙往巨山合拢，抱在一起的两个身影在山顶很小。
import { easeInCubic } from '@engine/core/数学.ts';
import { titanHold, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { SkyFunnel, SnowWalls } from '../../冰雪/天塌.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, spot } from '../主角.tsx';

const { base, seat, crown: [cx, cy, cz] } = battleMountain;
const stand: Stand = { at: [cx - 20, 17, cz - 37], yaw: 38 };

const picture: ShotPicture = {
  content: ({ clock: { film, k } }) => (
    <>
      <FangCrown film={film} at={seat} yaw={-34} split={0.45} ruin={1} ruinSide={1} open={0.7} fangsLost={14} frost={1} frostFrom={[-0.8, -0.5, 0.3]} gaze={[-14, 0]} glow={0.7} />
      <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanHold(film, stand, [cx, 0, cz], 6, 'left')} damage={{ broken: true, chest: 0.5 }} cracked={1.5} glow={{ ...allLit(0.6), crack: spot(0.5) }} />
      <SkyFunnel center={[cx, cy, cz + 16]} film={film} close={easeInCubic(k)} />
      <SnowWalls center={[base[0], base[1], base[2] - 8]} film={film} close={0.25 + 0.75 * easeInCubic(k)} viewFrom={Math.atan2(-285, -70)} />
      <NearSnow film={film} />
    </>
  ),
};
export default picture;
