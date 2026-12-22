// S17 泰坦：英雄定格，雪浪以它为中心一拍一圈往外炸，脚下的血肉成片结霜。
import { easeOutCubic, clamp01 } from '@engine/core/数学.ts';
import { titanUnleash, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow, Spindrift } from '../../冰雪/暴风雪.tsx';
import { FrostFloor, IceBurst } from '../../冰雪/碎冰.tsx';
import { SnowRings } from '../../冰雪/雪浪.tsx';
import { groundUnder } from '../../地点/脚下.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt, beatSec } from '../../手书/节拍.ts';
import { allLit, eyeBeat } from '../主角.tsx';

// 主光从镜头左后方来，品红只在右后方，正脸朝镜头一侧，正面才是干净的白
const stand: Stand = { at: [0, 0, 0], yaw: 12 };
const cell = groundUnder('battle');
const ground = (x: number, y: number) => cell(Math.floor(x), Math.floor(y));

/** 霜一拍往外冲一截，拍与拍之间停住 */
const frostAt = (film: number) => [0.34, 0.24, 0.22, 0.24].reduce((sum, step, i) => sum + step * easeOutCubic(clamp01((film - beatAt(17, i + 1)) / (beatSec * 0.55))), 0);

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => (
    <>
      <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanUnleash(film, stand)} glow={allLit(eyeBeat(film))} crumbs={{ film, wind: [6, 0] }} />
      <FrostFloor center={[0, 0, 0]} radius={50} grow={frostAt(film)} ground={ground} />
      <SnowRings center={[0, 0, 0]} film={film} reach={50} start={beatAt(17)} ground={ground} lowAt={Math.atan2(-56, 19)} />
      <IceBurst at={[0, 0, 3]} sec={sec} spread={0.8} count={220} speed={[30, 95]} size={[0.5, 3.2]} from={9} life={1.1} />
      {[2, 3, 4].map((beat) => <IceBurst key={beat} at={[0, 0, 3]} sec={film - beatAt(17, beat)} spread={0.85} count={90} speed={[26, 80]} size={[0.5, 2.8]} from={10} life={0.75} seed={beat * 7} />)}
      <Spindrift at={[0, -14, 0]} film={film} span={52} height={20} size={0.17} swirl={6} count={1300} />
      <NearSnow film={film} />
    </>
  ),
};
export default picture;
