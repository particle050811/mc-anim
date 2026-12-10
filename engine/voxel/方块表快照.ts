// 方块表的零-JSON 紧凑二进制快照：主线程只解析一次 9.1 MB 方块表.json 并跑一次 buildBlockTable，
// 然后把紧凑类型数组打包发给网格工人与区段工人，避免每个 Web Worker 重复打包、解析和构建整份方块表。
// 本模块不引 真实方块表.ts（只做 import type），因此不会把 方块表.json 拉进 Worker 包。
import { defaultBiomeColors } from './群系色.ts';
import { pickWeighted } from './方块随机.ts';
import type { BlockTable } from './真实方块表.ts';
import type { PackTable } from './区段数据.ts';
import { noBiome } from './区段数据.ts';

/** 网格工人建网格所需的最小方块表接口（完整 BlockTable 与快照解包后的轻量对象都满足） */
export type MesherBlockTable = {
  voxelFromState: (state: string) => number;
  faceTable: readonly Float32Array[];
  textureGlow: Uint8Array;
  blockNames: readonly string[];
  pickVariant: (voxel: number, x: number, y: number, z: number) => number;
  variants: { base: Int32Array; count: Uint8Array; shaderSet: Int32Array };
  blockProps: {
    full: Uint8Array;
    leaf: Uint8Array;
    layer: Uint8Array;
    tint: Uint8Array;
    spin: Uint8Array;
    offset: Uint8Array;
    plant: Uint8Array;
  };
  /** 预计算好的方块基名号与城堡门标志（快照路径提供，免去给工人传 1.3 万个状态字符串） */
  precomputedBaseIds?: Int32Array;
  precomputedDoorFlags?: Uint8Array;
};

/** 网格工人快照：纯紧凑类型数组与数字标量，可直接 postMessage 结构化克隆 */
export type MeshBlockTableSnapshot = {
  voxelCount: number;
  stoneVoxel: number;
  full: Uint8Array;
  leaf: Uint8Array;
  layer: Uint8Array;
  tint: Uint8Array;
  spin: Uint8Array;
  offset: Uint8Array;
  plant: Uint8Array;
  textureGlow: Uint8Array;
  variantFrom: Int32Array;
  variantCount: Uint8Array;
  variantMode: Uint8Array;
  variantWeightEnd: Int32Array;
  variantBase: Int32Array;
  shaderSet: Int32Array;
  facePool: Float32Array;
  faceOffset: Int32Array;
  faceLength: Int32Array;
  blockBaseId: Int32Array;
  doorFlag: Uint8Array;
};

/** 区段工人快照：仅包含随位置重算群系色与整平垫石所需的极小表 */
export type SectionBlockTableSnapshot = {
  tint: Uint8Array;
  fixedColorValues: Uint32Array;
  stoneVoxel: number;
};

/** 导入区段所需的最小方块查询接口 */
export type SectionBlockLookup = {
  stoneVoxel: number;
  voxelFromState?: (state: string) => number;
  blockProps: { tint: Uint8Array };
  blockTint: (voxel: number, biome: string, x: number, z: number) => number;
};

/** 可跨线程传递的包查表（主线程 buildPackTables 预计算一次，工人直接还原） */
export type SerializedPackTable = {
  voxelByState: Uint16Array;
  globalBiome: Uint16Array;
  tintBytes: Uint8Array;
  tintRoutes: number;
};

