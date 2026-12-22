// S21a 雪阵：天上展开一张方块拼成的巨大六角雪花阵，阵心吐出一根比山还粗的冰枪；巨山的触手全往上伸去挡。贴着山腰往上仰拍，山占满下半幅。
import { slamTo } from '../../角色/姿势.ts';
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt, beatSec, hitPulse } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';
import { mountainLamps, mountainSun } from '../S18a-对峙/镜头.ts';

const [cx, , cz] = battleMountain.crown;
/** 雪花阵的中心：獠牙冠上方，往镜头这边让一点；冰枪从这里照 S21b 里的方向扎下去 */
export const sigilAt: [number, number, number] = [cx - 14, -14, cz + 62];
/** 冰枪：第 2 拍从阵心顶出来一截，收一口气，切镜那一刻正好扎到獠牙冠（S21b 的冲击帧接着它） */
export const lanceBeats = { out: beatAt(21, 2), land: beatAt(21, 3) };

export default defineShot({
  key: 'S21a-雪阵',
  bar: 21,
  beats: 2,
  terrain: { ...fleshLand, far: 800 },
  stage: stages.battle,
  frame: (clock) => {
    const { film } = clock, out = slamTo(film, lanceBeats.out, 0.1, 0.3), fall = Math.max(0, 1 - (lanceBeats.land - film) / (beatSec * 0.36));
    return {
      cam: liveCam({ pos: [cx - 70, -95, 60], tgt: [cx - 3, 0, 186], lens: 16 }, clock.k, film, { punch: 0.025, push: 0.05, hits: [beatAt(21), lanceBeats.out], shake: 2.2 }),
      look: flashIn(
        battleLook(film, 260, {
          sun: mountainSun,
          lamps: [
            { pos: sigilAt, radius: 150, color: '#8fdcff', strength: 1 + 0.9 * hitPulse(film, lanceBeats.out, 0.2) + 1.2 * fall, wrap: 0.3, glow: 0.4 },
            ...mountainLamps(0.8),
          ],
          rays: { amount: 0.55 * Math.max(hitPulse(film, lanceBeats.out, 0.16), fall), center: [0.5, 0.45], color: '#e2f6ff', inner: 0.62, seed: Math.floor(clock.sec / 0.3245) + 50 },
          ink: { fadeFrom: 200, fadeTo: 600 },
          grade: { exposure: 1.08 + 0.1 * out },
        }, 0.7),
        clock.sec,
        { hold: 0.03, fade: 0.11, color: '#dff6ff' },
      ),
      near: 0.5,
      far: 1200,
    };
  },
});
