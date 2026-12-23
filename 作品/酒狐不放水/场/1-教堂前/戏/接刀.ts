// 5 锻刀的结尾（第 30.5 小节前后～31）：星空退掉，刀还悬在原处，酒狐伸手抓住，顺势贴着地一挥；彩光掀着花瓣冲到亚波伦脚下，她第一次变了脸色。纯数据。
// 前面那几小节在 锻刀/ 画，这里只管人站在哪。刀和鞘怎么飞到她手里、腰上，彩光怎么画，在 接刀-画面.tsx。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, lerpV, smoothstep } from '@engine/core/数学.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { dustRing } from '@库/特效/烟尘计划.ts';
import { foxPoses, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { spectrum } from '../锻刀/彩虹.ts';
import { backAt, catchAt, swingAt, waveHitsAt } from '../锻刀/时刻.ts';
import { moveTrack } from '../轨.ts';
import { b, onGround, perch, slashSpot, starts, toBrace } from './交接.ts';
import { add, around, cam, groundY, key, lift, progress, row, spline } from './小工具.ts';
import type { Act } from './类型.ts';

const [px, py] = perch, [sx, sy] = slashSpot, foot = onGround(slashSpot);
/** 抓住那一刻手在哪（照骨骼正解算的） */
const hand = add(foot, 0.46, 0.22, 1.62);
const herAt = moveTrack(lift([{ t: b(26), p: [px, py, 2.1] }, { t: waveHitsAt + 0.03, p: [px, py, 2] }, { t: toBrace.t, p: toBrace.her, ease: 'fling' }]));
const foxAt = moveTrack(lift([{ t: b(26), p: slashSpot }]));
const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose });

// ── 酒狐 ──
/** 盯着悬在面前的刀，右手往前上方伸；刀落进手里时在画面上的方向和悬着的时候一样 */
const reaching: FoxPose = { ...foxPoses.reach, ground: 1, pitch: -3, bend: -4, twist: 24, head: [10, -22, 0], armR: [-116, 2, 8, 12], armL: [20, 0, -34, 24], legR: [20, 14, 6], legL: [-22, 12, 8], aimR: [-0.434, 0.304, 0.848, -0.695, 0.487, -0.53] };
/** 抓住以后：刀的劲把人往后带一下，膝、肘都让一点 */
const caught: FoxPose = { ...reaching, pitch: 5, bend: -9, twist: 12, head: [6, -10, 0], armR: [-122, 6, 6, 42], armL: [34, 0, -48, 26], legR: [26, 34, 8], legL: [-24, 30, 10] };
/** 刀从头顶绕到右后 */
const drawn: FoxPose = { ...foxPoses.sweepEnd, pitch: -8, bend: 8, twist: -50, head: [6, 46, 0], armR: [-58, -24, 80, 14], armL: [-34, 0, -30, 34], legR: [26, 36, 10], legL: [-26, 26, 10], aimR: [0.88, -0.42, 0.2, 0.42, 0.88, 0] };
/** 弓步，刀正扫过身前，低得贴着地面 */
const across: FoxPose = { ...drawn, pitch: -15, bend: 15, twist: 6, head: [22, -4, 0], armR: [-66, 8, 12, 6], armL: [30, 0, -50, 20], legR: [40, 46, 10], legL: [-32, 22, 10], aimR: [0.08, 0.97, -0.2, -0.97, 0.08, -0.12] };
/** 收在左边，刀尖朝左后，正好送进鞘 */
const swept: FoxPose = { ...across, twist: 54, head: [18, -46, 0], armR: [-60, 52, -26, 24], armL: [42, 0, -42, 30], aimR: [-0.9, -0.12, 0.02, 0.12, -0.9, -0.3] };
/** 打击停顿以后动作追上来的时刻 */
const hold = 0.05, resumed = catchAt + hold * 2.5;

