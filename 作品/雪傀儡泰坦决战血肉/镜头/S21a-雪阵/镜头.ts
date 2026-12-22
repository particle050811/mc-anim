// S21a 雪阵：天上展开一张方块拼成的巨大六角雪花阵，阵心吐出一根比山还粗的冰枪；巨山的触手全往上伸去挡。贴着山腰往上仰拍，山占满下半幅。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, smoothstep } from '@engine/core/数学.ts';
import { addV, scaleV, subV, unitV } from '../../角色/手臂反解.ts';
import { battleMountain, mountainHeave } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn, liveCam, speedLines } from '../../手书/卡点.ts';
import { beatAt, hitPulse } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';
import { mountainLamps, mountainSun } from '../S18a-对峙/镜头.ts';

const [cx, , cz] = battleMountain.crown;
/** 冰枪往哪扎：画面上和 S21b 一样从右上斜着下来。那边的方向照搬过来，在这个仰角里正对着镜头，枪缩成一团 */
export const way = unitV([-0.15, 0.36, -0.92]);
/** 枪扎进去的地方：獠牙冠头顶。从这里顺着枪往回数 s 米 */
export const alongWay = (s: number) => addV([cx, 0, cz + 29], scaleV(way, -s));
/** 雪花阵的中心 */
export const sigilAt = alongWay(82);
const view: { pos: V3; tgt: V3 } = { pos: [cx - 72, -100, 56], tgt: [cx + 5, 0, 219] };
/** 阵面朝哪：和画面平行，投影出来才是正圆 */
export const sigilFacing = unitV(subV(view.pos, view.tgt));
/** 冰枪：第 2 拍前后从阵心一路顶出来，越走越快，切镜那一刻正好扎到獠牙冠（S21b 的冲击帧接着它） */
export const lanceBeats = { out: beatAt(21, 2), land: beatAt(21, 3) };
/** 冰枪走到哪一步，各 0～1：从阵心出来、往下砸 */
export const lanceAt = (film: number) => ({
  emerged: smoothstep(lanceBeats.out - 0.38, lanceBeats.out + 0.26, film),
  fall: clamp01(1 - (lanceBeats.land - film) / 0.52) ** 2.4,
});

export default defineShot({
  key: 'S21a-雪阵',
  bar: 21,
  beats: 2,
  terrain: { ...fleshLand, far: 800 },
  stage: stages.battle,
  frame: (clock) => {
    const { film } = clock, { emerged, fall } = lanceAt(film);
    return {
      cam: liveCam({ ...view, lens: 16 }, clock.k, film, { push: 0.05, hits: [lanceBeats.out], shake: 1 }),
      look: flashIn(
        battleLook(film, 260, {
          // 冰枪要扎在冠顶上，山摆得小，切走那一刻才对得准
          heave: mountainHeave('battle', film, 4, 0.6),
          sun: mountainSun,
          lamps: [
            { pos: sigilAt, radius: 150, color: '#8fdcff', strength: 1 + 0.9 * hitPulse(film, lanceBeats.out, 0.45, 0.3) + 1.2 * fall, wrap: 0.3, glow: 0.4 },
            ...mountainLamps(film, 0.8),
          ],
          rays: speedLines(film, [lanceBeats.out, lanceBeats.land], { rest: 0.08, center: [0.53, 0.38], color: '#e2f6ff', inner: 0.6, seed: 50 }),
          // 远山不描边，角上那座描出来像一顶帐篷
          ink: { fadeFrom: 190, fadeTo: 245 },
          grade: { exposure: 1.08 + 0.1 * emerged },
        }, 0.7),
        clock.sec,
        { hold: 0.03, fade: 0.16, color: '#dff6ff' },
      ),
      near: 0.5,
      far: 1200,
    };
  },
});
