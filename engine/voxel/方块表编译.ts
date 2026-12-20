// 方块表的数据编译与紧凑二进制编解码（BTB2）：
// 1. 打包阶段（webpack loader：pipeline/资产/方块表编译.cjs）在 Node 侧把 9.1 MB 方块表.json 预编译为约 4.5 MB 紧凑二进制外置资源（data/*.bin），
//    浏览器主线程零拷贝解码还原全部查表数组，彻底消除主线程 JS 包里的 9.1 MB JSON 与建表开销。
// 2. 面数据按「几何去重（~1.3 万套）+ 面组索引（~8.7 千组）+ 体素组列表」紧凑存储（约 2.9 MB），按需惰性拼接单个体素的 Float32Array 面表，
//    不再启动时把 8,496 个多部件方块展开成 83.9 MB 重复面池；主线程和 8 个网格工人各省 ~81 MB 内存与 29× 跨线程 IPC 克隆量。
// 本模块不引任何 asset: 或 node: 模块，浏览器、Node 打包器与 Vitest 单测共用同一份编解码实现。
import { faceStride } from './面格式.ts';
import { blockGlow } from './方块发光.ts';

type FaceData = (string | number)[];
// 一条方块：[标志, 染色路, 面组号...]，标志 = 类（0 实心 1 镂空 2 半透明 3 液体）+ 4 满 + 8 遮 + 16 光 + 32 转 + 64 偏（见 关键帧方块.py）
type BlockData = [number, string | null, ...number[]];
// 随机模型的候选：[模式, [权重, 面组号...], ...]（模式、挑法见 方块随机.ts），第一项就是 方块 里那条的面组
type VariantData = [number, ...[number, ...number[]][]];
/** 方块表.json 的形状（关键帧方块.py 导出） */
export type BlockTableData = {
  '贴图': string[];
  '面组': FaceData[][];
  '方块': Record<string, BlockData>;
  '变体'?: Record<string, VariantData>;
};

export const tintPathNames = ['', 'grass', 'foliage', 'canopy', 'mangrove', 'water'];

/** 几何去重后的单面几何步长：[facing, cull, 20×(xyz/uv), 3×normal, full] = 26 float32 */
const GEOM_STRIDE = 26;
const emptyFloat32 = new Float32Array(0);

/** 紧凑面存储：全部 1.7 万体素的面仅占 ~2.9 MB，可直接零拷贝传给 Web Worker 并按需展开单个体素 */
export type CompactFaceStore = {
  geomPool: Float32Array;
  faceGeomId: Uint32Array;
  faceMeta: Int16Array;
  groupFaceOffset: Int32Array;
  voxelGroupIds: Uint32Array;
  voxelGroupOffset: Int32Array;
};

/** 方块表编译产物：纯紧凑类型数组与字符串列表，可直接无损序列化为 BTB2 二进制并零拷贝解码 */
export type CompiledBlockTable = {
  voxelCount: number;
  totalSize: number;
  blockNames: string[];
  textureNames: string[];
  textureGlow: Uint8Array;
  full: Uint8Array;
  occlusion: Uint8Array;
  leaf: Uint8Array;
  ao: Uint8Array;
  layer: Uint8Array;
  tint: Uint8Array;
  spin: Uint8Array;
  offset: Uint8Array;
  plant: Uint8Array;
  cross: Uint8Array;
  opaque: Uint8Array;
  glow: Uint8Array;
  compactFaces: CompactFaceStore;
  variantFrom: Int32Array;
  variantCount: Uint8Array;
  variantMode: Uint8Array;
  variantWeightEnd: Int32Array;
  variantBase: Int32Array;
  shaderSet: Int32Array;
  shaderData: Float32Array;
  shaderWidth: number;
  shaderHeight: number;
  fixedColorValues: number[];
};

