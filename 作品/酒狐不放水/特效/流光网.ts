// 流光带的网格（纯函数）：中心线重新取匀、连成弧，按镜头摊开成带子，一帧里所有带子写进同一批顶点（画在 流光.tsx）。
// 拐急弯：朝弯里那一侧的宽不超过弯的半径，不然里侧的边会倒着走、打成结。横着的方向是「走向 × 视线」，沿着带子抹平，不会前一段朝左后一段朝右。
// 一帧几百条带子、几万个顶点，是渲染页里最费的一处：每个点、每个顶点都拆成标量直接写数组，不造小数组和闭包（造的话一帧一百多毫秒）。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, lerp, lerpV, smoothstep } from '@engine/core/数学.ts';
import { vNorm } from '@库/特效/向量.ts';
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

/**
 * 一条带子里和镜头无关的部分：取匀了的点、每点的半宽和摊开的方向、离尾巴多远。
 * 这里每帧现造的带数字的小东西都用类造，不写字面量：同一处的数字一会儿整一会儿小，渲染页的 V8 会在迁移样板对象时崩（@库/特效/光片项.ts）
 */
export class Strip {
  readonly ribbon: Ribbon;
  readonly points: readonly V3[];
  readonly along: readonly number[];
  readonly half: readonly number[];
  readonly spread: readonly V3[] | null;
  readonly length: number;
  readonly widest: number;
  readonly phase: number;
  constructor(ribbon: Ribbon, points: readonly V3[], along: readonly number[], half: readonly number[], spread: readonly V3[] | null, length: number, widest: number, phase: number) {
    this.ribbon = ribbon;
    this.points = points;
    this.along = along;
    this.half = half;
    this.spread = spread;
    this.length = length;
    this.widest = widest;
    this.phase = phase;
  }
}
const fract = (x: number) => x - Math.floor(x);