const castleDoorRe = /^twilightforest:(pink|yellow|blue|violet)_castle_door(\[|$)/;
const meshSnapshotCache = new WeakMap<BlockTable, MeshBlockTableSnapshot>();
const sectionSnapshotCache = new WeakMap<BlockTable, SectionBlockTableSnapshot>();

/** 把主线程已建好的 BlockTable 打包成网格工人快照（按引用去重共用 Float32Array 面池） */
export const packMeshBlockTable = (table: BlockTable): MeshBlockTableSnapshot => {
  const cached = meshSnapshotCache.get(table);
  if (cached) return cached;
  const totalSize = table.faceTable.length;
  const uniquePools = new Map<Float32Array, number>();
  let totalFloats = 0;
  const faceOffset = new Int32Array(totalSize);
  const faceLength = new Int32Array(totalSize);
  for (let v = 0; v < totalSize; v++) {
    const buf = table.faceTable[v]!;
    faceLength[v] = buf.length;
    if (!buf.length) {
      faceOffset[v] = 0;
      continue;
    }
    let off = uniquePools.get(buf);
    if (off === undefined) {
      off = totalFloats;
      uniquePools.set(buf, off);
      totalFloats += buf.length;
    }
    faceOffset[v] = off;
  }
  const facePool = new Float32Array(totalFloats);
  for (const [buf, off] of uniquePools) facePool.set(buf, off);

  const baseNameIds = new Map<string, number>();
  const blockBaseId = new Int32Array(totalSize);
  const doorFlag = new Uint8Array(totalSize);
  const { base: variantBase } = table.variants;
  for (let v = 1; v < totalSize; v++) {
    const state = table.blockNames[variantBase[v]! - 1] ?? '';
    const baseName = state.split('[')[0]!;
    let id = baseNameIds.get(baseName);
    if (id === undefined) baseNameIds.set(baseName, (id = baseNameIds.size + 1));
    blockBaseId[v] = id;
    if (castleDoorRe.test(state)) doorFlag[v] = 1;
  }

  const snap: MeshBlockTableSnapshot = {
    voxelCount: table.voxelCount,
    stoneVoxel: table.voxelFromState('minecraft:stone'),
    full: table.blockProps.full,
    leaf: table.blockProps.leaf,
    layer: table.blockProps.layer,
    tint: table.blockProps.tint,
    spin: table.blockProps.spin,
    offset: table.blockProps.offset,
    plant: table.blockProps.plant,
    textureGlow: table.textureGlow,
    variantFrom: table.variantTables.from,
    variantCount: table.variantTables.count,
    variantMode: table.variantTables.mode,
    variantWeightEnd: table.variantTables.weightEnd,
    variantBase: table.variantTables.base,
    shaderSet: table.variants.shaderSet,
    facePool,
    faceOffset,
    faceLength,
    blockBaseId,
    doorFlag,
  };
  meshSnapshotCache.set(table, snap);
  return snap;
};

/** 网格工人侧：零拷贝 subarray 视图还原 MesherBlockTable（约 < 1 ms） */
export const unpackMeshBlockTable = (snap: MeshBlockTableSnapshot): MesherBlockTable => {
  const totalSize = snap.faceOffset.length;
  const empty = new Float32Array(0);
  const faceTable: Float32Array[] = new Array(totalSize);
  for (let v = 0; v < totalSize; v++) {
    const len = snap.faceLength[v]!;
    faceTable[v] = len ? snap.facePool.subarray(snap.faceOffset[v]!, snap.faceOffset[v]! + len) : empty;
  }
  const { voxelCount: tableSize, variantFrom, variantCount, variantMode, variantWeightEnd, variantBase, shaderSet, stoneVoxel } = snap;
  const pickVariant = (voxel: number, x: number, y: number, z: number) => {
    const count = voxel < tableSize ? variantCount[voxel]! : 0;
    if (!count) return voxel;
    const from = variantFrom[voxel]!, mode = variantMode[voxel]!;
    return tableSize + from + (mode === 2 ? ((x & 3) * 4 + (y & 3)) * 4 + (z & 3) : pickWeighted(x, y, z, mode, variantWeightEnd, from, count));
  };
  return {
    voxelFromState: (state: string) => (state === 'minecraft:stone' ? stoneVoxel : 0),
    faceTable,
    textureGlow: snap.textureGlow,
    blockNames: [],
    pickVariant,
    variants: { base: variantBase, count: variantCount, shaderSet },
    blockProps: {
      full: snap.full,
      leaf: snap.leaf,
      layer: snap.layer,
      tint: snap.tint,
      spin: snap.spin,
      offset: snap.offset,
      plant: snap.plant,
    },
    precomputedBaseIds: snap.blockBaseId,
    precomputedDoorFlags: snap.doorFlag,
  };
};

/** 打包区段工人用的轻量方块表快照 */
export const packSectionBlockTable = (table: BlockTable): SectionBlockTableSnapshot => {
  const cached = sectionSnapshotCache.get(table);
  if (cached) return cached;
  const snap: SectionBlockTableSnapshot = {
    tint: table.blockProps.tint,
    fixedColorValues: Uint32Array.from(table.fixedColorValues),
    stoneVoxel: table.voxelFromState('minecraft:stone'),
  };
  sectionSnapshotCache.set(table, snap);
  return snap;
};

// 暮色森林 ColorHandler：(树叶色 & 0xFEFEFE + k) >> 1
const avgColor = (c: number, k: number) => ((c & 0xfefefe) + k) >> 1;

/** 区段工人侧还原轻量染色与石头体素查找（复用 群系色.ts，不碰 方块表.json） */
export const unpackSectionBlockTable = (snap: SectionBlockTableSnapshot): SectionBlockLookup => {
  const { grassColor, foliageColor, waterColor } = defaultBiomeColors;
  const { tint: TINT, fixedColorValues, stoneVoxel } = snap;
  const blockTint = (voxel: number, biome: string, x: number, z: number): number => {
    const k = TINT[voxel]!;
    if (k === 0) return 0xffffff;
    if (k >= 6) return fixedColorValues[k - 6]!;
    if (k === 1) return grassColor(biome, x, z);
    if (k === 5) return waterColor(biome);
    const leafColor = foliageColor(biome, x, z);
    return k === 2 ? leafColor : avgColor(leafColor, k === 3 ? 0x469a66 : 0xc0e694);
  };
  return { stoneVoxel, blockProps: { tint: TINT }, blockTint };
};

/** 主线程把包的 state/biome 预解析成可跨线程发送的紧凑表 */
export const serializePackTables = (info: { state: string[]; biome: string[] }, table: BlockTable): SerializedPackTable => {
  const { voxelFromState, buildTintTable, biomeIndex } = table;
  const voxelByState = Uint16Array.from(info.state, (s) => voxelFromState(s));
  const { t: tintBytes, C: tintRoutes } = buildTintTable();
  const globalBiome = Uint16Array.from(info.biome, biomeIndex);
  return { voxelByState, globalBiome, tintBytes, tintRoutes };
};

/** 区段工人侧还原 PackTable */
export const hydratePackTables = (raw: SerializedPackTable, tintByVoxel: Uint8Array): PackTable => {
  const { voxelByState, globalBiome, tintBytes, tintRoutes } = raw;
  return {
    value: voxelByState,
    色: (stateIdx, biomeIdx) => {
      const tintRoute = tintByVoxel[voxelByState[stateIdx]!]!;
      if (!tintRoute || biomeIdx === noBiome) return [255, 255, 255];
      const offset = (globalBiome[biomeIdx]! * tintRoutes + tintRoute) * 3;
      return [tintBytes[offset]!, tintBytes[offset + 1]!, tintBytes[offset + 2]!];
    },
  };
};
