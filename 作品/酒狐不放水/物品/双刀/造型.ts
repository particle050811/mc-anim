// 双刀的几何工具：参数曲面、倒圆的平板、套在椭圆柄上的箍、叶片形的浮雕、管、珠。法线都是顺滑的，棱在该断的地方断开，近看没有折线。
// 一把刀里同一种料的零件攒进同一个 Mesher，最后各出一个网格。单位 MC 像素，坐标见 刀位.ts。
// 顶点上除了位置、法线、颜色，还带 aux（四个数）给着色器：平常是（沿纹路的坐标 u、v，露出程度 ao，花纹编号），刀身另有约定（刀身造型.ts）。
import * as THREE from 'three';
import { easeInOutSine, rad } from '@engine/core/数学.ts';
import { liftForNeutral } from '@engine/core/色调映射.ts';

export type V2 = readonly [number, number];
export type V3 = readonly [number, number, number];
export type V4 = readonly [number, number, number, number];
/** 坐标变换：位置和法线一起换（弯进刀身圆弧、贴到侧面上） */
export type Frame = (p: V3, n: V3) => readonly [V3, V3];

export const tau = Math.PI * 2;

const colorCache = new Map<string, V3>();
/** 颜色 → 线性值。中性色调映射会从暗色里减掉一份，深色料会发黑，先抬回来（色调映射.ts） */
export const linear = (hex: string): V3 => {
  let c = colorCache.get(hex);
  if (!c) {
    const t = new THREE.Color(hex);
    c = liftForNeutral([t.r, t.g, t.b]);
    colorCache.set(hex, c);
  }
  return c;
};

/** 固定的伪随机：同一个 n 永远同一个数（0～1） */
export const hash = (n: number) => {
  const v = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return v - Math.floor(v);
};

type Paint = string | ((u: number, v: number) => V3);
type AuxPaint = V4 | ((u: number, v: number) => V4);
const plain: V4 = [0, 0, 1, 0];

export const matrixFrame = (m: THREE.Matrix4): Frame => {
  const e = m.elements;
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(m).elements;
  return ([x, y, z], [a, b, c]) => {
    const nx = normalMatrix[0]! * a + normalMatrix[3]! * b + normalMatrix[6]! * c;
    const ny = normalMatrix[1]! * a + normalMatrix[4]! * b + normalMatrix[7]! * c;
    const nz = normalMatrix[2]! * a + normalMatrix[5]! * b + normalMatrix[8]! * c;
    const l = Math.hypot(nx, ny, nz) || 1;
    return [
      [e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!],
      [nx / l, ny / l, nz / l],
    ];
  };
};

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

type GridOptions = {
  color: Paint;
  aux?: AuxPaint;
  /** u、v 方向首尾相接（法线跨缝也顺） */
  closeU?: boolean;
  closeV?: boolean;
  /** 法线朝外的参照：离这个点（或 u、v 处的这个点）远的那一侧是外面 */
  from: V3 | ((u: number, v: number) => V3);
};

export class Mesher {
  private pos = new Float32Array(3 << 14);
  private nor = new Float32Array(3 << 14);
  private col = new Float32Array(3 << 14);
  private aux = new Float32Array(4 << 14);
  private idx = new Uint32Array(3 << 15);
  private vertexCount = 0;
  private indexCount = 0;
  private readonly frames: readonly Frame[];

  /** frames：加零件时要过的坐标变换（几层的话里面的先换），由 Bins 管 */
  constructor(frames: readonly Frame[] = []) {
    this.frames = frames;
  }

  vertex(p: V3, n: V3, c: V3, aux: V4 = plain): number {
    if ((this.vertexCount + 1) * 3 > this.pos.length) {
      const grow = (a: Float32Array) => {
        const b = new Float32Array(a.length * 2);
        b.set(a);
        return b;
      };
      this.pos = grow(this.pos);
      this.nor = grow(this.nor);
      this.col = grow(this.col);
      this.aux = grow(this.aux);
    }
    let [q, m]: readonly [V3, V3] = [p, n];
    for (let i = this.frames.length - 1; i >= 0; i--) [q, m] = this.frames[i]!(q, m);
    const k = this.vertexCount * 3;
    this.pos.set(q, k);
    this.nor.set(m, k);
    this.col.set(c, k);
    this.aux.set(aux, this.vertexCount * 4);
    return this.vertexCount++;
  }

