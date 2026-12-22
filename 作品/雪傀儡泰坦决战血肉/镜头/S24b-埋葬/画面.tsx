// S24b 埋葬：雪从头顶压下来，最后一条缝里还看得见南瓜眼里一点暖光，然后合上。
import { titanHold, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { SnowSeal } from '../../冰雪/天塌.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { smoothstep } from '@engine/core/数学.ts';
import { beatAt } from '../../手书/节拍.ts';
import { spot } from '../主角.tsx';

const [cx, , cz] = battleMountain.crown;
const stand: Stand = { at: [cx - 13, 6, cz - 31], yaw: -26 };

const picture: ShotPicture = {
  content: ({ clock: { film, sec, k } }) => {
    // 前四成时间雪只往下探一点，脸看得清；然后越压越快，第 4 拍合死
    const shut = 0.14 + 0.2 * smoothstep(0.05, 0.3, sec) + 0.72 * smoothstep(beatAt(24, 4) - 0.36, beatAt(24, 4) + 0.02, film) ** 1.5;
    return (
    <>
      <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanHold(film, stand, [cx, 0, cz], 6, 'left')} damage={{ broken: true }} cracked={0.55} glow={{ left: spot(1.15 - 0.3 * k, '#ffb057'), right: spot(1.15 - 0.3 * k, '#ffb057'), mouth: spot(0.25, '#ff9a48'), crack: spot(0) }} />
      <SnowSeal at={[cx - 25.5, -20, cz + 9]} toward={[-18, -38, 0]} close={shut} film={film} gap={23} />
      <NearSnow film={film} />
    </>
    );
  },
};
export default picture;
