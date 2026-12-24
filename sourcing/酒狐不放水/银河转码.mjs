// 真银河：NASA/Goddard Space Flight Center Scientific Visualization Studio「Deep Star Maps 2020」，Gaia DR2: ESA/Gaia/DPAC。
// 从 https://science.nasa.gov/svs/deep-star-maps-2020/ 的两张 16K 银道图（正中是银心，经度往左增）裁一块、缩小，按 13 档对数编码成 PNG，着色器里按 (exp2(13x)-1)/4096 还原线性光。
// starmap_2020_16k_gal.exr 带亮星，给裂口外头用；milkyway_2020_16k_gal.exr 不带依巴谷、第谷的亮星，放大了贴断面用，亮星由着色器画。
// 用法：node 银河转码.mjs <EXR> <输出 PNG> [缩小几倍=2] [银纬上下各留几度=45] [银经左右各留几度=180] [大块明暗压掉几成=0] [尘带提几成=0]
// 后两个给断面用：抹匀了看，最亮处还是最暗处的六倍多，不压平，铺满一整面墙时只有正中有云。只动明暗，不改颜色和形状。
// EXR 逐块（16 行）读，只认 ZIP 压缩的半精度 RGB，不把整张摊开（摊开要 1 GB）。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { closeSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const [input, output, shrinkText = '2', latText = '45', lonText = '180', flatText = '0', dustText = '0'] = process.argv.slice(2);
if (!input || !output) throw new Error('需要输入 EXR 和输出 PNG 两个路径');
const shrink = Number(shrinkText), lat = Number(latText), lon = Number(lonText), flat = Number(flatText), dust = Number(dustText);
const known = { '20363595f309da9626111937d6d75555530937914527abbd6d81132764434aa7': 'starmap', 'ee023f03e99466b3829117c15a001269ba32a3fecb6012d0b2d41f201c955351': 'milkyway' };
assert.ok(known[createHash('sha256').update(readFileSync(input)).digest('hex')], '不是登记过的那两张 EXR');

const file = openSync(input, 'r');
const read = (at, size) => { const b = Buffer.allocUnsafe(size); readSync(file, b, 0, size, at); return b; };
const head = read(0, 4096), fields = {};
let p = 8;
const text = () => { const end = head.indexOf(0, p), s = head.toString('latin1', p, end); p = end + 1; return s; };
while (head[p] !== 0) { const name = text(); text(); const size = head.readInt32LE(p); p += 4; fields[name] = head.subarray(p, p + size); p += size; }
p += 1;
const width = fields.dataWindow.readInt32LE(8) + 1, height = fields.dataWindow.readInt32LE(12) + 1;
assert.deepEqual([width, height, fields.compression[0]], [16384, 8192, 3]);
const blocks = Math.ceil(height / 16), offsets = read(p, blocks * 8);

/** 半精度 → 线性值 */
const half = Float32Array.from({ length: 65536 }, (_, i) => { const e = (i >> 10) & 31, m = i & 1023, v = e === 0 ? m * 2 ** -24 : e === 31 ? 0 : (1 + m / 1024) * 2 ** (e - 15); return i & 32768 ? 0 : v; });
/** 一块 16 行 → 先预测、再两半交错还原。通道在一行里按 B、G、R 排 */
const block = (y) => {
  const at = Number(offsets.readBigUInt64LE((y / 16) * 8)), size = read(at + 4, 4).readInt32LE(0), want = width * 16 * 6, raw = read(at + 8, size);
  if (size === want) return raw;
  const d = inflateSync(raw), out = Buffer.allocUnsafe(want), mid = (want + 1) >> 1;
  for (let i = 1; i < want; i++) d[i] = (d[i - 1] + d[i] - 128) & 255;
  for (let i = 0; i < mid; i++) { out[i * 2] = d[i]; if (i * 2 + 1 < want) out[i * 2 + 1] = d[mid + i]; }
  return out;
};