  triangle(a: number, b: number, c: number) {
    if (this.indexCount + 3 > this.idx.length) {
      const b2 = new Uint32Array(this.idx.length * 2);
      b2.set(this.idx);
      this.idx = b2;
    }
    this.idx[this.indexCount++] = a;
    this.idx[this.indexCount++] = b;
    this.idx[this.indexCount++] = c;
  }

  /** 参数曲面：at(u, v) 给位置，u、v 各走 0～1，分 nu × nv 格。法线按相邻格点的差算 */
  grid(nu: number, nv: number, at: (u: number, v: number) => V3, o: GridOptions) {
    const cols = nv + 1;
    const pts: V3[] = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pts.push(at(i / nu, j / nv));
    const pointAt = (i: number, j: number) => {
      const a = o.closeU ? ((i % nu) + nu) % nu : Math.min(nu, Math.max(0, i));
      const b = o.closeV ? ((j % nv) + nv) % nv : Math.min(nv, Math.max(0, j));
      return pts[a * cols + b]!;
    };
    const normals: V3[] = [];
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        let n = cross(sub(pointAt(i + 1, j), pointAt(i - 1, j)), sub(pointAt(i, j + 1), pointAt(i, j - 1)));
        // 收成一点的边（珠的两极、叶尖）：这一行的差是 0，往里挪一行取
        for (let k = 1; k <= 3 && dot(n, n) < 1e-18; k++) {
          const [ii, jj] = [Math.min(nu - k, Math.max(k, i)), Math.min(nv - k, Math.max(k, j))];
          n = cross(sub(pointAt(ii + 1, j), pointAt(ii - 1, j)), sub(pointAt(ii, jj + 1), pointAt(ii, jj - 1)));
        }
        normals.push(unit(n));
      }
    const from = o.from;
    let side = 0;
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const k = i * cols + j;
        side += dot(normals[k]!, sub(pts[k]!, typeof from === 'function' ? from(i / nu, j / nv) : from));
      }
    const sign = side < 0 ? -1 : 1;
    const color = o.color;
    const flat = typeof color === 'string' ? linear(color) : null;
    const aux = o.aux ?? plain;
    const base = this.vertexCount;
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const k = i * cols + j;
        const n = normals[k]!;
        this.vertex(pts[k]!, [n[0] * sign, n[1] * sign, n[2] * sign], flat ?? (color as (u: number, v: number) => V3)(i / nu, j / nv), typeof aux === 'function' ? aux(i / nu, j / nv) : aux);
      }
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const a = base + i * cols + j;
        const [b, c, d] = [a + 1, a + cols, a + cols + 1];
        if (sign > 0) {
          this.triangle(a, c, d);
          this.triangle(a, d, b);
        } else {
          this.triangle(a, d, c);
          this.triangle(a, b, d);
        }
      }
    return this;
  }

  /**
   * 平板：轮廓（逆时针密点）挖几个洞，从 z0 到 z1，棱倒成圆角。墙面法线沿轮廓顺滑，拐得比 crease 度急的点断开。
   * 面上的 aux 是（x, y, ao, 花纹），墙上是（沿轮廓的长、z, ao, 0）；bulge 让平面的法线往外张一点，像微鼓的板，大平面才不是死的一块色
   */
  plate(outline: readonly V2[], holes: readonly (readonly V2[])[], z0: number, z1: number, o: { bevel?: number; segments?: number; color: string; wallColor?: string; crease?: number; pattern?: number; wallPattern?: number; ao?: number; bulge?: number }) {
    const { bevel = 0, segments = 4, crease = 30, pattern = 0, wallPattern = 0, ao = 1, bulge = 0 } = o;
    const face = linear(o.color);
    const wall = linear(o.wallColor ?? o.color);
    // 截面：从底面的边绕过圆角、墙、圆角到顶面的边 [收进多少, z, 法线朝外几分, 法线朝 z 几分]
    const rows: V4[] = [];
    const steps = bevel > 0 ? segments : 0;
    for (let i = 0; i <= steps; i++) {
      const a = steps ? ((i / steps) * Math.PI) / 2 : Math.PI / 2;
      rows.push([bevel * (1 - Math.sin(a)), z0 + bevel * (1 - Math.cos(a)), Math.sin(a), -Math.cos(a)]);
    }
    for (let i = steps; i >= 0; i--) {
      const a = steps ? ((i / steps) * Math.PI) / 2 : Math.PI / 2;
      rows.push([bevel * (1 - Math.sin(a)), z1 - bevel * (1 - Math.cos(a)), Math.sin(a), Math.cos(a)]);
    }
    const loops = [ensureTurn(outline, 1), ...holes.map((h) => ensureTurn(h, -1))];
    const insets: V2[][] = [];
    for (const loop of loops) {
      const n = loop.length;
      const dirs = loop.map((p, i) => {
        const q = loop[(i + 1) % n]!;
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l] as const; // 朝料外面的法线
      });
      const joints = loop.map((p, i) => {
        const [a, b] = [dirs[(i + n - 1) % n]!, dirs[i]!];
        const c = a[0] * b[0] + a[1] * b[1];
        const k = 1 / Math.max(0.25, 1 + c);
        const miter: V2 = [(a[0] + b[0]) * k, (a[1] + b[1]) * k];
        const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
        const mean: V2 = [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
        const hard = c < Math.cos(rad(crease));
        return { p, miter, enter: hard ? a : mean, leave: hard ? b : mean };
      });
      insets.push(joints.map(({ p, miter }) => [p[0] - miter[0] * bevel, p[1] - miter[1] * bevel]));
      let run = 0;
      for (let i = 0; i < n; i++) {
        const [a, b] = [joints[i]!, joints[(i + 1) % n]!];
        const len = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]);
        const strip = rows.map(([inset, z, out, up]) => [
          this.vertex([a.p[0] - a.miter[0] * inset, a.p[1] - a.miter[1] * inset, z], unit([a.leave[0] * out, a.leave[1] * out, up]), wall, [run, z, ao, wallPattern]),
          this.vertex([b.p[0] - b.miter[0] * inset, b.p[1] - b.miter[1] * inset, z], unit([b.enter[0] * out, b.enter[1] * out, up]), wall, [run + len, z, ao, wallPattern]),
        ]);
        for (let r = 0; r + 1 < strip.length; r++) {
          const [[p, q], [s, t]] = [strip[r]! as [number, number], strip[r + 1]! as [number, number]];
          this.triangle(p, q, t);
          this.triangle(p, t, s);
        }
        run += len;
      }
    }
    const toVectors = (l: readonly V2[]) => l.map(([x, y]) => new THREE.Vector2(x, y));
    const faces = THREE.ShapeUtils.triangulateShape(toVectors(insets[0]!), insets.slice(1).map(toVectors));
    const all = insets.flat();
    for (const [z, up] of [[z0, -1], [z1, 1]] as const) {
      const ids = all.map(([x, y]) => this.vertex([x, y, z], unit([bulge * x, bulge * y, up]), face, [x, y, ao, pattern]));
      for (const [a, b, c] of faces as [number, number, number][]) {
        const [pa, pb, pc] = [all[a]!, all[b]!, all[c]!];
        const ccw = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]) > 0;
        if (ccw === up > 0) this.triangle(ids[a]!, ids[b]!, ids[c]!);
        else this.triangle(ids[a]!, ids[c]!, ids[b]!);
      }
    }
    return this;
  }

  /**
   * 套在椭圆柄上的箍：section 是柄的截面，profile 是一串 [往外多少, z]，绕一圈。相邻两段拐得比 hard 度急就断成棱。
   * aux 是（绕周长的坐标、沿 profile 的长, ao, 花纹）
   */
  collar(section: Oval, profile: readonly V2[], o: { color: string; pattern?: number; ao?: number; hard?: number }) {
    const { pattern = 0, ao = 1, hard = 30 } = o;
    const c = linear(o.color);
    const around = openAtEdge(section);
    const seg = profile.slice(1).map((p, i): V2 => {
      const [dr, dz] = [p[0] - profile[i]![0], p[1] - profile[i]![1]];
      const l = Math.hypot(dr, dz) || 1;
      return [dz / l, -dr / l];
    });
    const soften = (a: V2, b: V2 | undefined): V2 => {
      if (!b || a[0] * b[0] + a[1] * b[1] < Math.cos(rad(hard))) return a;
      const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
      return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
    };
    let run = 0;
    for (let i = 0; i < seg.length; i++) {
      const [p, q] = [profile[i]!, profile[i + 1]!];
      const [n0, n1] = [soften(seg[i]!, seg[i - 1]), soften(seg[i]!, seg[i + 1])];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const ids = around.map(({ p: [x, y], n: [nx, ny], arc }) => [
        this.vertex([x + nx * p[0], y + ny * p[0], p[1]], unit([nx * n0[0], ny * n0[0], n0[1]]), c, [arc, run, ao, pattern]),
        this.vertex([x + nx * q[0], y + ny * q[0], q[1]], unit([nx * n1[0], ny * n1[0], n1[1]]), c, [arc, run + len, ao, pattern]),
      ]);
      for (let j = 0; j + 1 < ids.length; j++) {
        const [[a, b], [d, e]] = [ids[j]! as [number, number], ids[j + 1]! as [number, number]];
        this.triangle(a, d, e);
        this.triangle(a, e, b);
      }
      run += len;
    }
    return this;
  }

  /**
   * 叶片形的浮雕：沿 spine（0～1）走，两侧各宽 half(t)，鼓起 height(t, a)（a 从 −1 到 1 横过叶面）。花瓣、火舌、泪滴、藤都是它。
   * place(x, y, h) 把平面上的点放到面上（平面、柄侧、鞘的弧面）
   */
  leaf(spine: (t: number) => V2, half: (t: number) => number, height: (t: number, a: number) => number, place: (x: number, y: number, h: number) => V3, o: { color: Paint; aux?: AuxPaint; n?: V2 }) {
    const [nu, nv] = o.n ?? [28, 10];
    const at = (t: number, a: number, lift: number): V3 => {
      const e = 1e-3;
      const [p, q] = [spine(Math.max(0, t - e)), spine(Math.min(1, t + e))];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const [x, y] = spine(t);
      const w = half(t) * a;
      return place(x - ((q[1] - p[1]) / l) * w, y + ((q[0] - p[0]) / l) * w, height(t, a) + lift);
    };
    const across = (v: number) => -Math.cos(v * Math.PI);
    const { color, aux } = o;
    // 沿长也两头加密（easeInOutSine）：尖和圆头都在两端，均匀取样会切成一截平口
    return this.grid(nu, nv, (u, v) => at(easeInOutSine(u), across(v), 0), {
      color: typeof color === 'function' ? (u, v) => color(easeInOutSine(u), v) : color,
      aux: typeof aux === 'function' ? (u, v) => aux(easeInOutSine(u), v) : aux,
      from: (u, v) => at(easeInOutSine(u), across(v), -0.2),
    });
  }

  /** 管：过这些点的顺滑曲线，radius(t) 是半径；不闭合的两头各罩半个球（caps 是球面分几圈，0 不罩）。aux 是（沿长的像素、绕周的角度 0～1, ao, 花纹） */
  tube(points: readonly V3[], radius: number | ((t: number) => number), o: { color: Paint; pattern?: number; ao?: number; sides?: number; steps?: number; closed?: boolean; caps?: number }) {
    const { sides = 12, closed = false, pattern = 0, ao = 1 } = o;
    const caps = closed ? 0 : (o.caps ?? 3);
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');
    const steps = o.steps ?? points.length * 6;
    const length = curve.getLength();
    const frames = curve.computeFrenetFrames(steps, closed);
    const centers = Array.from({ length: steps + 1 }, (_, i) => curve.getPointAt(i / steps));
    const r = (t: number) => (typeof radius === 'number' ? radius : radius(t));
    // 行：前罩、管身、后罩。每行 [管身第几个站, 半径乘几, 沿切向挪几个半径]
    const rows: V3[] = [
      ...Array.from({ length: caps }, (_, i): V3 => [0, Math.sin(((i / caps) * Math.PI) / 2), -Math.cos(((i / caps) * Math.PI) / 2)]),
      ...Array.from({ length: steps + 1 }, (_, i): V3 => [i, 1, 0]),
      ...Array.from({ length: caps }, (_, i): V3 => [steps, Math.cos((((i + 1) / caps) * Math.PI) / 2), Math.sin((((i + 1) / caps) * Math.PI) / 2)]),
    ];
    const row = (u: number) => rows[Math.round(u * (rows.length - 1))]!;
    const { color } = o;
    return this.grid(
      rows.length - 1,
      sides,
      (u, v): V3 => {
        const [i, k, push] = row(u);
        const [c, n, b, t] = [centers[i]!, frames.normals[i]!, frames.binormals[i]!, frames.tangents[i]!];
        const size = r(i / steps);
        const [cos, sin, go] = [Math.cos(v * tau) * Math.max(1e-4, size * k), Math.sin(v * tau) * Math.max(1e-4, size * k), push * size];
        return [c.x + n.x * cos + b.x * sin + t.x * go, c.y + n.y * cos + b.y * sin + t.y * go, c.z + n.z * cos + b.z * sin + t.z * go];
      },
      {
        color: typeof color === 'function' ? (u, v) => color(row(u)[0] / steps, v) : color,
        aux: (u, v) => {
          const [i, , push] = row(u);
          return [(i / steps) * length + push * r(i / steps), v, ao, pattern];
        },
        closeU: closed,
        closeV: true,
        from: (u) => centers[row(u)[0]]!.toArray() as unknown as V3,
      },
    );
  }

  /** 椭球珠 */
  bead(center: V3, r: V3 | number, o: { color: Paint; aux?: AuxPaint; n?: V2 }) {
    const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r;
    const [nu, nv] = o.n ?? [14, 20];
    return this.grid(
      nu,
      nv,
      (u, v) => {
        const [a, b] = [u * Math.PI, v * tau];
        return [center[0] + rx * Math.sin(a) * Math.cos(b), center[1] + ry * Math.sin(a) * Math.sin(b), center[2] + rz * Math.cos(a)];
      },
      { color: o.color, aux: o.aux, closeV: true, from: center },
    );
  }

  get triangles() {
    return this.indexCount / 3;
  }

  build() {
    const g = new THREE.BufferGeometry();
    const n = this.vertexCount;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, n * 3), 3));
    g.setAttribute('aux', new THREE.BufferAttribute(this.aux.slice(0, n * 4), 4));
    g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.indexCount), 1));
    return g;
  }
}

