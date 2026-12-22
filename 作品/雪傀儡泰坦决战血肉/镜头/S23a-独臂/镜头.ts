// S23a 独臂：背影。只剩左臂的泰坦站在大雪里，对面残破的巨山又睁开眼；第 2 拍它往前倒下去。颜色抽到近乎单色。
import { battleMountain, mountainHeave } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { betweenCuts, flashIn, liveCam } from '../../手书/卡点.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';
import { pressAt } from '../S20b-光束/镜头.ts';
import { crashAt, leapAt } from './动作.ts';

const [cx, , cz] = battleMountain.crown;

export default defineShot({
  key: 'S23a-独臂',
  bar: 23,
  beats: 2,
  terrain: { ...fleshLand, far: 700 },
  stage: stages.battle,
  frame: (clock) => ({
    cam: liveCam({ pos: [pressAt[0] - 62, -78, cz - 14], tgt: [cx - 26, 0, cz - 13], lens: 28 }, clock.k, clock.film, { punch: 0.032, weak: betweenCuts, push: 0.07, hits: [leapAt, crashAt], shake: 0.9 }),
    look: flashIn(battleLook(clock.film, 128, { heave: mountainHeave('battle', clock.film, 2.3, 0.5), storm: { reach: 90, veil: 0.72 },  grade: { saturation: 0.62 }, lamps: [{ pos: [cx - 16, -10, cz], radius: 46, color: '#ff4fa8', strength: 1, wrap: 0.15, glow: 1 }] }, 1.15), clock.sec, { hold: 0.03, fade: 0.11 }),
    near: 0.4,
    far: 1200,
  }),
});
