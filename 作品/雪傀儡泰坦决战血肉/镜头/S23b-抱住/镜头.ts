// S23b 抱住：它用剩下那条枝条手死死抱住核心，脸贴着眼睛，霜从它身上爬满整个獠牙冠，南瓜里的光在变暗。第 4 拍霜爬到眼珠上。
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

const [cx, , cz] = battleMountain.crown;

export default defineShot({
  key: 'S23b-抱住',
  bar: 23,
  beat: 3,
  beats: 2,
  terrain: { ...fleshLand, far: 600 },
  stage: stages.battle,
  frame: (clock) => ({
    cam: liveCam({ pos: [cx - 14, -52, cz + 2], tgt: [cx - 9, 0, cz + 1], lens: 32 }, clock.k, clock.film, { punch: 0.02, push: 0.1 }),
    look: flashIn(
      battleLook(clock.film, 56, {
        lamps: [
          { pos: [cx - 6, -16, cz], radius: 26, color: '#ff62bc', strength: 1.5 * (1 - 0.7 * clock.k), wrap: 0.15, glow: 1 },
          { pos: [cx - 26, -18, cz + 12], radius: 46, color: '#aee6ff', strength: 0.6 + 0.7 * clock.k, wrap: 0.35 },
        ],
      }, 0.85),
      clock.sec,
      { hold: 0.04, fade: 0.2, color: '#e4f4ff' },
    ),
    near: 0.4,
    far: 1200,
  }),
});
