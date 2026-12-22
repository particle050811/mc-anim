// S24b 埋葬：雪从头顶压下来，最后一条缝里还看得见南瓜眼里一点暖光，然后合上。
import { titanHold, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { SnowSeal } from '../../冰雪/天塌.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatSec } from '../../手书/节拍.ts';
import { allLit, spot } from '../主角.tsx';

const [cx, , cz] = battleMountain.crown;
const stand: Stand = { at: [cx - 13, 6, cz - 31], yaw: -26 };

const picture: ShotPicture = {
  content: ({ clock: { film, sec, k } }) => (
    <>
      <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanHold(film, stand, [cx, 0, cz], 6, 'left')} damage={{ broken: true }} cracked={1.5} glow={{ ...allLit(0.9 - 0.4 * k, '#ffc27a'), crack: spot(0.4, '#ffc27a') }} />
      <SnowSeal at={[cx - 25.5, -20, cz + 9]} toward={[-18, -38, 0]} close={sec / (beatSec * 1.15)} film={film} />
      <NearSnow film={film} />
    </>
  ),
};
export default picture;
