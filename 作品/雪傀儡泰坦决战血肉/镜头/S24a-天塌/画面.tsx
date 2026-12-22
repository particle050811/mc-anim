// S24a 天塌：山顶上还是 S23b 那个抱姿，獠牙冠在挣（反拍上猛甩头），泰坦在箍（正拍上把它勒回来）。两道百米高的雪浪从左后、右后立起来，第 2 拍左边先扣到他们头上、右边晚小半拍；漏斗跟着往下压。
import { useMemo } from 'react';
import { rad, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { hash2, simplex2 } from '@engine/core/噪声.ts';
import { joltAt, slamTo, type TitanPose } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { Blocks } from '../../冰雪/散块.tsx';
import { tiles } from '../../冰雪/体素.ts';
import { SkyFunnel } from '../../冰雪/天塌.tsx';
import { Avalanche } from '../../冰雪/雪崩.tsx';
import { battleMountain, onMountain } from '../../地点/巨山.ts';
import { stages } from '../../地点/舞台表.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FleshBody } from '../../血肉/肉身.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, spot } from '../主角.tsx';
import { SnowRamp } from '../雪坡.tsx';
import { rampBounds, rampHeight } from '../雪坡形.ts';
import { crownYaw, stand, titanAt } from '../S23b-抱住/动作.ts';
import { fallAt } from './镜头.ts';

const { seat, crown: [cx, cy, cz] } = battleMountain;
/** 从它身上漫下来的霜：盖住整个山顶，下沿一条条往下淌，它的脚就冻在这层霜里 */
const FrostCap: React.FC = () => {
  const cells = useMemo(() => {
    const noise = simplex2(17), list: { p: V3; h: number }[] = [];
    for (let height = 84; height <= 158; height += 2) for (let angle = -180; angle < 180; angle += 3.4) {
      const h = hash2(Math.round(angle * 5), height, 43), near = Math.exp(-(((((angle - 152 + 540) % 360) - 180) / 46) ** 2));
      // 靠它那一侧淌得最低
      const low = 147 - 38 * near + 9 * noise(angle * 0.09, 3) + 10 * (h - 0.5);
      if (height > low) list.push({ p: onMountain('battle', angle, height, 0.4), h });
    }
    return list;
  }, []);
  return <Blocks max={cells.length} id={9} weight={0.6} unit={2} draw={(pen) => { for (const { p, h } of cells) pen.box(p, 2.4 + 0.9 * h, { tile: h > 0.82 ? tiles.packed : h > 0.6 ? tiles.frost : tiles.snow, glow: 0.1 }); }} />;
};
/** 雪坡的格子只到山轴跟前就停了，从正面看是一刀切齐的断口。照同一条高低函数往右再接一截，收到山面上 */
const RampTail: React.FC = () => {
  const turn = rad(-stages.battle.heading - 180);
  const columns = useMemo(() => {
    const c = Math.cos(turn), s = Math.sin(turn), { x: [, from], y: [y0], floor } = rampBounds, list: { x: number; y: number; low: number; top: number; h: number }[] = [];
    for (let i = 0; i < 46; i++) for (let j = 0; j < 72; j++) {
      const x = from + i + 0.5, y = y0 + j + 0.5, top = Math.floor(rampHeight(x * c - y * s, x * s + y * c) - 0.022 * i * i);
      if (top > floor + 8) list.push({ x, y, low: floor, top, h: hash2(i, j, 61) });
    }
    return list;
  }, [turn]);
  return (
    <group rotation={[0, 0, turn]}>
      <Blocks max={columns.length} id={28} weight={0.55} reach={8} unit={2} draw={(pen) => { for (const p of columns) pen.box([p.x, p.y, (p.low + p.top) / 2], [1, 1, p.top - p.low], { tile: p.h > 0.88 ? tiles.powder : tiles.snow, tall: p.top - p.low }); }} />
    </group>
  );
};
const [first, second] = [beatAt(24), beatAt(24, 2)];

