// S17 泰坦：英雄定格，雪浪以它为中心一拍一圈往外炸，脚下的血肉成片结霜。
import { easeOutCubic } from '@engine/core/数学.ts';
import { titanUnleash, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow, Spindrift } from '../../冰雪/暴风雪.tsx';
import { FrostFloor, IceBurst } from '../../冰雪/碎冰.tsx';
import { SnowRings } from '../../冰雪/雪浪.tsx';
import { groundUnder } from '../../地点/脚下.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { allLit, eyeBeat } from '../主角.tsx';

// 主光从镜头左后方来，品红只在右后方，正脸朝镜头一侧，正面才是干净的白
const stand: Stand = { at: [0, 0, 0], yaw: 12 };
const cell = groundUnder('battle');
const ground = (x: number, y: number) => cell(Math.floor(x), Math.floor(y));

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => (
    <>
      <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanUnleash(film, stand)} glow={allLit(eyeBeat(film))} crumbs={{ film, wind: [6, 0] }} />
      <FrostFloor center={[0, 0, 0]} radius={46} grow={0.35 + 0.65 * easeOutCubic(sec / 1.6)} ground={ground} />
      <SnowRings center={[0, 0, 0]} film={film} start={beatAt(17)} ground={ground} lowAt={Math.atan2(-56, 19)} />
      <IceBurst at={[0, 0, 3]} sec={sec} spread={0.8} count={220} speed={[30, 95]} size={[0.5, 3.2]} from={9} life={2.2} />
      <Spindrift at={[0, -14, 0]} film={film} span={52} height={20} size={0.17} swirl={6} count={1300} />
      <NearSnow film={film} />
    </>
  ),
};
export default picture;
