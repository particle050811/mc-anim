// ./anim --work 天堂陨落长弓 probe <本文件> [输出目录]
// 默认复算并校验侵蚀.tsx 的样本。指定输出目录时，保留现有的渲染代码，在该目录生成整份侵蚀.tsx。
// 地形版本、冲击点或挖除曲线变化时，先按生成地壳.ts 重采，再运行本脚本。
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { clamp, smoothstep, mulberry32 } from '@engine/core/数学.ts';
import { rigSpline, type SplineKey } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';

const root = process.env.ANIM_CODE_ROOT!;
const stage = path.join(process.env.ANIM_WORK_ROOT!, '场/1-天陨');
const { PackBlockSource } = await import(path.join(root, 'pipeline/世界/查询/源.ts'));
const { loadVoxelLib } = await import(path.join(root, 'pipeline/世界/体素库.ts'));
const { readTerrainTable, versionDir } = await import(path.join(root, 'pipeline/世界/版本.ts'));
const { scars, cutTime, waveDelay, ejectaSites } = await import(path.join(stage, '地壳.ts'));
const { terrainIds } = await import(path.join(stage, '地形包.ts'));
const tables = readTerrainTable().pack, lib = await loadVoxelLib();
const crust = readFileSync(path.join(stage, '地壳.ts'), 'utf8');

type Slice = { state: string | null; topY: number; bottom: number };
type Ground = { base: number; top: number };
type Scar = { x: number; z: number; r: number; at: number };
type Cell = { k: number; x: number; z: number; low: number; high: number; ceiling: number; top: number; bone: number; light: number };
type Hill = { cells: Cell[]; startX: number; startZ: number; row: number; step: number; seed: number };
type Anchor = [x: number, z: number, length: number, width: number, peak: number, angle: number, step: number];
// 与地壳.ts 的实测原点相同，Y 是落点正下方方块的顶面。
const origins = {
  nether: [898, 50, -300], end: [1268, 59, 190],
  sky: [364, 169, 224], earth: [7966, 110, -5496],
};
type Realm = keyof typeof origins;

// 每界的近景脊线由镜头构图指定。其余按地壳实测碎块落点和周围的有效地表选取。
const anchors: Record<Realm, Anchor[]> = {
  nether: [[-37, -15, 21, 8, 14, .25, 1], [17, -15, 21, 11, 19, -.83, 1], [9, 22, 16, 8, 12, .11, 1], [62, -17, 39, 17, 20, -.46, 2]],
  end: [[17, 17, 26, 11, 14, -.52, 1], [33, -12, 21, 9, 18, -.76, 1], [-68, -45, 33, 18, 26, .44, 2], [37, 54, 46, 22, 28, .17, 2]],
  sky: [[20, -4, 22, 10, 14, -.67, 1], [18, 20, 27, 10, 18, .06, 1], [-32, -45, 32, 15, 19, -.45, 2], [62, -21, 38, 15, 28, -.75, 2]],
  earth: [[-23, -4, 24, 10, 16, .92, 1], [-7, 24, 26, 11, 15, .12, 1], [11, -29, 22, 10, 14, -.12, 1], [-57, -27, 39, 16, 27, -.53, 2]],
};

const { sin, cos, hypot, PI: pi } = Math;
const key = (x: number, z: number) => x * 8192 + z;

