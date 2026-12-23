// 笔触图：流光、旋风、火都从这张图里取一缕缕的纹（按种子生成的像素，纯函数）。横是沿着流的方向，竖是横过带子，四边接得上，顺着流滚多远都没有缝。
// 四个通道：R 细丝、G 宽笔触、B 打着卷的噪声（火、烧蚀用）、A 断开的小片。细丝和笔触是一根根两头尖、略弯的梭子叠出来的：方格噪声拉长了是一段段的方块，不像笔画。
import { clamp01, mulberry32, smoothstep01 } from '@engine/core/数学.ts';

export const strokeSheet = { width: 1024, height: 512 } as const;
const { width, height } = strokeSheet;

/** 往一层里叠 count 根梭子：half 半长、thick 半粗（占整张图的几成），取在两数之间 */
const spindles = (seed: number, count: number, half: readonly [number, number], thick: readonly [number, number], bend: number): Float32Array => {
  const out = new Float32Array(width * height), rand = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const cx = rand() * width, cy = rand() * height, l = (half[0] + (half[1] - half[0]) * rand()) * width, w = (thick[0] + (thick[1] - thick[0]) * rand() ** 2) * height, amp = 0.45 + 0.55 * rand(), lean = (rand() - 0.5) * bend * height, curl = (rand() - 0.5) * bend * height;
    for (let x = Math.ceil(cx - l); x <= cx + l; x++) {
      const t = (x - cx) / l, k = 1 - t * t, thin = w * (0.3 + 0.7 * k), y0 = cy + lean * t + curl * t * t, reach = thin * 2.4;
      for (let y = Math.ceil(y0 - reach); y <= y0 + reach; y++) {
        const d = (y - y0) / thin;
        out[(((y % height) + height) % height) * width + (((x % width) + width) % width)]! += amp * k * Math.exp(-d * d);
      }
    }
  }
  return out;
};
/** 拉到差不多的浓淡：均值 mean、起伏 spread，着色器里的门槛才好定 */
const level = (v: Float32Array, mean: number, spread: number): Float32Array => {
  let sum = 0, square = 0;
  for (const x of v) { sum += x; square += x * x; }
  const m = sum / v.length, k = spread / (Math.sqrt(square / v.length - m * m) || 1);
  return v.map((x) => clamp01((x - m) * k + mean));
};
/** 四边接得上的分形噪声，格子从 4×4 起每层加倍 */
const turbulence = (seed: number): Float32Array => {
  const size = 256, small = new Float32Array(size * size), rand = mulberry32(seed);
  for (let octave = 0, n = 4, amp = 0.5; octave < 5; octave++, n *= 2, amp *= 0.52) {
    const grid = Float32Array.from({ length: n * n }, () => rand());
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = (x / size) * n, v = (y / size) * n, i = Math.floor(u), j = Math.floor(v), a = smoothstep01(u - i), b = smoothstep01(v - j), i1 = (i + 1) % n, j1 = (j + 1) % n;
        const top = grid[j * n + i]! * (1 - a) + grid[j * n + i1]! * a, low = grid[j1 * n + i]! * (1 - a) + grid[j1 * n + i1]! * a;
        small[y * size + x]! += amp * (top * (1 - b) + low * b);
      }
  }
  const out = new Float32Array(width * height), sx = size / width, sy = size / height;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = x * sx, v = y * sy, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, i1 = (i + 1) % size, j1 = (j + 1) % size;
      out[y * width + x] = (small[j * size + i]! * (1 - a) + small[j * size + i1]! * a) * (1 - b) + (small[j1 * size + i]! * (1 - a) + small[j1 * size + i1]! * a) * b;
    }
  return out;
};

export const strokePixels = (): Uint8Array<ArrayBuffer> => {
  const layers = [
    level(spindles(311, 620, [0.07, 0.24], [0.0035, 0.012], 0.03), 0.42, 0.25),
    level(spindles(522, 150, [0.1, 0.3], [0.014, 0.05], 0.09), 0.42, 0.24),
    level(turbulence(733), 0.5, 0.2),
    level(spindles(944, 900, [0.012, 0.05], [0.003, 0.011], 0.02), 0.18, 0.24),
  ];
  const px = new Uint8Array(width * height * 4);
  layers.forEach((layer, c) => { for (let i = 0; i < layer.length; i++) px[i * 4 + c] = Math.round(layer[i]! * 255); });
  return px;
};
