// 流光带的网格（纯函数）：中心线重新取匀、连成弧，按镜头摊开成带子，一帧里所有带子写进同一批顶点（画在 流光.tsx）。
// 拐急弯：朝弯里那一侧的宽不超过弯的半径，不然里侧的边会倒着走、打成结。横着的方向是「走向 × 视线」，沿着带子抹平，不会前一段朝左后一段朝右。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, lerp, lerpV, smoothstep } from '@engine/core/数学.ts';
import { vAdd, vCross, vDot, vLen, vMad, vNorm, vScale, vSub } from '@库/特效/向量.ts';
import type { Ribbon, RibbonLook, Veil } from './流光项.ts';

/** 各质感在着色器里的号；笔触图横着铺一张多长（格）；默认流速（格/秒）；只给一个宽时沿带子（0 尾、1 头）怎么收 */
export const looks: Record<RibbonLook, { id: number; tile: number; flow: number; shape: (u: number) => number }> = {
  blade: { id: 0, tile: 9, flow: 5, shape: (u) => (u < 0.68 ? Math.sin((u / 0.68) * (Math.PI / 2)) ** 0.85 : Math.sqrt(Math.max(0, 1 - ((u - 0.68) / 0.32) ** 2))) },
  wind: { id: 1, tile: 7, flow: 3, shape: (u) => Math.max(0, Math.sin(Math.PI * u)) ** 0.7 },
  comet: { id: 2, tile: 10, flow: 16, shape: (u) => 0.1 + 0.9 * u ** 0.85 },
  fire: { id: 3, tile: 5.5, flow: 9, shape: (u) => 0.12 + 0.88 * u ** 0.7 },
  beam: { id: 4, tile: 12, flow: 10, shape: (u) => Math.max(0, Math.sin(Math.PI * u)) ** 0.45 },
  bolt: { id: 5, tile: 3, flow: 0, shape: (u) => 1 - 0.75 * u },
};
/** 网格比带子的标称宽度宽这么多倍：边外面还有散开的细丝和一圈光 */
export const margin = 1.35;

/** 贴着地走的带子：埋到 floor 以下的一截收成零宽。柔光那一遍不认地面，留着会透出一层虚影 */
export const grounded = (floor: number, path: readonly V3[], width: (k: number) => number): { path: V3[]; width: number[] } => ({ path: path.map((p): V3 => [p[0], p[1], Math.max(floor, p[2])]), width: path.map((p, k) => width(k) * smoothstep(-0.35, 0, p[2] - floor)) });

/** 一条带子里和镜头无关的部分：取匀了的点、每点的半宽和摊开的方向、离尾巴多远 */
export type Strip = { ribbon: Ribbon; points: readonly V3[]; half: readonly number[]; spread: readonly V3[] | null; along: readonly number[]; length: number; widest: number; phase: number };
const fract = (x: number) => x - Math.floor(x);
const row = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

