// S24b 埋葬：雪从头顶压下来，最后一条缝里还能看见南瓜眼里一点光，然后合上。第 4 拍全白。
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { clamp01 } from '@engine/core/数学.ts';
import { mixLook } from '../../手书/布光.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt, beatSec } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

const [cx, , cz] = battleMountain.crown;

export default defineShot({
  key: 'S24b-埋葬',
  bar: 24,
  beat: 3,
  beats: 2,
  terrain: null,
  stage: stages.battle,
  frame: (clock) => {
    const white = clamp01((clock.film - beatAt(24, 4)) / (beatSec * 0.55));
    return {
      cam: liveCam({ pos: [cx - 34, -38, cz + 8], tgt: [cx - 16, 0, cz + 10], lens: 34 }, clock.k, clock.film, { punch: 0.02, push: 0.16 }),
      look: mixLook(
        flashIn(battleLook(clock.film, 60, { storm: { color: '#dcebff', strength: 0.95 }, lamps: [{ pos: [cx - 24, -14, cz + 12], radius: 26, color: '#ffc27a', strength: 1.1 * (1 - clock.k), wrap: 0.4 }] }, 1.3), clock.sec, { hold: 0.03, fade: 0.16 }),
        { flash: { amount: white ** 1.4 }, grade: { exposure: 1.1 + 0.8 * white } },
      ),
      near: 0.3,
    };
  },
});