// ── 镜头 ──
/** 接刀那一镜从她的右前方看过去，背后是教堂：离她多远、往镜头的右手边挪多少、多高 */
const toward = around(-35, 1), right = around(55, 1);
const seat = (out: number, side: number, up: number, look: readonly [side: number, up: number, out?: number], fov: number, roll = 0) => {
  const put = (o: number, s: number, h: number): V3 => [foot[0] + toward[0] * o + right[0] * s, foot[1] + toward[1] * o + right[1] * s, foot[2] + h];
  return cam(put(out, side, up), put(look[2] ?? 0, look[0], look[1]), fov, roll);
};
const catching = spline([
  // 头一刻的视角和成刀那台相机一样，刀才接得上
  [backAt, seat(4.0, 1.05, 1.2, [1.05, 1.78], 36)],
  [catchAt, seat(3.75, 0.35, 1.2, [0.3, 1.95], 37)],
  [swingAt, seat(4.9, 0.7, 0.85, [0.45, 1.25], 46, -3)],
  [b(30, 2.8), seat(5.6, 0.9, 0.6, [0.5, 1.05], 52, -4)],
]);
/** 从她身前俯着看彩光铺出去，追着它冲到亚波伦跟前，再跟着她往后退；末尾停在蓄势那段头一镜（6-01）起的那个机位上 */
const chaseFrom = b(30, 2.68);
const chase = (t: number) => {
  const her = herAt(t), k = progress(t, chaseFrom, b(30, 3.2)), rush = k * k * (3 - 2 * k), rise = smoothstep(b(30, 2.85), b(30, 3.2), t), settle = smoothstep(b(30, 3.3), toBrace.t, t);
  const road: V3 = [lerp(sx + 0.6, px - 3, rush), py - 2.1 + 0.9 * rush, groundY + 2.7 - 0.9 * Math.sin(Math.PI * rush)], near: V3 = [her[0] - 1.75, her[1] - 0.8 + 0.25 * settle, her[2] + 1.3 - 0.15 * settle];
  return cam([...lerpV(road, near, rise)], lerpV([px - 3.5, py + 0.3, groundY + 1.3] as V3, add(her, 0, 0, 1.44 - 0.02 * settle), rise), lerp(64, 34 + 6 * settle, rise), lerp(5, -2 - settle, rise));
};

// ── 彩光 ──
/** 甩出去的彩光：刀扫到哪个方向，那个方向的光就从刀尖飞出去，贴着地往外跑。start 离她多远起、speed 每秒几格、half 左右各铺多少度、swing 从右扫到左几秒 */
export const wave = { center: [sx, sy, groundY] as V3, start: 1.75, speed: (px - sx - 1.75) / (waveHitsAt - swingAt), half: 78, swing: 0.1 } as const;
/** 正前方那一缕这一刻跑到离她多远 */
export const waveReach = (t: number) => wave.start + Math.max(0, t - swingAt) * wave.speed;

const lights = (t: number): FxLight[] => {
  const out: FxLight[] = [], since = t - catchAt, flown = t - swingAt;
  const hue = (x: number) => '#' + spectrum(x).map((c) => Math.round(120 + 135 * clamp01(c)).toString(16).padStart(2, '0')).join('');
  if (t >= backAt && t < b(31)) out.push({ at: add(foot, 1.1, -0.5, 2.1), color: '#a9dcff', intensity: 9 + 45 * (since >= 0 ? Math.exp(-since * 14) : 0), distance: 9 });
  if (flown > 0 && flown < 0.6) for (const deg of [-42, 6]) { const at = around(deg, waveReach(t) + 0.8, 0.9); out.push({ at: add(foot, ...at), color: hue((t * 3 + deg / 90) % 1), intensity: 26 * smoothstep(0, 0.04, flown) * Math.exp(-flown * 3), distance: 10 }); }
  // 彩光从亚波伦脚下掀起来，照在她脸上；下一段同一个机位接着拍，到那边再淡掉
  const under = t - waveHitsAt, left = 1 - smoothstep(b(31), b(31, 0.5), t);
  if (under > -0.02 && left > 0) { const her = herAt(t); for (const [k, x, y, z] of [[0, -1.3, -1, 0.5], [0.45, -1.1, 0.9, 1.7]] as const) out.push({ at: add(her, x, y, z), color: hue((under * 2.6 + 0.1 + k) % 1), intensity: (5 + 20 * Math.exp(-Math.max(0, under) * 5)) * left, distance: 6 }); }
  return out;
};

