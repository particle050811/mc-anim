// 狐狸变成刀：狐狸顺着刀轴收成一道直而尖的光，柄、镡、鞘再从光里长出来，刀的颜色最后跟上。纯画法。
// 刀的剪影和颜色都从真模型投影来，和画面.tsx 里那把三维的刀分毫不差，亮开那一下直接换上去。
import { clamp01, easeInQuad, easeOutCubic, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import skin from 'asset:贴图/物品/无尽拔刀剑';
import { infinityBlade, parts as bladeParts } from '../../../物品/无尽拔刀剑.tsx';
import { compass } from './共用.ts';
import { H, rgb, sheetOf, W, type C2, type P } from './像素.ts';

/** 刀斜着摆多陡、正中落在哪、从鞘尾到柄头多长（粒） */
export const slope = (31 * Math.PI) / 180, center: P = [238, 146], spread = 352;
const along: P = [Math.cos(slope), -Math.sin(slope)], across: P = [Math.sin(slope), Math.cos(slope)];
/** 沿刀走到几成（0 鞘尾，1 柄头）、往刃口那边偏几粒 → 画面上哪一点 */
export const onBlade = (s: number, off = 0): P => [center[0] + along[0] * (s - 0.5) * spread + across[0] * off, center[1] + along[1] * (s - 0.5) * spread + across[1] * off];
const alongOf = (x: number, y: number) => ((x - center[0]) * along[0] + (y - center[1]) * along[1]) / spread + 0.5;

/** 每一粒离剪影的边多远：里头负、外头正 */
const distance = (inside: Uint8Array): Float32Array => {
  const far = 1e9, pass = (seed: Uint8Array, want: number) => {
    const d = new Float32Array(W * H), line = new Float32Array(Math.max(W, H)), v = new Int32Array(Math.max(W, H)), z = new Float32Array(Math.max(W, H) + 1);
    for (let i = 0; i < W * H; i++) d[i] = seed[i] === want ? 0 : far;
    const sweep = (n: number, get: (i: number) => number) => {
      for (let i = 0; i < n; i++) line[i] = d[get(i)]!;
      let k = 0; v[0] = 0; z[0] = -far; z[1] = far;
      for (let q = 1; q < n; q++) { let s = (line[q]! + q * q - (line[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!); while (s <= z[k]!) { k--; s = (line[q]! + q * q - (line[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!); } k++; v[k] = q; z[k] = s; z[k + 1] = far; }
      k = 0; for (let q = 0; q < n; q++) { while (z[k + 1]! < q) k++; d[get(q)] = (q - v[k]!) ** 2 + line[v[k]!]!; }
    };
    for (let x = 0; x < W; x++) sweep(H, (i) => i * W + x);
    for (let y = 0; y < H; y++) sweep(W, (i) => y * W + i);
    return d;
  };
  const out = pass(inside, 1), into = pass(inside, 0), r = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) r[i] = Math.sqrt(out[i]!) - Math.sqrt(into[i]!);
  return r;
};

let kept: { px: Uint8ClampedArray; sheet: HTMLCanvasElement } | undefined;
/** 真模型压成像素画：连鞘的整把，刀轴躺在上面那条斜线上 */
export const pixelSword = () => {
  if (kept) return kept;
  const g = sheetOf(), d = g.createImageData(W, H), px = d.data, depth = new Float32Array(W * H).fill(-1e9), image = png(skin), p = bladeParts(), k = spread / (infinityBlade.tip - infinityBlade.pommel), mid = (infinityBlade.tip + infinityBlade.pommel) / 2, [c, s] = [Math.cos(slope), Math.sin(slope)];
  for (const geometry of [p.blade, p.sheath]) {
    const pos = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
    for (let f = 0; f + 2 < pos.count; f += 3) {
      const q = [0, 1, 2].map((j) => { const y = pos.getY(f + j), z = pos.getZ(f + j) - mid; return [center[0] + k * (-s * y - c * z), center[1] - k * (c * y - s * z), pos.getX(f + j) * k, uv.getX(f + j), uv.getY(f + j)] as const; });
      const [a, b, e] = [q[0]!, q[1]!, q[2]!], area = (b[0] - a[0]) * (e[1] - a[1]) - (e[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(area) < 1e-4) continue;
      for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], e[1]))); y <= Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], e[1]))); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], e[0]))); x <= Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], e[0]))); x++) {
        const w1 = ((x + 0.5 - a[0]) * (e[1] - a[1]) - (e[0] - a[0]) * (y + 0.5 - a[1])) / area, w2 = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / area, w0 = 1 - w1 - w2;
        if (w0 < -0.05 || w1 < -0.05 || w2 < -0.05) continue;
        const z = w0 * a[2] + w1 * b[2] + w2 * e[2], i = y * W + x;
        if (z <= depth[i]!) continue;
        const u = Math.min(image.w - 1, Math.max(0, Math.floor((w0 * a[3] + w1 * b[3] + w2 * e[3]) * image.w))), v = Math.min(image.h - 1, Math.max(0, Math.floor((w0 * a[4] + w1 * b[4] + w2 * e[4]) * image.h))), o = (v * image.w + u) * 4;
        // 贴图原色偏灰，照三维里打了光的样子提艳一点
        const grey = (image.px[o]! + image.px[o + 1]! + image.px[o + 2]!) / 3;
        depth[i] = z; for (let j = 0; j < 3; j++) px[i * 4 + j] = Math.max(0, Math.min(255, (grey + (image.px[o + j]! - grey) * 1.7) * 1.15 + [6, 2, 26][j]!)); px[i * 4 + 3] = 255;
      }
    }
  }
  g.putImageData(d, 0, 0);
  return (kept = { px, sheet: g.canvas });
};

