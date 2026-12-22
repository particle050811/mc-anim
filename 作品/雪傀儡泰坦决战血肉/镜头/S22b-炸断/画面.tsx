// S22b 炸断：爆炸已经发生。泰坦右臂和半边肩膀没了，南瓜裂成三瓣还勉强拼着，碎冰往镜头飞；巨山塌了半个头，还活着。
import { titanIdle, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { FrostRays, IceBurst } from '../../冰雪/碎冰.tsx';
import type { V3 } from '@engine/core/坐标.ts';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { allLit, spot } from '../主角.tsx';
import { SnowRamp } from '../雪坡.tsx';
import { pressAt } from '../S20b-光束/镜头.ts';

const stand: Stand = { at: pressAt, yaw: 14 };
const shoulder: V3 = [pressAt[0] - 9, pressAt[1] - 4, pressAt[2] + 32];

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const base = titanIdle(film, stand, { amount: 1.4 }), t = sec + 0.09;
    return (
      <>
        <SnowRamp />
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={{ ...base, pitch: [-1, -1, 9], headYaw: 10 }} damage={{ broken: true }} cracked={1.9} ember={spot(1, '#ff7ac8')} glow={{ ...allLit(0.9, '#bff3ff'), crack: spot(1.2, '#c9f5ff') }} crumbs={{ film, count: 16, kick: 1.6 }} />
        <FangCrown film={film} at={battleMountain.seat} yaw={-52} split={0.6} ruin={1} ruinSide={1} open={0.85} fangsLost={14} gaze={[-8, -10]} glow={0.55} />
        <IceBurst at={shoulder} sec={t} dir={[0.35, -1, -0.15]} spread={0.62} count={130} speed={[90, 230]} size={[0.6, 5]} from={5} gravity={9} seed={31} />
        <IceBurst at={shoulder} sec={t} dir={[-0.8, 0.1, 0.5]} spread={0.9} count={150} speed={[50, 170]} size={[0.5, 3.4]} from={6} gravity={12} seed={32} />
        <FrostRays at={shoulder} sec={t} radius={46} size={2.2} life={1.1} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
