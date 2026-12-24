// 狐狸变成刀：先是轮廓从狐狸一路变成刀（两张剪影的「离边多远」插值），颜色后跟上。纯画法。
// 刀的剪影和颜色都从真模型投影来，和画面.tsx 里那把三维的刀分毫不差，亮开那一下直接换上去。
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import skin from 'asset:贴图/物品/无尽拔刀剑';
import { infinityBlade, parts as bladeParts } from '../../物品/无尽拔刀剑.tsx';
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
const maskOf = (px: Uint8ClampedArray) => { const m = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) m[i] = px[i * 4 + 3]! > 100 ? 1 : 0; return m; };

let kept: { px: Uint8ClampedArray; dist: Float32Array; sheet: HTMLCanvasElement } | undefined;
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
  return (kept = { px, dist: distance(maskOf(px)), sheet: g.canvas });
};

const deepBlue = rgb('#2a2180'), mid = rgb('#5a48d0'), pale = rgb('#a99bff'), gold = rgb('#ffd98a'), white = rgb('#fffaf0'), rim = rgb('#9fc4ff'), bands = compass.map((m) => rgb(m.color));
/** morph：轮廓变到几成；color：刀自己的颜色从柄头往鞘尾跟上来几成 */
export const paintMelt = (g: C2, lit: C2, fox: HTMLCanvasElement, morph: number, color: number, t: number) => {
  const sword = pixelSword(), from = fox.getContext('2d')!.getImageData(0, 0, W, H).data, dist = distance(maskOf(from)), out = sheetOf(), d = out.createImageData(W, H), px = d.data, sweep = smoothstep01(clamp01(morph * 1.2)) * 1.2 - 0.1;
  // 两张剪影按「离边多远」掺，掺完再量一遍离边多远，亮边才一样粗
  // 中途鼓一点，像一团化开的光，细的地方才不会断
  const swell = 5 * Math.sin(Math.PI * morph), shape = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) shape[i] = lerp(dist[i]!, sword.dist[i]!, morph) <= swell ? 1 : 0;
  const inner = distance(shape);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, e = inner[i]!;
    if (e > 0) continue;
    const s = alongOf(x, y), noise = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, hash = noise - Math.floor(noise), done = 1 - s < color * 1.12 - 0.04, front = Math.abs(1 - s - (color * 1.12 - 0.04)) < 0.02 && color > 0 && color < 1, o = i * 4;
    let c: readonly number[];
    if (front) c = white;
    else if (done && e > -1.2) c = rim;
    else if (done && sword.px[o + 3]) c = [sword.px[o]!, sword.px[o + 1]!, sword.px[o + 2]!];
    else if (e > -1.2) c = gold;
    else if (from[o + 3] && s > sweep + (hash - 0.5) * 0.07) c = [from[o]!, from[o + 1]!, from[o + 2]!];
    else {
      // 尾巴那半截：八样料的颜色一条条顺着鞘走，越往柄头越收进夜空色里
      const off = (x - center[0]) * across[0] + (y - center[1]) * across[1], lane = Math.floor((off + 40 - s * 30) / 4.2 + Math.sin(s * 9 - t * 9) * 0.8), stripe = bands[((lane % 8) + 8) % 8]!, body = e < -7 ? deepBlue : e < -3.5 ? mid : pale, fur = 0.4 + 0.1 * morph + (((lane * 5) % 7) - 3) * 0.018;
      c = s < fur ? stripe : hash > 0.985 ? white : body;
    }
    px[o] = c[0]!; px[o + 1] = c[1]!; px[o + 2] = c[2]!; px[o + 3] = 255;
  }
  out.putImageData(d, 0, 0);
  g.drawImage(out.canvas, 0, 0);
  lit.save(); lit.globalAlpha = (0.35 + 0.35 * morph) * (1 - 0.75 * color); lit.drawImage(out.canvas, 0, 0); lit.restore();
};
