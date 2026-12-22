// S20b 光束：巨眼射出品红光束打在泰坦胸口，雪被削掉，整个被顶得往后滑；它顺势荡回来往前跨一大步，手拍上獠牙冠，冠被打得往后一仰。
import { clamp01, lerp } from '@engine/core/数学.ts';
import { titanAnchors } from '../../角色/泰坦骨架.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../演出/放映.tsx';
import { Beam } from '../../血肉/光束.tsx';
import { FleshBody } from '../../血肉/肉身.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, eyeBeat, spot } from '../主角.tsx';
import { SnowRamp } from '../雪坡.tsx';
import { standAt, stepHit, struckAt, titanAt } from './动作.ts';
import { hitPulse } from '../../演出/节拍.ts';

const [cx, , cz] = battleMountain.crown;

const picture: ShotPicture = {
  content: ({ clock: { film, sec, k } }) => {
    const stand = standAt(film), pose = titanAt(film), chest = titanAnchors(stand, pose).chest;
    // 开火时冠往前一探，手拍上来往后一仰、獠牙炸开
    const fire = hitPulse(film, struckAt, 0.35, 0.2), hit = hitPulse(film, stepHit + 0.08, 0.42, 0.18);
    return (
      <>
        <SnowRamp />
        <FleshBody film={film} stage="battle" bristle={14 * hit} />
        <FangCrown film={film} at={battleMountain.seat} yaw={-52 + 6 * hit} bow={8 * fire - 9 * hit} roll={4 * hit} gaze={[-10, -8]} open={1.05 + 0.12 * fire - 0.25 * hit} flare={4 + 10 * fire + 16 * hit} />
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={pose} damage={{ chest: lerp(0.15, 1, k) }} ember={spot(1, '#ff5ac0')} glow={allLit(eyeBeat(film) + 0.35 * hit)} crumbs={{ film, count: 14, wind: [-6, 0] }} />
        <Beam film={film} from={[cx - 11, -9, cz]} to={chest} width={lerp(4.8, 3.3, clamp01((film - stepHit + 0.1) / 0.3)) + 1.6 * fire} power={clamp01(0.15 + sec / 0.2)} />
        <IceBurst at={[stand.at[0] - 6, stand.at[1] - 10, stand.at[2] + 2]} sec={film - struckAt - 0.03} dir={[-0.8, -0.5, 0.6]} spread={0.6} count={60} speed={[10, 40]} size={[0.5, 2.2]} from={6} gravity={26} seed={50} />
        <IceBurst at={[stand.at[0] + 8, stand.at[1] - 9, stand.at[2] + 2]} sec={film - stepHit} dir={[0.4, -0.5, 0.8]} spread={0.75} count={100} speed={[14, 56]} size={[0.5, 2.8]} from={7} gravity={26} seed={51} />
        <IceBurst at={[cx - 16, -3, cz + 10]} sec={film - stepHit - 0.02} dir={[-0.4, -0.9, 0.3]} spread={0.9} count={60} speed={[14, 50]} size={[0.3, 1.5]} from={2} gravity={20} seed={52} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