const deepBlue = rgb('#2a2180'), mid = rgb('#5a48d0'), pale = rgb('#a99bff'), gold = rgb('#ffd98a'), white = rgb('#fffaf0'), rim = rgb('#9fc4ff'), bands = compass.map((m) => rgb(m.color));
/** 那道光半宽几粒：两头收成尖，当中直 */
const beam = (s: number, from: number, to: number, wide: number) => { const q = Math.abs((2 * (s - from)) / (to - from) - 1); return q >= 1 ? 0 : wide * (1 - q ** 2.4) + 0.6; };
/**
 * 狐狸 → 一道直而尖的光 → 刀，中间哪一帧都有一条利落的轮廓。都在「沿刀几成、偏刀轴几粒」里算。
 * thin：狐狸往刀轴上收到几成，收完就是光；grow：柄、镡、鞘从光里长出来，从柄头推到鞘尾几成；color：刀自己的颜色跟上来几成。
 */
export const paintMelt = (g: C2, lit: C2, fox: HTMLCanvasElement, thin: number, grow: number, color: number, t: number) => {
  const sword = pixelSword(), from = fox.getContext('2d')!.getImageData(0, 0, W, H).data, out = sheetOf(), d = out.createImageData(W, H), px = d.data;
  const flat = lerp(1, 0.06, smoothstep01(thin)), long = lerp(1, 1.5, easeInQuad(thin)), wide = 7.5 * smoothstep01(clamp01(thin * 1.5 - 0.3)), reach = lerp(0.34, 0.56, easeOutCubic(thin)), kind = new Uint8Array(W * H), front = 1.12 * grow - 0.06;
  // 先只定哪一粒归谁：1 狐狸，2 光，3 长出来的刀
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, s = alongOf(x, y), off = (x - center[0]) * across[0] + (y - center[1]) * across[1], out1 = clamp01((front - (1 - s)) / 0.05);
    // 刀还没长开的地方是一条细的，长开的地方照真模型的轮廓，从刀轴往两边撑
    if (out1 > 0) { const open = Math.min(1, 1.12 * Math.sin(out1 * Math.PI * 0.5)), [sx, sy] = onBlade(s, off / open), j = Math.floor(sy) * W + Math.floor(sx); if (sx >= 0 && sx < W && sy >= 0 && sy < H && sword.px[j * 4 + 3]) { kind[i] = 3; at[i] = j; continue; } }
    if (Math.abs(off) < beam(s, 0.5 - reach, 0.5 + reach, wide) * (1 - 0.7 * out1) && (out1 < 1 || s < 0.02)) { kind[i] = 2; continue; }
    if (thin < 0.9) { const [sx, sy] = onBlade(0.5 + (s - 0.5) / long, off / flat), j = Math.floor(sy) * W + Math.floor(sx); if (sx >= 0 && sx < W && sy >= 0 && sy < H && from[j * 4 + 3]) { kind[i] = 1; at[i] = j; } }
  }
  const inner = distance(kind.map((v) => (v ? 1 : 0)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, k = kind[i]!; if (!k) continue;
    const e = inner[i]!, o = i * 4, q = at[i]! * 4, s = alongOf(x, y), off = (x - center[0]) * across[0] + (y - center[1]) * across[1], noise = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, hash = noise - Math.floor(noise), done = 1.12 * color - 0.06 - (1 - s);
    let c: readonly number[];
    if (k === 1) c = hash < thin * 1.3 - 0.35 ? (Math.abs(off) < 5 ? white : gold) : [from[q]!, from[q + 1]!, from[q + 2]!];
    // 光：芯子是白的，八样料的颜色一条条贴着边往柄那头跑
    else if (k === 2) c = Math.abs(off) < Math.max(1.2, wide * 0.42) ? white : bands[(((Math.floor(s * 26 - t * 30) + (off > 0 ? 3 : 0)) % 8) + 8) % 8]!;
    else {
      const [red, green, blue] = [sword.px[q]!, sword.px[q + 1]!, sword.px[q + 2]!], light = (red + green + blue) / 3;
      if (Math.abs(done) < 0.018 && color > 0 && color < 1) c = white;
      else if (done > 0) c = e > -1.2 ? rim : [red, green, blue];
      // 颜色没到的地方是刀形的光：亮的部件亮、暗的部件暗，柄和鞘认得出来
      else c = front - (1 - s) < 0.05 ? white : e > -1.2 ? gold : light > 150 ? white : light > 96 ? pale : light > 58 ? mid : deepBlue;
    }
    px[o] = c[0]!; px[o + 1] = c[1]!; px[o + 2] = c[2]!; px[o + 3] = 255;
  }
  out.putImageData(d, 0, 0);
  g.drawImage(out.canvas, 0, 0);
  lit.save(); lit.globalAlpha = lerp(0.35, 0.8, thin) * (1 - 0.7 * color); lit.drawImage(out.canvas, 0, 0); lit.restore();
};
/** 每一粒的颜色从哪一粒取 */
const at = new Int32Array(W * H);
