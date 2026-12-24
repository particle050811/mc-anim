// 2D 那一镜的画笔（纯模块）：贴图、纯色、光晕、像素环、光束、像素字，全是一块块四边形，照先后叠上去，写进一个大数组，由 画布.tsx 一次画完。
// 坐标是 1280×720 的页面像素，x 朝右、y 朝下；push 套一层机位，veil 套一层浓淡，pop 退回去。颜色是画面数值（sRGB，0～1），不过色调映射，贴图是什么色画出来就是什么色。
// 每一笔的参数全照先后给数，不收对象：每帧成批现造、字段时有时无的对象字面量会把渲染浏览器搞崩（.agents/memory/优化/渲染性能.md「H 同页跳帧崩页」）。
import type { Glyph } from '@库/界面/像素字表.ts';
import type { Atlas, Pixel } from './图集.ts';

export type Rgb = readonly [number, number, number];
export const hex = (s: string): Rgb => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
export const white: Rgb = [1, 1, 1];
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** 四边形画成什么：贴图、纯色、圆光晕、像素圆、像素环、光束、四角压暗。各自怎么画在 画布.tsx 的着色器里 */
export const shape = { sprite: 0, solid: 1, glow: 2, disc: 3, ring: 4, beam: 5, shade: 6 } as const;
/** 一块四边形占几个数：中心 2、横轴 2、竖轴 2、形状和参数 2、贴图框 4、颜色 4、平涂几成、叠加几成、亮几倍、备用 */
export const stride = 20;

/** 一层机位（仿射）和这一层整体的浓淡、明暗 */
class Layer {
  a: number; b: number; c: number; d: number; e: number; f: number; alpha: number; light: number;
  constructor(a: number, b: number, c: number, d: number, e: number, f: number, alpha: number, light: number) {
    this.a = a; this.b = b; this.c = c; this.d = d; this.e = e; this.f = f; this.alpha = alpha; this.light = light;
  }
}
const pageLayer = new Layer(1, 0, 0, 1, 0, 0, 1, 1);

