// S21a 雪阵：天上展开一张方块拼成的巨大六角雪花阵，阵心吐出一根比山还粗的冰枪；巨山的触手全往上伸去挡。
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

const [cx, , cz] = battleMountain.crown;
/** 雪花阵的中心：獠牙冠正上方 */
export const sigilAt: [number, number, number] = [cx, 0, cz + 80];

export default defineShot({
  key: 'S21a-雪阵',
  bar: 21,
  beats: 2,
  terrain: { ...fleshLand, far: 800 },
  stage: stages.battle,
  frame: (clock) => ({
    cam: liveCam({ pos: [cx - 96, -128, 45], tgt: [cx - 2, 0, cz + 42], lens: 19 }, clock.k, clock.film, { punch: 0.025, push: 0.04, hits: [beatAt(21, 2)], shake: 1.2 }),
    look: flashIn(battleLook(clock.film, 260, { lamps: [{ pos: [cx, -20, cz + 70], radius: 130, color: '#8fdcff', strength: 1.1, wrap: 0.3, glow: 0.5 }], ink: { fadeFrom: 200, fadeTo: 600 } }, 0.7), clock.sec, { hold: 0.05, fade: 0.2, color: '#dff6ff' }),
    near: 0.5,
    far: 1200,
  }),
});
