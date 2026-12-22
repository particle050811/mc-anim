// S21a 雪阵：天上展开方块拼成的六角雪花阵，第 2 拍阵心落下一根比山还粗的冰枪；巨山的触手全往上伸去挡。
import { clamp01, easeInCubic, easeOutCubic, lerp } from '@engine/core/数学.ts';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { SkyFunnel } from '../../冰雪/天塌.tsx';
import { IceLance, SnowSigil } from '../../冰雪/雪阵.tsx';
import { battleMountain, onMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt, beatSec } from '../../手书/节拍.ts';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { reachPath, Tentacle } from '../../血肉/触手.tsx';
import { sigilAt } from './镜头.ts';

const [cx, cy, cz] = battleMountain.crown;
/** 触手：绕山的方位、离山脚多高、伸多高、早晚 */
const arms = [[-170, 96, 74, 0], [-128, 108, 80, 0.5], [-88, 92, 70, 0.25], [-40, 104, 76, 0.7], [-8, 90, 66, 0.4]] as const;

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const fall = easeInCubic(clamp01((film - beatAt(21, 2) + beatSec * 0.45) / (beatSec * 0.62)));
    return (
      <>
        <SkyFunnel center={[cx, cy, sigilAt[2] + 31]} film={film} height={60} mouth={330} neck={110} />
        <SnowSigil at={sigilAt} radius={78} unit={1.5} film={film} open={0.45 + 0.55 * easeOutCubic(sec / 0.45)} />
        <IceLance tip={[cx, cy, lerp(sigilAt[2] + 115, cz + 18, fall)]} scale={0.8} glow={0.25} />
        <FangCrown film={film} at={battleMountain.seat} yaw={-30} bow={-24} gaze={[0, 24]} open={1.1} flare={14} />
        {arms.map(([angle, height, high, phase], i) => (
          <Tentacle key={i} film={film} ink={20 + i} seed={i + 5} radius={[4.6, 1.1]} cell={1.6} path={reachPath(film, onMountain('battle', angle, height, -5), { height: high, out: [0, 0, 0], cell: 1.6, phase })} belly={[Math.cos((angle / 180) * Math.PI) * -1, 0, 0]} />
        ))}
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
