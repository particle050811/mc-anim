// 2D 那一镜的画笔（纯模块）：贴图、纯色、光晕、像素圆、光束，全是一块块四边形，照先后叠上去，写进一个大数组，由 画布.tsx 一次画完。
// 坐标是 1280×720 的页面像素，x 朝右、y 朝下；push、pop 套一层机位（平移、缩放、转），后面画的都跟着走。颜色是画面数值（sRGB，0～1），不过色调映射，贴图是什么色画出来就是什么色。
import { clamp01 } from '@engine/core/数学.ts';
import type { Atlas, Pixel } from './图集.ts';

export type Rgb = readonly [number, number, number];
export const hex = (s: string): Rgb => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
export const mixRgb = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const white: Rgb = [1, 1, 1];

/** 四边形画成什么：贴图、纯色、圆光晕、像素圆、像素环、光束、四角压暗。各自怎么画在 画布.tsx 的着色器里 */
export const shape = { sprite: 0, solid: 1, glow: 2, disc: 3, ring: 4, beam: 5, shade: 6 } as const;
/** 一块四边形占几个数：中心 2、横轴 2、竖轴 2、形状和参数 2、贴图框 4、颜色 4、平涂几成、叠加几成、亮几倍、备用 */
export const stride = 20;

export type Look = {
  /** 不透明度 */
  a?: number;
  /** 乘上去的颜色；flat 是 1 时整块就是这个颜色（只留轮廓） */
  tint?: Rgb;
  flat?: number;
  /** 0 照常盖住后面，1 加亮后面 */
  add?: number;
  /** 亮几倍，大于 1 的部分会泛光 */
  gain?: number;
};
export type IconLook = Look & { frame?: number; rot?: number; /** 横竖各再缩放几倍，负的翻面 */ sx?: number; sy?: number };