/** 在一串数（向量）里按小数序号取 */
const pickAt = <T,>(list: readonly T[], x: number, mix: (a: T, b: T, k: number) => T): T => {
  const i = clamp(Math.floor(x), 0, list.length - 1), j = Math.min(list.length - 1, i + 1);
  return i === j ? list[i]! : mix(list[i]!, list[j]!, x - i);
};
const gap = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** 反复用的草稿数组，不够长就换一个大一倍的。只在一次调用里用，不留到外面 */
class Scratch {
  data = new Float64Array(1024);
  fit(n: number) { if (this.data.length < n) this.data = new Float64Array(2 ** Math.ceil(Math.log2(n))); return this.data; }
}
/** 细折线一个点几个数：位置、它落在原来第几个点之间 */
const knotSize = 4;
const fineRoom = new Scratch(), runRoom = new Scratch();
/** 把稀的点连成细折线写进 fineRoom，返回几个点：过每个点，切线按前后两段的长短加权，点疏密不匀也不会绕圈；straight 直着连（黑电要棱角） */
const thread = (path: readonly V3[], straight: boolean): number => {
  const kept: number[] = [];
  for (let i = 0; i < path.length; i++) if (!kept.length || gap(path[i]!, path[kept[kept.length - 1]!]!) > 1e-4) kept.push(i);
  const last = kept.length - 1;
  if (last < 1) return 0;
  const subs = straight ? 3 : 8, out = fineRoom.fit((last * subs + 1) * knotSize), first = path[kept[0]!]!;
  out[0] = first[0]; out[1] = first[1]; out[2] = first[2]; out[3] = kept[0]!;
  let w = knotSize;
  // 这一点的切线（a）、前一段的单位方向（before）和长（h0）
  let ax = 0, ay = 0, az = 0, beforeX = 0, beforeY = 0, beforeZ = 0, h0 = 0;
  for (let i = 0; i < last; i++) {
    const p = path[kept[i]!]!, q = path[kept[i + 1]!]!, h = gap(q, p), k = 1 / h;
    const dirX = (q[0] - p[0]) * k, dirY = (q[1] - p[1]) * k, dirZ = (q[2] - p[2]) * k;
    if (!i) (ax = dirX, ay = dirY, az = dirZ);
    // 后一点的切线
    let bx = dirX, by = dirY, bz = dirZ;
    if (i + 1 < last) {
      const r = path[kept[i + 2]!]!, h1 = gap(r, q), k1 = 1 / h1, both = 1 / (h + h1);
      bx = (dirX * h1 + (r[0] - q[0]) * k1 * h) * both;
      by = (dirY * h1 + (r[1] - q[1]) * k1 * h) * both;
      bz = (dirZ * h1 + (r[2] - q[2]) * k1 * h) * both;
    }
    for (let j = 1; j <= subs; j++, w += knotSize) {
      const t = j / subs;
      if (straight) {
        out[w] = p[0] + (q[0] - p[0]) * t; out[w + 1] = p[1] + (q[1] - p[1]) * t; out[w + 2] = p[2] + (q[2] - p[2]) * t;
      } else {
        const t2 = t * t, t3 = t2 * t, c0 = 2 * t3 - 3 * t2 + 1, c1 = (t3 - 2 * t2 + t) * h, c2 = 3 * t2 - 2 * t3, c3 = (t3 - t2) * h;
        out[w] = c0 * p[0] + c1 * ax + c2 * q[0] + c3 * bx; out[w + 1] = c0 * p[1] + c1 * ay + c2 * q[1] + c3 * by; out[w + 2] = c0 * p[2] + c1 * az + c2 * q[2] + c3 * bz;
      }
      out[w + 3] = lerp(kept[i]!, kept[i + 1]!, t);
    }
    ax = bx; ay = by; az = bz;
  }
  return last * subs + 1;
};
export const layStrip = (ribbon: Ribbon, sec: number): Strip | null => {
  const { look, width, spread, burn = 0, seed = 0 } = ribbon, { tile, flow, shape } = looks[look], straight = look === 'bolt';
  const widest = typeof width === 'number' ? width : Math.max(...width);
  if (ribbon.alpha <= 0.002 || burn >= 1 || widest <= 1e-4) return null;
  const knots = thread(ribbon.path, straight);
  if (!knots) return null;
  const fine = fineRoom.data, run = runRoom.fit(knots);
  run[0] = 0;
  for (let i = 1, k = knotSize; i < knots; i++, k += knotSize) run[i] = run[i - 1]! + Math.hypot(fine[k]! - fine[k - 4]!, fine[k + 1]! - fine[k - 3]!, fine[k + 2]! - fine[k - 2]!);
  const length = run[knots - 1]!, count = straight ? knots : clamp(Math.round(Math.max(length / (0.3 * widest), ribbon.path.length * 1.5)), 22, 104) + 1;
  let points: V3[] = [];
  const along: number[] = [], order: number[] = [];
  for (let i = 0, j = 0; i < count; i++) {
    const s = straight ? run[i]! : (length * i) / (count - 1);
    while (j + 2 < knots && run[j + 1]! < s) j++;
    const t = clamp01((s - run[j]!) / (run[j + 1]! - run[j]!)), a = j * knotSize, b = a + knotSize;
    points.push([fine[a]! + (fine[b]! - fine[a]!) * t, fine[a + 1]! + (fine[b + 1]! - fine[a + 1]!) * t, fine[a + 2]! + (fine[b + 2]! - fine[a + 2]!) * t]);
    order.push(lerp(fine[a + 3]!, fine[b + 3]!, t));
    along.push(s);
  }
  // 正对镜头的带子把死折抹圆一点，折返的地方才摊得开
  if (!spread && !straight) for (let pass = 0; pass < 2; pass++) {
    const from = points;
    points = from.map((p, i): V3 => {
      if (!i || i >= count - 1) return p;
      const a = from[i - 1]!, b = from[i + 1]!;
      return [(a[0] + b[0] + p[0] * 2) * 0.25, (a[1] + b[1] + p[1] * 2) * 0.25, (a[2] + b[2] + p[2] * 2) * 0.25];
    });
  }
  // 烧掉的那截不画，尾巴的尖跟着往前挪
  const half = along.map((s, i) => (typeof width === 'number' ? width * shape(clamp01((s / length - burn * 0.6) / (1 - burn * 0.6))) : pickAt(width, order[i]!, lerp)));
  const sides = spread ? order.map((at) => vNorm(typeof spread[0] === 'number' ? (spread as V3) : pickAt(spread as readonly V3[], at, lerpV))) : null;
  return new Strip(ribbon, points, along, half, sides, length, widest, fract(((ribbon.flow ?? flow) * sec) / tile) - fract(seed * 0.6180339));
};

