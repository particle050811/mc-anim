// S10 仰视：右下角主角仰着头的背影，头边两颗红心，左上是山顶那只眼睛低头盯着它（BV1rZgw6qEBn 的构图）。
// 第 1 拍它才仰起头，山顶的眼睛还望着别处；第 2 拍眼珠一跳，两边对上眼；第 3 拍那颗头猛地往下一探，它退半步、攥紧两条枝条手；第 4 拍它又往前顶回来。
import type { V3 } from '@engine/core/坐标.ts';
import { mountainHeave, mountainOn } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../手书/布光.ts';
import { accent, flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt, hitPulse } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { bodyDusk, mountainDusk } from '../S09-血肉巨山/镜头.ts';

/** 对上眼、往下探头、顶回来的那几拍 */
export const [meetBeat, loomBeat, standBeat] = [beatAt(10, 2), beatAt(10, 3), beatAt(10, 4)];
/** 主角站的地方：右边一米外就是雪坡，往左让一让，雪坡才不贴着它的头 */
export const heroAt: V3 = [-0.5, 0, 0];
const { crown } = mountainOn('lookup');

export default defineShot({
  key: 'S10-仰视',
  bar: 10,
  beats: 4,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.lookup,
  frame: (clock) => {
    const loom = hitPulse(clock.film, loomBeat, 0.25), [hx] = heroAt;
    return {
      cam: liveCam({ pos: [hx - 1.1, -3.6, 0.5], tgt: [hx - 1.08, 0, 2.16], lens: 26.5 }, clock.k, clock.film, { punch: 0.034, weak: 0.9, push: 0.05, hits: [meetBeat, loomBeat], shake: 0.045 }),
      look: flashIn(
        mixLook(mountainDusk, {
          // 主光太强南瓜会从橙冲成黄
          sun: { strength: 0.8 },
          grade: { vignette: 0.5 },
          ...bodyDusk,
          lamps: [
            // 主角身上的光和对峙几镜一样：贴着背后下方的白光把雪身推到近白，南瓜底下亮、顶上暗
            { pos: [hx + 0.1, -1.6, 0.35], radius: 3.4, color: '#fff4e4', strength: 3.2, wrap: 0.2 },
            { pos: [hx + 0.1, -1, 1.05], radius: 1.5, color: '#ff9a48', strength: 1.3, wrap: 0.3 },
            // 山顶那只眼睛的光，落在它左边肩头和南瓜左侧
            { pos: [hx - 2.2, 2.4, 3.2], radius: 6, color: '#ff3fb4', strength: 1.6 + accent(clock.film) + 1.4 * loom, wrap: 0.2 },
            // 眼睛照亮自己那圈獠牙，和下面的山肩
            { pos: [crown[0] + 5, crown[1] - 32, crown[2] - 12], radius: 48, color: '#ff5cc4', strength: 2.2 + 1.2 * loom, wrap: 0.35 },
            { pos: [crown[0] + 62, crown[1] - 20, crown[2] - 40], radius: 74, color: '#b4a0ff', strength: 1.6, wrap: 0.4 },
          ],
          ink: { fadeFrom: 160, fadeTo: 500 },
          heave: mountainHeave('lookup', clock.film, 6, 1),
          focus: { dist: 100, depth: 110, blur: 1.4 },
        }),
        clock.sec,
        { hold: 0.12, fade: 0.14 },
      ),
      near: 0.1,
      far: 1200,
    };
  },
});