type Affine = [number, number, number, number, number, number];
export class Brush {
  data = new Float32Array(stride * 8192);
  count = 0;
  readonly atlas: Atlas;
  private m: Affine = [1, 0, 0, 1, 0, 0];
  private readonly stack: Affine[] = [];
  constructor(atlas: Atlas) {
    this.atlas = atlas;
  }
  begin() {
    this.count = 0;
    this.m = [1, 0, 0, 1, 0, 0];
    this.stack.length = 0;
  }
  /** 套一层机位：绕 (px, py) 放大 zoom 倍、转 roll 弧度，再整体挪 (dx, dy) */
  push(zoom: number, roll = 0, px = 640, py = 360, dx = 0, dy = 0) {
    this.stack.push(this.m);
    const [a, b, c, d, e, f] = this.m, k = Math.cos(roll) * zoom, s = Math.sin(roll) * zoom;
    const tx = px + dx - (k * px - s * py), ty = py + dy - (s * px + k * py);
    this.m = [a * k + c * s, b * k + d * s, -a * s + c * k, -b * s + d * k, a * tx + c * ty + e, b * tx + d * ty + f];
  }
  pop() {
    this.m = this.stack.pop() ?? [1, 0, 0, 1, 0, 0];
  }
  /** 最底下那一层：中心、横轴向量、竖轴向量（都是整条边长） */
  quad(x: number, y: number, ax: number, ay: number, bx: number, by: number, kind: number, param: number, u0: number, v0: number, u1: number, v1: number, tint: Rgb, look: Look = {}) {
    const alpha = look.a ?? 1;
    if (alpha <= 0.002) return;
    if ((this.count + 1) * stride > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    const [a, b, c, d, e, f] = this.m, o = this.count++ * stride, q = this.data;
    q[o] = a * x + c * y + e; q[o + 1] = b * x + d * y + f;
    q[o + 2] = a * ax + c * ay; q[o + 3] = b * ax + d * ay;
    q[o + 4] = a * bx + c * by; q[o + 5] = b * bx + d * by;
    q[o + 6] = kind; q[o + 7] = param;
    q[o + 8] = u0; q[o + 9] = v0; q[o + 10] = u1; q[o + 11] = v1;
    q[o + 12] = tint[0]; q[o + 13] = tint[1]; q[o + 14] = tint[2]; q[o + 15] = Math.min(1, alpha);
    q[o + 16] = look.flat ?? 0; q[o + 17] = look.add ?? 0; q[o + 18] = look.gain ?? 1; q[o + 19] = 0;
  }
  /** 一张图标或一格方块贴图：size 是边长，会动的贴图给 frame */
  icon(name: string, x: number, y: number, size: number, look: IconLook = {}) {
    const s = this.atlas.sprites[name];
    if (!s) throw new Error(`图集里没有「${name}」`);
    const f = Math.floor(look.frame ?? 0), v = s.y + (((f % s.frames) + s.frames) % s.frames) * s.size, w = size * (look.sx ?? 1), h = size * (look.sy ?? 1), r = look.rot ?? 0;
    const [cos, sin] = r ? [Math.cos(r), Math.sin(r)] : [1, 0];
    this.quad(x, y, cos * w, sin * w, -sin * h, cos * h, shape.sprite, 0, s.x, v, s.x + s.size, v + s.size, look.tint ?? white, look);
  }
  /** 左上、右下两角的纯色块 */
  box(x0: number, y0: number, x1: number, y1: number, color: Rgb, look?: Look) {
    this.quad((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, 0, 0, y1 - y0, shape.solid, 0, 0, 0, 0, 0, color, look);
  }
  /** 中心和边长的纯色方块（一粒像素） */
  px(x: number, y: number, size: number, color: Rgb, look?: Look & { rot?: number; sy?: number }) {
    const r = look?.rot ?? 0, h = size * (look?.sy ?? 1), c = Math.cos(r), s = Math.sin(r);
    this.quad(x, y, c * size, s * size, -s * h, c * h, shape.solid, 0, 0, 0, 0, 0, color, look);
  }
  glow(x: number, y: number, r: number, color: Rgb, a: number, gain = 1) {
    this.quad(x, y, r * 2, 0, 0, r * 2, shape.glow, 0, 0, 0, 0, 0, color, { a, add: 1, gain });
  }
  /** 像素圆：边是一格一格的，cell 一格多大 */
  disc(x: number, y: number, r: number, color: Rgb, cell = 10, look?: Look) {
    if (r <= 0) return;
    const n = Math.max(1, Math.round((2 * r) / cell));
    this.quad(x, y, 2 * r, 0, 0, 2 * r, shape.disc, n, 0, 0, 0, 0, color, look);
  }
  /** 像素环：inner 是内圈占外圈几成 */
  ring(x: number, y: number, r: number, inner: number, color: Rgb, cell = 10, look?: Look) {
    if (r <= 0) return;
    this.quad(x, y, 2 * r, 0, 0, 2 * r, shape.ring, Math.max(2, Math.round((2 * r) / cell)), clamp01(inner), 0, 0, 0, color, look);
  }
  /** 一束光：从 (x0, y0) 到 (x1, y1)，两头亮度 from、to */
  beam(x0: number, y0: number, x1: number, y1: number, w: number, color: Rgb, a: number, from = 1, to = 0, gain = 1) {
    const dx = x1 - x0, dy = y1 - y0, n = Math.hypot(dx, dy) || 1;
    this.quad((x0 + x1) / 2, (y0 + y1) / 2, dx, dy, (-dy / n) * w, (dx / n) * w, shape.beam, 0, from, to, 0, 0, color, { a, add: 1, gain });
  }
  /** 整屏的四角压暗：amount 压几成 */
  shade(color: Rgb, amount: number, inner = 0.35) {
    this.quad(640, 360, 1280, 0, 0, 720, shape.shade, inner, 0, 0, 0, 0, color, { a: amount });
  }
  /** 一把像素直接画：图标拆开的小方块，(cx, cy) 是图标中心、size 是图标边长 */
  pixels(list: readonly Pixel[], cx: number, cy: number, size: number, look?: Look) {
    for (const p of list) this.px(cx + p.x * size, cy + p.y * size, (size * p.s) * 1.02, [p.r, p.g, p.b], look);
  }
}
