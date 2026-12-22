// S08 睁眼：敌人都不见了，背后是一整面肉墙。第 2 拍裂开一道缝，品红的光从缝里喷出来，反拍再撑开一下；第 3 拍一只十几米高的眼睛睁开，把主角照成剪影，
// 眼珠左右找一圈，第 4 拍瞳孔缩成一条线盯住它，眼皮上的牙跟着咬合一下，然后压黑。
import { clamp01, smoothstep } from '@engine/core/数学.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../手书/布光.ts';
import { blackOut, flashIn } from '../../手书/卡点.ts';
import { beatAt, beatSec, hitPulse } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { faceCam, faceLook } from '../对峙机位.ts';

export const crackBeat = beatAt(8, 2), crackAgain = beatAt(8, 2.5), wakeBeat = beatAt(8, 3), stareBeat = beatAt(8, 4);
/** 缝裂开多少：第 2 拍一下，反拍再一下 */
const crackOpen = (film: number) => 0.18 * smoothstep(crackBeat - 0.02, crackBeat + 0.06, film) + 0.11 * smoothstep(crackAgain - 0.02, crackAgain + 0.06, film);
/** 眼睛睁开多少：第 3 拍猛地全开，冲过头一点再落回；第 4 拍上下牙一合，再瞪得更圆 */
export const eyeOpen = (film: number) => {
  const t = film - wakeBeat;
  if (t <= 0) return crackOpen(film);
  const bite = 0.5 * smoothstep(stareBeat - 0.1, stareBeat, film) * (1 - smoothstep(stareBeat + 0.02, stareBeat + 0.12, film));
  return 0.29 + 0.71 * clamp01(t / 0.1) ** 0.6 + 0.14 * smoothstep(0.03, 0.1, t) * Math.exp(-Math.max(0, t - 0.1) / 0.14) - bite + 0.1 * smoothstep(stareBeat + 0.04, stareBeat + 0.12, film);
};
/** 缝里喷光的劲头：裂开那两下最冲，眼睛一睁开就收 */
export const crackLight = (film: number) => (0.62 * smoothstep(crackBeat - 0.01, crackBeat + 0.05, film) + 0.5 * hitPulse(film, crackBeat, 0.14) + 0.6 * hitPulse(film, crackAgain, 0.14)) * (1 - smoothstep(wakeBeat - 0.02, wakeBeat + 0.07, film));
/** 眼睛中心在舞台上的位置（肉墙前） */
export const wallEye: [number, number, number] = [0, 26, 5.6];

export default defineShot({
  key: 'S08-睁眼',
  bar: 8,
  beats: 4,
  terrain: fleshLand,
  stage: stages.standoff,
  frame: (clock) => {
    const awake = clamp01((clock.film - wakeBeat) / 0.1), crack = crackLight(clock.film), stare = hitPulse(clock.film, stareBeat, 0.2), [ex, ey, ez] = wallEye;
    const base = mixLook(faceLook(1 - 0.94 * awake), { fog: { color: '#1a0610', near: 20, far: 110, max: 0.7 }, focus: { dist: 22, depth: 24, blur: 3 } });
    return {
      cam: faceCam(clock, { hits: [crackBeat, crackAgain, wakeBeat, stareBeat], shake: 0.09 }),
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
