// S01 净雪：干净雪原侧拍。头两拍走在树影里，第 3 拍起走进阳光，南瓜由暗变亮。开头 0.26 秒是配乐前的纯白。
import { snowLand, stages } from '../../地点/舞台表.ts';
import { clearSnow, mixLook } from '../../手书/布光.ts';
import { flashIn } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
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
  frame: (clock) => ({
    cam: walkCam(clock, start, 0.27, 0.37),
    look: flashIn(
      mixLook(clearSnow, { focus: { dist: 4.3, depth: 1.8, blur: 9 }, dapple: { amount: 1, scale: 0.4, edge: { at: [shadeEdge, 0, 0], dir: [1, 0, 0], soft: 0.9 } } }),
      Math.max(0, clock.film - start + 0.1),
      { hold: 0.12 },
    ),
  }),
});
