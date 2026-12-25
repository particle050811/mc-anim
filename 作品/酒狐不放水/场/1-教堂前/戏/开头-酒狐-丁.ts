// 开头第一镜，丁「从门口一直推到她脸上」：镜头从教堂门前的台阶起，顺着门里的光往外推，她一个人低着头站在花瓣雨里；推到跟前，重拍上她抬起头，眼睛正对着门。
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { b } from './交接.ts';
import { cue, foxSpot, gateYaw } from './开头-走位.ts';
import { fromSpot, gateLight, glare, grip, ready, sound, stand, stern, thumb, worn, type FoxTake } from './开头-酒狐-共用.ts';
import { cam, key, progress } from './小工具.ts';

const lift = b(0) + 0.06;
const bowed = stand({ armL: thumb, armR: grip, twist: 6, bend: 6, head: [-33, -6, 0], ears: 0.1 }), risen = { ...ready, ears: 0.6 };
/** 离她多远：先快后慢，每一刻都按现在的远近成比例地推，她在画面里匀着长大 */
const [start, near, last] = [29, 2.35, 1.95];
const farAt = (t: number) => { const u = progress(t, 0, 1.12), k = 1 - (1 - u) ** 1.8; return start * (near / start) ** k * lerp(1, last / near, smoothstep01(progress(t, 0.9, cue.hall))); };
const push = (t: number) => { const d = farAt(t), k = Math.log(d / last) / Math.log(start / last); return cam(fromSpot(d, lerp(0.35, 0.5, k), lerp(1.14, 2.6, k)), fromSpot(0, 0, lerp(1.28, 1.5, k)), lerp(32, 17, k)); };
export const take: FoxTake = {
  name: '从门口推到脸上',
  at: () => foxSpot, yaw: () => gateYaw,
  poses: [key(0, bowed), key(lift - 0.1, bowed), key(lift + 0.24, risen)],
  faces: [{ t: 0, face: { ...stern, lidR: 0.55, lidL: 0.55, look: [0, -0.4] } }, { t: lift, face: glare, sec: 0.16 }],
  gear: () => worn,
  cam: push,
  front: () => 0.4,
  lights: (t) => gateLight(() => foxSpot, lerp(5, 10.5, progress(t, lift - 0.05, lift + 0.2)))(t),
  lane: 6,
  clear: [{ from: fromSpot(start, 0.5, 2), to: foxSpot, wide: 0.75 }],
  sounds: [sound('诡厄巫法/goety.heavy_woosh.1', 0.1, -24, '推过去', 0.9), sound('item.armor.equip_generic.2', lift, -21, '抬头', 1.1)],
};
