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
import { pickWeighted } from './方块随机.ts';
import {
  compileBlockTableData,
  createLazyFaceTable,
  decodeCompiledBlockTable,
  tintPathNames,
  type BlockTableData,
  type CompactFaceStore,
  type CompiledBlockTable,
} from './方块表编译.ts';

export type { BlockTableData, CompactFaceStore, CompiledBlockTable };
export { tintPathNames, faceStride };
export type TintTable = { t: Uint8Array; C: number };

/** 从预编译好的 CompiledBlockTable 零拷贝还原完整 BlockTable 运行时接口 */
export const hydrateBlockTable = (compiled: CompiledBlockTable, biomes: BiomeColors = defaultBiomeColors) => {
  const { biomeIds, biomeColors, grassColor, foliageColor, waterColor } = biomes;
  const {
    voxelCount: tableSize,
    totalSize,
    blockNames,
    textureNames,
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
    shaderWidth,
    shaderHeight,
    fixedColorValues,
  } = compiled;

  const indexByState = new Map(blockNames.map((n, i) => [n, i]));
  // 同一个方块 id 导出的各个状态（按需懒建：只在缺省/部分属性模糊查询时构建一次）
  let statesById: Map<string, number[]> | null = null;
  const getStatesById = () => {
    if (!statesById) {
      statesById = new Map<string, number[]>();
      blockNames.forEach((stateName, i) => {
        const id = stateName.split('[')[0]!;
        const stateList = statesById!.get(id);
        if (stateList) stateList.push(i);
        else statesById!.set(id, [i]);
      });
    }
    return statesById;
  };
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
    let id = state.split('[')[0]!;
    id = legacyIds[id] ?? id;
    const cand = getStatesById().get(id);
    voxel = 0;
    if (cand) {
      // 属性值按小写对：DH 的 LOD 库把有的枚举写成大写（type=SINGLE、face=WALL、attachment=FLOOR），游戏的键都是小写
      const want = parseProps(state).map(([propKey, propValue]) => [propKey, propValue.toLowerCase()] as [string, string]);
      const hit = cand.find((i) => {
        const have = new Map(parseProps(blockNames[i]!));
        return want.every(([propKey, propValue]) => !have.has(propKey) || have.get(propKey) === propValue);
      });
      voxel = (hit ?? cand[0]!) + 1;
    }
    lookupCache.set(state, voxel);
    return voxel;
  };

  // 惰性按需展开单个体素的面表（热循环走 faceCache + getFaces，外部读 faceTable[v] 透明兼容），省去启动时展开 83.9 MB 重复面池
  const { faceTable, faceCache, getFaces } = createLazyFaceTable(compactFaces, totalSize);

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

  const variantShader = { data: shaderData, width: shaderWidth, height: shaderHeight };
  const blockProps = { full: FULL, occlusion: OCC, leaf: LEAF, 光: AO, layer: CLS, tint: TINT, spin: SPIN, offset: OFFS, plant: PLANT, cross: CROSS, opaque: OPAQ, glow: GLOW };
  const voxelCount = tableSize;
  const isLeaves = (v: number) => LEAF[v] === 1;
  const isFullCube = (v: number) => FULL[v] === 1;
  const variants = { base: variantBase, count: variantCount, shaderSet };
  const variantTables = { from: variantFrom, count: variantCount, mode: variantMode, weightEnd: variantWeightEnd, base: variantBase };

  // ---------- 群系染色 ----------
  const biomeNames = biomeIds;
  const biomeIndex = (name: string) => Math.max(0, biomeNames.indexOf(name));
  const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  // 暮色森林 ColorHandler：(树叶色 & 0xFEFEFE + k) >> 1
  const avgColor = (c: number, k: number) => ((c & 0xfefefe) + k) >> 1;
  // 群系号 × 染色路 → sRGB 字节。水色可以按群系另给，不给就用群系表里的水色
  const buildTintTable = (waterOverrides?: Record<string, string>): TintTable => {
    const pathCount = 6 + fixedColorValues.length;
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
    const k = TINT[voxel]!;
    if (k === 0) return 0xffffff;
    if (k >= 6) return fixedColorValues[k - 6]!;
    if (k === 1) return grassColor(biome, x, z);
    if (k === 5) return waterColor(biome);
    const leafColor = foliageColor(biome, x, z);
    return k === 2 ? leafColor : avgColor(leafColor, k === 3 ? 0x469a66 : 0xc0e694);
  };
  return { blockNames, voxelFromState, textureGlow, blockProps, voxelCount, faceTable, faceCache, getFaces, compactFaces, textureNames: textureNames as readonly string[], isLeaves, isFullCube, biomeNames, biomeIndex, buildTintTable, blockTint, variants, variantTables, fixedColorValues, pickVariant, variantShader, stateName, pinState };
};

// 按一张方块表（和群系色）建全部查表（单测传小表）；模块导出的是数据根里那张表的默认实例，区段包、网格、光体都用它
export const buildBlockTable = (DATA: BlockTableData, biomes: BiomeColors = defaultBiomeColors) =>
  hydrateBlockTable(compileBlockTableData(DATA), biomes);

export type BlockTable = ReturnType<typeof buildBlockTable>;

const loadDefaultCompiled = (): CompiledBlockTable => {
  if (typeof raw === 'string') {
    // 浏览器 webpack 打包路径：方块表.json 已由 pipeline/资产/方块表编译.cjs 预编译为紧凑二进制外置资源（data/*.bin），
    // 通过本机服务同步拉取并零拷贝解码，彻底移除主线程 JS 包里的 9.1 MB JSON 与建表计算
    const xhr = new XMLHttpRequest();
    xhr.open('GET', raw, false);
    xhr.overrideMimeType('text/plain; charset=x-user-defined');
    xhr.send();
    if (xhr.status < 200 || xhr.status >= 300) {
      throw new Error(`加载预编译方块表失败（HTTP ${xhr.status}）：${raw}`);
    }
    const text = xhr.responseText;
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 0xff;
    return decodeCompiledBlockTable(bytes.buffer);
  }
  const compiled = compileBlockTableData(raw as unknown as BlockTableData);
  // compileBlockTableData 已将面组、方块属性与变体全部展开进紧凑类型数组；释放静态 JSON 模块上的原始嵌套对象，避免 Node 侧长期多留一份约 30～40 MB 死对象图
  try {
    const rawTable = raw as unknown as Partial<BlockTableData>;
    rawTable['面组'] = [];
    rawTable['方块'] = {};
    delete rawTable['变体'];
  } catch {
    // 模块导出只读时忽略
  }
  return compiled;
};

export const defaultCompiledBlockTable = loadDefaultCompiled();
export const defaultBlockTable = hydrateBlockTable(defaultCompiledBlockTable);
export const { blockNames, voxelFromState, textureGlow, blockProps, voxelCount, faceTable, textureNames, isLeaves, isFullCube, biomeNames, biomeIndex, buildTintTable, blockTint, stateName, pinState } = defaultBlockTable;
