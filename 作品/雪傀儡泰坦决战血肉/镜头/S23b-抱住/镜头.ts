// S23b 抱住：它用剩下那条枝条手死死抱住核心，脸贴着眼睛，霜从它身上爬满整个獠牙冠，南瓜里的光在变暗，霜一路爬到眼珠上。接 S23a 直接切，不闪白。
import { battleMountain, mountainHeave } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { liveCam } from '../../演出/卡点.ts';
import { defineShot } from '../../演出/镜头.ts';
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
    cam: liveCam({ pos: [cx - 12, -56, cz + 1], tgt: [cx - 14.5, 0, cz - 2.5], lens: 32 }, clock.k, clock.film, { push: 0.1 }),
    look: battleLook(clock.film, 56, {
      heave: mountainHeave('battle', clock.film, 1, 0.3),
      lamps: [
        { pos: [cx - 6, -16, cz], radius: 26, color: '#ff62bc', strength: 1.5 * (1 - 0.7 * clock.k), wrap: 0.15, glow: 1 },
        { pos: [cx - 26, -18, cz + 12], radius: 46, color: '#aee6ff', strength: 0.6 + 0.7 * clock.k, wrap: 0.35 },
      ],
    }, 0.85),
    near: 0.4,
    far: 1200,
  }),
});
