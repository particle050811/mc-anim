// S08 睁眼：敌人都不见了，背后是一整面肉墙。第 2 拍起裂开一道缝，越撑越大，品红的光从缝里喷出来；第 3 拍一只十几米高的眼睛睁开，把主角照成剪影，
// 眼珠左右找一圈，第 4 拍瞳孔缩成一条线盯住它，眼皮上的牙跟着咬合一下，然后压黑。
import { smoothstep } from '@engine/core/数学.ts';
import { slamTo } from '../../角色/姿势.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../手书/布光.ts';
import { blackOut, flashIn } from '../../手书/卡点.ts';
import { beatAt, beatSec, hitPulse } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { faceCam, faceLook } from '../对峙机位.ts';

export const crackBeat = beatAt(8, 2), wakeBeat = beatAt(8, 3), stareBeat = beatAt(8, 4);
/** 眼睛睁开多少：先是一道缝慢慢撑开，接着一口气睁圆；第 4 拍上下牙合一下，再瞪得更圆 */
export const eyeOpen = (film: number) => {
  const crack = 0.3 * smoothstep(crackBeat - 0.16, wakeBeat, film), wake = slamTo(film, wakeBeat + 0.14, 0.4, 0.14, 0);
  const bite = 0.45 * hitPulse(film, stareBeat + 0.02, 0.32, 0.28);
  return crack + 0.7 * wake - bite + 0.1 * smoothstep(stareBeat, stareBeat + 0.3, film);
};
/** 缝里喷光的劲头：越撑越冲，眼睛睁开就收 */
export const crackLight = (film: number) => (0.62 * smoothstep(crackBeat - 0.12, crackBeat + 0.2, film) + 0.55 * smoothstep(crackBeat, wakeBeat, film)) * (1 - smoothstep(wakeBeat - 0.06, wakeBeat + 0.24, film));
/** 眼睛中心在舞台上的位置（肉墙前） */
export const wallEye: [number, number, number] = [0, 26, 5.6];

export default defineShot({
  key: 'S08-睁眼',
  bar: 8,
  beats: 4,
  terrain: fleshLand,
  stage: stages.standoff,
  frame: (clock) => {
    const awake = smoothstep(wakeBeat - 0.14, wakeBeat + 0.2, clock.film), crack = crackLight(clock.film), stare = hitPulse(clock.film, stareBeat, 0.4, 0.2), [ex, ey, ez] = wallEye;
    const base = mixLook(faceLook(1 - 0.94 * awake), { fog: { color: '#1a0610', near: 20, far: 110, max: 0.7 }, focus: { dist: 22, depth: 24, blur: 3 } });
    return {
      cam: faceCam(clock, { hits: [wakeBeat], shake: 0.07 }),
      look: blackOut(
        flashIn(
          {
            ...base,
            lamps: [
              ...(base.lamps ?? []),
              // 两盏暗红的灯斜着扫过肉墙的褶子，眼睛没睁以前就看得出背后是一面肉
              { pos: [ex - 17, ey - 9, ez + 9], radius: 27, color: '#e0244a', strength: 1.5 - 0.7 * awake, wrap: 0.1 },
              { pos: [ex + 18, ey - 8, ez - 3], radius: 25, color: '#a01f6a', strength: 1.35 - 0.6 * awake, wrap: 0.1 },
              { pos: [ex, ey - 8, ez], radius: 17, color: '#ff34c4', strength: 2 * crack, wrap: 0.3 },
              { pos: [ex, ey - 22, ez - 1], radius: 30, color: '#ff3fa8', strength: 3.2 * awake + 1.6 * stare, wrap: 0.35 },
            ],
          },
          clock.sec,
          { hold: 0.15, fade: 0.17 },
        ),
        clock.left,
        { hold: 0.1, fade: beatSec * 0.62 },
      ),
    };
  },
});
