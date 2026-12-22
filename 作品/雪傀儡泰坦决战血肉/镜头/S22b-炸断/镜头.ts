// S22b 炸断：爆炸已经发生。泰坦右臂和半边肩膀没了，南瓜裂成三瓣还勉强拼着，碎雪碎冰往镜头飞；巨山塌了半个头，还活着。它晃了一下没倒。
import { battleMountain, mountainHeave } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { glowIn, liveCam, speedLines } from '../../演出/卡点.ts';
import { beatAt } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { battleLook } from '../决战布光.ts';
import { blastColor } from '../S22a-过载/镜头.ts';
import { pressAt } from '../S20b-光束/镜头.ts';

const [cx, , cz] = battleMountain.crown;

export default defineShot({
  key: 'S22b-炸断',
  bar: 22,
  beat: 3,
  beats: 2,
  terrain: { ...fleshLand, far: 700 },
  stage: stages.battle,
  frame: (clock) => ({
    cam: liveCam({ pos: [pressAt[0] - 6, -84, cz - 27], tgt: [pressAt[0] + 13, 0, cz - 10.5], lens: 26.5 }, clock.k, clock.film, { push: 0.05, hits: [beatAt(22, 3), beatAt(22, 4)], shake: 1.3 }),
    look: glowIn(
      battleLook(clock.film, 120, {
        heave: mountainHeave('battle', clock.film, 2.2, 0.5),
        sky: { top: '#1a0a28', horizon: '#8a2a68' },
        lamps: [{ pos: [cx - 12, -20, cz - 2], radius: 34, color: '#ff62b8', strength: 1.1, wrap: 0.15, glow: 1 }],
        rays: speedLines(clock.film, [beatAt(22, 3)], { center: [0.56, 0.44], color: '#fff0f8', inner: 0.58, seed: 80 }),
      }, 0.6),
      clock.sec,
      { hold: 0.02, fade: 0.24, color: blastColor, peak: 0.85, at: [0.68, 0.36], reach: 0.8 },
    ),
    near: 0.4,
    far: 1200,
  }),
});
