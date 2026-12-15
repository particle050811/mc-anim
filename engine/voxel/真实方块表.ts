// 真实方块的注册表（方块状态 → 各面贴图、染色、渲染层、遮挡），体素世界（lib/体素/）视频级、关键帧级共用，全照 jar 里的模型：
// 模型/场景/关键帧/方块表.json 由 sourcing/extract/关键帧方块.py 从各 jar 导出，贴图是同目录的 方块表.png。jar 里的方块都导了（变体多的导第一个和存档里出现过的），
// 所以新加的方块不用改这里（用户 10-03）；只有箱子、告示牌这类方块实体画的查不到。
// 随机模型（石头正反、暮色木板四种、地狱岩 16 个朝向……）的全部候选在表的 变体 里，每个候选另占一个体素号（排在真方块后面，属性照它的方块），
// 挑候选(体素值, x, y, z) 照游戏按方块坐标挑（方块随机.ts），网格第 0 级用；区段包、色板里只有真方块的号。
//
// 接口：
//   体素值(状态)：方块 id 或方块状态字符串（"minecraft:poppy"、"minecraft:grass_block[snowy=false]"、"twilightforest:canopy_log[axis=y]"）
//     → 体素值（方块号 + 1，0 = 空气、也是"表里没有"）。没写全属性的按写了的属性挑，表里没有这个组合的取该方块导出的第一个状态；1.20.3 以后改名的 id（short_grass）按 1.20.1 的名字查
//   方块属性：按体素值查的几张表（Uint8Array）
//     不透明 远处合并（lib/体素/生成.ts 照 Voxy Mipper）比的不透明度：整格不透明的和树叶 15、水和冰这类挡光的 1、花草等不挡光的 0（游戏的 getLightDampening）
//     满 整格不透明（挡住贴着它的面）、遮 整格碰撞箱（环境光遮蔽里算挡光，树叶也算）、叶 树叶（整格、镂空）、
//     光 模型要不要环境光遮蔽（花草是 false）、层 渲染层 0 实心 / 1 镂空 / 2 半透明（冰） / 3 液体、染 染色路（见 染色路名）、
//     转 顶面随机转（草方块、泥土：方块状态里 4 个只差 y 旋转的变体；第 0 级按坐标挑了候选就不用它，粗级还用）、偏 花草按位置水平偏移（OffsetType.XZ）、草 不挡光的小东西（花草）、
//     十字 有不沿轴的面（花草的十字模型）、发光 自发光 0～255（方块发光.ts）
//   面表[体素值]：这种方块的全部面，每面 面长 个数：
//     [朝向 0～5（+x -x +y -y +z -z，场景坐标）或 6 = 不沿轴, 剔除方向 0～5 或 6 = 不剔, 贴图号, 叠加贴图号（草方块侧面的草边，-1 = 没有）,
//      染（底层乘不乘染色）, 明暗（按朝向分不分亮度）, 四个角 xyz（方块里 0～1，从外面看顺时针：左上 右上 右下 左下）, 四个角 uv（一张贴图为 1）,
//      法线 xyz, 整格面（沿轴、面内盖满一格，能参加合并）]
//   贴图名[贴图号]：jar 里的贴图 id（minecraft:block/grass_block_top）；图集见 lib/真实方块图集.ts
//   方块染色(体素值, 群系, x, z)：这块方块在游戏坐标 (x, z) 处乘的颜色（sRGB 0xRRGGBB，不染的是白色），群系色照 lib/体素/群系色.ts，存档导入用
//   群系名 / 群系号(名)、建染色表(水色?)：群系号 × 染色路 → sRGB 字节的表（不知道位置时用，群系色取 群系颜色()）；
//     染色路 0 不染 1 草 2 树叶 3 林冠树叶 4 红树叶 5 水 6～ 定值（云杉叶 #619961、白桦叶 #80a755、睡莲 #208030……，规则见 关键帧方块.py）
import raw from 'asset:数据/场景/关键帧/方块表';
import { faceStride } from './面格式.ts';
import { defaultBiomeColors, type BiomeColors } from './群系色.ts';
import { blockGlow } from './方块发光.ts';
import { pickWeighted } from './方块随机.ts';

type FaceData = (string | number)[];
// 一条方块：[标志, 染色路, 面组号...]，标志 = 类（0 实心 1 镂空 2 半透明 3 液体）+ 4 满 + 8 遮 + 16 光 + 32 转 + 64 偏（见 关键帧方块.py）
type BlockData = [number, string | null, ...number[]];
// 随机模型的候选：[模式, [权重, 面组号...], ...]（模式、挑法见 方块随机.ts），第一项就是 方块 里那条的面组
type VariantData = [number, ...[number, ...number[]][]];
/** 方块表.json 的形状（关键帧方块.py 导出） */
export type BlockTableData = { 贴图: string[]; 面组: FaceData[][]; 方块: Record<string, BlockData>; '变体'?: Record<string, VariantData> };

