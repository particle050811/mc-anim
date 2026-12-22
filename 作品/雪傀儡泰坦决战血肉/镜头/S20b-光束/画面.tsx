// S20b 光束：巨眼射出品红光束打在泰坦胸口，雪被削掉；泰坦顶着光束往前压，一只手按上獠牙冠。
import { clamp01, lerp } from '@engine/core/数学.ts';
import { titanPress, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { Beam } from '../../血肉/光束.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, eyeBeat, spot } from '../主角.tsx';
import { SnowRamp } from '../雪坡.tsx';
import { pressAt } from './镜头.ts';

const [cx, , cz] = battleMountain.crown;
const stand: Stand = { at: pressAt, yaw: 48 };

const picture: ShotPicture = {
  content: ({ clock: { film, sec, k } }) => (
    <>
      <SnowRamp />
      <FangCrown film={film} at={battleMountain.seat} yaw={-52} gaze={[-10, -8]} open={1.1} flare={10} />
      <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanPress(film, stand, 'left', [cx - 14, 6, cz - 2], [-1, -0.1, 0.1])} damage={{ chest: lerp(0.3, 1, k) }} ember={spot(1, '#ff5ac0')} glow={allLit(eyeBeat(film))} crumbs={{ film, count: 14, wind: [-6, 0] }} />
      <Beam film={film} from={[cx - 11, -9, cz]} to={[pressAt[0] + 8, pressAt[1], pressAt[2] + 26]} width={6} power={clamp01(0.3 + sec / 0.3)} />
      <NearSnow film={film} />
    </>
  ),
};
export default picture;
