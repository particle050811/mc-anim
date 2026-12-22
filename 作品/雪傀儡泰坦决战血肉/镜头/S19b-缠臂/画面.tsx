// S19b 缠臂：三根粗触手缠住泰坦的左臂和腰，冰沿着触手倒爬回去，第 4 拍最近那根碎成冰渣。
import { linearstep } from '@engine/core/数学.ts';
import { titanIdle, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow, Spindrift } from '../../冰雪/暴风雪.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { accent } from '../../手书/卡点.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { coilPath, Tentacle } from '../../血肉/触手.tsx';
import { allLit, eyeBeat } from '../主角.tsx';

const stand: Stand = { at: [0, 0, 0], yaw: 24 };

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const base = titanIdle(film, stand), pull = accent(film);
    const ice = linearstep(0.05, 0.6, sec), burst = film - beatAt(19, 4);
    return (
      <>
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={{ ...base, pitch: [2, 3, 8], headYaw: 12, left: { ...base.left!, hand: [23 - 2 * pull, -10, 33 + 1.5 * pull], point: [0.5, -0.4, 0.8], spread: 1, curl: 0.4 } }} glow={allLit(eyeBeat(film))} crumbs={{ film, wind: [6, 0] }} />
        <Tentacle film={film} ink={20} seed={11} radius={[3.6, 1.1]} cell={1.2} freeze={ice * 0.75} path={coilPath(film, [62, 6, 2], { from: [0, 0, 10], to: [0, 0, 22], radius: 12.6 }, { thick: 2.6, turns: 1.6, start: 20, cell: 1.2 })} belly={[-1, 0, 0]} />
        <Tentacle film={film} ink={21} seed={12} radius={[3, 0.9]} cell={1.1} freeze={ice} path={coilPath(film, [58, 24, 16], { from: [0, 0, 22], to: [1, 0, 31], radius: 9.6 }, { thick: 2.1, turns: 1.4, start: 60, cell: 1.1 })} belly={[-1, 0, 0]} />
        <Tentacle film={film} ink={22} seed={13} radius={[2.7, 0.8]} cell={1} freeze={Math.min(1, ice * 1.2)} shatter={linearstep(0, 0.6, burst)} path={coilPath(film, [54, -14, 4], { from: [11, -5, 28], to: [21, -9, 32], radius: 1.8 }, { thick: 1.6, turns: 2.4, start: 250, cell: 1 })} belly={[-1, 0, 0]} />
        <IceBurst at={[27, -12, 24]} sec={burst} dir={[0.5, -0.8, 0.4]} spread={0.9} count={150} speed={[12, 58]} size={[0.3, 2.2]} from={3} gravity={12} seed={41} />
        <Spindrift at={[0, -20, 6]} film={film} span={46} height={20} size={0.16} swirl={5} count={800} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
