// 从真下界存档「下界-无结构-1110」里取世界斩要切开的那一块，存成一张 PNG（每像素四格），给 作品/酒狐不放水/地点/下界剖面/ 用。范围、方块号都在那边的 体素.ts。
// 跑法：./anim --work 酒狐不放水 probe sourcing/extract/下界剖面.ts <输出.png>，再 ./anim --work 酒狐不放水 assets add 数据/下界剖面/体素 <输出.png> --replace
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const code = process.env.ANIM_CODE_ROOT!, load = (file: string) => import(pathToFileURL(path.join(code, file)).href);
const { kept, savedCode, savedCorner, size, slab, unknown } = await load('作品/酒狐不放水/地点/下界剖面/体素.ts');
const { readRegion } = await load('pipeline/世界/存档.ts');
const { config } = await load('pipeline/环境/配置.ts');
const out = process.argv[2];
if (!out) throw new Error('给出输出的 PNG 路径');

const regions = path.join(config('游戏'), '取材服务端', '下界-无结构-1110', 'DIM-1', 'region');
const cells = new Uint8Array(size.x * size.y * size.z), cut = slab.cutZ - slab.z0;
for (let rz = savedCorner.z >> 9; rz <= (savedCorner.z + size.z - 1) >> 9; rz++)
  for (let rx = savedCorner.x >> 9; rx <= (savedCorner.x + size.x - 1) >> 9; rx++) {
    const r = readRegion(path.join(regions, `r.${rx}.${rz}.mca`), rx, rz, '1110')!.columnSeg;
    for (let c = 0, k = 0; c < 512 * 512; k += r['段数'][c++]!) {
      const x = rx * 512 + (c & 511) - savedCorner.x, z = rz * 512 + (c >> 9) - savedCorner.z;
      if (x < 0 || x >= size.x || z < 0 || z >= size.z) continue;
      for (let i = k, top = r.yTop; i < k + r['段数'][c]!; top = r.bottom[i++]! - 1)
        for (let y = Math.min(size.y - 1, top); y >= Math.max(0, r.bottom[i]!); y--) cells[(y * size.z + z) * size.x + x] = savedCode(r.stateTable[r.state[i]!]!, y);
    }
  }
// 离西面、断面都远的格子看不见，不存
for (let z = 0; z < size.z; z++) for (let x = kept; x < size.x; x++) if (z < cut - kept || z >= cut + kept) for (let y = 0; y < size.y; y++) cells[(y * size.z + z) * size.x + x] = unknown;

/** 逐行按上一行相减（PNG 的 Up 滤波）：方块一层层差不多，这样压得最小 */
const png = (width: number, height: number, bytes: Uint8Array) => {
  const row = width * 4, raw = Buffer.alloc((row + 1) * height);
  for (let y = 0; y < height; y++) { raw[y * (row + 1)] = 2; for (let i = 0; i < row; i++) raw[y * (row + 1) + 1 + i] = (bytes[y * row + i]! - (y ? bytes[(y - 1) * row + i]! : 0)) & 255; }
  const chunk = (type: string, body: Buffer) => { const head = Buffer.from(type), size = Buffer.alloc(4), crc = Buffer.alloc(4); size.writeUInt32BE(body.length); crc.writeUInt32BE(crc32(Buffer.concat([head, body]))); return Buffer.concat([size, head, body, crc]); };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
};
const file = png(size.x / 4, size.y * size.z, cells);
fs.writeFileSync(out, file);
console.log(`${out}：${size.x}×${size.y}×${size.z} 格，${(file.length / 1024).toFixed(0)} KB`);