const rawRoom = new Scratch(), viewRoom = new Scratch(), stepRoom = new Scratch();
/** 摊开的样子：每点横着的方向、往两边各能摊多宽、刀光锋利的那条边在哪侧（−1～1，直的带子是 0，两边一样） */
class Unfolded {
  readonly side: V3[];
  readonly left: number[];
  readonly right: number[];
  readonly lean: number;
  constructor(side: V3[], left: number[], right: number[], lean: number) {
    this.side = side;
    this.left = left;
    this.right = right;
    this.lean = lean;
  }
}
/** 一条带子对着镜头 eye 怎么摊 */
export const unfold = (s: Strip, eye: V3): Unfolded => {
  const { points: p, spread } = s, n = p.length, last = n - 1;
  const view = viewRoom.fit(n * 3), raw = rawRoom.fit(n * 3), step = stepRoom.fit(n);
  for (let i = 0; i < n; i++) {
    const at = p[i]!, x = at[0] - eye[0], y = at[1] - eye[1], z = at[2] - eye[2], far = Math.hypot(x, y, z), ok = far > 1e-9;
    const vx = ok ? x / far : 0, vy = ok ? y / far : 0, vz = ok ? z / far : 1;
    view[i * 3] = vx; view[i * 3 + 1] = vy; view[i * 3 + 2] = vz;
    const a = p[Math.min(last, i + 1)]!, b = p[Math.max(0, i - 1)]!, dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2], long = Math.hypot(dx, dy, dz), moves = long > 1e-9;
    const ux = moves ? dx / long : 0, uy = moves ? dy / long : 0, uz = moves ? dz / long : 1;
    raw[i * 3] = uy * vz - uz * vy; raw[i * 3 + 1] = uz * vx - ux * vz; raw[i * 3 + 2] = ux * vy - uy * vx;
  }
  const side: V3[] = [];
  let px = 1, py = 0, pz = 0;
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0, z = 0;
    for (let j = -2; j <= 2; j++) { const at = clamp(i + j, 0, last) * 3, k = 3 - Math.abs(j); x += raw[at]! * k; y += raw[at + 1]! * k; z += raw[at + 2]! * k; }
    // 死折的地方前后抵消了，用它自己的；正对着镜头走的地方没有横向，沿用前一点的
    let long = Math.hypot(x, y, z);
    const own = Math.hypot(raw[i * 3]!, raw[i * 3 + 1]!, raw[i * 3 + 2]!);
    if (long < 0.8 * own) { x = raw[i * 3]!; y = raw[i * 3 + 1]!; z = raw[i * 3 + 2]!; long = own; }
    if (long > 1e-9) { px = x / long; py = y / long; pz = z / long; }
    side.push([px, py, pz]);
  }
  // 自己给了方向的，侧过去看会薄成一条线：留一点点朝镜头的厚度
  if (spread) for (let i = 0; i < n; i++) {
    const own = spread[i]!, to = side[i]!, k = own[0] * to[0] + own[1] * to[1] + own[2] * to[2], thick = 0.14 * (k < 0 ? -1 : 1) * (1 - Math.abs(k));
    side[i] = [own[0] + to[0] * thick, own[1] + to[1] * thick, own[2] + to[2] * thick];
  }
  const left = new Array<number>(n).fill(1e9), right = new Array<number>(n).fill(1e9);
  let turn = 0;
  // 走的每一步（正对镜头的带子只看画面里的那部分）：a 是这一点前面那步、b 是后面那步，都摊到这一点的视线上
  for (let i = 1; i < n; i++) {
    const at = p[i]!, before = p[i - 1]!, vx = view[i * 3]!, vy = view[i * 3 + 1]!, vz = view[i * 3 + 2]!;
    let ax = at[0] - before[0], ay = at[1] - before[1], az = at[2] - before[2];
    if (!spread) { const k = -(ax * vx + ay * vy + az * vz); ax += vx * k; ay += vy * k; az += vz * k; }
    const long = Math.hypot(ax, ay, az);
    step[i] = long;
    if (i === last) break;
    const after = p[i + 1]!;
    let bx = after[0] - at[0], by = after[1] - at[1], bz = after[2] - at[2];
    if (!spread) { const k = -(bx * vx + by * vy + bz * vz); bx += vx * k; by += vy * k; bz += vz * k; }
    const la = long || 1e-9, lb = Math.hypot(bx, by, bz) || 1e-9, ka = 1 / la, kb = 1 / lb, to = side[i]!;
    const bend = (2 * ((bx * kb - ax * ka) * to[0] + (by * kb - ay * ka) * to[1] + (bz * kb - az * ka) * to[2])) / (la + lb);
    if (bend > 1e-6) right[i] = 0.92 / bend; else if (bend < -1e-6) left[i] = -0.92 / bend;
    turn += (((bx - ax) * to[0] + (by - ay) * to[1] + (bz - az) * to[2]) * last) / s.length;
  }
  // 离弯越远放得越开：宽沿带子变得不比走得快，边就不会倒着走
  for (const limit of [left, right]) {
    for (let i = 1; i < n; i++) limit[i] = Math.min(limit[i]!, limit[i - 1]! + step[i]!);
    for (let i = last - 1; i >= 0; i--) limit[i] = Math.min(limit[i]!, limit[i + 1]! + step[i + 1]!);
  }
  return new Unfolded(side, left, right, s.ribbon.look !== 'blade' ? 0 : spread ? 1 : clamp(-turn / 0.35, -1, 1));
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

