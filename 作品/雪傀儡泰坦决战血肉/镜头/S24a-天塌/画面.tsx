// S24a 天塌：漏斗往下抽、雪墙往中间撞，两拍两下。山顶上獠牙冠在挣（反拍上猛甩头），泰坦在箍（正拍上把它勒回来）。
import { smoothstep } from '@engine/core/数学.ts';
import { joltAt, slamTo, titanHold, type Stand, type TitanPose } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { SkyFunnel, SnowWalls } from '../../冰雪/天塌.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, spot } from '../主角.tsx';

const { base, seat, crown: [cx, cy, cz] } = battleMountain;
/** 站在獠牙冠靠镜头的左前方，侧着身，白身子衬着天，剩下的左臂从前面箍过去 */
const stand: Stand = { at: [cx - 20, -5, cz - 38], yaw: 44 };
const [first, second] = [beatAt(24), beatAt(24, 2)];

const picture: ShotPicture = {
  content: ({ clock: { film, k } }) => {
    // 挣：两次，都在反拍上；箍：两拍，一拍比一拍紧
    const jerk = joltAt(film, beatAt(24, 1.5), 0.12, 0.07) - 0.9 * joltAt(film, beatAt(24, 2.5), 0.14, 0.07), pull = Math.abs(jerk);
    const grip = 0.5 * slamTo(film, first + 0.08, 0.16, 0.2) + 0.5 * slamTo(film, second, 0.2, 0.25, 0.1);
    const close = 0.12 + 0.4 * slamTo(film, first + 0.24, 0.3, 0.06) + 0.48 * slamTo(film, second + 0.1, 0.34, 0.05, 0.05) + 0.06 * smoothstep(0.6, 1, k);
    const pose = titanHold(film, stand, [cx + 5 * jerk, cy, cz + 3 * pull], 9 - 3.5 * grip, 'left');
    const held: TitanPose = { ...pose, tilt: [10 + 9 * grip - 12 * pull, 9 * jerk], headYaw: -10 * jerk };
    return (
      <>
        <FangCrown film={film} at={seat} yaw={-34 + 16 * jerk} bow={4 * grip - 16 * pull} roll={13 * jerk} split={0.45} ruin={1} ruinSide={1} open={0.7} fangsLost={14} frost={1} frostFrom={[-0.8, -0.5, 0.3]} gaze={[-14, 0]} glow={0.9} flare={10 * pull} />
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={held} damage={{ broken: true, chest: 0.5 }} cracked={1.5} glow={{ ...allLit(0.8), crack: spot(0.6) }} />
        <SkyFunnel center={[cx, cy, cz + 46]} film={film} close={close} />
        <SnowWalls center={[base[0], base[1], base[2] - 8]} film={film} close={close} radius={[230, 82]} viewFrom={Math.atan2(-168, -128)} />
        <IceBurst at={[base[0] - 30, -40, 6]} sec={film - second - 0.08} dir={[0, 0, 1]} spread={0.7} count={180} speed={[40, 190]} size={[1.4, 9]} from={46} gravity={44} drag={1.8} seed={71} reach={8} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
