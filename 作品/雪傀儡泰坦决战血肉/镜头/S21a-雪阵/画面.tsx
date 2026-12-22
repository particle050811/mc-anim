// S21a 雪阵：第 1 拍阵一圈圈亮开，触手有的张着往上抓、有的松开盘直指阵心；第 2 拍冰枪从阵心顶出来，两根被震得绷直蜷起来，枪收一口气，砸到獠牙冠上切走。
import { clamp01, easeInCubic, easeOutCubic, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { slamTo } from '../../角色/姿势.ts';
import { scaleV } from '../../角色/手臂反解.ts';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { FrostRays, IceBurst } from '../../冰雪/碎冰.tsx';
import { IceLance, SnowSigil } from '../../冰雪/雪阵.tsx';
import { battleMountain, onMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FleshBody } from '../../血肉/肉身.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { pointPath, reachPath, spasmPath, Tentacle } from '../../血肉/触手.tsx';
import { headAt, hitAt } from '../S21b-贯穿/动作.ts';
import { alongWay, lanceBeats, sigilAt, way } from './镜头.ts';

const on = (angle: number, height: number) => onMountain('battle', angle, height, -6);
const outward = (angle: number, k: number, up: number): V3 => [Math.cos(rad(angle)) * k, Math.sin(rad(angle)) * k, up];
/** 张开往上抓的四根：绕山的方位、离山脚多高、伸多高、往外张多远、第几秒伸到位。挨着的两根都不是同一件事 */
const reachers = [[146, 92, 84, 46, 0.06], [-160, 104, 56, 52, 0.32], [-60, 112, 74, 44, 0.26], [60, 120, 80, 32, 0.12]] as const;
/** 挨枪那一刻头的姿势，S21b 从这里接下去 */
const struck = headAt(hitAt);

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const { out, land } = lanceBeats, born = slamTo(film, out, 0.12, 0.2);
    // 先顶出五十多米，往回收十来米，阵的光跟着收进枪里，最后零点二三秒砸下去
    const recoil = smoothstep(out + 0.12, land - 0.24, film), fall = easeInCubic(clamp01((film - land + 0.24) / 0.23));
    const tip = 90 - 58 * born + 16 * recoil - 52 * fall;
    return (
      <>
        <SnowSigil at={sigilAt} normal={scaleV(way, -1)} radius={72} unit={1.5} film={film} power={1 - 0.62 * recoil} open={0.2 + 0.8 * easeOutCubic(clamp01(sec / 0.4)) + 0.05 * born} />
        {film > out - 0.1 && <IceLance tip={alongWay(tip)} dir={way} scale={0.62 * clamp01(born)} glow={0.08 + 0.5 * recoil + 0.3 * fall} />}
        <FrostRays at={alongWay(76)} sec={film - out} radius={78} dir={scaleV(way, 0.35)} rays={22} size={2.6} life={0.45} />
        <IceBurst at={sigilAt} sec={film - out} dir={way} spread={0.7} count={90} speed={[60, 190]} size={[0.8, 4.4]} from={12} gravity={60} seed={61} life={0.5} />
        <FleshBody film={film} stage="battle" bristle={12 * born} />
        <FangCrown film={film} at={battleMountain.seat} yaw={struck.yaw} bow={lerp(-24, struck.bow, fall)} roll={struck.roll * fall} gaze={[8, 24]} open={1.1} pupil={1 - 0.4 * born} flare={10 + 10 * born} />
        {reachers.map(([angle, height, high, wide, when], i) => {
          const grab = clamp01(slamTo(film, beatAt(21) + when, 0.3, 0.12)), spread = wide * (1 + 0.35 * fall);
          return <Tentacle key={i} film={film} ink={20 + i} seed={i + 5} radius={[5.6, 1.3]} cell={1.6} path={reachPath(film, on(angle, height), { height: high * (1 - 0.18 * fall), out: outward(angle, spread, 0), cell: 1.6, phase: (i * 0.37) % 1, grab })} belly={outward(angle, -1, 0)} />;
        })}
        <Tentacle film={film} ink={24} seed={11} radius={[6.2, 1.4]} cell={1.6} path={pointPath(film, on(-178, 78), { length: 112, cell: 1.6, target: sigilAt, open: beatAt(21), aimed: out + 0.04, turns: 1.3, out: [-1, -0.1, 0.55] })} belly={[1, 0, 0.3]} />
        <Tentacle film={film} ink={25} seed={12} radius={[5.2, 1.3]} cell={1.6} path={spasmPath(film, on(-100, 92), { length: 84, cell: 1.6, out: [-0.1, -0.85, 0.9], hit: out + 0.03, curl: 0.55, seed: 5 })} belly={[0, 1, -0.4]} />
        <Tentacle film={film} ink={26} seed={13} radius={[5.8, 1.3]} cell={1.6} path={spasmPath(film, on(-30, 80), { length: 100, cell: 1.6, out: [0.9, -0.4, 0.8], hit: out + 0.12, curl: 0.9, turns: 1.2, seed: 9 })} belly={[-0.9, 0.4, -0.4]} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
