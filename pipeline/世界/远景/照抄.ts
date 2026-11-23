import type { SectionId } from '../../../engine/voxel/区段.ts';
import type { SectionData } from '../../../engine/voxel/区段包.ts';
import type { DistantGrid, GroundCorrection } from '../../../engine/voxel/远景.ts';
import type { FarVoxelLib } from '../体素库.ts';
import type { EntryTable } from '../烘焙/条目.ts';
import { fromColumnMajor, toColumnMajor } from '../烘焙/区段编码.ts';

type Origin = [number, number, number];
export type Box = readonly [number, number, number, number];
type Row = { id: SectionId; 取: () => SectionData };
type Patch = { columns: (Uint16Array | undefined)[]; valid: number[] };
const side = 66, span = 64, patch = 16;
const ground = /:(?:grass_block|mycelium|podzol|(?:coarse_|rooted_)?dirt|stone|gravel|clay|sand(?:stone)?|mud|snow_block|ice|(?:weathered_|cracked_)?deadrock)(?:\[|$)/;
const structure = /(?:castle_(?:brick|door|rune)|towerwood|naga_stone|mazestone|underbrick|stronghold_shield|boss_spawner|trophy_pedestal|aurora_(?:block|pillar)|spawner(?:\[|$))/;
// 样地的水深和网格对不上（样地深、网格浅）时，样地的东西会顶出海面（粗级一格 32～64 米，远处海平线上一排珊瑚块、浮冰）：
// 网格说是海的列（waters）海面以上一律不放；别的列去掉只长在水里的。暮色湖面同一条，重烘暮色时湖上露出水面的样地方块会没掉
const underwaterOnly = /(?:coral|kelp|seagrass|sea_pickle|bubble_column)|waterlogged=true/;
export const landmarkState = (state: string) => structure.test(state) || /^twilightforest:(?:giant_(?:leaves|log|cobblestone|obsidian)|(?:fluffy|wispy)_cloud)(?:\[|$)/.test(state);
export const sampleIndex = (count: number, tileX: number, tileY: number, roll: number) => {
  const parity = count > 1 ? (tileX ^ tileY) & 1 : 0;
  return parity + 2 * Math.floor(roll * Math.ceil((count - parity) / 2));
};
export const intersects = ({ L, i, j }: SectionId, [ox,,oz]: Origin, boxes: readonly Box[]) => {
  const width = span * 2 ** L;
  const x = ox + i * width, z = oz - (j + 1) * width;
  return boxes.some(([x0,z0,x1,z1]) => x <= x1 && x + width > x0 && z <= z1 && z + width > z0);
};
export const transformColumn = (x: number, y: number, pose: number) => {
  if (pose & 4) x = patch - 1 - x;
  for (let turn = 0; turn < (pose & 3); turn++) [x,y] = [patch - 1 - y,x];
  return y * patch + x;
};

// correction：交界修正（主世界，engine/voxel/交界修正.ts），照抄的地面和远景一样加上，挨着存档的那圈不起台阶。
// rows、poolGrid 只用来挑样本池（rows 的色板要已经换成 table 的号）：池子按区段哈希序在整个存档里挑，存档哪里变了全池都会洗一遍，
// 存档外每块地分到的样地跟着换（11-23 起点岛重新生成后远处陆地的雪、树全变了样）。世界声明 farView.copyPool 给的是改前那版存档和网格，地方由它们定。
// 每块地取池里哪一块还按群系号掷（hashBiome）：群系号是 table 的，跟着存档包的群系表走，存档一变也会换；锁池时给改前那版存档包里的号
export function copyTerrain(lib: FarVoxelLib, table: EntryTable, grid: DistantGrid, origin: Origin, rows: Iterable<Row>, exclude: readonly Box[], correction?: GroundCorrection, poolGrid = grid, hashBiome = (biome: string) => table.internBiome(biome)) {
  const { hash2, distantPoint } = lib;
  const [ox,oy,oz] = origin, pools = new Map<string, Patch[]>();
  const key = (level: number, biome: string) => `${level}:${biome}`;
  const ordered = [...rows].filter(row => row.id.L <= 3 && !intersects(row.id, origin, exclude));
  ordered.sort((a,b) => hash2(a.id.i,a.id.j) - hash2(b.id.i,b.id.j));
  const water = table.internState('minecraft:water'), ice = table.internState('minecraft:ice');
  const stone = table.internState('minecraft:stone');
  for (const { id, 取: read } of ordered) {
    const cell = 2 ** id.L, bx = ox + id.i * span * cell, bz = oz - id.j * span * cell;
    let data: SectionData | undefined, dense: Uint16Array | undefined;
    const contributed = new Set<string>();
    for (let py = 0; py < span; py += patch) for (let px = 0; px < span; px += patch) {
      const biome = lib.distant.distantBiome(poolGrid,bx+(px+patch/2)*cell,bz-(py+patch/2)*cell);
      const poolKey = key(id.L,biome), pool = pools.get(poolKey) ?? [];
      if (pool.length >= 48 || contributed.has(biome)) continue;
      if (!data) {
        data = read();
        if (Array.from(data.palette).some((state,n) => !(n&1) && landmarkState(table.stateList[state]!))) break;
        dense = toColumnMajor(data);
      }
      if (!dense) break;
      const columns: Patch['columns'] = [], valid: number[] = [];
      for (let off = 0; off < patch*patch; off++) {
        const x = px + off%patch, y = py + (off>>4), gx = bx+x*cell, gz = bz-(y+1)*cell;
        if (lib.distant.distantBiome(poolGrid,gx+cell/2,gz+cell/2) !== biome) continue;
        const start = ((y+1)*side+x+1)*data.nz;
        const stateAt = (k: number) => data!.palette[2*dense![start+k]!]!;
        let top = data.nz-1;
        while (top >= 0 && !stateAt(top)) top--;
        if (top < 0) continue;
        let base = top;
        while (base >= 0 && !ground.test(table.stateList[stateAt(base)]!)) base--;
        // 粗格的地面可能已经被同格的树干或叶占了；此时用来源网格定位，不把树顶当作地面。
        if (base < 0) base = Math.min(top, Math.max(0, Math.floor((Math.round(lib.distant.distantAreaTop(poolGrid,gx,gz,gx+cell,gz+cell))-oy)/cell)-data.kBottom));
        columns[off] = Uint16Array.from({length:top-base+1},(_,k) => stateAt(base+k));
        valid.push(off);
      }
      if (valid.length >= patch) { pool.push({columns,valid}); pools.set(poolKey,pool); contributed.add(biome); }
    }
  }
  const missing = new Set<string>();
  return (id: SectionId): SectionData => {
    const cell = 2 ** id.L, cols = side*side, bases = new Int16Array(cols), profiles: (Uint16Array | undefined)[] = [], biomes = new Uint16Array(cols), waters = new Uint16Array(cols);
    const surfaces = new Uint16Array(cols), sea = Math.floor((grid.seaLevel-1-oy)/cell);
    let bottom = Infinity, top = -Infinity;
    for (let col = 0; col < cols; col++) {
      const x = id.i*span+col%side-1, y = id.j*span+Math.floor(col/side)-1;
      const gx = ox+x*cell, gz = oz-(y+1)*cell, biome = lib.distant.distantBiome(grid,gx+cell/2,gz+cell/2);
      const height = Math.round(lib.distant.distantAreaTop(grid,gx,gz,gx+cell,gz+cell) + (correction ? correction(gx+cell/2,gz+cell/2) : 0));
      const base = bases[col] = Math.floor((height-oy)/cell), bi = biomes[col] = table.internBiome(biome);
      const tileX = Math.floor(gx/(patch*cell)), tileY = Math.floor((-gz-cell)/(patch*cell));
      const poolKey = key(id.L,biome), pool = pools.get(poolKey);
      if (pool) {
        const sample = pool[sampleIndex(pool.length,tileX,tileY,hash2(tileX,tileY,hashBiome(biome)))]!;
        const off = transformColumn(x&15,y&15,Math.floor(hash2(tileX,tileY,37)*8));
        profiles[col] = sample.columns[off] ?? sample.columns[sample.valid[off%sample.valid.length]!];
      } else {
        // 暮色远景包每个点带地表方块；主世界的没有，按群系定（同 远景.ts）
        const point = grid.surface ? distantPoint(grid,gx+cell/2,gz+cell/2) : -1;
        surfaces[col] = table.internState(point >= 0 ? grid.surfaceNames![grid.surface![point]!]! : lib.distant.setupOf(biome).surfaceBlock);
        if (!missing.has(poolKey)) {
          console.warn(`照抄 L${id.L} ${biome} 无同群系来源：只保留网格地表与水位`); missing.add(poolKey);
        }
      }
      if (height <= grid.seaLevel-2) waters[col] = lib.distant.waterFreezes(grid,biome,gx+cell-1,gz+cell-1) ? ice : water;
      bottom = Math.min(bottom,base-1); top = Math.max(top,base+(profiles[col]?.length ?? 1)-1,waters[col] ? sea : -Infinity);
    }
    const nz = top-bottom+1, cm = new Uint16Array(cols*nz);
    for (let col = 0; col < cols; col++) {
      const base = bases[col]!, profile = profiles[col], bi = biomes[col]!;
      cm.fill(table.internEntry(stone,bi),col*nz,col*nz+base-bottom);
      for (let k = base; k <= Math.max(base+(profile?.length??1)-1,waters[col] ? sea : -Infinity); k++) {
        let st = profile?.[k-base] ?? (k === base ? surfaces[col]! || stone : 0);
        if (waters[col] && k <= sea && (k>base || k===sea)) st = k===sea ? waters[col]! : water;
        else if (table.stateList[st]!.startsWith('minecraft:water') || (k > sea && (waters[col] !== 0 || underwaterOnly.test(table.stateList[st]!)))) st = k===base ? stone : 0;
        cm[col*nz+k-bottom] = table.internEntry(st,bi);
      }
    }
    return encodeEntries(id,bottom,nz,cm,table);
  };
}

export const encodeEntries = (id: SectionId, bottom: number, nz: number, cm: Uint16Array, table: EntryTable, seabed?: Uint8Array): SectionData => {
  const data = fromColumnMajor(id,bottom,nz,cm,table.entryState.flatMap((st,n)=>[st,table.entryBiome[n]!]),side*side);
  return seabed?.some(v => v) ? { ...data, seabed } : data;
};

/** 子列的水下部分：最上面一格是水或冰时，往下穿过水（连水草、海带这类不整格的）碰到的第一块整格方块是海底；不是水下的列给 undefined。高度是区段外的全局格号（kBottom 起算）；ice 是最上面那格是冰时的冰（不是给 0）；raise 是子列海底层的值（海底面比 floor 格顶高 raise/16 格） */
export type Seabed = { top: number; ice: number; floor: number; floorEntry: number; waterEntry: number; raise: number };
export const seabedOf = (table: EntryTable, dense: Uint16Array, entries: Uint16Array, column: number, nz: number, kBottom: number, stone: number, raised: Uint8Array | undefined): Seabed | undefined => {
  let h = nz-1;
  while (h >= 0 && table.entryAsAir[entries[dense[column*nz+h]!]!]) h--;
  if (h < 0) return;
  const kind = (entry: number) => { const name = table.stateList[table.entryState[entry]!]!; return name.startsWith('minecraft:water') ? 1 : /^minecraft:(?:frosted_)?ice(?:\[|$)/.test(name) ? 2 : 0; };
  const top = h, topKind = kind(entries[dense[column*nz+top]!]!), ice = topKind === 2 ? entries[dense[column*nz+top]!]! : 0;
  if (!topKind) return;
  let waterEntry = 0;
  for (; h >= 0; h--) {
    const entry = entries[dense[column*nz+h]!]!;
    if (kind(entry) === 1 && !waterEntry) waterEntry = entry;
    if (table.entryOpaque[entry] === 15 && !kind(entry)) return { top: kBottom+top, ice, floor: kBottom+h, floorEntry: entry, waterEntry, raise: raised?.[column] ?? 0 };
  }
  return { top: kBottom+top, ice, floor: kBottom-1, floorEntry: stone, waterEntry, raise: 0 };
};

/** 水下的父列（子列海底连海底层平均，见 parentTerrain 的说明）：beds 是父列下面在水下的子列，按 西北、东北、西南、东南 的先后（缺的跳过）；bottom 是父区段最低一格；
 *  quant：海底面取整到几档（1/16 格一档），存档里的粗级按整米取（真实地面.ts）；topEntry：海底方块取海底最高的子列的（同 Mipper，真实地面.ts），不取子列里多的 */
export type WaterParent = { floor: number; raise: number; floorEntry: number; waterEntry: number; waterTop: number; iced: number };
export const waterParent = (lib: FarVoxelLib, table: EntryTable, beds: Seabed[], bottom: number, quant = 1, topEntry = false): WaterParent => {
  const seabedSteps = lib.sectionPack.seabedSteps;
  // 子级的格号 → 父级：海面那格 = 子列最高水顶所在的父格；海底面（格的上表面，子级格数，连海底层）平均后折成父级，按 1/16 格取整
  const waterTop = Math.max(...beds.map(b => b.top)) >> 1;
  const q = Math.round(beds.reduce((sum, b) => sum + b.floor + 1 + b.raise / seabedSteps, 0) / (2 * beds.length) * seabedSteps / quant) * quant;
  const floor = Math.min(Math.floor(q / seabedSteps), waterTop) - 1;
  const count = new Map<number, number>();
  // 一样多时取后面的子列（东、南），同 Mipper 的位序偏向
  const most = (pick: (b: Seabed) => number) => {
    count.clear();
    for (const b of beds) count.set(pick(b), (count.get(pick(b)) ?? 0) + 1);
    let best = pick(beds[beds.length - 1]!);
    for (const b of beds) if (count.get(pick(b))! > count.get(best)!) best = pick(b);
    return best;
  };
  const height = (b: Seabed) => (b.floor + 1) * seabedSteps + b.raise;
  const floorEntry = topEntry ? beds.reduce((a, b) => (height(b) >= height(a) ? b : a)).floorEntry : most(b => b.floorEntry), iced = most(b => b.ice ? 1 : 0) ? beds.findLast(b => b.ice)!.ice : 0;
  const raise = floor >= bottom && fullCube(lib, table, floorEntry) && !(iced && fullCube(lib, table, iced)) ? Math.min(seabedSteps - 1, Math.max(0, q - seabedSteps * (floor + 1))) : 0;
  const waterEntry = beds.find(b => b.waterEntry)?.waterEntry ?? table.internEntry(table.internState('minecraft:water'), table.entryBiome[floorEntry]!);
  return { floor, raise, floorEntry, waterEntry, waterTop, iced };
};
/** 把水下的父列写进列优先的格子：at0 + k 是第 k 格（全局格号）；海底以下不透明的照旧，透光的（洞、水）填成海底方块 */
export const writeWater = (table: EntryTable, cm: Uint16Array, at0: number, bottom: number, last: number, w: WaterParent) => {
  for (let k = bottom; k <= last; k++) {
    const at = at0 + k;
    if (k < w.floor) { if (table.entryOpaque[cm[at]!] !== 15) cm[at] = w.floorEntry; }
    else if (k === w.floor) cm[at] = w.floorEntry;
    else if (k < w.waterTop) cm[at] = w.waterEntry;
    else cm[at] = w.iced || w.waterEntry;
  }
};
// 网格抬的是列里最高的整格方块（真实方块表的 full），和认海底用的不透明度不是一回事：两头都是整格才记
export const fullCube = (lib: FarVoxelLib, table: EntryTable, entry: number) => !!lib.blockTable.blockProps.full[table.stateVoxel[table.entryState[entry]!]!];

/**
 * 父块连围边按世界坐标找真实子列；不能把一个子块的最外列复制成两列。每格照 Mipper 从 2×2×2 子格挑。
 * seabed（主世界，世界声明 farView.coarseSeabed）：四个子列都在水下的列，海底高度和顶上那块照子列定，不照 Mipper。
 * Mipper 下海底只要子格有一块实心就往上胀，跨海面那格补成水（粗级补色）时又把这格里的沙整个吃掉、露出下面的石头，
 * 第 3、4 级交界一边沙一边石、深浅差 8 米（用户 11-22 在 6-飞越 第 200 帧看到一块方形的沙）。这里海底面取四个子列海底面（连子列的海底层）的平均，
 * 顶上那块取子列里最多的海底方块，往上是水。海底面不落在格子顶上：落进哪格，下面一格是海底方块，细于一格的那段记进海底层（区段包.ts「海底层」），
 * 网格把顶面抬到真实高度。不这样做时第 4 级一格 16 米、跨海面那格又得是水，最浅也有 15 米深，第 3 级 7 米，新海面按深浅着色，交界上一深一浅（用户 11-23 定照真实高度画）。
 * 海底面最高到海面那格里（子列海底都在海面以下，平均也在）；海面那格是整格方块（frosted_ice）的列不抬，网格只抬每列最高的整格方块。
 * 海面那格看四个子列最上面那格：冰多就是冰，水多就是水，二比二取东南那个子列（同上），冰封的湖、河（雪原）冰和水的面积比例跟子级走；
 * 不这样做时海面那格成了水，粗级补色见是水就不再按群系结冰，冰面整片变成反光的水（11-22 在 6-举锤砸穿 第 0 帧远处看到）。
 */
export function parentTerrain(lib: FarVoxelLib, table: EntryTable, id: SectionId, read: (id: SectionId) => SectionData, seabed = false) {
  const children = new Map<number,{data:SectionData; dense:Uint16Array; entries:Uint16Array}>();
  let bottom = Infinity, top = -Infinity;
  for (let yy=-1; yy<=2; yy++) for (let xx=-1; xx<=2; xx++) {
    const data = read({ L:id.L-1,i:id.i*2+xx,j:id.j*2+yy });
    const entries = Uint16Array.from({length:data.palette.length/2},(_,n)=>table.internEntry(data.palette[n*2]!,data.palette[n*2+1]!));
    children.set((yy+1)*4+xx+1,{data,dense:toColumnMajor(data),entries});
    bottom = Math.min(bottom,data.kBottom>>1); top=Math.max(top,(data.kBottom+data.nz-1)>>1);
  }
  const nz=top-bottom+1, cm=new Uint16Array(side*side*nz), stone=table.internEntry(table.internState('minecraft:stone'),65535);
  const beds: Seabed[] = [], raise = new Uint8Array(seabed ? side*side : 0);
  for (let col=0; col<side*side; col++) {
    const x=2*(col%side-1), y=2*(Math.floor(col/side)-1);
    const {data,dense,entries}=children.get(((y>>6)+1)*4+(x>>6)+1)!;
    for (let k=bottom; k<=top; k++) {
      let best=0, chosen=0;
      for (let dy=0; dy<2; dy++) for (let dx=0; dx<2; dx++) for (let dz=0; dz<2; dz++) {
        const h=2*k+dz-data.kBottom;
        const entry=h<0 ? stone : h>=data.nz ? 0 : entries[dense[(((y&63)+dy+1)*side+(x&63)+dx+1)*data.nz+h]!]!;
        if (!table.entryAsAir[entry]) {
          const rank=lib.knowledge.mergeKey(table.entryOpaque[entry]!,1,dx,dy,dz,0);
          if (rank>best) { best=rank; chosen=entry; }
        }
      }
      cm[col*nz+k-bottom]=chosen;
    }
    if (!seabed) continue;
    beds.length = 0;
    for (let dy=0; dy<2; dy++) for (let dx=0; dx<2; dx++) {
      const bed = seabedOf(table, dense, entries, ((y&63)+dy+1)*side+(x&63)+dx+1, data.nz, data.kBottom, stone, data.seabed);
      if (bed) beds.push(bed);
    }
    if (beds.length < 4) continue;
    const w = waterParent(lib, table, beds, bottom);
    if (w.raise) raise[col] = w.raise;
    writeWater(table, cm, col*nz-bottom, bottom, Math.min(top, w.waterTop), w);
  }
  return encodeEntries(id,bottom,nz,cm,table,seabed ? raise : undefined);
}