/** 从紧凑面存储按需展开单个体素的面表（Float32Array，每面 faceStride=30 个 float） */
export const materializeVoxelFaces = (store: CompactFaceStore, voxel: number): Float32Array => {
  const gStart = store.voxelGroupOffset[voxel]!;
  const gEnd = store.voxelGroupOffset[voxel + 1]!;
  if (gStart >= gEnd) return emptyFloat32;
  let totalFaces = 0;
  for (let gi = gStart; gi < gEnd; gi++) {
    const g = store.voxelGroupIds[gi]!;
    totalFaces += store.groupFaceOffset[g + 1]! - store.groupFaceOffset[g]!;
  }
  if (totalFaces === 0) return emptyFloat32;
  const out = new Float32Array(totalFaces * faceStride);
  const { geomPool, faceGeomId, faceMeta, groupFaceOffset, voxelGroupIds } = store;
  let dst = 0;
  for (let gi = gStart; gi < gEnd; gi++) {
    const g = voxelGroupIds[gi]!;
    const fStart = groupFaceOffset[g]!;
    const fEnd = groupFaceOffset[g + 1]!;
    for (let fi = fStart; fi < fEnd; fi++) {
      const gOff = faceGeomId[fi]! * GEOM_STRIDE;
      const mOff = fi * 4;
      out[dst] = geomPool[gOff]!;
      out[dst + 1] = geomPool[gOff + 1]!;
      out[dst + 2] = faceMeta[mOff]!;
      out[dst + 3] = faceMeta[mOff + 1]!;
      out[dst + 4] = faceMeta[mOff + 2]!;
      out[dst + 5] = faceMeta[mOff + 3]!;
      for (let k = 0; k < 24; k++) out[dst + 6 + k] = geomPool[gOff + 2 + k]!;
      dst += faceStride;
    }
  }
  return out;
};

