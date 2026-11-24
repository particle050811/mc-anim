// 存档里的粗级（第 1 级起）地面、海底照子级的真实高度画（世界声明 farView.coarseSurface，主世界；用户 11-23 定「全片修」）。
// 存档里的粗级照 Voxy Mipper 合并（烘焙/合并.ts）：粗格里有一块实心整格就实心，地面、海底都往上取到格子顶，相邻两级格子不一样大，
// 换级交界上露出台阶（6-飞越主世界俯冲边城 第 150 帧东南沙滩 z = −1024 那道竖缝：真实沙滩 y 64～68，第 2 级 68、第 3 级 72）。
// 做法同存档外粗级海底（照抄.ts parentTerrain）：父列的地面（海底）面取子列地面面（连子列的海底层）的平均，落进哪格，那格是地面方块、往上清掉，
// 细于一格的那段记进海底层（陆地也用这层：网格抬的是每列最高的整格方块，engine/voxel/网格.ts「海底层」）。子列读已经修过的子级，一级级往上修。
// 只动地表干净的列：四个子列最上面都是整格不透明方块（上面可以有一格花草、积雪片）或水。有树叶之类盖着的照旧（Mipper）：
// 网格只抬最高那块整格方块，盖着的列抬的会是树叶，地面也认不准（树干顶和地面分不开）。
// 积雪片网格不跟着抬（只抬花草），盖雪的列地面取整到整格、不用海底层；不这样做时盖雪的列照旧高出一截，雪原、冰山上露出一片片灰的侧面（11-23 第二版出图看到的，6-飞越 第 600 帧冰山、6-城墙瞭望 第 30 帧雪峰）。
// 陆地最低到海面那格的顶：粗级的水画满海面那格（顶在 y 64），比它低的海滩会被旁边水格的侧面盖住，像泡在水里（11-23 第二版出图：6-飞越 第 200 帧岛西岸）。
// 地面（海底）方块取地面最高的那个子列的（一样高取东、南），上面那格的花草、积雪片、珊瑚、海草有一个子列有就放（取有的里面地面最高的），都同 Mipper：
// 取子列里多的时，比周围高一截的珊瑚礁、山顶的冰雪在粗级上被沙、石头投掉，零散的珊瑚、雪也被投掉
//（11-23 第二～四版出图：6-飞越 第 1200 帧浅海、岸边的珊瑚整片没了，第 600 帧冰山、山顶白的少了）。
// 陆地、水下的子列混着时，陆地有两列以上算陆地（地面取陆地子列的平均），否则算水下（海底取水下子列的平均）；
// Mipper 下这种列一律是陆地（实心压过水），海岸线会往海里挪半格。冰山例外：有一个子列地面是浮冰、蓝冰、雪块就算陆地，
// 否则冰山边上一格格算成水、凹下去，有的透到海底（11-23 第五版出图：6-飞越 第 600 帧，用户 11-23 定修）。
// 水下的列同理：有子列的海底是冰山的料（冰山没在水下的部分），海底只取这几列的平均，不和旁边深处的海底平均掉（第六版出图冰山里还剩的坑）。
// 平均出来的面取整到整米（游戏里方块高度本来就是整米；第 4 级起一档就是 1 米）：按 1/16 格取整时第 2 级一档 0.25 米，平沙滩上每列高低差一点，
// 整片画满一圈圈细台阶（11-23 第一版出图看到的，6-飞越主世界俯冲边城 第 150 帧东南沙滩、草地）。
// 修两遍：烘存档包时在可见变换前修一遍（fixSaveSurface），合底包时（航线烘焙.ts）再修一遍。头一遍为的是埋格换石按修后的地面判断埋没埋：
// 只在合底包时修的话，存档包早把埋着的格换成了石头，冰山顶压低一两格后邻列露出一块块石头侧面（预览 1124-0622-狐狸石像黄线「冰山」，修法 1）。
// 头一遍修完，压低那一列旁边新露出来的台阶侧面，最上一格换成那一列的地面方块、往下照旧露真实方块（dressSides，用户 11-24 定选 C）。
import fs from 'node:fs';
import path from 'node:path';
import type { SectionId } from '../../../engine/voxel/区段.ts';
import type { SectionData } from '../../../engine/voxel/区段包.ts';
import type { FarVoxelLib } from '../体素库.ts';
import { entryLimit, type EntryTable } from '../烘焙/条目.ts';
import { encodeVerified, toColumnMajor } from '../烘焙/区段编码.ts';
import { blockCoordsFromName, blockFiles, readPackModel, sectionsInBlock, walkSections } from '../烘焙/读区段.ts';
import { encodeEntries, seabedOf, waterParent, writeWater, type Seabed } from './照抄.ts';