export const tintPathNames = ['', 'grass', 'foliage', 'canopy', 'mangrove', 'water'];
export { faceStride };
export type TintTable = { t: Uint8Array; C: number };

// 按一张方块表（和群系色）建全部查表（单测传小表）；模块导出的是数据根里那张表的默认实例，区段包、网格、光体都用它
export const buildBlockTable = (DATA: BlockTableData, biomes: BiomeColors = defaultBiomeColors) => {
  const { biomeIds, biomeColors, grassColor, foliageColor, waterColor } = biomes;


  // ---------- 方块表 ----------
  const blockNames = Object.keys(DATA.方块);
  const indexByState = new Map(blockNames.map((n, i) => [n, i]));
  // 同一个方块 id 导出的各个状态（按导出顺序，第一个是 jar 里 blockstates 写的第一个变体）
  const statesById = new Map<string, number[]>();
  blockNames.forEach((stateName, i) => {
    const id = stateName.split('[')[0];
    const stateList = statesById.get(id);
    if (stateList) stateList.push(i);
    else statesById.set(id, [i]);
  });
  // 1.20.3 以后改名的方块（jar 是 1.20.1）
  const legacyIds: Record<string, string> = { 'minecraft:short_grass': 'minecraft:grass' };
  const parseProps = (s: string): [string, string][] => (s.includes('[') ? s.slice(s.indexOf('[') + 1, -1).split(',').filter(Boolean).map((kv) => kv.split('=') as [string, string]) : []);
  const lookupCache = new Map<string, number>();
  const voxelFromState = (state: string): number => {
    const k = indexByState.get(state);
    if (k !== undefined) return k + 1;
    let voxel = lookupCache.get(state);
    if (voxel !== undefined) return voxel;
    // 写死了候选的「状态#n」（pinState）：那个方块的第 n 个候选；不是随机模型或 n 超了取方块本身
    const hashAt = state.indexOf('#');
    if (hashAt >= 0) {
      const base = voxelFromState(state.slice(0, hashAt)), n = Number(state.slice(hashAt + 1));
      voxel = base && Number.isInteger(n) && n >= 0 && n < variantCount[base]! ? tableSize + variantFrom[base]! + n : base;
      lookupCache.set(state, voxel);
      return voxel;
    }
    let id = state.split('[')[0];
    id = legacyIds[id] ?? id;
    const cand = statesById.get(id);
    voxel = 0;
    if (cand) {
      // 属性值按小写对：DH 的 LOD 库把有的枚举写成大写（type=SINGLE、face=WALL、attachment=FLOOR），游戏的键都是小写
      const want = parseProps(state).map(([propKey, propValue]) => [propKey, propValue.toLowerCase()] as [string, string]);
      const hit = cand.find((i) => {
        const have = new Map(parseProps(blockNames[i]));
        return want.every(([propKey, propValue]) => !have.has(propKey) || have.get(propKey) === propValue);
      });
      voxel = (hit ?? cand[0]) + 1;
    }
    lookupCache.set(state, voxel);
    return voxel;
  };

  const tableSize = blockNames.length + 1;
  // 随机模型（方块表的 变体）：每个候选另占一个体素号，排在真方块后面，属性照它的方块抄、只有面不一样，「转」不要（候选自己就转好了）。
  // 区段包、色板里不会出现这些号，只有网格按方块坐标挑模型时换上（网格.ts），体素数 照旧只数真方块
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
  const FACES: Float32Array[] = [new Float32Array(0)];
  const dirIndex = (s: string) => Math.max(-1, ['+x', '-x', '+y', '-y', '+z', '-z'].indexOf(s));
  // 铁栏杆、栅栏等由少量面组拼出很多状态。几何只按原始面组计算一次。
  const groups = DATA.面组.map((faces) => {
    const faceBuf = new Float32Array(faces.length * faceStride);
    faces.forEach((face, k) => {
      const base = k * faceStride;
      const facingIdx = dirIndex(face[0] as string);
      const cullIdx = dirIndex(face[1] as string);
      faceBuf[base] = facingIdx < 0 ? 6 : facingIdx;
      faceBuf[base + 1] = cullIdx < 0 ? 6 : cullIdx;
      for (let t = 2; t < 6; t++) faceBuf[base + t] = face[t] as number;
      for (let t = 6; t < 26; t++) faceBuf[base + t] = (face[t] as number) / 16; // 表里坐标、uv 以 1/16 格为单位
      const ax = faceBuf[base + 9] - faceBuf[base + 6], ay = faceBuf[base + 10] - faceBuf[base + 7], az = faceBuf[base + 11] - faceBuf[base + 8];
      const bx = faceBuf[base + 15] - faceBuf[base + 6], by = faceBuf[base + 16] - faceBuf[base + 7], bz = faceBuf[base + 17] - faceBuf[base + 8];
      let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax;
      const normalLen = Math.hypot(nx, ny, nz) || 1;
      nx /= normalLen;
      ny /= normalLen;
      nz /= normalLen;
      faceBuf[base + 26] = nx;
      faceBuf[base + 27] = ny;
      faceBuf[base + 28] = nz;
      // 整格面：沿轴、在面内盖满整个格（能参加合并；贴在方块边界上的整格面，和水面这种在格子中间的都算）
      let full = facingIdx >= 0 ? 1 : 0;
      if (full) {
        const ax2 = facingIdx >> 1; // 0 x 1 y 2 z
        for (let q2 = 0; q2 < 4; q2++)
          for (let coordAxis = 0; coordAxis < 3; coordAxis++) {
            const coord = faceBuf[base + 6 + q2 * 3 + coordAxis];
            if (coordAxis === ax2) { if (coord !== faceBuf[base + 6 + coordAxis]) full = 0; }
            else if (coord !== 0 && coord !== 1) full = 0;
          }
      }
      faceBuf[base + 29] = full;
    });
    return faceBuf;
  });
  const groupCross = Uint8Array.from(groups, (faces) => {
    for (let base = 0; base < faces.length; base += faceStride) if (faces[base] === 6) return 1;
    return 0;
  });
  const groupGlow = new Uint8Array(groups.length), groupVanillaDark = new Uint8Array(groups.length);
  const GLOW = new Uint8Array(totalSize);
  const joined = new Map<string, () => Float32Array>();
  const registerFaces = (voxel: number, state: string, groupIds: number[]) => {
    const glow = Math.round(blockGlow(state) * 255);
    GLOW[voxel] = glow;
    const dark = !glow && state.startsWith('minecraft:');
    for (const id of groupIds) {
      if (groupCross[id]) CROSS[voxel] = 1;
      if (glow > groupGlow[id]!) groupGlow[id] = glow;
      if (dark) groupVanillaDark[id] = 1;
    }
    if (groupIds.length <= 1) {
      FACES[voxel] = groupIds.length ? groups[groupIds[0]!]! : FACES[0]!;
      return;
    }
    // 同一组合、同一面序只拼一份。单组仍直接用数组，复合状态等画到它时才拼。
    const key = groupIds.join(',');
    let get = joined.get(key);
    if (!get) {
      let result: Float32Array | undefined;
      get = () => {
        if (result) return result;
        const parts = groupIds.map((id) => groups[id]!);
        const faces = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
        let offset = 0;
        for (const part of parts) {
          faces.set(part, offset);
          offset += part.length;
        }
        result = faces;
        return result;
      };
      joined.set(key, get);
    }
    Object.defineProperty(FACES, voxel, { get, enumerable: true });
  };
  blockNames.forEach((stateName, i) => {
    const [flags, tintSpec, ...groupIds] = DATA.方块[stateName];
    const voxel = i + 1;
    FULL[voxel] = flags & 4 ? 1 : 0;
    OCC[voxel] = flags & 8 ? 1 : 0;
    CLS[voxel] = flags & 3;
    LEAF[voxel] = OCC[voxel] && !FULL[voxel] && CLS[voxel] === 1 && stateName.split('[')[0].endsWith('leaves') ? 1 : 0; // 玻璃这类整格镂空的不算树叶
    AO[voxel] = flags & 16 ? 1 : 0;
    TINT[voxel] = tintPathIdx(tintSpec);
    SPIN[voxel] = flags & 32 ? 1 : 0;
    OFFS[voxel] = flags & 64 ? 1 : 0;
    PLANT[voxel] = !OCC[voxel] && CLS[voxel] !== 3 ? 1 : 0;
    registerFaces(voxel, stateName, groupIds);
    OPAQ[voxel] = FULL[voxel] || LEAF[voxel] ? 15 : CLS[voxel] >= 2 ? 1 : 0;
  });
  // 随机模型：真方块号 → 候选从第几个起（体素号 = 真方块数 + 它）、几个、模式；累加权重；每个号（含候选）是哪个真方块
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
      registerFaces(v, stateName, groupIds);
      variantBase[v] = voxel;
    }
  }
  for (let v = FACES.length; v < totalSize; v++) FACES[v] = new Float32Array(0); // 变体表里有、方块表里没有的状态（不该有），留空
  /** 游戏坐标 (x, y, z) 那块方块该画哪个候选（体素号）；不是随机模型的原样返回 */
  // 模式 2（暮色巨型方块，4×4×4 一组）：按坐标除以 4 的余数挑，下标 = (x % 4 × 4 + y % 4) × 4 + z % 4（关键帧方块.py 的 giant_variants）
  const pickVariant = (voxel: number, x: number, y: number, z: number) => {
    const count = voxel < tableSize ? variantCount[voxel]! : 0;
    if (!count) return voxel;
    const from = variantFrom[voxel]!, mode = variantMode[voxel]!;
    return tableSize + from + (mode === 2 ? ((x & 3) * 4 + (y & 3)) * 4 + (z & 3) : pickWeighted(x, y, z, mode, variantWeightEnd, from, count));
  };
  /** 体素号 → 方块状态字符串；随机模型的候选写成「状态#n」（voxelFromState 认得回来） */
  const stateName = (voxel: number) => (voxel < tableSize ? blockNames[voxel - 1]! : `${blockNames[variantBase[voxel]! - 1]!}#${voxel - tableSize - variantFrom[variantBase[voxel]!]!}`);
  /** 照游戏坐标 (x, y, z) 挑好候选、写死成「状态#n」：搬了家的结构（作品覆盖层贴结构）照原处的坐标挑，和在原处看到的一样；不是随机模型的原样返回 */
  const pinState = (state: string, x: number, y: number, z: number) => {
    const voxel = voxelFromState(state);
    if (!voxel || voxel >= tableSize || !variantCount[voxel]) return state;
    return `${state}#${pickVariant(voxel, x, y, z) - tableSize - variantFrom[voxel]!}`;
  };
  // 自发光（方块发光.ts）：每种方块 0～255；按贴图再取一份（贴图发光）：用到这张贴图的发光方块里最亮的，但原版有不发光的方块也用它就算不亮
  // （南瓜灯的侧面和南瓜共用，不亮；只有刻脸那面亮）。模组方块借原版贴图的不算（匠魂的 ichor_slime 借了熔岩贴图，不能因此让熔岩不亮）。
  // 网格把贴图发光写进顶点（网格.ts），合并键里本来就有贴图号，同一张贴图发光一样，合并不用另加键。随机模型的候选照它的方块算
  const textureGlowMax = new Uint8Array(DATA.贴图.length);
  const textureVanillaDark = new Uint8Array(DATA.贴图.length);
  for (let id = 0; id < groups.length; id++) {
    if (!groupGlow[id] && !groupVanillaDark[id]) continue;
    const faceBuf = groups[id]!;
    for (let base = 0; base < faceBuf.length; base += faceStride)
      for (const t of [faceBuf[base + 2], faceBuf[base + 3]]) {
        if (t < 0) continue;
        if (groupGlow[id]) textureGlowMax[t] = Math.max(textureGlowMax[t], groupGlow[id]);
        if (groupVanillaDark[id]) textureVanillaDark[t] = 1;
      }
  }
  const textureGlow = textureGlowMax.map((g, t) => (textureVanillaDark[t] ? 0 : g));
  // 着色器里挑的随机模型（材质.ts 的 exactVariantGlsl）：整块实心、各候选的面只差贴图和 uv 的转法（石头正反、地狱岩朝向、暮色木板换贴图……），
  // 网格照第一个候选建、照常合并，片元按格子的游戏坐标挑候选换贴图、转 uv；每个候选一套另建面会把合并打散，第 0 级面数 ×3、建网格 ×3～4（12-01 量的）。
  // 别的（巨型方块、非整块、镂空）还是网格逐块挑。shaderSet[真方块号] = 套号 + 1（0 = 不走着色器）；
  // shaderRows：一套一行，第 0 格 (模式, 个数, 0, 0)，候选 n 占第 1 + 2n、2 + 2n 格 (累计权重, d0, d1, d2) (d3, d4, d5, 0)，d朝向 = 贴图号 + 4096 × 转法
  const shaderSet = new Int32Array(tableSize);
  const shaderRows: number[][] = [];
  const shaderRowIds = new Map<string, number>();
  const shaderMaxCount = 16;
  const shaderRowWidth = 1 + 2 * shaderMaxCount;
  for (let voxel = 1; voxel < tableSize; voxel++) {
    const count = variantCount[voxel]!;
    if (!count || count > shaderMaxCount || variantMode[voxel] === 2 || CLS[voxel] !== 0 || PLANT[voxel] || LEAF[voxel]) continue;
    const from = variantFrom[voxel]!;
    const perDir = faceDirTable(FACES[voxel]!);
    if (!perDir) continue;
    const row = [variantMode[voxel]!, count, 0, 0];
    let ok = true;
    for (let n = 0; n < count && ok; n++) {
      const cand = FACES[tableSize + from + n]!;
      const candDir = faceDirTable(cand);
      const d = [0, 0, 0, 0, 0, 0];
      if (!candDir || cand.length !== FACES[voxel]!.length) { ok = false; break; }
      for (let dir = 0; dir < 6 && ok; dir++) {
        const b = perDir[dir]!, c = candDir[dir]!;
        if ((b < 0) !== (c < 0)) ok = false;
        if (b < 0 || !ok) continue;
        const code = sameFaceUpToUv(FACES[voxel]!, b, cand, c);
        if (code < 0 || textureGlow[FACES[voxel]![b + 2]!] !== textureGlow[cand[c + 2]!]) ok = false;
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
  const shaderData = new Float32Array(Math.max(1, shaderRows.length) * shaderRowWidth * 4);
  shaderRows.forEach((row, r) => shaderData.set(row, r * shaderRowWidth * 4));
  const variantShader = { data: shaderData, width: shaderRowWidth, height: Math.max(1, shaderRows.length) };
  const blockProps = { full: FULL, occlusion: OCC, leaf: LEAF, 光: AO, layer: CLS, tint: TINT, spin: SPIN, offset: OFFS, plant: PLANT, cross: CROSS, opaque: OPAQ, glow: GLOW };
  const voxelCount = tableSize;
  const faceTable: readonly Float32Array[] = FACES;
  const textureNames: readonly string[] = DATA.贴图;
  const isLeaves = (v: number) => LEAF[v] === 1;
  const isFullCube = (v: number) => FULL[v] === 1;
  const variants = { base: variantBase, count: variantCount, shaderSet };

  // ---------- 群系染色 ----------
  const biomeNames = biomeIds;
  const biomeIndex = (name: string) => Math.max(0, biomeNames.indexOf(name));
  const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  // 暮色森林 ColorHandler：(树叶色 & 0xFEFEFE + k) >> 1
  const avgColor = (c: number, k: number) => ((c & 0xfefefe) + k) >> 1;
  const fixedColorValues = fixedColors.map((s) => parseInt(s.slice(1), 16));
  // 群系号 × 染色路 → sRGB 字节。水色可以按群系另给，不给就用群系表里的水色
  const buildTintTable = (waterOverrides?: Record<string, string>): TintTable => {
    const pathCount = 6 + fixedColors.length;
    const t = new Uint8Array(biomeNames.length * pathCount * 3).fill(255);
    biomeNames.forEach((biomeName, biomeIdx) => {
      const palette = biomeColors(biomeName);
      const water = waterOverrides?.[biomeName] ? parseInt(waterOverrides[biomeName].slice(1), 16) : palette.water;
      const rows = [0xffffff, palette.grass, palette.foliage, avgColor(palette.foliage, 0x469a66), avgColor(palette.foliage, 0xc0e694), water, ...fixedColorValues];
      rows.forEach((c, k) => t.set(rgb(c), (biomeIdx * pathCount + k) * 3));
    });
    return { t, C: pathCount };
  };
  const blockTint = (voxel: number, biome: string, x: number, z: number): number => {
    const k = TINT[voxel];
    if (k === 0) return 0xffffff;
    if (k >= 6) return fixedColorValues[k - 6];
    if (k === 1) return grassColor(biome, x, z);
    if (k === 5) return waterColor(biome);
    const leafColor = foliageColor(biome, x, z);
    return k === 2 ? leafColor : avgColor(leafColor, k === 3 ? 0x469a66 : 0xc0e694);
  };
  return { blockNames, voxelFromState, textureGlow, blockProps, voxelCount, faceTable, textureNames, isLeaves, isFullCube, biomeNames, biomeIndex, buildTintTable, blockTint, variants, pickVariant, variantShader, stateName, pinState };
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
export type BlockTable = ReturnType<typeof buildBlockTable>;
export const defaultBlockTable = buildBlockTable(raw as unknown as BlockTableData);
export const { blockNames, voxelFromState, textureGlow, blockProps, voxelCount, faceTable, textureNames, isLeaves, isFullCube, biomeNames, biomeIndex, buildTintTable, blockTint, stateName, pinState } = defaultBlockTable;
