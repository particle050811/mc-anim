// S08 睁眼：敌人都不见了，背后是一整面肉墙。第 2 拍裂开一道缝，第 3 拍一只十几米高的品红眼睛睁开，把主角照成剪影，第 4 拍压黑。
import { clamp01, smoothstep } from '@engine/core/数学.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../手书/布光.ts';
import { blackOut, flashIn } from '../../手书/卡点.ts';
import { beatAt, beatSec } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { faceCam, faceLook } from '../对峙机位.ts';

/** 眼睛睁开多少：第 2 拍裂一道缝，第 3 拍全开 */
export const eyeOpen = (film: number) => 0.18 * smoothstep(beatAt(8, 2), beatAt(8, 2) + 0.1, film) + 0.82 * clamp01((film - beatAt(8, 3)) / 0.13) ** 0.6;
/** 眼睛中心在舞台上的位置（肉墙前） */
export const wallEye: [number, number, number] = [0, 26, 5];

export default defineShot({
  key: 'S08-睁眼',
  bar: 8,
  beats: 4,
  terrain: fleshLand,
  stage: stages.standoff,
  frame: (clock) => {
    const open = eyeOpen(clock.film);
    const base = mixLook(faceLook(1 - 0.75 * open), { fog: { near: 16, far: 90, max: 0.8 }, focus: { dist: 22, depth: 24, blur: 3 } });
    return {
      cam: faceCam(clock, { hits: [beatAt(8, 2), beatAt(8, 3)], shake: 0.07 }),
      look: blackOut(
        flashIn({ ...base, lamps: [...(base.lamps ?? []), { pos: [wallEye[0], wallEye[1] - 22, wallEye[2] - 1], radius: 30, color: '#ff3fa8', strength: 3.2 * open, wrap: 0.35 }] }, clock.sec, { hold: 0.17, fade: 0.4 }),
        clock.left,
        { hold: 0.1, fade: beatSec * 0.9 },
      ),
    };
  },
});