/** 在一串数（向量）里按小数序号取 */
const pickAt = <T,>(list: readonly T[], x: number, mix: (a: T, b: T, k: number) => T): T => {
  const i = clamp(Math.floor(x), 0, list.length - 1), j = Math.min(list.length - 1, i + 1);
  return i === j ? list[i]! : mix(list[i]!, list[j]!, x - i);
};
/** 带子上的一个点：在哪、落在原来第几个点之间。用类造，不写字面量：头一个点的序号总是整数、后面是小数，渲染页的 V8 会在迁移样板对象时崩（@库/特效/光片项.ts） */
class Knot {
  readonly p: V3;
  readonly order: number;
  /** 离头多远（格） */
  readonly s: number;
  constructor(p: V3, order: number, s: number) { this.p = p; this.order = order; this.s = s; }
}
/** 把稀的点连成细折线：过每个点，切线按前后两段的长短加权，点疏密不匀也不会绕圈；straight 直着连（黑电要棱角）。order 是它落在原来第几个点之间 */
const thread = (path: readonly V3[], straight: boolean): Knot[] => {
  const kept: number[] = [];
  path.forEach((p, i) => { if (!kept.length || vLen(vSub(p, path[kept[kept.length - 1]!]!)) > 1e-4) kept.push(i); });
  if (kept.length < 2) return [];
  const at = (i: number) => path[kept[i]!]!, chord = row(kept.length - 1, (i) => vLen(vSub(at(i + 1), at(i))));
  const tangent = kept.map((_, i): V3 => {
    const h0 = chord[i - 1], h1 = chord[i], before = h0 && vScale(vSub(at(i), at(i - 1)), 1 / h0), after = h1 && vScale(vSub(at(i + 1), at(i)), 1 / h1);
    return !before ? (after as V3) : !after ? before : vScale(vAdd(vScale(before, h1!), vScale(after, h0!)), 1 / (h0! + h1!));
  });
  const subs = straight ? 3 : 8, out = [new Knot(at(0), kept[0]!, 0)];
  chord.forEach((h, i) => {
    for (let j = 1; j <= subs; j++) {
      const t = j / subs, t2 = t * t, t3 = t2 * t, p = at(i), q = at(i + 1), a = tangent[i]!, b = tangent[i + 1]!;
      const point = straight ? lerpV(p, q, t) : (row(3, (k) => (2 * t3 - 3 * t2 + 1) * p[k]! + (t3 - 2 * t2 + t) * h * a[k]! + (3 * t2 - 2 * t3) * q[k]! + (t3 - t2) * h * b[k]!) as V3);
      out.push(new Knot(point, lerp(kept[i]!, kept[i + 1]!, t), 0));
    }
  });
  return out;
};
export const layStrip = (ribbon: Ribbon, sec: number): Strip | null => {
  const { look, width, spread, burn = 0, seed = 0 } = ribbon, { tile, flow, shape } = looks[look], straight = look === 'bolt';
  const widest = typeof width === 'number' ? width : Math.max(...width);
  if (ribbon.alpha <= 0.002 || burn >= 1 || widest <= 1e-4) return null;
  const fine = thread(ribbon.path, straight);
  if (!fine.length) return null;
  const run = [0];
  for (let i = 1; i < fine.length; i++) run.push(run[i - 1]! + vLen(vSub(fine[i]!.p, fine[i - 1]!.p)));
  const length = run[run.length - 1]!, count = straight ? fine.length : clamp(Math.round(Math.max(length / (0.3 * widest), ribbon.path.length * 1.5)), 22, 104) + 1;
  let j = 0;
  const nodes = row(count, (i) => {
    const s = straight ? run[i]! : (length * i) / (count - 1);
    while (j + 2 < run.length && run[j + 1]! < s) j++;
    const t = clamp01((s - run[j]!) / (run[j + 1]! - run[j]!)), a = fine[j]!, b = fine[j + 1]!;
    return new Knot(lerpV(a.p, b.p, t), lerp(a.order, b.order, t), s);
  });
  let points = nodes.map((n) => n.p);
  // 正对镜头的带子把死折抹圆一点，折返的地方才摊得开
  if (!spread && !straight) for (let pass = 0; pass < 2; pass++) points = points.map((p, i): V3 => (i && i < count - 1 ? vScale(vAdd(vAdd(points[i - 1]!, points[i + 1]!), vScale(p, 2)), 0.25) : p));
  return {
    ribbon, points, length, widest,
    along: nodes.map((n) => n.s),
    // 烧掉的那截不画，尾巴的尖跟着往前挪
    half: nodes.map((n) => (typeof width === 'number' ? width * shape(clamp01((n.s / length - burn * 0.6) / (1 - burn * 0.6))) : pickAt(width, n.order, lerp))),
    spread: spread ? nodes.map((n) => vNorm(typeof spread[0] === 'number' ? (spread as V3) : pickAt(spread as readonly V3[], n.order, lerpV))) : null,
    phase: fract(((ribbon.flow ?? flow) * sec) / tile) - fract(seed * 0.6180339),
  };
};

/** 一条带子对着镜头 eye 怎么摊：每点横着的方向、往两边各能摊多宽、刀光锋利的那条边在哪侧（−1～1，直的带子是 0，两边一样） */
export const unfold = (s: Strip, eye: V3): { side: V3[]; left: number[]; right: number[]; lean: number } => {
  const { points: p, spread } = s, n = p.length, last = n - 1;
  const view = p.map((q) => vNorm(vSub(q, eye)));
  const raw = p.map((_, i) => vCross(vNorm(vSub(p[Math.min(last, i + 1)]!, p[Math.max(0, i - 1)]!)), view[i]!));
  const side: V3[] = [];
  raw.forEach((own, i) => {
    let sum: V3 = [0, 0, 0];
    for (let j = -2; j <= 2; j++) sum = vMad(sum, raw[clamp(i + j, 0, last)]!, 3 - Math.abs(j));
    // 死折的地方前后抵消了，用它自己的；正对着镜头走的地方没有横向，沿用前一点的
    side.push(vNorm(vLen(sum) < 0.8 * vLen(own) ? own : sum, side[i - 1] ?? [1, 0, 0]));
  });
  // 自己给了方向的，侧过去看会薄成一条线：留一点点朝镜头的厚度
  if (spread) spread.forEach((own, i) => { const k = vDot(own, side[i]!); side[i] = vMad(own, side[i]!, 0.14 * (k < 0 ? -1 : 1) * (1 - Math.abs(k))); });
  const flat = (v: V3, i: number): V3 => (spread ? v : vMad(v, view[i]!, -vDot(v, view[i]!)));
  const left = new Array<number>(n).fill(1e9), right = new Array<number>(n).fill(1e9);
  let turn = 0;
  for (let i = 1; i < last; i++) {
    const a = flat(vSub(p[i]!, p[i - 1]!), i), b = flat(vSub(p[i + 1]!, p[i]!), i), [la, lb] = [vLen(a) || 1e-9, vLen(b) || 1e-9];
    const bend = (2 * vDot(vSub(vScale(b, 1 / lb), vScale(a, 1 / la)), side[i]!)) / (la + lb);
    if (bend > 1e-6) right[i] = 0.92 / bend; else if (bend < -1e-6) left[i] = -0.92 / bend;
    turn += (vDot(vSub(b, a), side[i]!) * last) / s.length;
  }
  // 离弯越远放得越开：宽沿带子变得不比走得快，边就不会倒着走
  for (const limit of [left, right]) {
    const step = (i: number) => vLen(flat(vSub(p[i]!, p[i - 1]!), i));
    for (let i = 1; i < n; i++) limit[i] = Math.min(limit[i]!, limit[i - 1]! + step(i));
    for (let i = last - 1; i >= 0; i--) limit[i] = Math.min(limit[i]!, limit[i + 1]! + step(i + 1));
  }
  return { side, left, right, lean: s.ribbon.look !== 'blade' ? 0 : spread ? 1 : clamp(-turn / 0.35, -1, 1) };
};