export class Brush {
  data = new Float32Array(stride * 8192);
  count = 0;
  readonly atlas: Atlas;
  private m = pageLayer;
  private readonly stack: Layer[] = [];
  constructor(atlas: Atlas) {
    this.atlas = atlas;
  }
  begin() {
    this.count = 0;
    this.m = pageLayer;
    this.stack.length = 0;
  }
  /** 套一层机位：里面的 (px, py) 落在外面的 (x, y)，横竖各放大 zoom、tall 倍，转 roll 弧度 */
  push(x: number, y: number, zoom: number, px = 0, py = 0, roll = 0, tall = zoom) {
    this.stack.push(this.m);
    const m = this.m, cos = Math.cos(roll), sin = Math.sin(roll), [a, b, c, d] = [cos * zoom, sin * zoom, -sin * tall, cos * tall], tx = x - a * px - c * py, ty = y - b * px - d * py;
    this.m = new Layer(m.a * a + m.c * b, m.b * a + m.d * b, m.a * c + m.c * d, m.b * c + m.d * d, m.a * tx + m.c * ty + m.e, m.b * tx + m.d * ty + m.f, m.alpha, m.light);
  }
  /** 套一层浓淡：里面每一笔的不透明度、亮度都再乘上 */
  veil(alpha: number, light = 1) {
    this.stack.push(this.m);
    const m = this.m;
    this.m = new Layer(m.a, m.b, m.c, m.d, m.e, m.f, m.alpha * alpha, m.light * light);
  }
  pop() {
    this.m = this.stack.pop() ?? pageLayer;
  }
  /** 最底下那一层：中心、横轴向量、竖轴向量（都是整条边长） */
  quad(x: number, y: number, ax: number, ay: number, bx: number, by: number, kind: number, param: number, u0: number, v0: number, u1: number, v1: number, color: Rgb, a: number, gain: number, add: number, flat: number) {
    const m = this.m, alpha = a * m.alpha;
    if (alpha <= 0.002) return;
    if ((this.count + 1) * stride > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    const o = this.count++ * stride, q = this.data;
    q[o] = m.a * x + m.c * y + m.e; q[o + 1] = m.b * x + m.d * y + m.f;
    q[o + 2] = m.a * ax + m.c * ay; q[o + 3] = m.b * ax + m.d * ay;
    q[o + 4] = m.a * bx + m.c * by; q[o + 5] = m.b * bx + m.d * by;
    q[o + 6] = kind; q[o + 7] = param;
    q[o + 8] = u0; q[o + 9] = v0; q[o + 10] = u1; q[o + 11] = v1;
    q[o + 12] = color[0]; q[o + 13] = color[1]; q[o + 14] = color[2]; q[o + 15] = Math.min(1, alpha);
    q[o + 16] = flat; q[o + 17] = add; q[o + 18] = gain * m.light; q[o + 19] = 0;
  }
  private sprite(name: string) {
    const s = this.atlas.sprites[name];
    if (!s) throw new Error(`图集里没有「${name}」`);
    return s;
  }
  /** 一张图标：size 是边长，gain 亮几倍（小于 1 压暗），会动的贴图给 frame；flat 是 1 时整块变成 color 的剪影 */
  icon(name: string, x: number, y: number, size: number, a = 1, gain = 1, frame = 0, flat = 0, color: Rgb = white, add = 0, tall = size) {
    const s = this.sprite(name), f = Math.floor(frame), v = s.y + (((f % s.frames) + s.frames) % s.frames) * s.size;
    this.quad(x, y, size, 0, 0, tall, shape.sprite, 0, s.x, v, s.x + s.size, v + s.size, color, a, gain, add, flat);
  }
  /** 大图上的一块：从 (sx, sy) 起宽 w 高 h，左上角摆在 (x, y)，放大 scale 倍 */
  piece(name: string, sx: number, sy: number, w: number, h: number, x: number, y: number, scale: number, a = 1, gain = 1) {
    const s = this.sprite(name);
    this.quad(x + (w * scale) / 2, y + (h * scale) / 2, w * scale, 0, 0, h * scale, shape.sprite, 0, s.x + sx, s.y + sy, s.x + sx + w, s.y + sy + h, white, a, gain, 0, 0);
  }
  /** 左上、右下两角的纯色块 */
  box(x0: number, y0: number, x1: number, y1: number, color: Rgb, a = 1, gain = 1, add = 0) {
    this.quad((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, 0, 0, y1 - y0, shape.solid, 0, 0, 0, 0, 0, color, a, gain, add, 0);
  }
  /** 中心和边长的一粒像素 */
  dot(x: number, y: number, size: number, color: Rgb, a = 1, gain = 1, add = 0) {
    this.quad(x, y, size, 0, 0, size, shape.solid, 0, 0, 0, 0, 0, color, a, gain, add, 0);
  }
  glow(x: number, y: number, r: number, color: Rgb, a: number, gain = 1, tall = r) {
    this.quad(x, y, r * 2, 0, 0, tall * 2, shape.glow, 0, 0, 0, 0, 0, color, a, gain, 1, 0);
  }
  /** 像素环：cell 一格多大，inner 是内圈占外圈几成 */
  ring(x: number, y: number, r: number, inner: number, color: Rgb, cell: number, a: number, gain = 1, add = 0) {
    if (r > 0) this.quad(x, y, 2 * r, 0, 0, 2 * r, shape.ring, Math.max(2, Math.round((2 * r) / cell)), Math.min(1, Math.max(0, inner)), 0, 0, 0, color, a, gain, add, 0);
  }
  /** 一束光：从 (x0, y0) 到 (x1, y1)，两头亮度 from、to */
  beam(x0: number, y0: number, x1: number, y1: number, w: number, color: Rgb, a: number, from = 1, to = 0, gain = 1) {
    const dx = x1 - x0, dy = y1 - y0, n = Math.hypot(dx, dy) || 1;
    this.quad((x0 + x1) / 2, (y0 + y1) / 2, dx, dy, (-dy / n) * w, (dx / n) * w, shape.beam, 0, from, to, 0, 0, color, a, gain, 1, 0);
  }
  /** 整屏的四角压暗 */
  shade(color: Rgb, a: number, inner = 0.35) {
    this.quad(640, 360, 1280, 0, 0, 720, shape.shade, inner, 0, 0, 0, 0, color, a, 1, 0, 0);
  }
  /** 一粒图标像素：(cx, cy) 是图标中心、size 是图标边长 */
  pixel(p: Pixel, cx: number, cy: number, size: number, a = 1, gain = 1) {
    this.quad(cx + p.x * size, cy + p.y * size, size * p.s * 1.02, 0, 0, size * p.s * 1.02, shape.solid, 0, 0, 0, 0, 0, p.rgb, a, gain, 0, 0);
  }
  private glyph(ch: string): Glyph {
    const g = this.atlas.glyphs[ch];
    if (!g) throw new Error(`像素字里没有「${ch}」：加进 界面/合成文案.txt，重跑 anim extract 合成像素字`);
    return g;
  }
  textWidth(text: string) {
    let w = 0;
    for (const ch of text) w += this.glyph(ch).adv;
    return w;
  }
  /** 一行游戏里的像素字：y 是行顶，scale 一个界面像素几个页面像素，align 0 靠左、0.5 居中、1 靠右 */
  text(text: string, x: number, y: number, scale: number, color: Rgb, align = 0, a = 1, shadow = true, gain = 1) {
    const left = x - this.textWidth(text) * scale * align;
    for (let pass = shadow ? 1 : 0; pass >= 0; pass--) {
      const ink: Rgb = pass ? [color[0] * 0.25, color[1] * 0.25, color[2] * 0.25] : color;
      let cx = left;
      for (const ch of text) {
        const g = this.glyph(ch), k = g.scale * scale, ox = cx + g.shadow * pass * scale, oy = y + (g.top + g.shadow * pass) * scale;
        g.rows.forEach((bits, r) => {
          // 同一行连着的点并成一条
          for (let q = 0; q < g.w; q++) {
            if (!((bits >> (g.w - 1 - q)) & 1)) continue;
            const from = q;
            while (q + 1 < g.w && (bits >> (g.w - 2 - q)) & 1) q++;
            this.box(ox + from * k, oy + r * k, ox + (q + 1) * k, oy + (r + 1) * k, ink, a, pass ? 1 : gain);
          }
        });
        cx += g.adv * scale;
      }
    }
  }
}