const x0 = Math.round(width * (0.5 - lon / 360)), w = Math.round((width * lon) / 180 / shrink), y0 = Math.round(height * (0.5 - lat / 180)), h = Math.round((height * lat) / 90 / shrink);
const light = new Float32Array(w * h * 3);
let held = -1, words;
for (let y = 0; y < h; y++) {
  const line = light.subarray(y * w * 3, (y + 1) * w * 3);
  for (let k = 0; k < shrink; k++) {
    const from = y0 + y * shrink + k, start = from - (from % 16);
    if (start !== held) { const b = block(start); words = new Uint16Array(b.buffer, b.byteOffset, b.length / 2); held = start; }
    for (let c = 0; c < 3; c++) {
      const row = ((from % 16) * 3 + (2 - c)) * width + x0;
      for (let x = 0; x < w * shrink; x++) line[((x / shrink) | 0) * 3 + c] += half[words[row + x]];
    }
  }
}
for (let i = 0; i < light.length; i++) light[i] /= shrink ** 2;
closeSync(file);

/** 三遍盒式模糊，近似高斯；出了边镜像着取 */
const blur = (from, r) => {
  const a = Float32Array.from(from);
  for (const [n, lines, step, jump] of [[h, w, w, 1], [w, h, 1, w]]) {
    const sum = new Float64Array(n + 2 * r + 2), mirror = (i) => { const m = Math.abs(i); return m >= n ? 2 * (n - 1) - m : m; };
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < lines; i++) {
      for (let x = 0; x < n + 2 * r + 1; x++) sum[x + 1] = sum[x] + a[i * jump + mirror(x - r) * step];
      for (let x = 0; x < n; x++) a[i * jump + x * step] = (sum[x + 2 * r + 1] - sum[x]) / (2 * r + 1);
    }
  }
  return a;
};
if (flat || dust) {
  const log = new Float32Array(w * h), degree = (width / 360) / shrink;
  for (let i = 0; i < log.length; i++) log[i] = Math.log(0.3 * light[i * 3] + 0.6 * light[i * 3 + 1] + 0.1 * light[i * 3 + 2] + 4e-4);
  const wide = blur(log, Math.round(5.3 * degree)), fine = blur(log, Math.round(0.57 * degree)), middle = Float32Array.from(wide).sort()[wide.length >> 1];
  for (let i = 0; i < log.length; i++) { const k = Math.exp((middle - wide[i]) * flat + (fine[i] - wide[i]) * dust); for (let c = 0; c < 3; c++) light[i * 3 + c] *= k; }
}

const stride = w * 4, scan = Buffer.allocUnsafe((stride + 1) * h), encode = (v) => Math.min(255, Math.round((255 / 13) * Math.log2(1 + 4096 * v)));
for (let y = 0; y < h; y++) {
  const o = y * (stride + 1);
  scan[o] = 1;
  let r = 0, g = 0, b = 0;
  for (let x = 0; x < w; x++) {
    const [nr, ng, nb] = [0, 1, 2].map((c) => encode(light[(y * w + x) * 3 + c])), q = o + 1 + x * 4;
    scan[q] = nr - r; scan[q + 1] = ng - g; scan[q + 2] = nb - b; scan[q + 3] = x === 0 ? 255 : 0;
    [r, g, b] = [nr, ng, nb];
  }
}
const chunk = (name, payload) => {
  const b = Buffer.allocUnsafe(payload.length + 12);
  b.writeUInt32BE(payload.length);
  b.write(name, 4, 4, 'ascii');
  payload.copy(b, 8);
  b.writeUInt32BE(crc32(b.subarray(4, 8 + payload.length)), 8 + payload.length);
  return b;
};
const info = Buffer.alloc(13);
info.writeUInt32BE(w, 0); info.writeUInt32BE(h, 4); info[8] = 8; info[9] = 6;
const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', info), chunk('IDAT', deflateSync(scan, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
writeFileSync(output, png);
console.log(w, h, png.length, createHash('sha256').update(png).digest('hex'));
