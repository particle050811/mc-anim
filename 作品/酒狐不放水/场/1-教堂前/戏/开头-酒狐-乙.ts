// 开头第一镜，乙「擦着镜头走过去」：镜头架在路边不动，先迎面看见她沉着脸走来，她擦着镜头过去，镜头跟着转，末了越过她的背看见亮着灯的教堂。一镜里先见脸、再见她盯着什么。
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { cue, gateYaw } from './开头-走位.ts';
import { fromSpot, gateLight, glare, grip, settle, stride, thumb, treads, walkTo, worn, sound, type FoxTake } from './开头-酒狐-共用.ts';
import { add, cam, key, mix, progress } from './小工具.ts';

const stop = 1.94, pace = 0.9, at = walkTo(stop, pace), walk = stride(pace, { armL: thumb }, { head: [-6, 0, 0], ears: 0.25 }, stop);
/** 收住步子，左手搭着镡、右手握上柄 */
const halt = settle({ armL: thumb, armR: grip, twist: 6, bend: 4, head: [-4, -6, 0] }, 16.6);
/** 她走过来的时候机位往后、往边上让一点 */
const post = (t: number): V3 => { const k = smoothstep01(progress(t, 0.2, 1.7)); return fromSpot(lerp(-0.95, -1.75, k), lerp(1.15, 1.75, k), 1.2); };
/** 看着她的头；走过去以后往教堂那边多看一点，她让到左边、门露在右边 */
const seen = (t: number): V3 => { const k = smoothstep01(progress(t, 0.55, 1.75)), p = at(t); return mix(add(p, 0, 0, 1.24), fromSpot(1.1, 0.5, 1.45), k); };
export const take: FoxTake = {
  name: '擦着镜头走过去',
  at, yaw: () => gateYaw,
  poses: [key(0, walk), key(stop - 0.34, walk), key(cue.hall - 2e-3, halt)],
  faces: [{ t: 0, face: glare }],
  gear: () => worn,
  cam: (t) => cam(post(t), seen(t), 42),
  front: (t) => lerp(0.55, 1, progress(t, 0.8, 1.5)),
  lights: gateLight(at, 12),
  lane: 6,
  clear: [{ from: post(0), to: at(0), wide: 0.45 }, { from: post(cue.hall), to: fromSpot(0, 0, 1.4), wide: 0.45 }],
  sounds: [...treads(0, stop), sound('item.armor.equip_generic.2', stop - 0.14, -22, '握柄', 1.15)],
};
