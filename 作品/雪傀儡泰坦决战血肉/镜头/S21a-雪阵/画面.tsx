// S21a 雪阵：第 1 拍阵一圈圈亮开，触手张着、弯着往上抓；第 2 拍冰枪从阵心顶出来，收一口气，砸到獠牙冠上切走。
import { clamp01, easeInCubic, easeOutCubic, rad, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { slamTo } from '../../角色/姿势.ts';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { FrostRays, IceBurst } from '../../冰雪/碎冰.tsx';
import { IceLance, SnowSigil } from '../../冰雪/雪阵.tsx';
import { battleMountain, onMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { reachPath, Tentacle } from '../../血肉/触手.tsx';
import { lanceBeats, sigilAt } from './镜头.ts';

const cz = battleMountain.crown[2];
/** 触手：绕山的方位、离山脚多高、伸多高、往外张多远、第几秒伸到位 */
const arms = [[146, 92, 84, 46, 0.06], [-178, 74, 96, 50, 0.2], [-152, 112, 62, 34, 0.32], [-96, 88, 82, 40, 0.14], [-60, 112, 74, 44, 0.26], [-32, 78, 92, 48, 0.02], [60, 120, 80, 32, 0.12]] as const;
/** 冰枪的方向和 S21b 一致，最后停在獠牙冠上 */
const way: V3 = [0.14, 0.12, -1];
const tipAt = (z: number): V3 => [sigilAt[0] + way[0] * (sigilAt[2] - z), sigilAt[1] + way[1] * (sigilAt[2] - z), z];

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const { out, land } = lanceBeats, born = slamTo(film, out, 0.12, 0.2);
    // 先顶出三十米，往回收十来米，最后零点二三秒砸下去
    const recoil = smoothstep(out + 0.12, land - 0.24, film), fall = easeInCubic(clamp01((film - land + 0.24) / 0.23));
    const z = sigilAt[2] + 8 - 38 * born + 14 * recoil - (sigilAt[2] - 16 - cz + 4) * fall;
    return (
      <>
        <SnowSigil at={sigilAt} radius={52} unit={1.25} film={film} open={0.2 + 0.8 * easeOutCubic(clamp01(sec / 0.4)) + 0.05 * born} />
        {film > out - 0.1 && <IceLance tip={tipAt(z)} dir={way} scale={0.7 * clamp01(born)} glow={0.3 + 0.8 * fall} />}
        <FrostRays at={[sigilAt[0], sigilAt[1], sigilAt[2] - 6]} sec={film - out} radius={62} dir={[0, 0, -0.5]} rays={40} size={3} life={0.6} />
        <IceBurst at={sigilAt} sec={film - out} dir={[0.1, 0.1, -1]} spread={0.7} count={130} speed={[30, 120]} size={[0.8, 5]} from={20} gravity={50} seed={61} life={0.62} />
        <FangCrown film={film} at={battleMountain.seat} yaw={-30} bow={-24 + 8 * fall} gaze={[0, 24]} open={1.1} pupil={1 - 0.4 * born} flare={10 + 10 * born} />
        {arms.map(([angle, height, high, wide, when], i) => {
          const a = rad(angle), grab = clamp01(slamTo(film, beatAt(21) + when, 0.3, 0.12)), spread = wide * (1 + 0.35 * fall);
          return <Tentacle key={i} film={film} ink={20 + i} seed={i + 5} radius={[5.6, 1.3]} cell={1.6} path={reachPath(film, onMountain('battle', angle, height, -6), { height: high * (1 - 0.18 * fall), out: [Math.cos(a) * spread, Math.sin(a) * spread, 0], cell: 1.6, phase: (i * 0.37) % 1, grab })} belly={[-Math.cos(a), -Math.sin(a), 0]} />;
        })}
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
