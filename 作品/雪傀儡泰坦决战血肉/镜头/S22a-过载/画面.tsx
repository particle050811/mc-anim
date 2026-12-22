// S22a 过载：第 1 拍泰坦两手扒着獠牙冠和它对顶，第 2 拍南瓜脸一头撞上眼睛。裂开的巨眼里核心一拍涨一圈，獠牙一颗颗崩飞，光把南瓜脸照得惨白。
// 接着 S21b：切入时头还歪着、裂口还大张着，插在里头的冰枪被涨起来的核心顶碎，从头顶和裂口崩出来。
import { clamp01, easeOutCubic, lerp, linearstep } from '@engine/core/数学.ts';
import { joltAt } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { IceLance } from '../../冰雪/雪阵.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { FleshBody } from '../../血肉/肉身.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, spot } from '../主角.tsx';
import { lanceDir, shaftScale, shaftTip } from '../S21b-贯穿/动作.ts';
import { SnowRamp } from '../雪坡.tsx';
import { crownYaw, pushBack, ramAt, standAt, titanAt } from './动作.ts';
import { surge } from './镜头.ts';

const [cx, , cz] = battleMountain.crown;

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const s = surge(film), stand = standAt(film), ram = joltAt(film, ramAt + 0.03, 0.2, 0.05), push = pushBack(film);
    const settle = easeOutCubic(clamp01((sec - 0.05) / 0.3)), shatter = sec - 0.09;
    return (
      <>
        <SnowRamp />
        <FleshBody film={film} stage="battle" pulse={0.55 + 0.8 * s} ribs={0.4 * s} />
        <FangCrown film={film} at={battleMountain.seat} yaw={crownYaw + 5 * ram} bow={lerp(-4, 0, settle) + 6 * push - 8 * ram} roll={lerp(10, 0, settle) - 3 * ram} split={lerp(1.1, 0.35 + 0.4 * s, settle)} surge={s} open={1.12 - 0.2 * ram} pupil={0.5} fangsLost={linearstep(0.1, 1.3, sec) * 9 + 4 * linearstep(0, 0.35, film - ramAt)} flare={6 + 10 * s + 10 * ram} gaze={[-12, -4]} />
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanAt(film)} damage={{ chest: 1 }} cracked={0.5 + 0.4 * s + 0.4 * linearstep(0, 0.1, film - ramAt)} ember={spot(1.2, '#ff5ac0')} glow={allLit(0.9 + 0.3 * ram)} crumbs={{ film, count: 12, wind: [-9, 0] }} />
        {shatter < 0 && <IceLance tip={shaftTip(film)} dir={lanceDir} scale={shaftScale} glow={0.2} />}
        <IceBurst at={[cx - 1, -15, cz + 13]} sec={shatter} dir={[-0.1, -0.5, 1]} spread={0.85} count={110} speed={[12, 58]} size={[0.8, 3.6]} from={6} gravity={26} life={0.62} seed={31} />
        <IceBurst at={[cx - 5, -19, cz + 2]} sec={shatter} dir={[-0.5, -0.8, 0.35]} spread={0.9} count={70} speed={[10, 48]} size={[0.5, 2.4]} from={5} gravity={26} life={0.5} seed={32} />
        <IceBurst at={[cx - 13, -10, cz + 1]} sec={film - ramAt} dir={[-0.5, -0.8, 0.4]} spread={0.9} count={90} speed={[16, 70]} size={[0.3, 1.8]} from={4} gravity={16} seed={71} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
