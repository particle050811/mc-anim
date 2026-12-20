// ./anim --work 天堂陨落长弓 probe <本文件> <输出目录> [雨点.ts 所在目录]
// 只读当前登记的末地包和近地落点，写出一份自足的场模块。未指定近地落点目录就读作品场目录。
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { mulberry32 } from '@engine/core/数学.ts';

// 共享代码开始
export type EndRainBand = 'near' | 'mid' | 'far';
const bands: Record<EndRainBand, [number, number, number, number]> = {
  near: [40, 320, 1200, 790381],
  mid: [320, 750, 2800, 924659],
  far: [750, 1700, 4500, 508542],
};

// 落点位于外岛方块顶面中心 (1268.5, 59, 190.5)。从主岛俯瞰外岛时，额外照顾主岛和两侧岛弧。
const center = [1268, 59, 190] as const;
function* candidates(band: EndRainBand): Generator<[number, number]> {
  const [inner, outer, , seed] = bands[band];
  const rng = mulberry32(seed);
  const between = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
  for (;;) {
    const k = rng();
    let x = between(-outer, outer), z = between(-outer, outer);
    if (band === 'far' && k < .046) {
      x = between(-112, 112) - center[0];
      z = between(-112, 112) - center[2];
    } else if (band === 'far' && k < .48) {
      x = between(380, 2090) - center[0];
      z = between(-575, 868) - center[2];
    } else if (band === 'mid' && k < .32) {
      x = between(760, 1795) - center[0];
      z = between(-400, 727) - center[2];
    }
    const r2 = x * x + z * z;
    if (r2 < inner * inner || r2 >= outer * outer) continue;
    yield [x, z];
  }
}
// 共享代码结束

const root = process.env.ANIM_CODE_ROOT!;
const work = process.env.ANIM_WORK_ROOT!;
const scene = path.join(work, '场', '1-天陨');
const out = process.argv[2] ?? import.meta.dirname;
const nearFile = path.resolve(process.argv[3] ?? scene, '雨点.ts');
const { rainSites } = await import(pathToFileURL(nearFile).href);
const { PackBlockSource } = await import(path.join(root, 'pipeline/世界/查询/源.ts'));
const { loadVoxelLib } = await import(path.join(root, 'pipeline/世界/体素库.ts'));
const { readTerrainTable, versionDir } = await import(path.join(root, 'pipeline/世界/版本.ts'));
const pack = '天陨末地';
const version = readTerrainTable().pack[pack].version;
const world = new PackBlockSource(versionDir(pack, version), await loadVoxelLib(), pack);
const nearGround = new Set<string>(rainSites('end').map(([x, , z]: number[]) => x + ',' + z));
const buckets = new Map<string, [number, number][]>();
const bin = (x: number, z: number) => Math.floor(x / 16) + ',' + Math.floor(z / 16);

function accept(x: number, z: number, radius: number) {
  if (nearGround.has(x + ',' + z)) return false;
  for (let j = -16; j <= 16; j += 16) for (let i = -16; i <= 16; i += 16) {
    const neighbors = buckets.get(bin(x + i, z + j));
    if (neighbors?.some(([u, v]) => (u - x) ** 2 + (v - z) ** 2 < radius * radius)) return false;
  }
  return true;
}

function sample(band: EndRainBand) {
  const count = bands[band][2];
  const bytes: number[] = [];
  let n = 0, rejected = 0, main = 0, exposed = 0, seen = 0;
  for (const [x, z] of candidates(band)) {
    if (++seen > 2000000) throw new Error(band + ' 落点不足，核对包版本和可见范围');
    const gx = x + center[0], gz = z + center[2];
    const onMain = gx * gx + gz * gz <= 160 ** 2;
    const inShot = gx >= -130 && gx <= 1920 && gz >= -430 && gz <= 745;
    const gap = band === 'near' ? 6 : band === 'mid' ? 8 : onMain ? 6 : inShot ? 10 : 13;
    const top = world.topBlockAt(gx, gz);
    if (!top || top.state !== 'minecraft:end_stone' || !accept(x, z, gap)) {
      rejected++;
      continue;
    }
    const id = bin(x, z);
    if (!buckets.has(id)) buckets.set(id, []);
    buckets.get(id)!.push([x, z]);
    while (rejected > 0) {
      const skips = Math.min(128, rejected);
      bytes.push(127 + skips);
      rejected -= skips;
    }
    if (top.y < 0 || top.y >= 127) throw new Error('末地石超出高度编码区间');
    bytes.push(top.y + 1);
    if (onMain) main++;
    if (inShot) exposed++;
    if (++n === count) break;
  }
  console.log(band, { count, main, exposed, seen, bytes: bytes.length });
  return Buffer.from(bytes).toString('base64').match(/.{1,180}/g)!.map((line) => "    '" + line + "'").join(' +\n');
}

// 探针和画面用同一段候选算法。每个候选只需记录游戏格顶高，跳过的格按连续个数编码。
const code = readFileSync(import.meta.filename, 'utf8').replaceAll('\r\n', '\n').split('// 共享代码开始\n')[1]!.split('// 共享代码结束')[0]!;
const generated = `// 由生成末地远雨点.ts 读取天陨末地 ${version} 的 L0 地表生成。只选无遮挡的末地石，跳过虚空和近地段已选的格子。
import { base64Bytes } from '@engine/core/base64.ts';
import { mulberry32 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';

${code}
const profiles: Record<EndRainBand, string> = {
  near:
${sample('near')},
  mid:
${sample('mid')},
  far:
${sample('far')},
};

function unpack(band: EndRainBand): V3[] {
  const sites: V3[] = [];
  const cells = candidates(band);
  for (const h of base64Bytes(profiles[band])) {
    if (h < 128) {
      const [x, z] = cells.next().value;
      sites.push([x, h - center[1], z]);
    } else {
      for (let n = h - 127; n > 0; n--) cells.next();
    }
  }
  if (sites.length !== bands[band][2]) throw new Error('末地远雨点数据不完整');
  return sites;
}

const cache = new Map<EndRainBand | 'all', V3[]>();

/** 局部 three 坐标，Y 上。各圈内顺序已打散，可按前缀抽样。默认从近到远依次返回三圈。 */
export function endRainSites(band?: EndRainBand): V3[] {
  const key = band ?? 'all';
  const prev = cache.get(key);
  if (prev) return prev;
  const sites = band ? unpack(band) : [...endRainSites('near'), ...endRainSites('mid'), ...endRainSites('far')];
  cache.set(key, sites);
  return sites;
}
`;
writeFileSync(path.join(out, '末地远雨点.ts'), generated);
