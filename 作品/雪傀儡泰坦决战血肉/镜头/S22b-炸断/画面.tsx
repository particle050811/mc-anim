// S22b 炸断：爆炸已经发生。泰坦右臂和半边肩膀没了，上身被掀得拧过去；第 4 拍膝盖一软、单手按进雪里撑住。南瓜裂成三瓣还勉强拼着，碎冰往镜头飞；巨山塌了半个头，还活着。
import { lerp, linearstep } from '@engine/core/数学.ts';
import { joltAt } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { FrostRays, IceBurst } from '../../冰雪/碎冰.tsx';
import type { V3 } from '@engine/core/坐标.ts';
import { battleMountain } from '../../地点/巨山.ts';
import { beatAt } from '../../手书/节拍.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { FleshBody } from '../../血肉/肉身.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, spot } from '../主角.tsx';
import { flown } from '../S22a-过载/动作.ts';
import { SnowRamp } from '../雪坡.tsx';
import { buckleAt, plantAt, plantSpot, standAt, titanAt } from './动作.ts';

const first = standAt(beatAt(22, 3));
const shoulder: V3 = [first.at[0] - 9, first.at[1] - 4, first.at[2] + 31];

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const t = sec + 0.22, stand = standAt(film), pose = titanAt(film), wake = joltAt(film, beatAt(22, 4.5), 0.3, 0.12);
    const lit = 0.9 - 0.35 * joltAt(film, buckleAt + 0.06, 0.25, 0.08) + 0.25 * wake;
    return (
      <>
        <SnowRamp />
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={pose} damage={{ broken: true }} cracked={1.9} ember={spot(1, '#ff7ac8')} glow={{ ...allLit(lit, '#bff3ff'), crack: spot(1.2, '#c9f5ff') }} crumbs={{ film, count: 16, kick: 1.6 }} />
        <FleshBody film={film} stage="battle" pulse={0.3 + 0.2 * wake} />
        <FangCrown film={film} at={battleMountain.seat} yaw={-52} bow={-10 * (1 - linearstep(0, 0.5, sec)) + 5 * wake} roll={6 * linearstep(0.05, 0.6, sec)} split={0.6} ruin={lerp(0.72, 1, linearstep(0, 0.6, sec))} ruinSide={1} open={0.35 + 0.35 * linearstep(0.35, 0.6, sec) + 0.3 * wake} fangsLost={(order) => (order < flown ? 9 : order < flown + 2 ? sec - 0.03 - 0.22 * (order - flown) : -1)} gaze={[-8, -10]} flare={9 * wake} glow={0.45 + 0.4 * wake} />
        <IceBurst at={shoulder} sec={t} dir={[0.55, -1, -0.45]} spread={0.55} count={44} speed={[110, 260]} size={[0.5, 3]} from={5} gravity={9} seed={31} />
        <IceBurst at={shoulder} sec={t} dir={[-0.75, 0.5, -0.1]} spread={0.7} count={80} speed={[70, 190]} size={[0.4, 2.4]} from={6} gravity={12} seed={32} />
        <IceBurst at={plantSpot} sec={film - plantAt} dir={[0.2, -0.4, 1]} spread={0.8} count={80} speed={[10, 42]} size={[0.4, 2.2]} from={4} gravity={26} seed={33} />
        <IceBurst at={[stand.at[0], stand.at[1] - 12, first.at[2] + 1]} sec={film - buckleAt - 0.03} dir={[0, -0.4, 1]} spread={0.9} count={80} speed={[10, 38]} size={[0.5, 2.4]} from={8} gravity={26} seed={34} />
        <FrostRays at={[shoulder[0] - 2, shoulder[1] + 16, shoulder[2]]} sec={t} radius={52} size={2.2} life={1.1} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