function sampler(realm: Realm, version: string) {
  const [cx, cy, cz] = origins[realm], [pack] = terrainIds(realm);
  const source = new PackBlockSource(versionDir(pack, version), lib, pack);
  const ground = (x: number, z: number) => {
    const col: Slice[] = source.列(cx + x, cz + z)?.segment ?? [];
    if (realm === 'nether') {
      const space = col.find(c => c.state === 'minecraft:air' && c.bottom <= 71 && c.topY >= 68 && c.topY - c.bottom >= 9);
      if (!space) return;
      const bed = col.find(s => s.topY === space.bottom - 1);
      if (!bed?.state || !/^minecraft:(netherrack|basalt|smooth_basalt|blackstone|magma_block|nether_gold_ore|nether_quartz_ore|gravel|soul_sand|soul_soil|crimson_nylium|warped_nylium)(?:\[|$)/.test(bed.state)) return;
      return { base: space.bottom - cy, top: space.topY - cy - 1 };
    }
    const bed = col.find(s => s.state && !/^minecraft:(air|short_grass|grass|tall_grass|fern|large_fern|snow|dandelion|poppy|tall_seagrass|dead_bush|chorus_plant|chorus_flower|[a-z_]*_leaves|[a-z_]*_log)(?:\[|$)/.test(s.state));
    if (!bed?.state || !(realm === 'end' ? bed.state === 'minecraft:end_stone' : /^minecraft:(grass_block|dirt|coarse_dirt|podzol|gravel|stone|andesite|diorite|granite|sand|snow_block)(?:\[|$)/.test(bed.state))) return;
    const base = bed.topY + 1 - cy;
    if (realm === 'sky' && base < -20 || base < -80 || base > 67) return;
    return { base, top: base + 100 };
  };
  const columns = new Map<number, Ground | undefined>();
  return (x: number, z: number) => {
    const k = key(x, z);
    if (!columns.has(k)) columns.set(k, ground(x, z));
    return columns.get(k);
  };
}


// 下界两次取景都要留出通道。只保留 0～53/30 秒的决定性插值锚点与后一个切线点。
// 来自地形.ts 的 9723c52dd、5383dd064。变焦、反冲与其余三界视轴不改变本批结果。
function netherViews() {
  const paths: [sec: number, eye: V3, target: V3][][] = [
    [
      [0, [37, 45, 7], [-5, 6, -4]], [.60, [24, 28, 9], [-2, 5, -1]], [1.06, [13.1, 9, 7.2], [0, 4.7, 0]],
      [1.40, [7.25, 1.74, 5.8], [0, 3.95, 0]], [1.54, [7.3, 1.96, 7.2], [0, 3.4, 0]],
      [1.94, [6.7, 2.8, 9.4], [0, 3.9, 0]], [2.29, [11, 14, 20], [-5, 0, -8]],
    ],
    [
      [0, [36.6, 23, 1.32], [-3.6, 3.4, -6]], [.48, [23.88, 14.9, 6.1], [-3, 4.9, -2.1]],
      [.91, [16.1, 5.2, 7.7], [-1.7, 5.3, -.7]], [1.15, [15.3, 3.3, 7.4], [-1, 6.3, -1.7]],
      [1.29, [14.7, 2.4, 7.9], [-.5, 8.7, -.67]], [1.348, [14.25, 1.94, 8.08], [-.17, 7.6, -.22]],
      [1.4, [13.96, 1.76, 8.22], [0, 4.16, 0]], [1.52, [13.74, 1.68, 8.41], [0, 4., 0]],
      [1.92, [11.8, 3.3, 11.5], [0, 3.03, 0]], [2.29, [11, 14, 20], [-5, 0, -8]],
    ],
  ];
  return paths.flatMap(track => {
    const keys: SplineKey[] = track.map(([sec, pos, tgt]) => [sec, { pos, tgt, lens: 1 }]);
    return Array.from({ length: 54 }, (_, i) => rigSpline(keys, i / 30));
  });
}

function spine(realm: Realm, version: string) {
  const ground = sampler(realm, version);
  const hits: Scar[] = scars(realm);
  const hills: Hill[] = [], taken = new Set<number>();
  const random = mulberry32({ nether: 214, end: 437, sky: 753, earth: 127 }[realm]);
  const approach = realm === 'nether' ? netherViews() : [];
  // 合并格需要在原始缓入缓出与本版冲击波下都在一帧内同步切除。
  // waveDelay 在整半径处给出全时长，复用当前落点参数，旧曲线只用于分组。
  const oldTime = (x: number, z: number) => {
    let first = Infinity;
    for (const s of hits) {
      const d = hypot(x - s.x, z - s.z);
      if (d > s.r + 5) continue;
      const q = Math.min(1, d / (1 + 5 / s.r) / s.r);
      first = Math.min(first, s.at + waveDelay(realm, s, s.r) * (q < .5 ? Math.sqrt(q / 2) : 1 - Math.sqrt((1 - q) / 2)));
    }
    return first;
  };
  const axisSafe = (x: number, z: number, h: number, y: number, step: number) => {
    if (hits.some(s => hypot(x - s.x, z - s.z) <= 10.4 + step * .71)) return false;
    if (realm !== 'nether' || hypot(x, z) > 85) return true;
    if (x > 23 && z > -13 && z < 22) return false;
    for (const { pos: [a, b, c], tgt: [tx, ty, tz] } of approach) {
      const dx = tx - a, dz = tz - c;
      const t = clamp(((x - a) * dx + (z - c) * dz) / (dx * dx + dz * dz + 1e-8), 0, 1);
      const dy = b + (ty - b) * t;
      const radius = t < .64 ? 6.7 : 3.2;
      if (dy >= y - 2.5 && dy <= h + 2.5 && hypot(a + t * dx - x, c + t * dz - z) < radius + step * .71) return false;
    }
    return true;
  };
  const supportAt = (x: number, z: number, n: number) => {
    let low = 999, high = -999, ceiling = 999, first = 999, last = -999, near = 999, far = -999;
    for (let i = x; i < x + n; i++) for (let j = z; j < z + n; j++) {
      if (taken.has(key(i, j))) return;
      const at = cutTime(realm, i, j);
      if (!Number.isFinite(at)) return;
      const g = ground(i, j);
      if (!g || g.base < -63 || g.base > 63) return;
      low = Math.min(low, g.base); high = Math.max(high, g.base); ceiling = Math.min(ceiling, g.top);
      first = Math.min(first, at); last = Math.max(last, at);
      const due = n === 1 || realm === 'earth' ? at : oldTime(i, j);
      near = Math.min(near, due); far = Math.max(far, due);
      if (last - first > 1 / 60 || far - near > 1 / 60 || !Number.isFinite(due)) return;
      if (high - low > Math.max(2, n)) return;
    }
    if (ceiling - high < 2) return;
    return { low, high, ceiling };
  };
  function crop(a: Anchor, seed: number) {
    const [px, pz, len, width, peak, angle, step] = a;
    const rng = mulberry32(seed);
    const ux = cos(angle), uz = sin(angle), offset = (step - 1) / 2;
    const phi = 2 * pi * rng();
    const ridge = (u: number) => .34 * sin(5 * u + phi) + .17 * sin(9 * u + phi * .76) + .25 * u * u * sin(7 * u);
    const lobes = [];
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) * .195 + .07 * (rng() - .5);
      lobes.push({ u, v: ridge(u) + .24 * (rng() - .5), r: .21 + .14 * rng(), w: .47 + .38 * rng(), h: (.57 + .54 * rng()) * (1 - .55 * u * u) });
    }
    const roots = [];
    for (let i = 0; i < 8; i++) {
      const u = (rng() - .5) * 1.45, v = ridge(u), sub = (i % 2 ? 1 : -1);
      const du = (rng() - .5) * .79, dv = (.7 + rng() * .94) * sub;
      roots.push({ u, v, du, dv, r: .058 + rng() * .14, h: .11 + .23 * rng() });
    }
    // 九个隆起和八条侧根共同决定外轮廓。碰到悬空、熔岩或分帧断开的支撑格就留空。
    const nodes = new Map<number, Cell>();
    const bound = Math.ceil((len + width * 1.8) / step);
    const row = bound * 2 + 1;
    const startX = Math.floor(px) - bound * step, startZ = Math.floor(pz) - bound * step;
    for (let j = 0; j < row; j++) for (let i = 0; i < row; i++) {
      const x = startX + i * step, z = startZ + j * step;
      const dx = x + offset - px, dz = z + offset - pz;
      const u = (dx * ux + dz * uz) / len, v = (dz * ux - dx * uz) / width;
      if (Math.abs(u) > 1.35 || Math.abs(v) > 2.37) continue;
      const undulation = .44 * sin(v * 5.14 + u * 10.6 + phi) + .32 * cos(u * 19.5 - 3.6 * v + phi) + .24 * sin(v * 9.17 + u * 34.12);
      let body = Math.max(0, 1 - u * u - (v - ridge(u)) ** 2) * .49;
      for (const c of lobes) {
        const r = (u - c.u) ** 2 / (c.r * c.r) + (v - c.v) ** 2 / (c.w * c.w);
        if (r < 1) body = Math.max(body, Math.sqrt(1 - r) * c.h);
      }
      let cord = 0;
      for (const r of roots) {
        const advance = clamp(((u - r.u) * r.du + (v - r.v) * r.dv) / (r.du * r.du + r.dv * r.dv), 0, 1);
        const a = u - r.u - r.du * advance, b = v - r.v - r.dv * advance - .084 * sin(advance * 7.6 + phi) * advance;
        const rad = r.r * (1 - .75 * advance) + .33 * step / width;
        const d = (a * a * len * len / (width * width) + b * b) / (rad * rad);
        if (d < 1) cord = Math.max(cord, (1 - d * .84) * r.h * (1 - .65 * advance));
      }
      const field = Math.max(cord, body * (.94 + .36 * undulation));
      if (field < .025) continue;
      const support = supportAt(x, z, step);
      if (!support) continue;
      const { low, high, ceiling } = support;
      const top = Math.min(ceiling, high + Math.max(1, Math.round(field * peak)));
      if (!axisSafe(x + offset, z + offset, top, low, step)) continue;
      const k = j * row + i;
      nodes.set(k, { k, x, z, low, high, ceiling, top, bone: 0, light: 0 });
    }
    // 断崖和空列切断脊线。保留成片组织，舍去零落单柱与孤悬小岛。
    const pending = new Set(nodes.keys());
    const components: Cell[][] = [];
    while (pending.size) {
      const [k] = pending;
      pending.delete(k);
      const block = [nodes.get(k)!];
      for (const cell of block) {
        for (const other of [cell.k - 1, cell.k + 1, cell.k - row, cell.k + row]) {
          if (!pending.has(other)) continue;
          const b = nodes.get(other)!;
          if (Math.max(cell.low, b.low) >= Math.min(cell.top, b.top)) continue;
          pending.delete(other);
          block.push(b);
        }
      }
      if (block.length >= (step === 1 ? 22 : 12)) components.push(block);
    }
    components.sort((a, b) => b.length - a.length);
    const keep = components.slice(0, 3).flat();
    if (keep.length < 27) return;
    // 在侧壁够厚的峰顶挖囊腔，沿唇缘筛骨刺。等高候选按遍历顺序选取。
    const filled = new Set(keep.map(c => c.k));
    const glands: Cell[] = [];
    const radii = Math.max(2.1 * step, width * (.29 + .12 * rng()));
    const cores = keep.filter(c => c.top - c.high > radii * 1.24).sort((a, b) => (b.top - b.high) - (a.top - a.high));
    for (const q of cores) {
      if (glands.length >= (keep.length > 460 ? 2 : 1)) break;
      if (glands.some(a => hypot(q.x - a.x, q.z - a.z) < 5.5 * radii)) continue;
      let occupied = 0;
      for (let i = 0; i < 12; i++) {
        const a = i * pi / 6;
        if (filled.has(q.k + Math.round(radii * cos(a) / step) + row * Math.round(radii * sin(a) / step))) occupied++;
      }
      if (occupied >= 10) glands.push(q);
    }
    for (const [j, q] of glands.entries()) {
      const sign = j === 0 && seed % 4 !== 0 ? 1 : -1;
      const lip = q.top;
      const depth = Math.max(2, Math.round(Math.min(radii * 1.3, (q.top - q.high) * .53)));
      for (const node of keep) {
        if (Math.abs(node.high - q.high) > 2 * step + 2) continue;
        const dx = node.x - q.x, dz = node.z - q.z;
        const u = (dx * ux + dz * uz) / (radii * 1.24), v = (dz * ux - dx * uz) / (radii * .87);
        const r = hypot(u, v);
        if (r > 2.06) continue;
        const stretch = 1 + .08 * sin(Math.atan2(u, v) * 3.1 + phi);
        if (r < .75 * stretch) {
          node.top = Math.max(node.high + 1, Math.min(node.top, lip - depth + Math.floor(r * r * depth * 1.34)));
        } else if (r < 1.35) {
          const relieved = Math.min(node.ceiling, Math.max(node.top, lip + Math.round(.3 * depth - 1.08 * depth * Math.abs(1 - r))));
          if (axisSafe(node.x + offset, node.z + offset, relieved, node.low, step)) node.top = relieved;
        }
        node.light = sign * Math.round(62 * (1 - smoothstep(.24, 1.94, r)));
      }
      const fangs = 3 + Math.floor(5 * rng());
      for (let m = 0; m < fangs; m++) {
        const a = (m + rng() * .52) * 2 * pi / fangs + phi;
        const x = q.x + radii * (1.23 * ux * cos(a) - .94 * uz * sin(a));
        const z = q.z + radii * (1.23 * uz * cos(a) + .94 * ux * sin(a));
        const nearest = keep.reduce((v, c) => (v.x - x) ** 2 + (v.z - z) ** 2 < (c.x - x) ** 2 + (c.z - z) ** 2 ? v : c);
        if (hypot(nearest.x - x, nearest.z - z) > step * 1.5) continue;
        const height = Math.min(23, Math.floor(radii * (.62 + rng() * 1.1)), nearest.ceiling - nearest.top - 1);
        if (height > 1 && nearest.light && axisSafe(nearest.x + offset, nearest.z + offset, nearest.top + height, nearest.low, step)) nearest.bone = height;
      }
    }
    for (const node of keep) {
      for (let i = node.x; i < node.x + step; i++) for (let j = node.z; j < node.z + step; j++)taken.add(key(i, j));
    }
    hills.push({ cells: keep.sort((a, b) => a.k - b.k), startX, startZ, step, row, seed });
  }

  // 先占用近景，再按周边实地覆盖率挑远景。被淘汰的候选也会消耗随机数。
  for (const a of anchors[realm]) crop(a, Math.floor(random() * 99999));
  for (const [i, site] of hits.entries()) {
    const available = (ejectaSites(realm, site) as V3[]).filter(p => {
      const r = hypot(p[0] - site.x, p[2] - site.z);
      return r < site.r * .74 && r > Math.max(32, site.r * (i === 0 ? .31 : .165)) && (i || hypot(p[0], p[2]) > 65);
    });
    const amount = i === 0 ? (realm === 'end' ? 6 : 4) : 1;
    for (let k = 0; k < amount; k++) {
      const ang = random() * 2 * pi, r = site.r * (i === 0 ? .62 : .36);
      const tx = site.x + cos(ang) * r, tz = site.z + sin(ang) * r;
      const span = (realm === 'end' ? 66 : realm === 'nether' ? 29 : 42) + random() * 14;
      const rank = available.map(p => {
        const [x, , z] = p;
        let coverage = 0;
        for (let j = -2; j <= 2; j++) for (let m = -2; m <= 2; m++) {
          const a = x + Math.round(m * span * .235), b = z + Math.round(j * span * .235);
          if (taken.has(key(a, b))) continue;
          const h = ground(a, b);
          if (h && Number.isFinite(cutTime(realm, a, b))) coverage++;
        }
        const distance = hypot(tx - x, tz - z);
        return { p, score: coverage * 2 - 1.05 * distance / span };
      }).sort((a, b) => b.score - a.score);
      const step = realm === 'end' ? 4 : realm === 'nether' ? 2 : 3;
      const h = realm === 'nether' ? 24 : realm === 'end' ? 61 : realm === 'sky' ? 48 : 54;
      for (let c = 0; c < Math.min(14, rank.length); c++) {
        const [x, , z] = rank[c].p;
        const before = hills.length;
        crop([x, z, span, span * (.34 + .17 * random()), h * (.72 + .54 * random()), random() * pi, step], Math.floor(random() * 99999));
        if (hills.length > before) break;
      }
    }
  }
  return hills;
}

// 与侵蚀.tsx 的 readCells 成对。高位依次标记空跑、着色和骨刺。
function encode(hill: Hill) {
  const bytes: number[] = [];
  let next = 0;
  for (const c of hill.cells) {
    let skip = c.k - next;
    while (skip > 0) {
      const n = Math.min(128, skip);
      bytes.push(127 + n);
      skip -= n;
    }
    const delta = c.top - c.low;
    if (delta <= 0 || delta > 127 || c.low < -64 || c.low > 63) throw new Error('格顶编码越界');
    bytes.push(c.low + 64, delta + (c.light || c.bone ? 128 : 0));
    if (c.light || c.bone) bytes.push(c.light + 64 + (c.bone ? 128 : 0));
    if (c.bone) bytes.push(c.bone);
    next = c.k + 1;
  }
  const b64 = Buffer.from(bytes).toString('base64').match(/.{1,166}/g)!.map(s => "'" + s + "'").join(' +\n      ');
  return '    [' + [hill.startX, hill.startZ, hill.row, hill.step, hill.seed].join(',') + ',\n      ' + b64 + '],';
}

const digest = (s: string) => createHash('sha256').update(s).digest('hex');
const marker = 'const stages: Record<Realm, Stripe[]> = {';
const chunks = [marker + '\n'];
for (const realm of Object.keys(anchors) as Realm[]) {
  const [pack] = terrainIds(realm), version = tables[pack].version;
  const label = '  // ' + pack + ' ' + version;
  if (!crust.includes(label)) throw new Error('请先更新地壳.ts 中的 ' + pack + ' 采样');
  const hills = spine(realm, version);
  if (!hills.length) throw new Error(pack + ' 没有取到地表，请检查 L0 数据');
  const text = [label, '  ' + realm + ': [', ...hills.map(encode), '  ],'].join('\n') + '\n';
  chunks.push(text);
  console.log(pack, version, hills.length, '条', hills.reduce((n, h) => n + h.cells.length, 0), '列',
    hills.reduce((n, h) => n + h.cells.length * h.step * h.step, 0), '格', digest(text));
}

// 选点和编码全部完成后才读取旧文件，供比对及保留画面逻辑。
const output = chunks.join('') + '};\n';
const current = readFileSync(path.join(stage, '侵蚀.tsx'), 'utf8').replaceAll('\r\n', '\n');
const index = current.indexOf(marker);
if (index < 0) throw new Error('未找到侵蚀样本起点');
const previous = current.slice(index);
for (const block of chunks.slice(1)) {
  if (!previous.includes(block)) console.error(block.split('\n')[0].slice(5), '采样有变化');
}
console.log('拼接', Buffer.byteLength(output), '字节', digest(output), output === previous ? '与原表一致' : '原表为 ' + digest(previous));
if (process.argv[2]) writeFileSync(path.join(process.argv[2], '侵蚀.tsx'), current.slice(0, index) + output);
else if (previous !== output) process.exitCode = 1;
