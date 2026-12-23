// 两个人在教堂门口的走位和每一下打中（纯数据）。时刻一律写小节、拍，换成秒用 b(小节, 拍)。站人的地面 z 7，这里的高度写离地几格，出口处加上。
// 用户在上一部定过、这里照守：打斗要每秒 20～30 格起，不回合制，不站着绕镜头；法术从杖尖出手、连着放。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, smoothstep01 } from '@engine/core/数学.ts';
import { barAt } from '../../配乐/雨爱.ts';
import { groundY, pillar } from '../../地点/教堂外/战场.ts';
import { facing, headingOf, moveTrack, type MoveKey, type PosAt } from './轨.ts';

export const b = barAt;
const lift = (keys: readonly MoveKey[]) => keys.map((k) => ({ ...k, p: [k.p[0], k.p[1], k.p[2] + groundY] as V3 }));

/** 她守着的那一点：黑曜石柱正上方 */
export const perch: V3 = [pillar.x, -pillar.z, 1.1];
const [px, py] = perch;

/** 1-04 酒狐踩着往上跳的六颗流星：第几拍踩、踩在哪（离地高度） */
export const meteorSteps: readonly { t: number; p: V3 }[] = [
  { t: b(5, 2), p: [36, -123, 4] }, { t: b(5, 3), p: [41, -127, 8.4] }, { t: b(6, 0), p: [48, -122.5, 12.6] },
  { t: b(6, 1), p: [45, -116, 16.8] }, { t: b(6, 2), p: [38.5, -117.5, 21] }, { t: b(6, 3), p: [42, -114.5, 25] },
];

/** 2-04 大远景里来回穿：第几拍穿过她、从哪个方向进（度，0 = 从西往东）、带多少俯仰 */
export const crossings = [
  { t: b(11, 2), deg: 200, tilt: 0.1 }, { t: b(11, 3), deg: 62, tilt: 0.34 }, { t: b(12, 0), deg: 305, tilt: -0.08 },
  { t: b(12, 1), deg: 140, tilt: 0.42 }, { t: b(12, 2), deg: 12, tilt: 0.05 }, { t: b(12, 3), deg: 250, tilt: 0.3 },
] as const;
/** 2-05 贴身连砍：每拍一下，站她哪一边（度）；哪几下双刀一起 */
export const closeCuts = [
  { t: b(13, 0), deg: 205 }, { t: b(13, 1), deg: 330 }, { t: b(13, 2), deg: 95 }, { t: b(13, 3), deg: 240 },
  { t: b(14, 0), deg: 20 }, { t: b(14, 1), deg: 160 }, { t: b(14, 2), deg: 285 }, { t: b(14, 3), deg: 70 },
] as const;
export const finalCross = b(15, 1);