const picture: ShotPicture = {
  content: ({ clock: { film } }) => {
    // 挣：两次，都在反拍上；箍：两拍，一拍比一拍紧
    const jerk = joltAt(film, beatAt(24, 1.5), 0.12, 0.07) - 0.9 * joltAt(film, beatAt(24, 2.5), 0.14, 0.07), pull = Math.abs(jerk);
    const grip = 0.5 * slamTo(film, first + 0.08, 0.16, 0.2) + 0.5 * slamTo(film, second, 0.2, 0.25, 0.1);
    // 左边的浪在第 2 拍上卷到头顶，右边的晚小半拍；高低、快慢都不一样。两道浪尖之间留一道暗天，衬着白的獠牙冠；镜尾两道一起往中间、往前倒，把人吞掉
    const left = 0.4 + 0.24 * slamTo(film, first + 0.24, 0.3, 0.05) + 0.36 * slamTo(film, second, 0.34, 0.04), right = 0.28 + 0.26 * slamTo(film, first + 0.34, 0.34, 0.05) + 0.46 * slamTo(film, second + 0.24, 0.42, 0.04);
    const fall = fallAt(film);
    // 漏斗压得匀：一口气砸下来的话，一片片叠来叠去，看着是在闪
    const press = 0.45 * smoothstep(first - 0.1, first + 0.35, film) + 0.55 * smoothstep(second - 0.3, second + 0.5, film);
    // 姿势接 S23b：整个身子倒在冠上，胳膊从前面兜过去。箍一下压得更低，它一挣就被带得一仰
    const pose = titanAt(film), hand = pose.left!.hand;
    const held: TitanPose = { ...pose, tilt: [pose.tilt![0] + 6 * grip - 13 * pull, pose.tilt![1]], headYaw: (pose.headYaw ?? 0) - 10 * jerk, left: { ...pose.left!, hand: [hand[0] + 5 * jerk, hand[1], hand[2] + 4 * pull - 2 * grip] } };
    return (
      <>
        <SnowRamp />
        <RampTail />
        <FrostCap />
        <FleshBody film={film} stage="battle" pulse={0.12} frost={0.8} line={0.4} />
        <FangCrown film={film} at={seat} yaw={crownYaw + 16 * jerk} bow={4 * grip - 16 * pull} roll={13 * jerk} split={0.45} ruin={1} ruinSide={1} open={0.7} fangsLost={14} frost={1} frostFrom={[-0.8, -0.5, 0.3]} gaze={[-14, 0]} glow={0.9} flare={10 * pull} />
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={held} damage={{ broken: true, chest: 0.5 }} cracked={1.5} glow={{ ...allLit(0.8), crack: spot(0.6) }} />
        <SkyFunnel center={[cx, cy + 14, cz + 66 - 36 * press]} film={film} height={130} mouth={240} neck={12} close={0.2 + 0.4 * press} />
        <Avalanche at={[cx - 16 + 24 * fall, 78 - 62 * fall, 90]} heading={-14} width={130} height={206} steps={60} travel={165} progress={left} fold={0.08 * smoothstep(0.8, 1, left) + 0.7 * fall} film={film} seed={3} />
        <Avalanche at={[cx + 40 - 24 * fall, 84 - 60 * fall, 86]} heading={194} width={130} height={180} steps={54} travel={185} progress={right} fold={0.08 * smoothstep(0.8, 1, right) + 0.6 * fall} film={film} seed={8} id={31} />
        <IceBurst at={[cx - 34, 30, cz + 62]} sec={film - second} dir={[0.5, -0.4, 0.2]} spread={0.6} count={150} speed={[40, 160]} size={[1.2, 6]} from={30} gravity={70} drag={1.7} seed={71} reach={8} shadow={false} />
        <IceBurst at={[cx + 48, 34, cz + 50]} sec={film - second - 0.24} dir={[-0.5, -0.4, 0.2]} spread={0.6} count={130} speed={[40, 150]} size={[1.2, 6]} from={28} gravity={70} drag={1.7} seed={73} reach={8} shadow={false} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
