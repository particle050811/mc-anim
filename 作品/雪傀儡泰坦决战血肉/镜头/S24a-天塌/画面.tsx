// S24a 天塌：漏斗往下抽、雪墙往中间撞，两拍两下。山顶上獠牙冠在挣（反拍上猛甩头），泰坦在箍（正拍上把它勒回来）。
import { useMemo } from 'react';
import { smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { hash2, simplex2 } from '@engine/core/噪声.ts';
import { joltAt, slamTo, titanHold, type Stand, type TitanPose } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { Blocks } from '../../冰雪/散块.tsx';
import { tiles } from '../../冰雪/体素.ts';
import { SkyFunnel, SnowWalls } from '../../冰雪/天塌.tsx';
import { battleMountain, onMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, spot } from '../主角.tsx';

const { base, seat, crown: [cx, cy, cz] } = battleMountain;
/** 画面上紧挨着獠牙冠左边，两个不重叠；脸斜对镜头，剩下的左臂从中间伸过去箍住它 */
const stand: Stand = { at: [cx - 22, 11.5, cz - 43], yaw: 12 };
/** 从它身上漫下来的霜：盖住整个山顶，下沿一条条往下淌，它的脚就冻在这层霜里 */
const FrostCap: React.FC = () => {
  const cells = useMemo(() => {
    const noise = simplex2(17), list: { p: V3; h: number }[] = [];
    for (let height = 84; height <= 158; height += 2) for (let angle = -180; angle < 180; angle += 3.4) {
      const h = hash2(Math.round(angle * 5), height, 43), near = Math.exp(-(((((angle - 152 + 540) % 360) - 180) / 46) ** 2));
      // 靠它那一侧淌得最低
      const low = 134 - 30 * near + 13 * noise(angle * 0.09, 3) + 10 * (h - 0.5);
      if (height > low) list.push({ p: onMountain('battle', angle, height, 0.4), h });
    }
    return list;
  }, []);
  return <Blocks max={cells.length} id={9} weight={0.6} unit={2} draw={(pen) => { for (const { p, h } of cells) pen.box(p, 2.4 + 0.9 * h, { tile: h > 0.82 ? tiles.packed : h > 0.6 ? tiles.frost : tiles.snow, glow: 0.1 }); }} />;
};
const [first, second] = [beatAt(24), beatAt(24, 2)];

const picture: ShotPicture = {
  content: ({ clock: { film, k } }) => {
    // 挣：两次，都在反拍上；箍：两拍，一拍比一拍紧
    const jerk = joltAt(film, beatAt(24, 1.5), 0.12, 0.07) - 0.9 * joltAt(film, beatAt(24, 2.5), 0.14, 0.07), pull = Math.abs(jerk);
    const grip = 0.5 * slamTo(film, first + 0.08, 0.16, 0.2) + 0.5 * slamTo(film, second, 0.2, 0.25, 0.1);
    const close = 0.12 + 0.4 * slamTo(film, first + 0.24, 0.3, 0.06) + 0.48 * slamTo(film, second + 0.1, 0.34, 0.05, 0.05) + 0.06 * smoothstep(0.6, 1, k);
    const pose = titanHold(film, stand, [cx + 5 * jerk, cy, cz + 3 * pull], 9 - 3.5 * grip, 'left');
    // 往左边（獠牙冠那侧）压过去勒，它一挣就被带得一仰
    const held: TitanPose = { ...pose, tilt: [3, 7 + 9 * grip - 13 * pull], pitch: [1, 2, -4], headYaw: 26 - 14 * jerk };
    return (
      <>
        <FangCrown film={film} at={seat} yaw={-34 + 16 * jerk} bow={4 * grip - 16 * pull} roll={13 * jerk} split={0.45} ruin={1} ruinSide={1} open={0.7} fangsLost={14} frost={1} frostFrom={[-0.8, -0.5, 0.3]} gaze={[-14, 0]} glow={0.9} flare={10 * pull} />
        <FrostCap />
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