// ── 亚波伦 ──
/** 她瞬移走、瞬移回来 */
export const vanishSec = b(7, 2.55), returnSec = b(8, 0.35);
const apollyonKeys = lift([
  { t: 0, p: [43.5, -104, 1.8] },
  { t: b(1, 0), p: [44.6, -104.6, 2.2], ease: 'smooth' },
  { t: b(1, 2), p: [50, -104, 2.6], ease: 'smooth' },
  { t: b(2, 1), p: [38.5, -105.5, 1.9], ease: 'smooth', hop: 0.8 },
  { t: b(2, 3.2), p: [43.5, -107.6, 0.4], ease: 'smooth' },
  { t: b(3, 0), p: [43.5, -107.6, 0.3], ease: 'linear' },
  { t: b(3, 1), p: [38.6, -104.4, 0.5] },
  { t: b(3, 3), p: [38.2, -103.9, 0.5], ease: 'linear' },
  { t: b(3, 3.7), p: [33.8, -100.6, 3], ease: 'fling' },
  { t: b(4, 0), p: [37.2, -103.7, 1.2] },
  { t: b(4, 1), p: [36.2, -102.4, 2.2], ease: 'smooth' },
  { t: b(5, 0), p: [38, -102.5, 7], ease: 'smooth' },
  { t: b(5, 2), p: [43.5, -108, 15.5], ease: 'smooth' },
  { t: b(6, 1), p: [40, -111.5, 17], ease: 'smooth' },
  { t: b(7, 0), p: [43.5, -112, 15.8], ease: 'smooth' },
  { t: b(7, 1), p: [43.5, -112, 15.4], ease: 'linear' },
  { t: b(7, 2), p: [43.5, -112.4, 0.1], ease: 'drop' },
  { t: vanishSec, p: [43.5, -112.4, 0.1] },
  { t: vanishSec + 0.02, p: perch, cut: true },
  { t: b(9, 2), p: perch },
  { t: b(10, 2), p: [px + 3.4, py + 2, 2.2], ease: 'smooth' },
  { t: b(11, 1), p: perch, ease: 'smooth' },
  { t: b(13, 0), p: perch },
  // 贴身挨砍的时候照样挪：不躲，慢悠悠换地方
  { t: b(13, 2), p: [px - 1.6, py + 1.6, 1.4], ease: 'smooth' },
  { t: b(14, 0), p: [px + 1.8, py + 0.9, 1], ease: 'smooth' },
  { t: b(14, 2), p: [px + 0.6, py - 1.7, 1.5], ease: 'smooth' },
  { t: b(15, 0), p: perch, ease: 'smooth' },
  { t: b(20, 0), p: perch },
  { t: b(21, 0), p: [px - 2, py + 5, 2.6], ease: 'smooth' },
  { t: b(24, 0), p: [px - 6, py + 3, 3], ease: 'smooth' },
  { t: b(25, 0), p: [px - 2, py - 6, 2.4], ease: 'smooth' },
  { t: b(26, 0), p: [px + 2, py + 2, 2.2], ease: 'smooth' },
  { t: b(28, 0), p: [px - 1, py - 3, 2.8], ease: 'smooth' },
  { t: b(30, 2), p: [px, py, 2], ease: 'smooth' },
  // 第一次往后退
  { t: b(31, 0), p: [px + 5, py, 3.4], ease: 'fling' },
  { t: b(32, 0), p: [px + 5.6, py, 3.8], ease: 'smooth' },
  { t: b(33, 0), p: [px + 5.6, py, 3.8] },
  { t: b(33, 1.2), p: [px + 6.4, py, 4.4], ease: 'fling' },
  { t: b(35, 2), p: [px + 6.4, py + 1.4, 4.2], ease: 'smooth' },
  { t: b(36, 1), p: [px + 5.2, py + 6.6, 0.12], ease: 'drop' },
  { t: b(41, 0), p: [px + 5.2, py + 6.6, 0.12] },
]);
export const apollyonCuts = [vanishSec + 0.02];
export const apollyonAt: PosAt = moveTrack(apollyonKeys);

// ── 酒狐 ──
const around = (deg: number, r: number, h = 0): V3 => {
  const a = (deg * Math.PI) / 180;
  return [Math.cos(a) * r, Math.sin(a) * r, h];
};
const crossingDir = (c: { deg: number; tilt: number }): V3 => {
  const a = (c.deg * Math.PI) / 180, k = Math.cos(c.tilt);
  return [Math.cos(a) * k, Math.sin(a) * k, -Math.sin(c.tilt)];
};
const foxKeys = lift([
  { t: 0, p: [35, -171, 0] },
  { t: b(0, 1), p: [35, -171, 0] },
  { t: b(1, 0), p: [40, -138, 0], ease: 'dash' },
  { t: b(1, 1), p: [31, -133, 0], bow: 1.4 },
  { t: b(1, 2), p: [34, -126.5, 0], ease: 'linear', bow: -1 },
  { t: b(1, 3), p: [46.5, -124.5, 0], bow: -1.6 },
  { t: b(2, 0), p: [53, -119.5, 0], ease: 'linear' },
  { t: b(2, 1), p: [60, -111.5, 0], ease: 'linear', bow: -1 },
  { t: b(2, 2), p: [54.5, -103, 2.6], ease: 'linear', bow: -1.4 },
  { t: b(2, 3), p: [50, -101.6, 4.4], ease: 'smooth' },
  { t: b(3, 0), p: [44.9, -107.1, 0], ease: 'drop' },
  { t: b(3, 1), p: [44.5, -107, 0], ease: 'fling' },
  { t: b(3, 2.7), p: [39.5, -104.6, 0] },
  { t: b(3, 3.6), p: [37.4, -103, 0.5], ease: 'fling' },
  { t: b(4, 0), p: [38.5, -104.6, 0.2], ease: 'smooth' },
  { t: b(4, 2), p: [46.5, -118.5, 0], ease: 'fling', hop: 2.4 },
  { t: b(4, 3.4), p: [47.3, -120, 0], ease: 'fling' },
  { t: b(5, 1), p: [43, -130, 0], bow: 1.4 },
  ...meteorSteps.map((m): MoveKey => ({ t: m.t, p: m.p, ease: 'smooth', hop: 1.1 })),
  { t: b(7, 0), p: [43.4, -112.5, 28], ease: 'fling', hop: 0.6 },
  { t: b(7, 1), p: [43.5, -113, 16.4], ease: 'drop' },
  { t: b(7, 2), p: [43.5, -113.4, 0], ease: 'drop' },
  { t: b(7, 3), p: [43.6, -112.6, 0], ease: 'fling' },
  { t: b(8, 2), p: [42.8, -114, 0], ease: 'smooth' },
  { t: b(9, 0), p: [40, -116.5, 0] },
  { t: b(10, 0), p: [40, -116.5, 0] },
  { t: b(10, 1), p: [28, -121, 0], bow: 2 },
  { t: b(10, 2), p: [25.5, -133, 0.2], ease: 'linear', bow: 1.5 },
  { t: b(10, 3), p: [34, -141.5, 0.8], ease: 'linear', bow: 1.8 },
  { t: b(11, 1), p: [44, -139, 1.2], ease: 'linear', bow: 1.2 },
]);
const foxGround = moveTrack(foxKeys);

