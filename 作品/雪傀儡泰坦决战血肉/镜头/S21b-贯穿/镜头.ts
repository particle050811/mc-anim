// S21b 贯穿：冰枪从獠牙冠贯穿到山腰，眼睛被劈开一道缝，品红的光从裂口喷出来。黑白冲击帧切入，第 4 拍裂纹沿山体爬开。
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn, impactIn, inkImpact, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

const [cx, , cz] = battleMountain.crown;

export default defineShot({
  key: 'S21b-贯穿',
  bar: 21,
  beat: 3,
  beats: 2,
  terrain: { ...fleshLand, far: 700 },
  stage: stages.battle,
  frame: (clock) => ({
    cam: liveCam({ pos: [cx - 58, -78, cz - 34], tgt: [cx - 2, 0, cz - 8], lens: 28 }, clock.k, clock.film, { punch: 0.03, push: 0.06, hits: [clock.film - clock.sec, beatAt(21, 4)], shake: 1.6 }),
    look: impactIn(
      flashIn(
        battleLook(clock.film, 140, {
          lamps: [{ pos: [cx - 6, -22, cz], radius: 56, color: '#ff56bc', strength: 1.8, wrap: 0.3, glow: 1 }],
          rays: { amount: 0.6, center: [0.54, 0.42], color: '#ffffff', inner: 0.58, seed: Math.floor(clock.sec / 0.3245) + 60 },
        }, 0.7),
        clock.sec - 0.1,
        { hold: 0.02, fade: 0.2 },
      ),
      clock.sec,
      inkImpact,
    ),
    near: 0.5,
    far: 1200,
  }),
});
