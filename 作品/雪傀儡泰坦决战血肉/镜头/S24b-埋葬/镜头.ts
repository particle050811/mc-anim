// S24b 埋葬：先看清那张裂了的脸和眼里一点暖光，雪从头顶压下来，剩一条缝，第 4 拍合死、全白，接 S25。
import { battleMountain } from '../../地点/巨山.ts';
import { stages } from '../../地点/舞台表.ts';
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
    const white = clamp01((clock.film - beatAt(24, 4)) / (beatSec * 0.3)) ** 1.4;
    // 脸上是冷光，暖的只有眼睛里那一点
    const look = flashIn(battleLook(clock.film, 60, {
      storm: { color: '#dcebff', strength: 0.8 },
      lamps: [
        { pos: [cx - 34, -30, cz + 24], radius: 60, color: '#cfe4ff', strength: 0.5, wrap: 0.3 },
        { pos: [cx - 21, -9, cz + 9], radius: 11, color: '#ffb45e', strength: 0.5 * (1 - clock.k), wrap: 0.5 },
      ],
      bloom: { strength: 0.5 },
      grade: { exposure: 1 },
    }, 1), clock.sec, { hold: 0.02, fade: 0.1, peak: 0.8 });
    return {
      cam: liveCam({ pos: [cx - 34, -38, cz + 8], tgt: [cx - 16, 0, cz + 10], lens: 34 }, clock.k, clock.film, { punch: 0.02, push: 0.16 }),
      // 切入的闪和最后合死的白取大的那个
      look: mixLook(look, { flash: { amount: Math.max(look.flash?.amount ?? 0, white) }, grade: { exposure: look.grade.exposure + 0.8 * white } }),
      near: 0.3,
    };
  },
});
