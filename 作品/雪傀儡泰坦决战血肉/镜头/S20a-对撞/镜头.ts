// S20a 对撞：画面从中间劈开，左边几十米高的方块雪崩，右边同样高的血肉浪，浪头撞在一起，白和红的碎块冲上天。第 2 拍白的往右压过去半步。
import { battleMountain, fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

/** 两浪相撞的地方：泰坦和山脚的中间 */
export const clashX = battleMountain.base[0] * 0.46;

export default defineShot({
  key: 'S20a-对撞',
  bar: 20,
  beats: 2,
  terrain: { ...fleshLand, far: 800 },
  stage: stages.battle,
  frame: (clock) => ({
    cam: liveCam({ pos: [clashX, -128, 16], tgt: [clashX, 0, 40], lens: 24 }, clock.k, clock.film, { punch: 0.03, push: 0.07, hits: [clock.film - clock.sec, beatAt(20, 2)], shake: 1.6 }),
    look: flashIn(
      battleLook(clock.film, 220, { focus: { dist: 130, depth: 110 }, rays: { amount: 0.45, center: [0.5, 0.5], color: '#ffffff', inner: 0.7, seed: Math.floor(clock.sec / 0.3245) + 40 }, ink: { fadeFrom: 160, fadeTo: 500 } }, 0.7),
      clock.sec,
      { hold: 0.05, fade: 0.22 },
    ),
    near: 0.5,
    far: 1200,
  }),
});