/** 贴身连砍：每拍正好在她身边 1.35 格，两拍中间弹出去 4 格多再扑回来 */
const closeAt: PosAt = (t) => {
  const i = Math.min(closeCuts.length - 1, Math.max(0, Math.floor((t - closeCuts[0]!.t) / (closeCuts[1]!.t - closeCuts[0]!.t))));
  const c = closeCuts[i]!, next = closeCuts[i + 1], span = closeCuts[1]!.t - c0;
  const u = Math.min(1, Math.max(0, (t - c.t) / span)), out = Math.sin(Math.PI * u) ** 0.8;
  const turn = next ? ((((next.deg - c.deg + 540) % 360) + 360) % 360) - 180 : 0, deg = c.deg + turn * u * u * (3 - 2 * u), her = apollyonAt(t);
  const o = around(deg, 1.35 + 3.4 * out);
  return [her[0] + o[0], her[1] + o[1], groundY + 0.2 + 1.3 * out];
};
const c0 = closeCuts[0]!.t;

/** 大远景：每拍穿过她一次，两次之间甩一个大弯，速度六七十米每秒 */
const crossAt: PosAt = (t) => {
  let i = 0;
  while (i + 1 < crossings.length && crossings[i + 1]!.t <= t) i++;
  const c = crossings[i]!, next = crossings[i + 1], end = next?.t ?? c0, u = Math.min(1, Math.max(0, (t - c.t) / (end - c.t)));
  const d0 = crossingDir(c), last = around(closeCuts[0]!.deg, 1.35), d1 = next ? crossingDir(next) : ([-last[0] / 1.35, -last[1] / 1.35, 0] as V3);
  const her0 = apollyonAt(c.t), her1 = apollyonAt(end), reach = 21, k = 1 - u;
  const mix = (j: 0 | 1 | 2) => {
    const p0 = her0[j] + (j === 2 ? 0.9 : 0), p3 = next ? her1[j] + (j === 2 ? 0.9 : 0) : her1[j] + (j === 2 ? groundY + 0.2 - her1[2] : last[j]);
    return k ** 3 * p0 + 3 * k * k * u * (p0 + d0[j] * reach) + 3 * k * u * u * (p3 - d1[j] * reach) + u ** 3 * p3;
  };
  return [mix(0), mix(1), Math.max(groundY + 0.3, mix(2))];
};

/** 2-06 以后：重斩、滑出去、停下、边躲边下单、边跑边接材料、拼刀、蓄势、出刀、收刀 */
export const slashSpot: V3 = [24.2, py, 0];
const lateKeys = lift([
  { t: b(15, 0), p: [px - 5.5, py - 2.6, 0.4], ease: 'smooth' },
  { t: finalCross, p: [px - 1.35, py - 0.5, 0.3], ease: 'dash' },
  { t: b(15, 1.5), p: [px - 1.6, py - 0.6, 0.3], ease: 'linear' },
  { t: b(16, 1), p: [36.4, -133, 0], ease: 'fling', hop: 0.5 },
  { t: b(20, 0), p: [36.4, -133, 0] },
  { t: b(20, 2), p: [30.5, -137, 0], ease: 'smooth', hop: 2.6 },
  { t: b(21, 0), p: [24.5, -133.5, 0], ease: 'smooth', hop: 1.8 },
  { t: b(21, 2), p: [21, -127, 0], ease: 'smooth', hop: 2.2 },
  { t: b(24, 0), p: [16, -148, 0], cut: true },
  { t: b(24, 2), p: [31, -156, 0], ease: 'linear', bow: -1.5 },
  { t: b(25, 0), p: [48, -153, 0], ease: 'linear', bow: -1 },
  { t: b(25, 2), p: [45, -141.5, 0], ease: 'linear', bow: -3 },
  { t: b(26, 0), p: [30, -133, 0], ease: 'linear', bow: 1 },
  { t: b(26, 2), p: [23.4, py - 0.6, 0], ease: 'fling' },
  { t: b(27, 2), p: [23.2, py + 1.6, 0], ease: 'smooth' },
  { t: b(28, 2), p: [23, py - 1.6, 0], ease: 'smooth' },
  { t: b(29, 1), p: [23.4, py - 0.4, 0], ease: 'smooth' },
  { t: b(30, 0), p: [slashSpot[0], py, 0], ease: 'smooth', hop: 0.8 },
  { t: b(41, 0), p: slashSpot },
]);
const foxLate = moveTrack(lateKeys);
export const foxAt: PosAt = (t) => (t < crossings[0]!.t ? approach(t) : t < c0 ? crossAt(t) : t < b(15, 0) ? closeAt(t) : t < b(15, 0.6) ? blend(closeEnd, foxLate(t), (t - b(15, 0)) / (b(15, 0.6) - b(15, 0))) : foxLate(t));
const closeEnd = closeAt(b(15, 0) - 1e-4);
const blend = (p: V3, q: V3, k: number): V3 => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
/** 2-03 末尾从地面路线接进穿梭：最后一拍直扑她 */
const approach: PosAt = (t) => {
  const t0 = b(11, 1), t1 = crossings[0]!.t;
  if (t <= t0) return foxGround(t);
  const k = ((t - t0) / (t1 - t0)) ** 1.3, her = apollyonAt(t1);
  return blend(foxGround(t0), [her[0], her[1], her[2] + 0.9], k);
};
export const foxCuts = [b(24, 0)];

