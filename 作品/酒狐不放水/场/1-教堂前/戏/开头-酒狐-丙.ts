// 开头第一镜，丙「叉腰堵门」：先从背后看，她几步走到亮着灯的教堂大门对面站定，两手往腰上一叉，脚尖一下一下点着地；歌的重拍上切到正脸，沉着脸盯着门里，下一拍上身往前一探。
import { b } from './交接.ts';
import { cue, foxSpot, gateYaw } from './开头-走位.ts';
import { fromSpot, gateLight, glare, sound, stand, stern, stride, walkTo, worn, type FoxTake } from './开头-酒狐-共用.ts';
import { cam, key, spline } from './小工具.ts';
import type { FoxPose, Leg } from '../../../角色/酒狐姿势.ts';

const turn = b(0), stop = 0.4, plant = b(0, -1), pace = 0.76, at = walkTo(stop, pace), walk = stride(pace);
/** 两手叉腰：肘往外撑开，手按在胯上 */
const akimbo = stand({ armR: [16, 74, 44, 92], armL: [16, -74, -44, 92], bend: 2, head: [-4, 0, 0], ears: 0.3 });
/** 站定还没叉腰 */
const arrived = stand({ armR: [2, 0, 14, 20], armL: [2, 0, -14, 20], bend: 5, head: [-6, 0, 0], ears: 0.15 });
/** 脚尖点地的时刻：背影里半拍一下，切到正脸后一拍一下 */
const taps = [-0.5, 0, 1, 2].map((k) => b(0) + k * (b(0, 1) - b(0)));
/** 只在背影里动腿：`ground` 按伸得低的那条腿定髋高，正脸近景里再点脚会把整张脸顶得一抖一抖。那时脚在画外，只留声音 */
const lifted = (t: number) => (t >= turn ? 0 : Math.max(0, ...taps.map((x) => (t > x - 0.2 && t < x ? Math.sin((Math.PI * (t - x + 0.2)) / 0.2) ** 2 : 0))));
/** 歌的下一拍上，上身往门那边探过去，耳朵往后压 */
const loom = stand({ ...akimbo, bend: 13, head: [6, 0, 0], ears: 0.75 });
const tapping = (pose: FoxPose) => (t: number): FoxPose => { const [thigh, knee, out] = pose.legR, k = lifted(t), leg: Leg = [thigh, knee, out, thigh - knee - 14 * k, 1]; return { ...pose, legR: leg }; };
const back = spline([[0, cam(fromSpot(-6.2, 1.5, 0.95), fromSpot(10, 0.35, 2.1), 25)], [turn, cam(fromSpot(-5.7, 1.42, 0.98), fromSpot(10, 0.35, 2.1), 25)]]);
const face = spline([[turn, cam(fromSpot(2.4, -0.5, 1.16), fromSpot(0, 0.02, 1.28), 32)], [cue.hall, cam(fromSpot(2.22, -0.44, 1.2), fromSpot(0, 0.02, 1.35), 31)]]);
export const take: FoxTake = {
  name: '叉腰堵门',
  at, yaw: () => gateYaw,
  poses: [key(0, walk), key(0.12, walk), key(stop - 0.06, arrived), key(plant + 0.06, tapping(akimbo), 'out'), key(b(0, 1) - 0.08, tapping(akimbo)), key(b(0, 1) + 0.2, loom)],
  faces: [{ t: 0, face: stern }, { t: b(0, 1), face: glare, sec: 0.16 }],
  gear: () => worn,
  cam: (t) => (t < turn - 1e-6 ? back(t) : face(t)),
  front: (t) => (t < turn ? 0.9 : 0.55),
  lights: gateLight(at, 12),
  lane: 6,
  clear: [{ from: back(0).pos, to: foxSpot, wide: 0.5 }, { from: face(turn).pos, to: foxSpot, wide: 0.42 }],
  sounds: [sound('block.grass.step.3', 0.1, -17, '站定', 0.82), sound('item.armor.equip_generic.2', plant - 0.02, -18, '叉腰', 1.05), ...taps.filter((t) => t > 0 && t < cue.hall - 0.05).map((t, i) => sound('block.grass.step.2', t, -21, `点脚${i}`, 1.25))],
};