/** 对着那个人：透明度乘几成（挡在前面的淡）、颜色乘几成（绕到后面的暗）、柔光乘几成（正对着他的不加：柔光没有深度，后面的光会盖到脸上），乘进 into */
const veiled = (p: V3, eye: V3, { at, radius, keep = 0.25, back = 1 }: Veil, into: [alpha: number, shade: number, glow: number]) => {
  const tx = at[0] - eye[0], ty = at[1] - eye[1], tz = at[2] - eye[2], far = Math.hypot(tx, ty, tz), k = 1 / (far || 1), ax = tx * k, ay = ty * k, az = tz * k;
  const vx = p[0] - eye[0], vy = p[1] - eye[1], vz = p[2] - eye[2], depth = vx * ax + vy * ay + vz * az, nearer = (far - depth) / radius, pull = far / depth;
  const off = depth < 0.05 ? 0 : Math.hypot(vx * pull + ax * -far, vy * pull + ay * -far, vz * pull + az * -far);
  const over = 1 - smoothstep(0.55, 1.05, off / radius);
  into[0] *= 1 - (1 - keep) * smoothstep(0.05, 0.5, nearer) * over;
  into[1] *= 1 - (1 - back) * smoothstep(-0.2, 1.1, -nearer);
  into[2] *= 1 - 0.85 * over;
};
/** 把带子写进顶点数组，远的先写。eye 是镜头在哪（场景坐标）。返回用了几个索引 */
export const writeStrips = (strips: readonly Strip[], eye: V3, out: StripBuffers): number => {
  const far = strips.map((s) => gap(s.points[s.points.length >> 1]!, eye) - (s.ribbon.lift ?? 0)), sorted = strips.map((_, i) => i).sort((a, b) => far[b]! - far[a]! || a - b);
  const { position, aOff, aRib, aLook, aFlow, aCore, aBody, aEdge, index } = out, across = columns.length, seen: [number, number, number] = [1, 1, 1];
  let v = 0, m = 0;
  for (const one of sorted) {
    const s = strips[one]!, r = s.ribbon, veils = r.veil ? [r.veil].flat() as Veil[] : [], { side, left, right, lean } = unfold(s, eye), seed = fract((r.seed ?? 0) * 0.754877);
    const { points, half, along, length, widest, phase } = s, id = looks[r.look].id, burn = r.burn ?? 0, glow = r.glow ?? 1, { core, body, edge } = r;
    for (let i = 0; i < points.length; i++) {
      const p = points[i]!, to = side[i]!, wide = half[i]! * margin, inner = -Math.min(wide, left[i]!), outer = Math.min(wide, right[i]!), behind = length - along[i]!, done = along[i]! / length;
      seen[0] = seen[1] = seen[2] = 1;
      for (const veil of veils) veiled(p, eye, veil, seen);
      const alpha = r.alpha * seen[0], shade = seen[1], halo = glow * seen[2];
      for (let c = 0; c < across; c++, v++) {
        const at = columns[c]!, reach = at < 0 ? inner : outer, k3 = v * 3, k4 = v * 4;
        position[k3] = p[0]; position[k3 + 1] = p[1]; position[k3 + 2] = p[2];
        aOff[k3] = to[0] * reach; aOff[k3 + 1] = to[1] * reach; aOff[k3 + 2] = to[2] * reach;
        aRib[k4] = behind; aRib[k4 + 1] = done; aRib[k4 + 2] = at * margin; aRib[k4 + 3] = seed;
        aLook[k4] = id; aLook[k4 + 1] = alpha; aLook[k4 + 2] = widest; aLook[k4 + 3] = length;
        aFlow[k4] = phase; aFlow[k4 + 1] = burn; aFlow[k4 + 2] = lean; aFlow[k4 + 3] = halo;
        aCore[k3] = core[0] * shade; aCore[k3 + 1] = core[1] * shade; aCore[k3 + 2] = core[2] * shade;
        aBody[k3] = body[0] * shade; aBody[k3 + 1] = body[1] * shade; aBody[k3 + 2] = body[2] * shade;
        aEdge[k3] = edge[0] * shade; aEdge[k3 + 1] = edge[1] * shade; aEdge[k3 + 2] = edge[2] * shade;
        if (i && c) {
          const q = v - across;
          index[m] = q - 1; index[m + 1] = q; index[m + 2] = v; index[m + 3] = q - 1; index[m + 4] = v; index[m + 5] = v - 1;
          m += 6;
        }
      }
    }
  }
  return m;
};