/** 一把刀（或一只鞘）的零件箱：每种料一个 Mesher，坐标变换大家共用 */
export class Bins<Name extends string> {
  private readonly frames: Frame[] = [];
  private readonly meshers = new Map<Name, Mesher>();

  of(name: Name): Mesher {
    let m = this.meshers.get(name);
    if (!m) this.meshers.set(name, (m = new Mesher(this.frames)));
    return m;
  }

  /** fn 里加的零件都过一遍 frame（可以套几层，里面的先换） */
  within(frame: Frame, fn: () => void) {
    this.frames.push(frame);
    fn();
    this.frames.pop();
    return this;
  }

  build() {
    return [...this.meshers].map(([cloth, m]) => ({ cloth, geometry: m.build(), triangles: m.triangles }));
  }
}

const signedArea = (l: readonly V2[]) => l.reduce((s, [x, y], i) => s + x * l[(i + 1) % l.length]![1] - l[(i + 1) % l.length]![0] * y, 0);
/** 轮廓的绕向：turn 1 逆时针、−1 顺时针 */
const ensureTurn = (l: readonly V2[], turn: 1 | -1) => (Math.sign(signedArea(l)) === turn ? l : l.slice().reverse());

/** 椭圆柄的截面：沿周长等距的一圈点（末点 = 首点），带外法线和走过的弧长。hx、hy 半宽半高，power 2 是椭圆、越大越方 */
export type Oval = readonly { p: V2; n: V2; arc: number }[];
export const oval = (hx: number, hy: number, power = 2, count = 96): Oval => {
  const dense = 720;
  const raw = Array.from({ length: dense + 1 }, (_, i): V2 => {
    const a = (i / dense) * tau;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return [hx * Math.sign(c) * Math.abs(c) ** (2 / power), hy * Math.sign(s) * Math.abs(s) ** (2 / power)];
  });
  const run = [0];
  for (let i = 1; i <= dense; i++) run.push(run[i - 1]! + Math.hypot(raw[i]![0] - raw[i - 1]![0], raw[i]![1] - raw[i - 1]![1]));
  const total = run[dense]!;
  const sample = (s: number): V2 => {
    const w = ((s % total) + total) % total;
    let [lo, hi] = [0, dense];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (run[mid]! <= w) lo = mid;
      else hi = mid;
    }
    const k = (w - run[lo]!) / (run[hi]! - run[lo]! || 1);
    return [raw[lo]![0] + (raw[hi]![0] - raw[lo]![0]) * k, raw[lo]![1] + (raw[hi]![1] - raw[lo]![1]) * k];
  };
  const step = total / dense;
  return Array.from({ length: count + 1 }, (_, i) => {
    const s = (i / count) * total;
    const [a, b] = [sample(s - step * 3), sample(s + step * 3)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { p: sample(s), n: [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] as V2, arc: s };
  });
};
/** 过一圈控制点的封闭截面（逆时针），格式同 oval：等弧长取样，带外法线 */
export const closedSection = (control: readonly V2[], count = 96): Oval => {
  const curve = new THREE.CatmullRomCurve3(ensureTurn(control, 1).map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal');
  curve.arcLengthDivisions = 600;
  const total = curve.getLength();
  return Array.from({ length: count + 1 }, (_, i) => {
    const p = curve.getPointAt((i / count) % 1);
    const t = curve.getTangentAt((i / count) % 1);
    return { p: [p.x, p.y], n: [t.y, -t.x], arc: (i / count) * total };
  });
};
/** 同一个截面改从最低处（刃口那侧）起头，弧长接着往上加：花纹的坐标绕一圈总有一道接不上的缝，藏在底下，不落在正面的中线上 */
export const openAtEdge = (section: Oval): Oval => {
  const last = section.length - 1;
  const total = section[last]!.arc;
  let start = 0;
  for (let i = 1; i < last; i++) if (section[i]!.p[1] < section[start]!.p[1]) start = i;
  return Array.from({ length: last + 1 }, (_, i) => {
    const s = section[(start + i) % last]!;
    return { ...s, arc: s.arc + (start + i >= last ? total : 0) };
  });
};
/** 截面上弧长 a 处（绕着接）的点和外法线 */
export const sectionPoint = (section: Oval, a: number): { p: V2; n: V2 } => {
  const total = section[section.length - 1]!.arc;
  const w = ((a % total) + total) % total;
  const f = (w / total) * (section.length - 1);
  const i = Math.min(section.length - 2, Math.floor(f));
  const k = f - i;
  const [s, e] = [section[i]!, section[i + 1]!];
  const n: V2 = [s.n[0] + (e.n[0] - s.n[0]) * k, s.n[1] + (e.n[1] - s.n[1]) * k];
  const l = Math.hypot(n[0], n[1]) || 1;
  return { p: [s.p[0] + (e.p[0] - s.p[0]) * k, s.p[1] + (e.p[1] - s.p[1]) * k], n: [n[0] / l, n[1] / l] };
};
/** 截面的一圈点（给 plate 当轮廓用，不重复首点），out 往外挪多少 */
export const ovalLoop = (section: Oval, out = 0): V2[] => section.slice(0, -1).map(({ p, n }) => [p[0] + n[0] * out, p[1] + n[1] * out]);

/** 圆弧上的点：圆心、半径、从 a0 度到 a1 度 */
export const arcPoints = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): V2[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = rad(a0 + ((a1 - a0) * i) / n);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });

/** 过这些点的顺滑曲线：spline(points)(t)，t 0～1 按弧长走 */
export const spline = (points: readonly V2[]): ((t: number) => V2) => {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal');
  curve.arcLengthDivisions = 400;
  return (t) => {
    const p = curve.getPointAt(Math.min(1, Math.max(0, t)));
    return [p.x, p.y];
  };
};

/** 箍的截面：上下两头倒圆、中间微鼓的带子。z0～z1，贴着柄（往外 0）鼓到 out */
export const bandProfile = (z0: number, z1: number, out: number, round = Math.min(out, (z1 - z0) / 2) * 0.8, belly = 0.06): V2[] => {
  const mid = Array.from({ length: 7 }, (_, i): V2 => [out + belly * out * Math.sin(((i + 1) / 8) * Math.PI), z0 + round + ((z1 - z0 - 2 * round) * (i + 1)) / 8]);
  return [[-0.03, z0], [out - round, z0], ...arcPoints(out - round, z0 + round, round, -90, 0, 6).slice(1), ...mid, ...arcPoints(out - round, z1 - round, round, 0, 90, 6), [-0.03, z1]];
};
/** 半圆的线脚：贴着柄（往外 base）鼓起半径 r 的一圈，正中在 z */
export const beadProfile = (z: number, r: number, base = 0): V2[] => arcPoints(base, z, r, -90, 90, 10);
