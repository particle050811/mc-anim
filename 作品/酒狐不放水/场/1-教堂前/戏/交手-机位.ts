// 交手这一段的镜头（纯函数）：每镜一个 from，画到下一镜为止。切在动作上：上一镜刀刚要到，下一镜正好打中。
// 朝向的规矩见 交手-走位.ts：大多在南边往北看，翻过头顶以前酒狐在画面右边，以后在左边。
import type { V3 } from '@engine/core/坐标.ts';
import { easeInOutCubic, easeOutCubic, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { b } from './交接.ts';
import { cue, fireAt, fireFrom, fireTo, foxAt as foxPath, herAt as herPath, pillarSpots, stops } from './交手-走位.ts';
import { actionClock, add, axes, cam, followed, groundY, mix, progress, spline } from './小工具.ts';
import type { Shot } from './类型.ts';

const g = groundY;
/** 打中定住的那几帧，跟着人的镜头也一起定住 */
const clock = actionClock(stops), foxAt = (t: number): V3 => foxPath(clock(t)), herAt = (t: number): V3 => herPath(clock(t));
/** 两头慢中间快地走到几成 */
const eased = (t: number, t0: number, t1: number) => smoothstep01(progress(t, t0, t1));
/** 史蒂夫脸上抬起来、出门、擦着她肩膀过去；火球出手以后改成跟着火球 */
const rush = spline([
  [0, cam([44.16, -36.5, 10.32], [43.62, -37.5, 9.36], 44)], [0.28, cam([44.12, -36.62, 10.3], [43.6, -38, 9.42], 45)], [0.62, cam([43.7, -41, 10.35], [43.5, -56, 10.5], 58)], [0.95, cam([43.6, -55, 10.6], [43.5, -72, 10.7], 68)],
  [1.35, cam([43.5, -74.5, 10.6], [43.5, -95, 10.2], 70)], [1.6, cam([42.6, -90.5, 10.2], [43.6, -104, 9.6], 62)], [cue.fire + 0.02, cam([41.7, -99.2, 10.6], [45.6, -116, 9.2], 56)],
]);
/** 镜头还在教堂里几成：屋里那套灯跟着暗下去，出了正门只剩外面的天光，不会在半路上跳一下 */
export const indoorAt = (t: number) => 1 - eased(t, 1.06, 1.44);
const [fireDir, fireSide] = axes(fireFrom, fireTo);
const chase = (t: number) => {
  const p = fireAt(Math.min(t, cue.split)), f = foxAt(t), after = Math.max(0, t - cue.split), near = eased(t, cue.fire + 0.1, cue.split), back = 3.9;
  const eye = after > 0 ? mix(fireAt(cue.split), add(f, 0, 0, 1.35), Math.min(1, after / 0.12)) : p, gap = after > 0 ? lerp(back, 3.1, Math.min(1, after / 0.12)) : back;
  return cam([eye[0] - fireDir[0] * gap + fireSide[0] * lerp(-1.4, -0.5, near), eye[1] - fireDir[1] * gap + fireSide[1] * lerp(-1.4, -0.5, near), lerp(p[2] + 0.5, g + 0.8, near)], [lerp(p[0], f[0], near), lerp(p[1] - 6, f[1], near), lerp(p[2] - 0.6, g + 1.3, near)], lerp(58, 54, near), -4 * near);
};

export const shots: readonly Shot[] = [
  { name: '1-01 出门追火球', from: 0, cam: (t) => (t < cue.fire ? rush(t) : (() => { const k = eased(t, cue.fire, cue.fire + 0.16), a = rush(Math.min(t, cue.fire + 0.02)), c = chase(t); return { ...c, pos: mix(a.pos, c.pos, k), tgt: mix(a.tgt, c.tgt, k), roll: (c.roll ?? 0) * k }; })()) },
  { name: '1-02 肩后拨剑', from: cue.split + 0.22, cam: (t) => { const f = followed(foxAt, t, 0.1), her = followed(herAt, t, 0.1), [d, r] = axes(f, her); return cam([f[0] - d[0] * 4.1 - r[0] * 1.15, f[1] - d[1] * 4.1 - r[1] * 1.15, g + 1.25], add(mix(f, her, 0.3), 0, 0, 1.2), 38, 4); } },
  { name: '1-03 抽回去', from: b(1, 2.08), cam: (t) => { const f = followed(foxAt, t, 0.12), k = progress(t, b(1, 2.08), b(1, 3.2)); return cam([f[0] - 3 + 0.5 * k, f[1] - 1.8 - 0.3 * k, g + 0.75], add(f, 0.1, 0.1, 1.05), 48, -5); } },
  { name: '1-04 她肩后', from: b(1, 3.2), cam: (t) => { const her = followed(herAt, t, 0.14), f = followed(foxAt, t, 0.14), [d, r] = axes(her, f); return cam([her[0] - d[0] * 7.4 + r[0] * 1.7, her[1] - d[1] * 7.4 + r[1] * 1.7, g + 1.75], [lerp(her[0], f[0], 0.5) + r[0] * 0.5, lerp(her[1], f[1], 0.5) + r[1] * 0.5, g + 1.35], 20, -3); } },
  { name: '1-05 贴地滑铲', from: b(2, 0.58), cam: (t) => { const f = followed(foxAt, t, 0.08), k = progress(t, b(2, 0.58), b(2, 1.84)); return cam([f[0] - 1.3 + 0.7 * k, f[1] - 2.45, g + 0.42], add(f, -0.35, 0.1, 0.72), 58, 5); } },
  { name: '1-06 居合、燕返、平突', from: b(2, 1.84), cam: (t) => { const c = mix(followed(foxAt, t, 0.12), followed(herAt, t, 0.12), 0.5), k = progress(t, b(2, 1.84), b(2, 3.36)); return cam([c[0] + 0.7 - 1.3 * k, c[1] - 3.35, g + 0.7 + 0.2 * k], add(c, 0, 0, 1.12), 50, -5 + 8 * k); } },
  { name: '1-07 蛛腿连刺', from: b(2, 3.36), cam: (t) => { const f = followed(foxAt, t, 0.12), her = followed(herAt, t, 0.12), [d, r] = axes(her, f), k = progress(t, b(2, 3.36), b(3, 1.25)); return cam([her[0] - d[0] * (0.7 - 0.5 * k) + r[0] * (1.55 + 0.5 * k), her[1] - d[1] * (0.7 - 0.5 * k) + r[1] * (1.55 + 0.5 * k), g + 1.55 - 0.75 * k], add(mix(her, f, 0.86), 0, 0.1, 1.15), 54, 5 - 9 * k); } },
  { name: '1-08 翻过头顶、背后一刀', from: b(3, 1.25), cam: (t) => {
    const f = followed(foxAt, t, 0.1, -Infinity, cue.blast - 0.05), her = followed(herAt, t, 0.1), c = mix(f, her, 0.5), k = eased(t, b(3, 1.4), cue.backCut), a = lerp(-98, -52, k) * (Math.PI / 180), r = lerp(4.1, 3.6, k);
    return cam([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, g + lerp(0.6, 1.05, k)], [c[0], c[1], g + 1.2 + Math.max(0, f[2] - g) * 0.42], 54, lerp(-4, 4, k));
  } },
  { name: '1-09 一掌推飞', from: cue.blast - 0.05, cam: (t) => { const f = foxAt(t), k = eased(t, cue.blast + 0.02, cue.blast + 0.13); return cam(mix([16.6, -122.1, g + 0.85], add(f, 2.5, -1.45, 0.75), k), mix([16.3, -118.45, g + 1.45], add(f, -0.05, 0, 1.12), k), lerp(50, 56, k), -5 + 9 * k); } },
  { name: '1-10 拄杖', from: cue.stomp - 0.16, cam: (t) => { const k = easeOutCubic(progress(t, cue.stomp, cue.stomp + 0.2)); return cam([13.1 - 0.4 * k, -119.7, g + 0.45], [16.5, -118.3, g + 1.45], 52, 3); } },
  { name: '1-11 从脚底下顶起来', from: cue.stomp + 0.045, cam: (t) => { const f = followed(foxAt, t, 0.05), k = eased(t, cue.launch + 0.06, cue.clang - 0.12), late = followed(foxAt, t - 0.05, 0.05); return cam([f[0] + 2.4 + 0.2 * k, -119.8 - 0.9 * k, Math.max(g + 0.6, lerp(late[2] + 0.75, f[2] + 1.1, k))], [f[0] + 0.1, f[1], f[2] + lerp(0.95, 1.1, k)], 52, 5); } },
  // 从高一点的地方正对着她的脸：刀砍在帽子上眼皮都不抬，两条紫线从画面底下两边汇到她胸口；人弹开以后甩过去看酒狐的脸
  { name: '1-12 当的一声、看懂了', from: cue.clang - 0.1, cam: (t) => {
    const f = foxAt(Math.max(t, cue.clang)), k = eased(t, cue.clang + 0.13, cue.clang + 0.27), close = progress(t, cue.clang + 0.27, cue.pillarA - 0.19);
    return cam([lerp(12.2, 13.5 + 0.25 * close, k), lerp(-117.9, -120.75 - 0.15 * close, k), g + lerp(2.35, 1.3, k)], [lerp(16.1, f[0], k), lerp(-118.95, f[1], k), lerp(g + 1.62, f[2] + lerp(1.2, 0.95, close), k)], lerp(45, 42, k), lerp(-3, 4, k));
  } },
  // 迎着她的刀：人从柱子左后方冲过来，一刀斩穿，停在镜头跟前，柱子在她背后往下滑
  { name: '1-13 一闪断柱', from: cue.pillarA - 0.19, cam: (t) => { const k = eased(t, cue.pillarA - 0.02, cue.pillarA + 0.14); return cam([0.8 - 0.3 * k, -127.35 - 0.2 * k, g + 0.6], mix([7, -125.6, g + 1.35], [4.5, -127.35, g + 1.15], k), lerp(31, 50, eased(t, cue.pillarA - 0.17, cue.pillarA + 0.02)), -4 + 7 * k); } },
  // 从第二根柱子后面往回看：人横成一条线，刀尖冲着镜头捅穿过来
  { name: '1-14 突刺穿柱', from: cue.pillarA + 0.19, cam: (t) => { const f = foxAt(t), k = eased(t, cue.pillarB - 0.05, cue.pillarB + 0.12); return cam([1.95 + 0.2 * k, -114.5, g + lerp(0.75, 1.2, k)], [lerp(2.55, f[0] + 0.6, k * 0.6), lerp(-119.5, -117, k), g + lerp(1.6, 2.3, k)], lerp(35, 58, eased(t, cue.pillarA + 0.2, cue.pillarB - 0.02)), 4 - 8 * k); } },
  { name: '1-15 十字刀气', from: cue.pillarB + 0.1, cam: (t) => { const f = followed(foxAt, t, 0.08), k = progress(t, cue.pillarB + 0.1, cue.waves[1] + 0.04); return cam([f[0] + 2.9 + 0.5 * k, f[1] - 1.5, g + 0.7], add(f, 0.1, 0, 1.15), 52, -5); } },
  // 藏在第三根柱子后面看十字刀气飞过来；炸开那一下从碎块旁边冲过去，停在她脸前
  { name: '1-16 从柱子后面冲到她脸前', from: cue.waves[1] + 0.04, cam: (t) => {
    const [cx, cy] = pillarSpots.c, k = easeInOutCubic(progress(t, cue.pillarC + 0.01, cue.pillarC + 0.15)), late = progress(t, cue.pillarC + 0.15, cue.ascend + 0.05), her = herAt(t);
    return cam([lerp(cx + 4.6, 21.3 - 0.8 * late, k), cy - 0.2 + 1.7 * Math.sin(Math.PI * Math.min(1, k)) + 0.5 * k, g + lerp(1.35, 1.5, k)], [her[0], her[1] + 0.3, her[2] + 1.52], lerp(38, 28, k), -4 * k);
  } },
  // 她在半空、酒狐在地上，中间隔着血条：两个人一左一右错开
  { name: '1-17 雨', from: cue.ascend + 0.05, cam: (t) => {
    const f = followed(foxAt, t, 0.1), her = add(followed(herAt, t, 0.1), 0, 0, 1), [d, r] = axes(f, her), eye: V3 = [f[0] - d[0] * 3 + r[0] * 2.5, f[1] - d[1] * 3 + r[1] * 2.5, g + 0.5];
    const yaw = Math.atan2(her[1] - eye[1], her[0] - eye[0]) + (15 * Math.PI) / 180, pitch = Math.atan2(her[2] - eye[2], Math.hypot(her[0] - eye[0], her[1] - eye[1])) - (10.5 * Math.PI) / 180;
    return cam(eye, add(eye, Math.cos(yaw) * Math.cos(pitch) * 5, Math.sin(yaw) * Math.cos(pitch) * 5, Math.sin(pitch) * 5), 62, -6);
  } },
  { name: '1-18 踩着流星', from: cue.leap - 0.02, cam: (t) => { const f = followed(foxAt, t, 0.1), k = progress(t, cue.leap, b(6, 1.4)); return cam([f[0] + 1.65 + 0.8 * k, f[1] - 2.35 + 0.4 * k, f[2] + 1.4 - 0.5 * k], add(f, 0.12, 0.1, 1.12), 58, 9 - 15 * k); } },
  { name: '1-19 越过她头顶、举刀', from: b(6, 1.4), cam: (t) => {
    const f = followed(foxAt, t, 0.08), her = followed(herAt, t, 0.16), k = eased(t, b(6, 1.7), b(6, 2.5)), low = add(her, 3.4, -4.6, 3), turn = eased(t, b(6, 2.4), b(6, 3.7));
    // 举刀那几帧人放低一点，刀尖不钻到血条后面去
    return cam(mix(low, [f[0] - 1.5 + 0.8 * turn, f[1] - 3.5 + 0.75 * turn, f[2] + 1.5 - 0.15 * turn], k), mix(add(mix(her, f, 0.5), 0, 0, 1.7), add(f, 0, 0, lerp(1.62, 1.72, turn)), k), lerp(58, 56, k), lerp(6, -5, k));
  } },
  // 劈中、跟着两个人一路往下掉、砸到地上，不切
  { name: '1-20 天上那一刀、砸地', from: cue.skyCut - 0.035, cam: (t) => {
    const f = followed(foxAt, t, 0.05), her = followed(herAt, t, 0.05), c = mix(f, her, 0.5), k = progress(t, cue.skyCut, cue.crash), low = eased(t, cue.crash - 0.22, cue.crash);
    return cam([c[0] - 3.5 - 0.3 * low, c[1] - 1.5 + 0.8 * k, c[2] + lerp(1.2 + 0.6 * k, 0.5, low)], add(c, 0, -0.25 * low, lerp(1.15, 0.95, low)), 54, -9 + 17 * k);
  } },
  // 越过酒狐肩膀往下看她的脸：咬着牙顶着刀，忽然笑一下，人就在刀底下散成烟
  { name: '1-21 压刀、化烟', from: cue.crash + 0.16, cam: (t) => { const k = progress(t, cue.crash + 0.16, cue.vanish + 0.06); return cam([42.6 + 0.06 * k, -113.12 - 0.12 * k, g + 2.05 - 0.16 * k], [43.42, -114.6, g + 0.48], 28 - 2 * k, 5 - 2 * k); } },
  { name: '1-22 砍空', from: cue.vanish + 0.06, cam: (t) => { const k = easeOutCubic(progress(t, cue.vanish + 0.06, b(8))); return cam([41.75 - 0.3 * k, -117 - 0.45 * k, g + 0.85], [43.4, -113.5, g + 1.14], 48, -3); } },
];
