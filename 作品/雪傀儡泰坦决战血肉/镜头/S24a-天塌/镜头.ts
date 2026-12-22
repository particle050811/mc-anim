// S24a 天塌：大全景。整片天的暴风雪卷成漏斗，四面八方的雪墙往巨山合拢，山顶上两个抱在一起的身影还在较劲。
// 机位在山西南那条谷里：再往东，雪丘会挡掉山的下半截。
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { onStage } from '../../手书/舞台.ts';
import { battleLook } from '../决战布光.ts';
import { mountainLamps, mountainSun } from '../S18a-对峙/镜头.ts';

const { base: [bx], crown: [cx, , cz] } = battleMountain;

export default defineShot({
  key: 'S24a-天塌',
  bar: 24,
  beats: 2,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.battle,
  frame: (clock) => ({
    cam: liveCam({ pos: [bx - 128, -168, 17], tgt: [bx + 2, 0, 122], lens: 18 }, clock.k, clock.film, { punch: 0.02, push: 0.18, hits: [beatAt(24), beatAt(24, 2)], shake: 2.4 }),
    look: flashIn(battleLook(clock.film, 620, {
      sun: mountainSun,
      sky: { top: '#050b20' },
      fog: { far: 700, color: '#6d93d6', max: 0.35 },
      // 风雪压淡，漏斗才看得见
      storm: { density: 0.42, color: '#cfe2ff', strength: 0.6, reach: 620, veil: 0.22, deep: '#0a1a4c', eye: { center: onStage(stages.battle, [bx, 0, 60]), radius: 46, height: 330, flare: 0.8, spin: 110, amount: 0.15 } },
      lamps: [{ pos: [cx - 34, -40, cz + 16], radius: 74, color: '#d6ecff', strength: 0.9, wrap: 0.2 }, ...mountainLamps(0.8, 0.8)],
      ink: { fadeFrom: 300, fadeTo: 800 },
    }), clock.sec, { hold: 0.03, fade: 0.11 }),
    near: 0.5,
    far: 1300,
  }),
});
