// S21b 贯穿：冰枪从獠牙冠贯穿到山腰，眼睛被劈开，品红的光从裂口喷出来；第 4 拍裂纹沿山体爬开。
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { IceHits, type IceHit } from '../../冰雪/冰锥.tsx';
import { FrostRays, IceBurst } from '../../冰雪/碎冰.tsx';
import { IceCracks, IceLance } from '../../冰雪/雪阵.tsx';
import { battleMountain, onMountain, snapToMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { spasmPath, Tentacle } from '../../血肉/触手.tsx';

const [cx, cy, cz] = battleMountain.crown;
/** 冰枪豁口边上翻出来的一圈冰刺 */
const wounds: IceHit[] = [150, 185, 215, 245, 275, 310].map((angle, i) => {
  const a = (angle / 180) * Math.PI;
  return { at: onMountain('battle', angle, 152 - (i % 2) * 6), dir: [-Math.cos(a), -Math.sin(a), -1], normal: [Math.cos(a) * 0.8, Math.sin(a) * 0.8, 1], shape: 0, scale: 1.35 };
});
const snap = snapToMountain('battle');
const crackAt = (a: number, d: number) => onMountain('battle', (a * 180) / Math.PI, Math.max(4, 156 - d), 0.4);

/** 触手：绕山的方位、离山脚多高、多长、多粗。挨那一枪以后各抽各的，蜷起来 */
const arms = [[-172, 116, 64, 4.4], [-128, 98, 52, 3.6], [-62, 112, 58, 4], [-24, 92, 70, 4.8]] as const;

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const deeper = easeOutCubic(clamp01((film - beatAt(21, 4)) / 0.12));
    return (
      <>
        <FangCrown film={film} at={battleMountain.seat} yaw={-34} split={0.55 + 0.25 * deeper} open={1.1} pupil={0.6} flare={16} gaze={[-8, 6]} fangsLost={3 * deeper} />
        <IceLance tip={[cx + 8, cy + 4, battleMountain.base[2] + 66 - 6 * deeper]} dir={[0.14, 0.12, -1]} scale={0.62} glow={0.2} />
        <IceHits hits={wounds} sec={sec + 0.05} frost={1} frostReach={9} snap={snap} film={film} id={12} bare />
        <IceCracks place={crackAt} grow={0.22 + 0.2 * easeOutCubic(sec / 0.3) + 0.58 * easeOutCubic(clamp01((film - beatAt(21, 4)) / 0.5))} />
        <FrostRays at={[cx, cy, cz]} sec={sec} radius={58} dir={[-0.2, -0.4, 0.7]} size={2.4} />
        <IceBurst at={[cx, cy - 6, cz - 2]} sec={sec} dir={[-0.2, -0.5, 1]} spread={0.75} count={260} speed={[24, 120]} size={[0.7, 5]} from={12} />
        {arms.map(([angle, height, long, thick], i) => {
          const a = (angle / 180) * Math.PI;
          return <Tentacle key={i} film={film} ink={20 + i} seed={i + 5} radius={[thick, thick * 0.22]} cell={1.5} path={spasmPath(film, onMountain('battle', angle, height, -4), { length: long, cell: 1.5, out: [Math.cos(a), Math.sin(a), 1.1], hit: film - sec + 0.04, curl: 0.9 + 0.15 * i, turns: 1.2 + 0.25 * (i % 3), seed: i + 1 })} belly={[Math.cos(a), Math.sin(a), 0]} />;
        })}
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
