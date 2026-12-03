// 方块格：一块长方体范围里每一格的方块状态（sourcing/extract/方块格.py 从 anim world structure 导出的 .schem 转的 JSON），纯模块。
// 给只画了网格、没有方块数据的场景（取材 mod 导的方块网格只有游戏画出来的面，墙里面是空的）查「这一格是什么、实不实」：
// 方块崩碎（库/特效/方块崩碎计划.ts）照它判哪些格碎、洞壁补哪几面、碎块落在哪。
// 坐标一律是游戏坐标（x 东、y 上、z 南，方块 (x, y, z) 占 [x, x+1) × [y, y+1) × [z, z+1)），范围外当空气。
// 实心照真实方块表（真实方块表.ts）的「满」「遮」：整格不透明或整格碰撞箱的算（雕纹深板岩、幽匿块、羊毛、玻璃）；花草、幽匿脉络、蜡烛、楼梯、半砖不算。
import { defaultBlockTable, type BlockTable } from './真实方块表.ts';

/** 方块格.py 写的 JSON：调色表第 0 项是空气；runs 是 (调色表号, 连续格数) 的 LEB128 变长整数对，按 (y, z, x) 顺序（x 变得最快），再 base64 */
export type BlockGridData = { format: string; min: number[]; size: number[]; order: string; palette: string[]; runs: string };

export type BlockGrid = {
  /** 最小角（游戏坐标）和大小（x、y、z 各几格） */
  min: readonly [number, number, number];
  size: readonly [number, number, number];
  palette: readonly string[];
  /** 每格的调色表号，下标 = ((y − y0) × 长 + (z − z0)) × 宽 + (x − x0) */
  cells: Uint16Array;
  /** 调色表号 → 真实方块表的体素号（0 = 空气或表里没有，如箱子这类方块实体） */
  paletteVoxel: Int32Array;
  /** 调色表号 → 实心（满或遮） */
  paletteSolid: Uint8Array;
  /** 调色表号 → 液体（水、岩浆：渲染层 3） */
  paletteLiquid: Uint8Array;
  table: BlockTable;
  /** 格在范围里时的下标，范围外 −1 */
  indexOf: (x: number, y: number, z: number) => number;
  /** 调色表号（范围外 0） */
  paletteAt: (x: number, y: number, z: number) => number;
  /** 方块状态串，空气和范围外是 null */
  stateAt: (x: number, y: number, z: number) => string | null;
  voxelAt: (x: number, y: number, z: number) => number;
  solidAt: (x: number, y: number, z: number) => boolean;
};

const fromBase64 = (s: string) => {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

export const decodeBlockGrid = (data: BlockGridData, table: BlockTable = defaultBlockTable): BlockGrid => {
  if (data.format !== '方块格/1' || data.order !== 'yzx') throw new Error(`方块格：认不出的格式 ${data.format}/${data.order}（sourcing/extract/方块格.py 写的是 方块格/1、yzx）`);
  const [x0, y0, z0] = data.min as [number, number, number];
  const [w, h, l] = data.size as [number, number, number];
  const cells = new Uint16Array(w * h * l);
  const bytes = fromBase64(data.runs);
  let at = 0, filled = 0;
  const readVar = () => {
    let v = 0, shift = 0, b = 0;
    do {
      b = bytes[at++]!;
      v += (b & 0x7f) * 2 ** shift;
      shift += 7;
    } while (b & 0x80);
    return v;
  };
  while (at < bytes.length) {
    const p = readVar(), n = readVar();
    if (filled + n > cells.length || p >= data.palette.length) throw new Error('方块格：游程超出范围或调色表号越界');
    cells.fill(p, filled, filled + n);
    filled += n;
  }
  if (filled !== cells.length) throw new Error(`方块格：游程只填了 ${filled} 格，应有 ${cells.length}`);
  const { voxelFromState, blockProps } = table;
  const paletteVoxel = Int32Array.from(data.palette, (s, i) => (i === 0 ? 0 : voxelFromState(s)));
  const paletteSolid = Uint8Array.from(paletteVoxel, (v) => (v > 0 && (blockProps.full[v] || blockProps.occlusion[v]) ? 1 : 0));
  const paletteLiquid = Uint8Array.from(paletteVoxel, (v) => (v > 0 && blockProps.layer[v] === 3 ? 1 : 0));
  const indexOf = (x: number, y: number, z: number) => {
    const i = x - x0, j = y - y0, k = z - z0;
    return i < 0 || j < 0 || k < 0 || i >= w || j >= h || k >= l ? -1 : (j * l + k) * w + i;
  };
  const paletteAt = (x: number, y: number, z: number) => {
    const i = indexOf(x, y, z);
    return i < 0 ? 0 : cells[i]!;
  };
  return {
    min: [x0, y0, z0],
    size: [w, h, l],
    palette: data.palette,
    cells,
    paletteVoxel,
    paletteSolid,
    paletteLiquid,
    table,
    indexOf,
    paletteAt,
    stateAt: (x, y, z) => {
      const p = paletteAt(x, y, z);
      return p === 0 ? null : data.palette[p]!;
    },
    voxelAt: (x, y, z) => paletteVoxel[paletteAt(x, y, z)]!,
    solidAt: (x, y, z) => paletteSolid[paletteAt(x, y, z)] === 1,
  };
};

/**
 * 几格指定方块拼成的方块格，别的格是空气：不在地形里、另画的方块（古城画面另画的羊毛）要单算崩碎时用。照 方块格.py 的格式游程编码，再走 decodeBlockGrid。
 * 四周多垫一层空气：方块崩碎计划不碎方块格最外一层（邻居在格外、洞壁补不了），不垫的话单格羊毛整个在最外层、一格都碎不了（12-03 查：羊毛凭空没了、没碎块）
 */
export const blockGridOf = (entries: readonly { at: readonly [number, number, number]; state: string }[], table: BlockTable = defaultBlockTable): BlockGrid => {
  if (!entries.length) throw new Error('方块格：至少要一格');
  const min = [0, 1, 2].map((k) => Math.min(...entries.map((e) => e.at[k]!)) - 1);
  const [w, h, l] = [0, 1, 2].map((k) => Math.max(...entries.map((e) => e.at[k]!)) - min[k]! + 2) as [number, number, number];
  const palette = ['minecraft:air', ...new Set(entries.map((e) => e.state))];
  const cells = new Uint16Array(w * h * l);
  for (const e of entries) cells[((e.at[1] - min[1]!) * l + (e.at[2] - min[2]!)) * w + (e.at[0] - min[0]!)] = palette.indexOf(e.state);
  const bytes: number[] = [];
  const writeVar = (v: number) => {
    do {
      const low = v % 128;
      v = Math.floor(v / 128);
      bytes.push(v ? low | 0x80 : low);
    } while (v);
  };
  for (let i = 0; i < cells.length; ) {
    let j = i;
    while (j < cells.length && cells[j] === cells[i]) j++;
    writeVar(cells[i]!);
    writeVar(j - i);
    i = j;
  }
  return decodeBlockGrid({ format: '方块格/1', min, size: [w, h, l], order: 'yzx', palette, runs: btoa(String.fromCharCode(...bytes)) }, table);
};