export const catchBlade: Act = {
  name: '接刀', from: starts.catchBlade, to: starts.brace,
  fox: {
    at: foxAt,
    poses: [key(b(26), reaching), key(catchAt, reaching), key(catchAt + 0.045, caught, 'snap'), key(resumed - 0.03, caught), key(swingAt - 0.055, drawn, 'inOut'), key(swingAt, across, 'in'), key(swingAt + 0.055, swept, 'out'), key(b(30, 3.6), swept)],
    faces: [{ t: b(26), face: 'smug' }, { t: catchAt, face: 'fierce', sec: 0.05 }, { t: catchAt + 0.12, face: 'shout', sec: 0.05 }],
    gear: (t) => (t < catchAt ? { hold: 'none', weapon: 'dual', sheaths: false } : { hold: 'R', weapon: 'infinity', sheaths: true }),
    yaw: () => -90,
    trails: [{ hand: 'R', from: swingAt - 0.03, to: swingAt + 0.06, color: '#8fe6ff', weapon: 'infinity' }],
  },
  her: {
    at: herAt, bars: [bar(29, 0, '悬停', 0.3), { start: waveHitsAt + 0.02, dest: waveHitsAt + 0.14, pose: '后仰闪' }],
    faces: [{ t: b(26), face: 'calm' }, { t: waveHitsAt + 0.02, face: 'shock', sec: 0.06 }],
  },
  stops: [[catchAt, hold]],
  shots: [{ name: '5-04甲', from: b(26), cam: catching }, { name: '5-04乙', from: chaseFrom, cam: chase }],
  impacts: [{ sec: catchAt, strength: 0.016, dir: [-1, 0.5, 0.2] }, { sec: swingAt, strength: 0.012, dir: [0.2, 1, 0] }, { sec: waveHitsAt, strength: 0.016, dir: [1, 0, 0.4] }],
  starbursts: [
    { sec: catchAt, at: hand, strength: 0.2, color: [0.62, 0.9, 1], seed: 3060 },
    // 刀尖擦着基岩过去，溅一溜金火星
    { sec: swingAt, at: add(foot, 1.72, -0.24, 0.04), dir: [0.5, 1, 0.45], strength: 0.36, seed: 3062 },
  ],
  shocks: [{ at: hand, sec: catchAt, radius: 3, strength: 0.8, maxScreen: 0.6 }],
  puffs: dustRing({ sec: catchAt + 0.02, at: foot, radius: 2.6, height: 0.5, count: 26, floor: groundY, seed: 3061 }),
  // 彩光一路掀过去：正前方一溜，左右各偏开一溜
  gusts: [
    { sec: catchAt, at: foot, radius: 7, power: 1, kind: 'ring' },
    ...row(6, (i) => row(3, (j) => { const deg = (j - 1) * 34, r = 2 + i * 2.9, [x, y] = around(deg, r), d = around(deg, 1); return { sec: swingAt + (r - wave.start) / wave.speed, at: add(foot, x, y, 0), radius: 3.6, power: 1.5, kind: 'wake' as const, dir: [d[0], d[1], 0.35] as V3 }; })).flat(),
  ],
  marks: row(3, (j) => { const d = around((j - 1) * 34, 1); return { sec: swingAt + 0.08, at: add(foot, d[0] * 9, d[1] * 9, 0), kind: 'sweep' as const, size: 7, dir: d, seed: 3070 + j }; }),
  wind: (t) => { const since = t - catchAt, gust = since < 0 ? 0 : Math.exp(-since * 7); return [-0.8 - 20 * gust, 0.5, 5 * smoothstep(backAt - 0.1, backAt + 0.05, t) * (since < 0 ? 1 : Math.exp(-since * 3))]; },
  lights,
};
