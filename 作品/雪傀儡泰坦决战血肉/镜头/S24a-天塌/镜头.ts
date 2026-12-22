// S24a 天塌：大全景。整片天的暴风雪卷成漏斗，四面八方的雪墙往巨山合拢，两个抱在一起的身影在中间很小。
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { onStage } from '../../手书/舞台.ts';
import { battleLook } from '../决战布光.ts';

export default defineShot({
  key: 'S24a-天塌',
  bar: 24,
  beats: 2,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.battle,
  frame: (clock) => ({
    cam: liveCam({ pos: [battleMountain.base[0] - 70, -285, 26], tgt: [battleMountain.base[0], 0, 128], lens: 19 }, clock.k, clock.film, { punch: 0.02, push: 0.09, hits: [clock.film - clock.sec, beatAt(24, 2)], shake: 1.6 }),
    look: flashIn(battleLook(clock.film, 620, {
      sky: { top: '#050b20' },
      fog: { far: 700, color: '#6d93d6', max: 0.35 },
      // 风雪压淡，漏斗才看得见
      storm: { density: 0.42, color: '#cfe2ff', strength: 0.6, reach: 620, veil: 0.22, deep: '#0a1a4c', eye: { center: onStage(stages.battle, [battleMountain.base[0], 0, 60]), radius: 46, height: 330, flare: 0.8, spin: 110, amount: 0.15 } },
      ink: { fadeFrom: 240, fadeTo: 700 },
    }), clock.sec, { hold: 0.05, fade: 0.2 }),
    near: 0.5,
    far: 1300,
  }),
});