const side = 66, span = 64, land = 1, water = 2;
/** 一个区段 64×64 内列（不含围边）的地面：kind 0 = 不修（空、盖着的），1 陆地，2 水下；q 是地面面的全局格号 ×16（连海底层）；
 *  entry 是地面（海底）方块，cover 是上面那格的花草、积雪片（水下是珊瑚、海草；0 = 没有）；水下的 extra 是水，top 是最上面那格水（冰）、ice 是那格的冰 */
export type Surface = { kind: Uint8Array; q: Int16Array; entry: Uint16Array; cover: Uint16Array; extra: Uint16Array; top: Int16Array; ice: Uint16Array };

/** waterTopZ：最上面那块水的场景 z（主世界 −2，同粗级补色） */
export const trueSurface = (lib: FarVoxelLib, table: EntryTable, waterTopZ: number) => {
  const steps = lib.sectionPack.seabedSteps, { full, leaf, plant } = lib.blockTable.blockProps;
  const stone = table.internEntry(table.internState('minecraft:stone'), 65535);
  // 条目的性质：1 = 地面（整格、不透明、不是树叶），2 = 花草，4 = 水，8 = 积雪片，16 = 冰，32 = 冰山的料（浮冰、蓝冰、雪块）；-1 = 还没算
  const flags = new Int8Array(entryLimit).fill(-1);
  const flag = (e: number) => {
    if (flags[e]! < 0) {
      const v = table.stateVoxel[table.entryState[e]!]!;
      const name = table.stateList[table.entryState[e]!]!;
      flags[e] = (table.entryOpaque[e] === 15 && full[v] && !leaf[v] ? 1 : 0) | (plant[v] ? 2 : 0) | (name.startsWith('minecraft:water') ? 4 : 0) | (/^minecraft:snow(?:\[|$)/.test(name) ? 8 : 0) | (/^minecraft:(?:frosted_)?ice(?:\[|$)/.test(name) ? 16 : 0) | (/^minecraft:(?:packed_ice|blue_ice|snow_block)(?:\[|$)/.test(name) ? 32 : 0);
    }
    return flags[e]!;
  };
  const entriesOf = (data: SectionData) => Uint16Array.from({ length: data.palette.length / 2 }, (_, n) => table.internEntry(data.palette[n * 2]!, data.palette[n * 2 + 1]!));

  const surfaceOf = (data: SectionData): Surface => {
    const n = span * span, s: Surface = { kind: new Uint8Array(n), q: new Int16Array(n), entry: new Uint16Array(n), cover: new Uint16Array(n), extra: new Uint16Array(n), top: new Int16Array(n), ice: new Uint16Array(n) };
    const dense = toColumnMajor(data), entries = entriesOf(data), nz = data.nz;
    for (let y = 0; y < span; y++) for (let x = 0; x < span; x++) {
      const column = (y + 1) * side + x + 1, o = y * span + x;
      const bed = seabedOf(table, dense, entries, column, nz, data.kBottom, stone, data.seabed);
      if (bed) {
        s.kind[o] = water; s.q[o] = (bed.floor + 1) * steps + bed.raise; s.entry[o] = bed.floorEntry; s.extra[o] = bed.waterEntry; s.top[o] = bed.top; s.ice[o] = bed.ice;
        const up = bed.floor + 1 - data.kBottom, e = up < nz && bed.floor + 1 < bed.top ? entries[dense[column * nz + up]!]! : 0;
        if (e && !table.entryAsAir[e] && !(flag(e) & 21)) s.cover[o] = e;
        continue;
      }
      let h = nz - 1;
      while (h >= 0 && table.entryAsAir[entries[dense[column * nz + h]!]!]) h--;
      if (h < 0) continue;
      let e = entries[dense[column * nz + h]!]!, above = 0;
      if (flag(e) & 10 && h > 0) { above = e; e = entries[dense[column * nz + --h]!]!; }
      if (!(flag(e) & 1)) continue;
      s.kind[o] = land; s.q[o] = (data.kBottom + h + 1) * steps + (data.seabed?.[column] ?? 0); s.entry[o] = e; s.cover[o] = above;
    }
    return s;
  };

  /** 修一个粗级区段（data 的色板是包的状态号、群系号，和 table 的一样）；want 只修这些列（存档里的列）。没改的原样返回 */
  const fix = (id: SectionId, data: SectionData, child: (id: SectionId) => Surface, want?: (col: number) => boolean): SectionData => {
    const quant = Math.max(1, steps >> id.L), seaK = Math.floor(waterTopZ / 2 ** id.L), kB = data.kBottom, nz0 = data.nz, nz = nz0 + 1, dense = toColumnMajor(data), entries = entriesOf(data);
    // 多留一格：网格只抬下面还有一格的（k + 1 < nz），地面落在最高那格时要往上补一层空气
    const cm = new Uint16Array(side * side * nz);
    for (let c = 0; c < side * side; c++) for (let k = 0; k < nz0; k++) cm[c * nz + k] = entries[dense[c * nz0 + k]!]!;
    const kids = new Map<number, Surface>();
    for (let yy = -1; yy <= 2; yy++) for (let xx = -1; xx <= 2; xx++) kids.set((yy + 1) * 4 + xx + 1, child({ L: id.L - 1, i: id.i * 2 + xx, j: id.j * 2 + yy }));
    const raise = data.seabed ? data.seabed.slice() : new Uint8Array(side * side);
    const picked: number[] = [];
    // 地面最高的子列，一样高取后面的（东、南）
    const highest = (s: Surface, os: number[]) => os.reduce((a, o) => (s.q[o]! >= s.q[a]! ? o : a));
    const coverOf = (s: Surface, os: number[]) => {
      const has = os.filter((o) => s.cover[o]);
      return has.length ? s.cover[highest(s, has)]! : 0;
    };
    let changed = false, need = 0;
    for (let col = 0; col < side * side; col++) {
      const at0 = col * nz;
      let h = nz0 - 1;
      while (h >= 0 && !cm[at0 + h]) h--;
      need = Math.max(need, h + 1);
      if (want && !want(col)) continue;
      const x = 2 * (col % side - 1), y = 2 * (Math.floor(col / side) - 1), s = kids.get(((y >> 6) + 1) * 4 + (x >> 6) + 1)!;
      picked.length = 0;
      let lands = 0, icy = 0, skip = false;
      for (let dy = 0; dy < 2 && !skip; dy++) for (let dx = 0; dx < 2; dx++) {
        const o = ((y & 63) + dy) * span + (x & 63) + dx;
        if (!s.kind[o]) { skip = true; break; }
        if (s.kind[o] === land) { lands++; if (flag(s.entry[o]!) & 32) icy++; }
        picked.push(o);
      }
      if (skip) continue;
      if (lands >= 2 || icy) {
        const os = picked.filter((o) => s.kind[o] === land), top = highest(s, os), cover = coverOf(s, os), snowy = flag(cover) & 8;
        // 盖雪的：网格不抬积雪片，地面取整到整格
        const step = snowy ? steps : quant, mean = Math.round(os.reduce((sum, o) => sum + s.q[o]!, 0) / (2 * os.length) / step) * step;
        const q = h + kB >= seaK ? Math.max(mean, (seaK + 1) * steps) : mean, floor = Math.floor(q / steps) - 1, f = floor - kB;
        if (f < 0 || f > h) continue;
        for (let k = f + 1; k <= h; k++) if (!(flag(cm[at0 + k]!) & 4)) cm[at0 + k] = 0;
        cm[at0 + f] = s.entry[top]!;
        if (cover && !cm[at0 + f + 1]) cm[at0 + f + 1] = cover;
        raise[col] = q - steps * (floor + 1);
        need = Math.max(need, f + 2);
      } else {
        const beds: Seabed[] = picked.filter((o) => s.kind[o] === water).map((o) => ({ top: s.top[o]!, ice: s.ice[o]!, floor: (s.q[o]! >> 4) - 1, floorEntry: s.entry[o]!, waterEntry: s.extra[o]!, raise: s.q[o]! & 15 }));
        const icyBeds = beds.filter((b) => flag(b.floorEntry) & 32);
        const w = waterParent(lib, table, icyBeds.length ? icyBeds : beds, kB, quant, true);
        if (w.waterTop < kB || w.waterTop - kB >= nz0) continue;
        writeWater(table, cm, at0 - kB, kB, w.waterTop, w);
        // 三列水一列陆地时，陆地那列露出海面的部分不要（Mipper 下这格是陆地）
        cm.fill(0, at0 + w.waterTop - kB + 1, at0 + nz);
        const cover = coverOf(s, picked.filter((o) => s.kind[o] === water));
        if (cover && w.floor + 1 < w.waterTop && w.floor + 1 >= kB) cm[at0 + w.floor + 1 - kB] = cover;
        raise[col] = w.raise;
        need = Math.max(need, w.waterTop - kB + 1);
      }
      changed = true;
    }
    if (!changed) return data;
    let out = cm;
    if (need !== nz) {
      out = new Uint16Array(side * side * need);
      for (let c = 0; c < side * side; c++) out.set(cm.subarray(c * nz, c * nz + need), c * need);
    }
    return encodeEntries(id, kB, need, out, table, raise);
  };
  /** 压低以后旁边那列新露出来的台阶侧面（before 里四邻都是实心、after 里有一面露着的实心格），只有最上一格（紧挨地面那格）换成这一列的地面方块，
   *  往下各格照旧露真实方块：照游戏里高台阶的样子，侧面只有最上一格是地面方块（草、积雪草的侧面），下面是泥土；灰坡一格高的台阶仍是灰的（用户 11-24 定，选 C）。
   *  不按方块种类特判。整面都换成地面方块时雪峰、草坡上一层层白边、绿边叠成横纹（预览 1124-0901-冰山露石 的 18、25、26）。
   *  地面是这一列最上面的整格方块（上面可以有一格花草、积雪片，水下的取海底）；最上面是树叶这类的列不换（地面认不准，取到的会是树干）。只换内列 */
  const dressSides = (id: SectionId, before: SectionData, after: SectionData): SectionData => {
    if (before.kBottom !== after.kBottom) throw Error(`区段 ${id.L}/${id.i}/${id.j}：修地面前后 kBottom 不一样`);
    const nz = after.nz, nzB = before.nz, a = toColumnMajor(after), b = toColumnMajor(before), ea = entriesOf(after), eb = entriesOf(before);
    const cm = Uint16Array.from(a, (v) => ea[v]!);
    const solidA = (c: number, k: number) => k < nz && !!(flag(cm[c * nz + k]!) & 1), solidB = (c: number, k: number) => k < nzB && !!(flag(eb[b[c * nzB + k]!]!) & 1);
    let changed = false;
    for (let y = 1; y <= span; y++) for (let x = 1; x <= span; x++) {
      const c = y * side + x, near = [c - 1, c + 1, c - side, c + side];
      let g = nz - 1;
      while (g >= 0 && table.entryAsAir[cm[c * nz + g]!]) g--;
      // 往下跳过一格花草、积雪片，水下的跳过水、冰、水草
      if (g > 0 && flag(cm[c * nz + g]!) & 10) g--;
      while (g >= 0 && flag(cm[c * nz + g]!) & 22 && !(flag(cm[c * nz + g]!) & 1)) g--;
      if (g < 0 || !solidA(c, g)) continue;
      const ground = cm[c * nz + g]!, k = g - 1;
      if (k < 0 || cm[c * nz + k] === ground || !solidA(c, k) || near.every((n) => solidA(n, k)) || !near.every((n) => solidB(n, k))) continue;
      cm[c * nz + k] = ground;
      changed = true;
    }
    return changed ? encodeEntries(id, after.kBottom, nz, cm, table, after.seabed) : after;
  };
  return { surfaceOf, fix, dressSides };
};

/** 烘存档包时、可见变换前修粗级地面（见文件头「修两遍」）。dir 是还没训练的暂存包（块文件、中性表），table 是烘焙的条目表（色板的状态、群系号就是它的）。
 *  存档包里只改格子、不写海底层（转码、可见变换不收格式 6）；底包再修一遍格子不变，补上海底层，存档边上拿存档外补了列的也在那时修 */
export const fixSaveSurface = (lib: FarVoxelLib, table: EntryTable, dir: string, coarsestLevel: number, waterTopZ: number, log: (s: string) => void = () => {}) => {
  const P = lib.sectionPack, { sectionKey } = lib.sections, model = readPackModel(dir), truth = trueSurface(lib, table, waterTopZ);
  const rows = new Map<string, { id: SectionId; 取: () => SectionData }>();
  for (const row of walkSections(lib, dir)) rows.set(sectionKey(row.id), row);
  const n = span * span, none: Surface = { kind: new Uint8Array(n), q: new Int16Array(n), entry: new Uint16Array(n), cover: new Uint16Array(n), extra: new Uint16Array(n), top: new Int16Array(n), ice: new Uint16Array(n) };
  const fixed = new Map<string, Uint8Array>(), recent = new Map<string, Surface>();
  let below = new Map<string, Surface>();
  // 同 航线烘焙.ts：子级的地面只留上一级的和最近用过的第 0 级，一行行往下扫；包里没有的子区段当空
  const child = (id: SectionId) => {
    const key = sectionKey(id), known = below.get(key) ?? recent.get(key);
    if (known) return known;
    const row = rows.get(key);
    if (!row) return none;
    const s = truth.surfaceOf(row.取());
    if (recent.size >= 6000) recent.delete(recent.keys().next().value!);
    recent.set(key, s);
    return s;
  };
  for (let L = 1; L <= coarsestLevel; L++) {
    const here = new Map<string, Surface>(), ids = [...rows.values()].filter((r) => r.id.L === L).map((r) => r.id).sort((a, b) => a.j - b.j || a.i - b.i);
    let changed = 0;
    for (const id of ids) {
      const key = sectionKey(id), raw = rows.get(key)!.取(), lowered = truth.fix(id, raw, child), data = lowered === raw ? raw : truth.dressSides(id, raw, lowered);
      if (data !== raw) {
        const { seabed: _layer, ...cells } = data;
        fixed.set(key, encodeVerified(lib, cells, model));
        changed++;
      }
      here.set(key, truth.surfaceOf(data));
    }
    below = here;
    recent.clear();
    log(`  存档里的粗级照真实高度（可见变换前）：L${L} 改了 ${changed}/${ids.length} 个区段`);
  }
  rows.clear();
  if (!fixed.size) return 0;
  for (const f of blockFiles(dir)) {
    const [ti, tj] = blockCoordsFromName(f), file = path.join(dir, f);
    const parts = [...sectionsInBlock(lib, file)].map((r) => ({ id: r.id, bytes: fixed.get(sectionKey(r.id)) ?? r.bytes, changed: fixed.has(sectionKey(r.id)) }));
    if (parts.some((p) => p.changed)) fs.writeFileSync(file, Buffer.concat(P.encodeTile(ti, tj, coarsestLevel, parts)));
  }
  return fixed.size;
};