/** 带子横着分几条边 */
const columns = [-1, -0.5, 0, 0.5, 1] as const;
/** 每个顶点的几组数：中心、摊开的位移、[离头多远, 走到几成, 横着的位置, 种子]、[质感, 透明度, 最宽处的半宽, 全长]、[纹流到哪, 烧掉几成, 锋利边偏向, 柔光几成]、三个颜色 */
export const attributeSizes = { position: 3, aOff: 3, aRib: 4, aLook: 4, aFlow: 4, aCore: 3, aBody: 3, aEdge: 3 } as const;
export type StripBuffers = Record<keyof typeof attributeSizes, Float32Array> & { index: Uint32Array };
export const vertexCount = (strips: readonly Strip[]) => strips.reduce((n, s) => n + s.points.length * columns.length, 0);
export const stripBuffers = (vertices: number): StripBuffers => ({
  ...(Object.fromEntries(Object.entries(attributeSizes).map(([k, size]) => [k, new Float32Array(vertices * size)])) as Record<keyof typeof attributeSizes, Float32Array>),
  index: new Uint32Array(Math.ceil(vertices / columns.length) * (columns.length - 1) * 6),
});

/** 对着那个人：透明度乘几成（挡在前面的淡）、颜色乘几成（绕到后面的暗）、柔光乘几成（正对着他的不加：柔光没有深度，后面的光会盖到脸上） */
const veiled = (p: V3, eye: V3, { at, radius, keep = 0.25, back = 1 }: Veil): readonly [alpha: number, shade: number, glow: number] => {
  const to = vSub(at, eye), far = vLen(to), axis = vScale(to, 1 / (far || 1)), v = vSub(p, eye), depth = vDot(v, axis), nearer = (far - depth) / radius;
  const off = depth < 0.05 ? 0 : vLen(vMad(vScale(v, far / depth), axis, -far));
  const over = 1 - smoothstep(0.55, 1.05, off / radius);
  return [1 - (1 - keep) * smoothstep(0.05, 0.5, nearer) * over, 1 - (1 - back) * smoothstep(-0.2, 1.1, -nearer), 1 - 0.85 * over];
};
/** 把带子写进顶点数组，远的先写。eye 是镜头在哪（场景坐标）。返回用了几个索引 */
export const writeStrips = (strips: readonly Strip[], eye: V3, out: StripBuffers): number => {
  const sorted = strips.map((s, i) => ({ s, i, far: vLen(vSub(s.points[s.points.length >> 1]!, eye)) - (s.ribbon.lift ?? 0) })).sort((a, b) => b.far - a.far || a.i - b.i);
  let v = 0, m = 0;
  for (const { s } of sorted) {
    const r = s.ribbon, veils = r.veil ? [r.veil].flat() as Veil[] : [], { side, left, right, lean } = unfold(s, eye), seed = fract((r.seed ?? 0) * 0.754877);
    s.points.forEach((p, i) => {
      const wide = s.half[i]! * margin, [clear, shade, halo] = veils.reduce(([a, b, c], one) => { const [x, y, z] = veiled(p, eye, one); return [a * x, b * y, c * z]; }, [1, 1, 1]);
      columns.forEach((across, c) => {
        out.position.set(p, 3 * v);
        out.aOff.set(vScale(side[i]!, across < 0 ? -Math.min(wide, left[i]!) : Math.min(wide, right[i]!)), 3 * v);
        out.aRib.set([s.length - s.along[i]!, s.along[i]! / s.length, across * margin, seed], 4 * v);
        out.aLook.set([looks[r.look].id, r.alpha * clear, s.widest, s.length], 4 * v);
        out.aFlow.set([s.phase, r.burn ?? 0, lean, (r.glow ?? 1) * halo], 4 * v);
        out.aCore.set(vScale(r.core, shade), 3 * v); out.aBody.set(vScale(r.body, shade), 3 * v); out.aEdge.set(vScale(r.edge, shade), 3 * v);
        if (i && c) { const q = v - columns.length; out.index.set([q - 1, q, v, q - 1, v, v - 1], m); m += 6; }
        v++;
      });
    });
  }
  return m;
};
