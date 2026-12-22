// S01 净雪：干净雪原侧拍。头两拍走在树影里，第 3 拍起走进阳光，南瓜由暗变亮。开头 0.26 秒是配乐前的纯白。
import { snowLand, stages } from '../../地点/舞台表.ts';
import { clearSnow, mixLook } from '../../演出/布光.ts';
import { flashIn } from '../../演出/卡点.ts';
import { beatAt, hitPulse } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { walkCam } from '../漫行机位.ts';

const start = beatAt(1);
/** 树影的边在舞台 x 上多远：约两步 */
const shadeEdge = 0.95;

export default defineShot({
  key: 'S01-净雪',
  bar: 1,
  beats: 4,
  start: 0,
  terrain: snowLand,
  stage: stages.walk1,
  frame: (clock) => {
    // 第 3 拍踏进阳光：整个画面跟着亮一下再收回来
    const sunlit = hitPulse(clock.film, beatAt(1, 3), 0.3);
    return {
      cam: walkCam(clock, start, 0.27, 0.37),
      look: flashIn(
        mixLook(clearSnow, {
          grade: { exposure: clearSnow.grade.exposure * (1 + 0.16 * sunlit) },
          bloom: { strength: clearSnow.bloom.strength + 0.35 * sunlit },
          focus: { dist: 4.3, depth: 1.8, blur: 9 },
          dapple: { amount: 1, scale: 0.4, edge: { at: [shadeEdge, 0, 0], dir: [1, 0, 0], soft: 0.9 } },
        }),
        Math.max(0, clock.film - start + 0.1),
        { hold: 0.12 },
      ),
    };
  },
});
