// 开头第一镜，甲「一步一步走到跟前」：她踩着门里照出来的光冲教堂走，一拍一步，越走越近，末了停在镜头跟前，一张沉着的脸占满画面。
import { lerp } from '@engine/core/数学.ts';
import { b } from './交接.ts';
import { cue, gateYaw } from './开头-走位.ts';
import { fromSpot, gateLight, glare, settle, stern, stride, thumb, treads, walkTo, worn, type FoxTake } from './开头-酒狐-共用.ts';
import { cam, key, progress, spline } from './小工具.ts';

const stop = 1.86, pace = 0.76, at = walkTo(stop, pace), walk = stride(pace, { armL: thumb }, { head: [-7, 0, 0], ears: 0.25 }, stop);
/** 站住：右手攥着拳垂在身边，下巴压低，从刘海底下往上盯 */
const halt = settle({ armL: thumb, armR: [8, 0, 14, 30], bend: 7, head: [-11, 0, 0], ears: 0.6 });
const shot = spline([[0, cam(fromSpot(1.5, -0.5, 0.95), fromSpot(-2.75, -0.12, 1.1), 32)], [b(0, 1), cam(fromSpot(1.52, -0.42, 1.08), fromSpot(-1.1, -0.06, 1.2), 32)], [cue.hall, cam(fromSpot(1.38, -0.26, 1.24), fromSpot(0, 0, 1.33), 31)]]);
export const take: FoxTake = {
  name: '一步一步走到跟前',
  at, yaw: () => gateYaw,
  poses: [key(0, walk), key(stop - 0.34, walk), key(stop + 0.06, halt)],
  faces: [{ t: 0, face: stern }, { t: b(0, 0.9), face: glare, sec: 0.2 }],
  gear: () => worn,
  cam: shot,
  front: (t) => lerp(0.3, 0.6, progress(t, 0, b(0, 1))),
  lights: (t) => gateLight(at, lerp(4, 13, progress(t, 0, b(0, 1.5))))(t),
  lane: 6,
  clear: [{ from: shot(0).pos, to: fromSpot(-2.6, 0, 1.4), wide: 0.45 }],
  sounds: [...treads(0, stop)],
};
