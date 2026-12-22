// S23a 独臂：背影。只剩左臂的泰坦站在大雪里，对面残破的巨山又睁开眼；它往前扑出去，砸到冠上。
import { smoothstep } from '@engine/core/数学.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow, Spindrift } from '../../冰雪/暴风雪.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { FleshBody } from '../../血肉/肉身.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, spot } from '../主角.tsx';
import { SnowRamp } from '../雪坡.tsx';
import { crashAt, leapAt, standAt, titanAt } from './动作.ts';
import { hitPulse } from '../../手书/节拍.ts';

const [cx, , cz] = battleMountain.crown;

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const crash = hitPulse(film, crashAt + 0.04, 0.35, 0.16), stand = standAt(film), start = standAt(leapAt);
    return (
      <>
        <SnowRamp />
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanAt(film)} damage={{ broken: true, chest: 0.5 }} cracked={1.5} ember={spot(0.6, '#ff7ac8')} glow={{ ...allLit(0.8), crack: spot(1) }} crumbs={{ film, count: 12 }} />
        <FleshBody film={film} stage="battle" pulse={0.4} bristle={12 * crash} />
        <FangCrown film={film} at={battleMountain.seat} yaw={-66 + 4 * crash} bow={-6 * crash} split={0.5} ruin={1} ruinSide={1} open={0.08 + 0.95 * smoothstep(0.08, 0.5, sec)} fangsLost={14} gaze={[-6, -4]} flare={6 * smoothstep(0.12, 0.6, sec)} glow={0.35 + 0.65 * smoothstep(0.1, 0.52, sec)} />
        <IceBurst at={[start.at[0] - 4, start.at[1] - 8, start.at[2] + 1]} sec={film - leapAt} dir={[-0.7, -0.3, 0.8]} spread={0.9} count={90} speed={[10, 40]} size={[0.5, 2.6]} from={8} gravity={26} seed={61} />
        <IceBurst at={[cx - 13, -8, cz - 6]} sec={film - crashAt} dir={[-0.6, -0.5, 0.7]} spread={0.9} count={120} speed={[20, 80]} size={[0.5, 3]} from={5} gravity={18} seed={62} />
        <Spindrift at={[start.at[0] - 20, -14, start.at[2]]} film={film} span={50} height={18} size={0.2} swirl={6} count={900} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