// 基础状态和随机候选可能使用相同的有序面组。每种组合只展开一次，保留面序和共享引用。
export const createLazyFaceTable = (store: CompactFaceStore, totalSize: number): readonly Float32Array[] => {
  const shared = new Map<number | string, Float32Array>();
  const faceCache: (Float32Array | undefined)[] = new Array(totalSize);
  faceCache[0] = emptyFloat32;
  const getFaces = (voxel: number): Float32Array => {
    const hit = faceCache[voxel];
    if (hit !== undefined) return hit;
    const start = store.voxelGroupOffset[voxel]!, end = store.voxelGroupOffset[voxel + 1]!;
    if (start === end) return faceCache[voxel] = emptyFloat32;
    const key = end === start + 1 ? store.voxelGroupIds[start]! : store.voxelGroupIds.subarray(start, end).join(',');
    let faces = shared.get(key);
    if (!faces) {
      faces = materializeVoxelFaces(store, voxel);
      shared.set(key, faces);
    }
    faceCache[voxel] = faces;
    return faces;
  };
  const faceTable = new Proxy(faceCache as Float32Array[], {
    get(target, prop, receiver) {
      if (typeof prop === 'string') {
        const idx = Number(prop);
        if (Number.isInteger(idx) && idx >= 0 && idx < totalSize) {
          return target[idx] ?? getFaces(idx);
        }
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  return faceTable;
};

// 着色器挑候选的判定（见 shaderSet）：每个朝向一张整格面、uv 是整张贴图 → 各朝向那张面的起点（没有是 −1）；不合要求返回 null
const faceDirTable = (faces: Float32Array) => {
  const at = [-1, -1, -1, -1, -1, -1];
  for (let base = 0; base < faces.length; base += faceStride) {
    const dir = faces[base]!;
    if (dir >= 6 || !faces[base + 29] || at[dir]! >= 0) return null;
    for (let t = 18; t < 26; t++) if (faces[base + t] !== 0 && faces[base + t] !== 1) return null;
    at[dir] = base;
  }
  return at;
};

// 转法：g = f；1 位交换 xy，2 位 x 翻成 1 − x，4 位 y 翻成 1 − y（材质.ts 照这个转）
const turnUv = (u: number, v: number, code: number) => {
  let x = code & 1 ? v : u, y = code & 1 ? u : v;
  if (code & 2) x = 1 - x;
  if (code & 4) y = 1 - y;
  return [x, y] as const;
};

// 两张面除了贴图号和 uv 都一样（剔面、叠加层、染不染、明暗、四个角的位置），候选的 uv 是第一个候选的转过来 → 转法 0～7，否则 −1
const sameFaceUpToUv = (a: Float32Array, ai: number, b: Float32Array, bi: number) => {
  for (const t of [1, 3, 4, 5]) if (a[ai + t] !== b[bi + t]) return -1;
  const match: number[] = [];
  for (let p = 0; p < 4; p++) {
    let hit = -1;
    for (let q = 0; q < 4; q++)
      if (a[ai + 6 + p * 3] === b[bi + 6 + q * 3] && a[ai + 7 + p * 3] === b[bi + 7 + q * 3] && a[ai + 8 + p * 3] === b[bi + 8 + q * 3]) hit = q;
    if (hit < 0) return -1;
    match.push(hit);
  }
  for (let code = 0; code < 8; code++) {
    let ok = true;
    for (let p = 0; p < 4 && ok; p++) {
      const [x, y] = turnUv(a[ai + 18 + p * 2]!, a[ai + 19 + p * 2]!, code);
      if (x !== b[bi + 18 + match[p]! * 2] || y !== b[bi + 19 + match[p]! * 2]) ok = false;
    }
    if (ok) return code;
  }
  return -1;
};

const dirNames = ['+x', '-x', '+y', '-y', '+z', '-z'];
const dirIndex = (s: string) => Math.max(-1, dirNames.indexOf(s));

const assertInt16 = (val: number, label: string) => {
  if (!Number.isInteger(val) || val < -32768 || val > 32767) {
    throw new Error(`方块表 ${label} 超出 Int16 范围：${val}`);
  }
  return val;
};

/** 将 方块表.json 编译为紧凑类型数组（不含群系运行时闭包，可跨构建/运行时复用） */
export const compileBlockTableData = (DATA: BlockTableData): CompiledBlockTable => {
  const blocksObj = DATA['方块'];
  const faceGroups = DATA['面组'];
  const textureNames = DATA['贴图'];
  const blockNames = Object.keys(blocksObj);
  const indexByState = new Map(blockNames.map((n, i) => [n, i]));

  // 1. 编译全部面组，按几何形状去重进紧凑 geomPool
  const groupCount = faceGroups.length;
  const groupFaceOffset = new Int32Array(groupCount + 1);
  let totalFaces = 0;
  for (let g = 0; g < groupCount; g++) {
    groupFaceOffset[g] = totalFaces;
    totalFaces += faceGroups[g]!.length;
  }
  groupFaceOffset[groupCount] = totalFaces;

  const faceGeomId = new Uint32Array(totalFaces);
  const faceMeta = new Int16Array(totalFaces * 4);
  const groupHasCross = new Uint8Array(groupCount);
  const geomMap = new Map<string, number>();
  const geomFloats: number[] = [];
  const scratchGeom = new Float32Array(GEOM_STRIDE);

  let fi = 0;
  for (let g = 0; g < groupCount; g++) {
    const group = faceGroups[g]!;
    for (let k = 0; k < group.length; k++, fi++) {
      const face = group[k]!;
      const facingIdx = dirIndex(face[0] as string);
      const cullIdx = dirIndex(face[1] as string);
      if (facingIdx < 0) groupHasCross[g] = 1;

      const mOff = fi * 4;
      faceMeta[mOff] = assertInt16(face[2] as number, 'tex');
      faceMeta[mOff + 1] = assertInt16(face[3] as number, 'overlay');
      faceMeta[mOff + 2] = assertInt16(face[4] as number, 'tint');
      faceMeta[mOff + 3] = assertInt16(face[5] as number, 'shade');

      // 键由朝向、剔面与 20 个原始坐标/UV 组成；法线与整格标志完全由它们决定
      let gKey = `${facingIdx},${cullIdx}`;
      for (let t = 6; t < 26; t++) gKey += `,${face[t] as number}`;
      let gId = geomMap.get(gKey);
      if (gId === undefined) {
        gId = geomMap.size;
        geomMap.set(gKey, gId);
        // 先写入 Float32Array 再读回算叉乘与整格判定，与旧 buildFaces 逐 ULP 完全一致
        scratchGeom[0] = facingIdx < 0 ? 6 : facingIdx;
        scratchGeom[1] = cullIdx < 0 ? 6 : cullIdx;
        for (let t = 6; t < 26; t++) scratchGeom[t - 4] = (face[t] as number) / 16;
        const ax = scratchGeom[5]! - scratchGeom[2]!, ay = scratchGeom[6]! - scratchGeom[3]!, az = scratchGeom[7]! - scratchGeom[4]!;
        const bx = scratchGeom[11]! - scratchGeom[2]!, by = scratchGeom[12]! - scratchGeom[3]!, bz = scratchGeom[13]! - scratchGeom[4]!;
        let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax;
        const normalLen = Math.hypot(nx, ny, nz) || 1;
        nx /= normalLen;
        ny /= normalLen;
        nz /= normalLen;
        scratchGeom[22] = nx;
        scratchGeom[23] = ny;
        scratchGeom[24] = nz;
        let full = facingIdx >= 0 ? 1 : 0;
        if (full) {
          const ax2 = facingIdx >> 1;
          for (let q2 = 0; q2 < 4; q2++)
            for (let coordAxis = 0; coordAxis < 3; coordAxis++) {
              const coord = scratchGeom[2 + q2 * 3 + coordAxis]!;
              if (coordAxis === ax2) {
                if (coord !== scratchGeom[2 + coordAxis]) full = 0;
              } else if (coord !== 0 && coord !== 1) full = 0;
            }
        }
        scratchGeom[25] = full;
        for (let j = 0; j < GEOM_STRIDE; j++) geomFloats.push(scratchGeom[j]!);
      }
      faceGeomId[fi] = gId;
    }
  }
  const geomPool = Float32Array.from(geomFloats);

  // 2. 构建体素属性与体素 → 面组号紧凑列表
  const tableSize = blockNames.length + 1;
  const variantData = DATA['变体'] ?? {};
  let variantVoxels = 0;
  for (const stateName in variantData) variantVoxels += variantData[stateName]!.length - 1;
  const totalSize = tableSize + variantVoxels;
  const fixedColors: string[] = [];
  const tintPathIdx = (tintSpec: string | null): number => {
    if (!tintSpec) return 0;
    const k = tintPathNames.indexOf(tintSpec);
    if (k > 0) return k;
    let i = fixedColors.indexOf(tintSpec);
    if (i < 0) i = fixedColors.push(tintSpec) - 1;
    return 6 + i;
  };

  const FULL = new Uint8Array(totalSize);
  const OCC = new Uint8Array(totalSize);
  const LEAF = new Uint8Array(totalSize);
  const AO = new Uint8Array(totalSize);
  const CLS = new Uint8Array(totalSize);
  const TINT = new Uint8Array(totalSize);
  const SPIN = new Uint8Array(totalSize);
  const OFFS = new Uint8Array(totalSize);
  const PLANT = new Uint8Array(totalSize);
  const CROSS = new Uint8Array(totalSize);
  const OPAQ = new Uint8Array(totalSize);

  const voxelGroupOffset = new Int32Array(totalSize + 1);
  const voxelGroupList: number[] = [];
  voxelGroupOffset[0] = 0;
  voxelGroupOffset[1] = 0;

  blockNames.forEach((stateName, i) => {
    const [flags, tintSpec, ...groupIds] = blocksObj[stateName]!;
    const voxel = i + 1;
    FULL[voxel] = flags & 4 ? 1 : 0;
    OCC[voxel] = flags & 8 ? 1 : 0;
    CLS[voxel] = flags & 3;
    LEAF[voxel] = OCC[voxel] && !FULL[voxel] && CLS[voxel] === 1 && stateName.split('[')[0]!.endsWith('leaves') ? 1 : 0;
    AO[voxel] = flags & 16 ? 1 : 0;
    TINT[voxel] = tintPathIdx(tintSpec);
    SPIN[voxel] = flags & 32 ? 1 : 0;
    OFFS[voxel] = flags & 64 ? 1 : 0;
    PLANT[voxel] = !OCC[voxel] && CLS[voxel] !== 3 ? 1 : 0;
    let cross = 0;
    for (const g of groupIds as number[]) {
      voxelGroupList.push(g);
      if (groupHasCross[g]) cross = 1;
    }
    voxelGroupOffset[voxel + 1] = voxelGroupList.length;
    CROSS[voxel] = cross;
    OPAQ[voxel] = FULL[voxel] || LEAF[voxel] ? 15 : CLS[voxel]! >= 2 ? 1 : 0;
  });

  const variantFrom = new Int32Array(tableSize);
  const variantCount = new Uint8Array(tableSize);
  const variantMode = new Uint8Array(tableSize);
  const variantWeightEnd = new Int32Array(variantVoxels);
  const variantBase = Int32Array.from({ length: totalSize }, (_, v) => v);
  let nextVariant = 0;
  for (const stateName in variantData) {
    const base = indexByState.get(stateName);
    if (base === undefined) continue;
    const voxel = base + 1;
    const [mode, ...items] = variantData[stateName]!;
    variantFrom[voxel] = nextVariant;
    variantCount[voxel] = items.length;
    variantMode[voxel] = mode;
    let weightSum = 0;
    for (const [weight, ...groupIds] of items) {
      const v = tableSize + nextVariant;
      weightSum += weight;
      variantWeightEnd[nextVariant++] = weightSum;
      for (const props of [FULL, OCC, LEAF, AO, CLS, TINT, OFFS, PLANT, OPAQ]) props[v] = props[voxel]!;
      let cross = 0;
      for (const g of groupIds) {
        voxelGroupList.push(g);
        if (groupHasCross[g]) cross = 1;
      }
      voxelGroupOffset[v + 1] = voxelGroupList.length;
      CROSS[v] = cross;
      variantBase[v] = voxel;
    }
  }
  for (let v = tableSize + nextVariant; v < totalSize; v++) {
    voxelGroupOffset[v + 1] = voxelGroupList.length;
  }

  const compactFaces: CompactFaceStore = {
    geomPool,
    faceGeomId,
    faceMeta,
    groupFaceOffset,
    voxelGroupIds: Uint32Array.from(voxelGroupList),
    voxelGroupOffset,
  };

  // 3. 自发光（直接扫紧凑面组，不展开 83 MB 重复面池）
  const GLOW = new Uint8Array(totalSize);
  const textureGlowMax = new Uint8Array(textureNames.length);
  const textureVanillaDark = new Uint8Array(textureNames.length);
  for (let voxel = 1; voxel < totalSize; voxel++) {
    const stateName = blockNames[variantBase[voxel]! - 1]!;
    const glow = Math.round(blockGlow(stateName) * 255);
    GLOW[voxel] = glow;
    const vanilla = stateName.startsWith('minecraft:');
    const gStart = voxelGroupOffset[voxel]!;
    const gEnd = voxelGroupOffset[voxel + 1]!;
    for (let gi = gStart; gi < gEnd; gi++) {
      const g = compactFaces.voxelGroupIds[gi]!;
      const fStart = groupFaceOffset[g]!;
      const fEnd = groupFaceOffset[g + 1]!;
      for (let f = fStart; f < fEnd; f++) {
        const mOff = f * 4;
        for (let k = 0; k < 2; k++) {
          const t = faceMeta[mOff + k]!;
          if (t < 0) continue;
          if (glow) textureGlowMax[t] = Math.max(textureGlowMax[t]!, glow);
          else if (vanilla) textureVanillaDark[t] = 1;
        }
      }
    }
  }
  const textureGlow = textureGlowMax.map((g, t) => (textureVanillaDark[t] ? 0 : g));

  // 4. 着色器随机模型表（只对极少数有随机变体的整块实心方块按需展开面）
  const shaderSet = new Int32Array(tableSize);
  const shaderRows: number[][] = [];
  const shaderRowIds = new Map<string, number>();
  const shaderMaxCount = 16;
  const shaderRowWidth = 1 + 2 * shaderMaxCount;
  for (let voxel = 1; voxel < tableSize; voxel++) {
    const count = variantCount[voxel]!;
    if (!count || count > shaderMaxCount || variantMode[voxel] === 2 || CLS[voxel] !== 0 || PLANT[voxel] || LEAF[voxel]) continue;
    const from = variantFrom[voxel]!;
    const baseFaces = materializeVoxelFaces(compactFaces, voxel);
    const perDir = faceDirTable(baseFaces);
    if (!perDir) continue;
    const row = [variantMode[voxel]!, count, 0, 0];
    let ok = true;
    for (let n = 0; n < count && ok; n++) {
      const cand = materializeVoxelFaces(compactFaces, tableSize + from + n);
      const candDir = faceDirTable(cand);
      const d = [0, 0, 0, 0, 0, 0];
      if (!candDir || cand.length !== baseFaces.length) {
        ok = false;
        break;
      }
      for (let dir = 0; dir < 6 && ok; dir++) {
        const b = perDir[dir]!, c = candDir[dir]!;
        if ((b < 0) !== (c < 0)) ok = false;
        if (b < 0 || !ok) continue;
        const code = sameFaceUpToUv(baseFaces, b, cand, c);
        if (code < 0 || textureGlow[baseFaces[b + 2]!] !== textureGlow[cand[c + 2]!]) ok = false;
        else d[dir] = cand[c + 2]! + 4096 * code;
      }
      row.push(variantWeightEnd[from + n]!, d[0]!, d[1]!, d[2]!, d[3]!, d[4]!, d[5]!, 0);
    }
    if (!ok) continue;
    const rowKey = row.join(',');
    let id = shaderRowIds.get(rowKey);
    if (id === undefined) shaderRowIds.set(rowKey, (id = shaderRows.push(row) - 1));
    shaderSet[voxel] = id + 1;
  }
  const shaderHeight = Math.max(1, shaderRows.length);
  const shaderData = new Float32Array(shaderHeight * shaderRowWidth * 4);
  shaderRows.forEach((row, r) => shaderData.set(row, r * shaderRowWidth * 4));

  const fixedColorValues = fixedColors.map((s) => parseInt(s.slice(1), 16));
  return {
    voxelCount: tableSize,
    totalSize,
    blockNames,
    textureNames: [...textureNames],
    textureGlow,
    full: FULL,
    occlusion: OCC,
    leaf: LEAF,
    ao: AO,
    layer: CLS,
    tint: TINT,
    spin: SPIN,
    offset: OFFS,
    plant: PLANT,
    cross: CROSS,
    opaque: OPAQ,
    glow: GLOW,
    compactFaces,
    variantFrom,
    variantCount,
    variantMode,
    variantWeightEnd,
    variantBase,
    shaderSet,
    shaderData,
    shaderWidth: shaderRowWidth,
    shaderHeight,
    fixedColorValues,
  };
};

const BTB_MAGIC = 0x32425442; // 'BTB2' LE
const BTB_VERSION = 2;
const BTB_HEADER_U32 = 16;

const align4 = (n: number) => (n + 3) & ~3;

/** 将 CompiledBlockTable 编码为 4 字节对齐的 BTB2 二进制流（约 4.5 MB，解码零拷贝切片 TypedArray） */
export const encodeCompiledBlockTable = (c: CompiledBlockTable): Uint8Array => {
  const enc = new TextEncoder();
  const blockNamesBytes = c.blockNames.length ? enc.encode(c.blockNames.join('\n')) : new Uint8Array(0);
  const textureNamesBytes = c.textureNames.length ? enc.encode(c.textureNames.join('\n')) : new Uint8Array(0);
  const cf = c.compactFaces;
  const geomCount = cf.geomPool.length / GEOM_STRIDE;
  const totalFaces = cf.faceGeomId.length;
  const groupCount = cf.groupFaceOffset.length - 1;
  const totalGroupIds = cf.voxelGroupIds.length;

  const u8Bytes = 12 * c.totalSize + c.textureGlow.length + 2 * c.voxelCount;
  const u8Padded = align4(u8Bytes);
  const i16Bytes = cf.faceMeta.byteLength; // totalFaces * 4 * 2，天然 8 字节对齐
  const i32Count =
    c.voxelCount +
    c.variantWeightEnd.length +
    c.totalSize +
    c.voxelCount +
    c.fixedColorValues.length +
    totalFaces +
    (groupCount + 1) +
    totalGroupIds +
    (c.totalSize + 1);
  const f32Count = cf.geomPool.length + c.shaderData.length;
  const totalBytes = BTB_HEADER_U32 * 4 + u8Padded + i16Bytes + i32Count * 4 + f32Count * 4 + blockNamesBytes.byteLength + textureNamesBytes.byteLength;

  const buf = new ArrayBuffer(totalBytes);
  const header = new Uint32Array(buf, 0, BTB_HEADER_U32);
  header[0] = BTB_MAGIC;
  header[1] = BTB_VERSION;
  header[2] = c.voxelCount;
  header[3] = c.totalSize;
  header[4] = c.variantWeightEnd.length;
  header[5] = geomCount;
  header[6] = totalFaces;
  header[7] = groupCount;
  header[8] = totalGroupIds;
  header[9] = c.shaderWidth;
  header[10] = c.shaderHeight;
  header[11] = c.textureGlow.length;
  header[12] = c.fixedColorValues.length;
  header[13] = blockNamesBytes.byteLength;
  header[14] = textureNamesBytes.byteLength;
  header[15] = 0;

  const outU8 = new Uint8Array(buf);
  let pos = BTB_HEADER_U32 * 4;
  const putU8 = (arr: Uint8Array) => {
    outU8.set(arr, pos);
    pos += arr.byteLength;
  };
  putU8(c.full);
  putU8(c.occlusion);
  putU8(c.leaf);
  putU8(c.ao);
  putU8(c.layer);
  putU8(c.tint);
  putU8(c.spin);
  putU8(c.offset);
  putU8(c.plant);
  putU8(c.cross);
  putU8(c.opaque);
  putU8(c.glow);
  putU8(c.textureGlow);
  putU8(c.variantCount);
  putU8(c.variantMode);
  pos = BTB_HEADER_U32 * 4 + u8Padded;

  new Int16Array(buf, pos, cf.faceMeta.length).set(cf.faceMeta);
  pos += i16Bytes;

  const putI32 = (arr: Int32Array) => {
    new Int32Array(buf, pos, arr.length).set(arr);
    pos += arr.byteLength;
  };
  const putU32 = (arr: Uint32Array | number[]) => {
    new Uint32Array(buf, pos, arr.length).set(arr);
    pos += arr.length * 4;
  };
  putI32(c.variantFrom);
  putI32(c.variantWeightEnd);
  putI32(c.variantBase);
  putI32(c.shaderSet);
  putU32(c.fixedColorValues);
  putU32(cf.faceGeomId);
  putI32(cf.groupFaceOffset);
  putU32(cf.voxelGroupIds);
  putI32(cf.voxelGroupOffset);

  new Float32Array(buf, pos, cf.geomPool.length).set(cf.geomPool);
  pos += cf.geomPool.byteLength;
  new Float32Array(buf, pos, c.shaderData.length).set(c.shaderData);
  pos += c.shaderData.byteLength;

  outU8.set(blockNamesBytes, pos);
  pos += blockNamesBytes.byteLength;
  outU8.set(textureNamesBytes, pos);
  return outU8;
};

/** 零拷贝解码 BTB2 二进制为 CompiledBlockTable */
export const decodeCompiledBlockTable = (input: ArrayBuffer | ArrayBufferView): CompiledBlockTable => {
  let buf: ArrayBuffer;
  let baseOff = 0;
  let byteLen: number;
  if (input instanceof ArrayBuffer) {
    buf = input;
    byteLen = input.byteLength;
  } else if ((input.byteOffset & 3) === 0) {
    buf = input.buffer as ArrayBuffer;
    baseOff = input.byteOffset;
    byteLen = input.byteLength;
  } else {
    const copy = new Uint8Array(input.byteLength);
    copy.set(new Uint8Array(input.buffer, input.byteOffset, input.byteLength));
    buf = copy.buffer;
    byteLen = copy.byteLength;
  }
  if (byteLen < BTB_HEADER_U32 * 4) throw new Error('预编译方块表二进制截断');
  const header = new Uint32Array(buf, baseOff, BTB_HEADER_U32);
  if (header[0] !== BTB_MAGIC || header[1] !== BTB_VERSION) {
    throw new Error(`预编译方块表二进制头不匹配（magic=${header[0]}, ver=${header[1]}）`);
  }

  const voxelCount = header[2]!;
  const totalSize = header[3]!;
  const variantVoxels = header[4]!;
  const geomCount = header[5]!;
  const totalFaces = header[6]!;
  const groupCount = header[7]!;
  const totalGroupIds = header[8]!;
  const shaderWidth = header[9]!;
  const shaderHeight = header[10]!;
  const textureCount = header[11]!;
  const fixedColorCount = header[12]!;
  const blockNamesByteLen = header[13]!;
  const textureNamesByteLen = header[14]!;
  const shaderDataLen = shaderWidth * shaderHeight * 4;

  let pos = baseOff + BTB_HEADER_U32 * 4;
  const takeU8 = (len: number) => {
    const view = new Uint8Array(buf, pos, len);
    pos += len;
    return view;
  };
  const full = takeU8(totalSize);
  const occlusion = takeU8(totalSize);
  const leaf = takeU8(totalSize);
  const ao = takeU8(totalSize);
  const layer = takeU8(totalSize);
  const tint = takeU8(totalSize);
  const spin = takeU8(totalSize);
  const offset = takeU8(totalSize);
  const plant = takeU8(totalSize);
  const cross = takeU8(totalSize);
  const opaque = takeU8(totalSize);
  const glow = takeU8(totalSize);
  const textureGlow = takeU8(textureCount);
  const variantCount = takeU8(voxelCount);
  const variantMode = takeU8(voxelCount);
  pos = baseOff + BTB_HEADER_U32 * 4 + align4(pos - (baseOff + BTB_HEADER_U32 * 4));

  const faceMeta = new Int16Array(buf, pos, totalFaces * 4);
  pos += totalFaces * 4 * 2;

  const takeI32 = (len: number) => {
    const view = new Int32Array(buf, pos, len);
    pos += len * 4;
    return view;
  };
  const takeU32 = (len: number) => {
    const view = new Uint32Array(buf, pos, len);
    pos += len * 4;
    return view;
  };
  const variantFrom = takeI32(voxelCount);
  const variantWeightEnd = takeI32(variantVoxels);
  const variantBase = takeI32(totalSize);
  const shaderSet = takeI32(voxelCount);
  const fixedColorValues = Array.from(takeU32(fixedColorCount));
  const faceGeomId = takeU32(totalFaces);
  const groupFaceOffset = takeI32(groupCount + 1);
  const voxelGroupIds = takeU32(totalGroupIds);
  const voxelGroupOffset = takeI32(totalSize + 1);

  const geomPool = new Float32Array(buf, pos, geomCount * GEOM_STRIDE);
  pos += geomCount * GEOM_STRIDE * 4;
  const shaderData = new Float32Array(buf, pos, shaderDataLen);
  pos += shaderDataLen * 4;

  const dec = new TextDecoder('utf-8');
  const blockNames = blockNamesByteLen ? dec.decode(new Uint8Array(buf, pos, blockNamesByteLen)).split('\n') : [];
  pos += blockNamesByteLen;
  const textureNames = textureNamesByteLen ? dec.decode(new Uint8Array(buf, pos, textureNamesByteLen)).split('\n') : [];

  return {
    voxelCount,
    totalSize,
    blockNames,
    textureNames,
    textureGlow,
    full,
    occlusion,
    leaf,
    ao,
    layer,
    tint,
    spin,
    offset,
    plant,
    cross,
    opaque,
    glow,
    compactFaces: {
      geomPool,
      faceGeomId,
      faceMeta,
      groupFaceOffset,
      voxelGroupIds,
      voxelGroupOffset,
    },
    variantFrom,
    variantCount,
    variantMode,
    variantWeightEnd,
    variantBase,
    shaderSet,
    shaderData,
    shaderWidth,
    shaderHeight,
    fixedColorValues,
  };
};
