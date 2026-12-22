// S18b 环冰：泰坦双臂往上一托，周身十几根巨型冰锥一根接一根凝出来，尖都朝右；第 4 拍它拉弓，冰锥一齐后缩，切走前松手射出去（动作.ts）。背景里巨山两根触手举着酸液团对准它往后仰，一根绷直了指着它，一根贴着山面往下爬。
import type { Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow, Spindrift } from '../../冰雪/暴风雪.tsx';
import { IceRing } from '../../冰雪/冰锥.tsx';
import type { V3 } from '@engine/core/坐标.ts';
import { battleMountain, onMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FleshBody } from '../../血肉/肉身.tsx';
import { aimPath, crawlPath, pointPath, Tentacle } from '../../血肉/触手.tsx';
import { allLit, eyeBeat } from '../主角.tsx';
import { looseAt, pullAt, titanAct } from './动作.ts';

const stand: Stand = { at: [0, 0, 0], yaw: 40 };
const on = (angle: number, height: number, out = 0) => onMountain('battle', angle, height, out);
/** 举着酸液团对准它的两根：绕山的方位、离山脚多高、扬多高、早晚。肚皮都背着镜头：那两列吸盘从侧面看像一排城垛 */
const throwers = [[-176, 8, 56, 0], [160, 14, 62, 0.3]] as const;
const crawl = { length: 74, cell: 1.6, route: [on(-150, 92, -8), on(-150, 80, 3), on(-154, 60, 3), on(-160, 40, 3), on(-165, 20, 3)], out: [-0.86, -0.5, 0.1] as V3, start: beatAt(18, 3), beats: 2, from: 0.4, to: 1, arch: 5 };
const beat = beatAt(18, 4);

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const pull = pullAt(film);
    return (
    <>
      <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanAct(film, stand)} glow={allLit(eyeBeat(film) + 0.5 * Math.max(0, pull))} crumbs={{ film, wind: [6, 0] }} />
      <IceRing center={[-2, 0, 31]} aim={[battleMountain.base[0] - 20, 0, 74]} film={film} pull={pull} sec={sec - 0.06} loose={film - looseAt} />
      <FleshBody film={film} stage="battle" watch={[0, 0, 40]} />
      {throwers.map(([angle, height, high, phase], i) => (
        <Tentacle key={i} film={film} ink={20 + i} seed={i + 3} radius={[6, 2]} cell={1.6} tip="acid" acid={10} path={aimPath(film, on(angle, height, -6), [4, 0, 34], { height: high, cell: 1.6, phase, strike: 0.24 * (1 - pull) })} belly={[0.2, 1, 0]} />
      ))}
      <Tentacle film={film} ink={22} seed={8} radius={[5, 1.2]} cell={1.6} path={pointPath(film, on(178, 50, -6), { length: 64, cell: 1.6, target: [2, 0, 40], open: beatAt(18, 3), aimed: beat, turns: 1.2, out: [-0.5, -0.35, 0.85] })} belly={[0.3, 1, -0.4]} />
      <Tentacle film={film} ink={23} seed={9} radius={[4.4, 1.1]} cell={1.6} path={crawlPath(film, crawl)} belly={[0.86, 0.5, 0]} />
      <Spindrift at={[-6, -16, 0]} film={film} span={60} height={18} size={0.18} swirl={6} count={1000} />
      <NearSnow film={film} />
    </>
    );
  },
};
export default picture;
