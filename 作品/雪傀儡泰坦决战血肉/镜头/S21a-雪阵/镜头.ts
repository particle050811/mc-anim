// S21a 雪阵：天上展开一张方块拼成的巨大六角雪花阵，阵心吐出一根比山还粗的冰枪；巨山的触手全往上伸去挡。贴着山腰往上仰拍，山占满下半幅。
import { slamTo } from '../../角色/姿势.ts';
import { addV, scaleV, unitV } from '../../角色/手臂反解.ts';
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { betweenCuts, flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt, beatSec, hitPulse } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';
import { mountainLamps, mountainSun } from '../S18a-对峙/镜头.ts';

const [cx, , cz] = battleMountain.crown;
/** 冰枪往哪扎：画面上和 S21b 一样从右上斜着下来。那边的方向照搬过来，在这个仰角里正对着镜头，枪缩成一团 */
export const way = unitV([-0.15, 0.36, -0.92]);
/** 枪扎进去的地方：獠牙冠头顶。从这里顺着枪往回数 s 米 */
export const alongWay = (s: number) => addV([cx, 0, cz + 29], scaleV(way, -s));
/** 雪花阵的中心，阵面正对着枪 */
export const sigilAt = alongWay(82);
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
      cam: liveCam({ pos: [cx - 72, -100, 56], tgt: [cx + 5, 0, 212], lens: 16 }, clock.k, film, { punch: 0.03, weak: betweenCuts, push: 0.05, hits: [beatAt(21), lanceBeats.out], shake: 2.2 }),
      look: flashIn(
        battleLook(film, 260, {
          sun: mountainSun,
          lamps: [
            { pos: sigilAt, radius: 150, color: '#8fdcff', strength: 1 + 0.9 * hitPulse(film, lanceBeats.out, 0.2) + 1.2 * fall, wrap: 0.3, glow: 0.4 },
            ...mountainLamps(film, 0.8),
          ],
          rays: { amount: 0.55 * Math.max(hitPulse(film, lanceBeats.out, 0.16), fall), center: [0.53, 0.38], color: '#e2f6ff', inner: 0.62, seed: Math.floor(clock.sec / 0.3245) + 50 },
          // 远山不描边，角上那座描出来像一顶帐篷
          ink: { fadeFrom: 190, fadeTo: 245 },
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