const slashFacing = -90;
/** 被打飞、重斩后滑出去、边退边躲、绕着刀闪：脸一直冲着她，不顺着退的方向转身 */
const eyesOnHer: readonly (readonly [number, number])[] = [[b(3, 2.6), b(5, 0)], [b(7, 2), b(10, 0)], [c0, b(21, 2)], [b(26, 1), b(30, 2)]];
const foxTurn = facing(foxAt, (t) => (t >= b(29, 2) ? [200, py, groundY] : apollyonAt(t)), foxCuts, { locked: eyesOnHer });
export const foxYaw = (t: number) => (t >= b(30, 2) ? slashFacing : foxTurn(t));
/** 她一直朝着酒狐；挨了世界斩以后不再跟着转 */
export const apollyonYaw = (t: number) => {
  // 平时跟着酒狐转；双刀那一段她懒得跟，慢慢转到朝西南站着，由着酒狐在身边穿来穿去
  const lazy = smoothstep01(clamp01((t - b(11, 0)) / 0.8)) * smoothstep01(clamp01((b(15, 3) - t) / 0.7));
  let [x, y] = [0, 0];
  for (let i = -8; i <= 8; i++) {
    const s = Math.min(t + i * 0.045, b(33, 0));
    if ((s < vanishSec + 0.02) !== (t < vanishSec + 0.02)) continue;
    const p = apollyonAt(s), q = foxAt(s), d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    x += (1 - lazy) * ((q[0] - p[0]) / (d + 1.5)) - lazy * Math.cos(0.75 + 0.3 * Math.sin(s * 1.3));
    y += (1 - lazy) * ((q[1] - p[1]) / (d + 1.5)) - lazy * Math.sin(0.75 + 0.3 * Math.sin(s * 1.3));
  }
  return headingOf(x, y);
};

/** 每一下打中：谁挨打、多重、掉不掉血 */
export type Blow = { t: number; who: 'her' | 'fox' | 'both'; kind: 'clash' | 'hurt' | 'smoke'; strength: number };
export const blows: readonly Blow[] = [
  { t: b(3, 0), who: 'both', kind: 'clash', strength: 1.6 },
  { t: b(3, 3), who: 'her', kind: 'hurt', strength: 1.5 },
  { t: b(4, 0), who: 'fox', kind: 'hurt', strength: 1.7 },
  { t: b(5, 0), who: 'her', kind: 'hurt', strength: 0.9 },
  { t: b(7, 1), who: 'her', kind: 'hurt', strength: 2.2 },
  ...crossings.map((c): Blow => ({ t: c.t, who: 'her', kind: 'smoke', strength: 1.2 })),
  ...closeCuts.map((c): Blow => ({ t: c.t, who: 'her', kind: 'smoke', strength: 1 })),
  { t: finalCross, who: 'her', kind: 'smoke', strength: 2.6 },
];
/** 她的血条：前面几下真掉，柱子立起来以后一动不动，世界斩一口气见底 */
export const healthAt = (t: number) => {
  const steps: readonly (readonly [number, number])[] = [[b(3, 3), 0.93], [b(5, 0), 0.89], [b(7, 1), 0.8]];
  let v = 1;
  for (const [s, to] of steps) if (t >= s) v = to + (v - to) * Math.exp(-(t - s) * 14);
  const drain = (t - b(33, 1)) / (b(36, 0) - b(33, 1));
  return drain <= 0 ? v : Math.max(0, v * (1 - drain ** 1.4));
};
