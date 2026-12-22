// S17 泰坦：英雄定格，四拍四个动作（四拍.ts）。雪浪以它为中心一拍一圈往外炸，第 2 拍按下去那圈最高，第 3 拍右边的被它一手扫走；脚下的血肉一圈圈结霜。
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import type { Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow, Spindrift } from '../../冰雪/暴风雪.tsx';
import { FrostFloor, IceBurst } from '../../冰雪/碎冰.tsx';
import { SnowRings } from '../../冰雪/雪浪.tsx';
import { groundUnder, softGround } from '../../地点/脚下.ts';
import type { ShotPicture } from '../../演出/放映.tsx';
import { beatAt, beatSec, realSec } from '../../演出/节拍.ts';
import { allLit, eyeBeat } from '../主角.tsx';
import { actBeats, stareGlow, titanAct } from './四拍.ts';

// 主光从镜头左后方来，品红只在右后方，正脸朝镜头一侧，正面才是干净的白
const stand: Stand = { at: [0, 0, 0], yaw: 12 };
const cell = groundUnder('battle');
const ground = (x: number, y: number) => cell(Math.floor(x), Math.floor(y)), waveGround = softGround(cell);
/** 镜头站在哪、在它的哪个方位 */
const viewFrom = [19, -57] as const, viewAt = Math.atan2(viewFrom[1], viewFrom[0]);
/** 碎冰只往两侧和身后飞，正前方让开：不挂在它身上，也不往它身上投影（用户 12-22） */
const aside = { angle: viewAt, half: 1.25 };
const swept = { at: actBeats.sweep, angle: 0.12, far: 26 };
/** 霜一拍往外冲一截，拍与拍之间停住 */
const frostAt = (sec: number) => [0.36, 0.24, 0.22, 0.22].reduce((sum, step, i) => sum + step * easeOutCubic(clamp01((sec - beatAt(17, i + 1)) / (beatSec * 0.5))), 0);

const picture: ShotPicture = {
  // 雪浪、碎冰、霜和动作一样按真实时间走，落在拍上
  content: ({ clock: { film: act, sec } }) => {
    const film = realSec(act);
    return (
      <>
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanAct(act, stand)} glow={allLit(stareGlow(act, eyeBeat(act)))} crumbs={{ film, wind: [6, 0] }} />
        <FrostFloor center={[0, 0, 0]} radius={50} grow={frostAt(film)} ground={ground} crests={[0.36, 0.62, 0.86]} />
        <SnowRings center={[0, 0, 0]} film={film} reach={50} start={beatAt(17)} early={0.045} ground={waveGround} view={viewFrom} power={[1, 1.25, 0.95, 0.8]} shove={swept} />
        <IceBurst at={[0, 0, 4]} sec={sec} dir={[0, 0, 1]} spread={0.8} count={150} speed={[40, 120]} size={[0.6, 4]} from={12} gravity={60} drag={1.6} life={0.9} aside={aside} shadow={false} />
        <IceBurst at={[0, 0, 2]} sec={film - actBeats.press + 0.03} dir={[0, 0, 1]} spread={0.95} count={170} speed={[40, 130]} size={[0.6, 4.2]} from={15} gravity={60} drag={1.6} life={0.9} aside={aside} shadow={false} seed={7} />
        <IceBurst at={[27, -4, 15]} sec={film - actBeats.sweep} dir={[0.8, 0.75, 0.5]} spread={0.4} count={260} speed={[50, 180]} size={[0.5, 2.5]} from={7} gravity={46} drag={1.5} life={0.95} shadow={false} seed={11} />
        <Spindrift at={[0, -14, 0]} film={act} span={52} height={20} size={0.17} swirl={6} count={1300} />
        <NearSnow film={act} />
      </>
    );
  },
};
export default picture;
