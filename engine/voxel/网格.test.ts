// 网格（网格.ts 的 buildSectionMesh）金样测试：面剔除、贪心合并、按朝向分组、按材质分。
// 不用数据根里的真方块表：按一张几种方块的小表（格式同 关键帧方块.py 导出的）建网格函数（sectionMesher），合并结果不随真实方块表变。一个小区段的网格存在 金样/网格.json。
import { describe, expect, it } from 'vitest';
import { buildBiomeColors } from './群系色.ts';
import { buildBatchItem } from './批绘制.ts';
import { buildBlockTable, type BlockTableData } from './真实方块表.ts';
import { pickWeighted } from './方块随机.ts';
import { crossGroup, groupCount, meshFaceUpdates, sectionEdges, sectionMesher, skirtGroupStart, twoSidedGroup, type FaceGroup } from './网格.ts';
import type { VoxelGrid } from './生成.ts';
import { faceStride } from './面格式.ts';

const testTable = (() => {
  // 一个整格方块的六个面：[朝向, 剔除方向, 贴图, 叠加, 染, 明暗, 四个角 xyz（1/16 格，从外面看 左上 右上 右下 左下）, 四个角 uv]
  const faceCorners: Record<string, number[][]> = {
    '+x': [[16, 0, 16], [16, 16, 16], [16, 16, 0], [16, 0, 0]],
    '-x': [[0, 16, 16], [0, 0, 16], [0, 0, 0], [0, 16, 0]],
    '+y': [[16, 16, 16], [0, 16, 16], [0, 16, 0], [16, 16, 0]],
    '-y': [[0, 0, 16], [16, 0, 16], [16, 0, 0], [0, 0, 0]],
    '+z': [[0, 16, 16], [16, 16, 16], [16, 0, 16], [0, 0, 16]],
    '-z': [[16, 16, 0], [0, 16, 0], [0, 0, 0], [16, 0, 0]],
  };
  const blockFaceGroup = (textureIndex: number, tint = 0) => Object.entries(faceCorners).map(([d, c]) => [d, d, textureIndex, -1, tint, 1, ...c.flat(), 0, 0, 16, 0, 16, 16, 0, 16]);
  // 半砖：z 压到 [z0, z1]（1/16 格）；顶面贴着格子顶才按上面剔
  const slabFaceGroup = (textureIndex: number, z0: number, z1: number) =>
    Object.entries(faceCorners).map(([d, c]) => [d, d === '+z' && z1 < 16 ? '' : d === '-z' && z0 > 0 ? '' : d, textureIndex, -1, 0, 1, ...c.flatMap(([x, y, z]) => [x, y, z === 16 ? z1 : z0]), 0, 0, 16, 0, 16, 16, 0, 16]);
  // 顶面贴图转 90° 的整格方块（横放原木 axis=x 和 axis=z 的顶面就差这一下）
  const turnedTopFaceGroup = (textureIndex: number) => blockFaceGroup(textureIndex).map((f) => (f[0] === '+z' ? [...f.slice(0, 18), 16, 0, 16, 16, 0, 16, 0, 0] : f));
  // 花草（照 jar 导出的原样）：草的十字面两片 × 正反（背面 u 镜像）；海草沿轴的两片 × 正反（原版是四片，取两片）；向日葵那样正反两张贴图不同的一片
  const quadUv = [0, 0, 16, 0, 16, 16, 0, 16];
  const crossFaceGroup = (textureIndex: number) => [
    [[15.2, 15.2, 16], [0.8, 0.8, 16], [0.8, 0.8, 0], [15.2, 15.2, 0]],
    [[0.8, 0.8, 16], [15.2, 15.2, 16], [15.2, 15.2, 0], [0.8, 0.8, 0]],
    [[0.8, 15.2, 16], [15.2, 0.8, 16], [15.2, 0.8, 0], [0.8, 15.2, 0]],
    [[15.2, 0.8, 16], [0.8, 15.2, 16], [0.8, 15.2, 0], [15.2, 0.8, 0]],
  ].map((c) => ['', '', textureIndex, -1, 1, 0, ...c.flat(), ...quadUv]);
  const seagrassFaceGroup = (textureIndex: number) => [
    ['+y', [[16, 12, 16], [0, 12, 16], [0, 12, 0], [16, 12, 0]]],
    ['-y', [[0, 12, 16], [16, 12, 16], [16, 12, 0], [0, 12, 0]]],
    ['-x', [[12, 16, 16], [12, 0, 16], [12, 0, 0], [12, 16, 0]]],
    ['+x', [[12, 0, 16], [12, 16, 16], [12, 16, 0], [12, 0, 0]]],
  ].map(([d, c]) => [d, '', textureIndex, -1, 0, 0, ...(c as number[][]).flat(), ...quadUv]);
  const twoTextureFaceGroup = (a: number, b: number) => [
    ['', '', a, -1, 0, 0, 15.2, 15.2, 16, 0.8, 0.8, 16, 0.8, 0.8, 0, 15.2, 15.2, 0, ...quadUv],
    ['', '', b, -1, 0, 0, 0.8, 0.8, 16, 15.2, 15.2, 16, 15.2, 15.2, 0, 0.8, 0.8, 0, ...quadUv],
  ];
  // 里外两层（粉雪那样，不是整格、算花草）：整格六面外加朝 ±x 的两张往里缩 1/16 的面，剔面方向是对面那侧；同一格同一朝向两张整格面合并时只留后一张。
  // order 排 ±x 四张的先后：[里朝 +x（贴 -x 墙、按 -x 剔）, 外 +x, 外 -x, 里朝 -x（贴 +x 墙、按 +x 剔）] 的下标
  const shellFaceGroup = (textureIndex: number, order: number[]) => {
    const outer = blockFaceGroup(textureIndex);
    const xFaces = [
      ['+x', '-x', textureIndex, -1, 0, 1, ...faceCorners['+x']!.flatMap(([, y, z]) => [1, y, z]), 0, 0, 16, 0, 16, 16, 0, 16],
      outer[0]!,
      outer[1]!,
      ['-x', '+x', textureIndex, -1, 0, 1, ...faceCorners['-x']!.flatMap(([, y, z]) => [15, y, z]), 0, 0, 16, 0, 16, 16, 0, 16],
    ];
    return [...order.map((k) => xFaces[k]!), ...outer.slice(2)];
  };
  // 暮色力场（条件面，见 网格.ts 文件头、关键帧方块.py 的 FF_EXTRA）：只取东西两条板的端面和端帽；明暗 = 2（满亮）+ 4 × (1 + 2 × 方向号 + if)，西 4、东 5
  const ffShade = (dir: number, ifTrue: boolean) => 2 + 4 * (1 + 2 * dir + (ifTrue ? 1 : 0));
  const xFace = (d: '+x' | '-x', x: number, cull: string, shade: number) => [d, cull, 11, -1, 0, shade, ...faceCorners[d]!.flatMap(([, y, z]) => [x, y, z]), 0, 0, 16, 0, 16, 16, 0, 16];
  // 连着东：东板端面（贴格子东边、按东剔）+ 西端帽；连着西反过来
  const ffEast = [xFace('+x', 16, '+x', ffShade(5, true)), xFace('-x', 7, '', ffShade(4, false))];
  const ffWest = [xFace('-x', 0, '-x', ffShade(4, true)), xFace('+x', 9, '', ffShade(5, false))];
  // 城堡门（条件面，网格.ts 的 doorCodeBase）：整格底色，加顶面第 0 象限（y 轴：先北后东）的五种连法各一张，贴图 12 + 连法；明暗 = 2（满亮）+ 4 × 条件
  const doorCode = (type: number) => 64 + (1 * 4 + 0) * 5 + type;
  const doorFaceGroup = [...blockFaceGroup(1), ...[0, 1, 2, 3, 4].map((t) => ['+z', '+z', 12 + t, -1, 1, 2 + 4 * doorCode(t), 8, 16, 16, 16, 16, 16, 16, 8, 16, 8, 8, 16, 0, 0, 16, 0, 16, 16, 0, 16])];
  return {
    blockTable: {
      贴图: ['test:block/stone', 'test:block/dirt', 'test:block/grass', 'test:block/leaves', 'test:block/water', 'test:block/short_grass', 'test:block/seagrass', 'test:block/sun_front', 'test:block/sun_back', 'test:block/ice', 'test:block/glass', 'test:block/force_field', 'test:block/door_0', 'test:block/door_1', 'test:block/door_2', 'test:block/door_3', 'test:block/door_4'],
      面组: [blockFaceGroup(0), blockFaceGroup(1), blockFaceGroup(2, 1), blockFaceGroup(3, 1), blockFaceGroup(4, 1), slabFaceGroup(0, 0, 8), slabFaceGroup(0, 8, 16), turnedTopFaceGroup(1), crossFaceGroup(5), seagrassFaceGroup(6), twoTextureFaceGroup(7, 8), shellFaceGroup(1, [3, 2, 1, 0]), shellFaceGroup(1, [0, 1, 2, 3]), blockFaceGroup(9), blockFaceGroup(10), ffEast, ffWest, doorFaceGroup],
      // 标志：类（0 实心 1 镂空 2 半透明 3 液体）+ 4 满 + 8 遮 + 16 光
      方块: {
        'test:stone': [4 + 8 + 16, null, 0],
        'test:dirt': [4 + 8 + 16, null, 1],
        'test:grass_block': [4 + 8 + 16, 'grass', 2],
        'test:oak_leaves': [1 + 8 + 16, 'foliage', 3],
        'test:water': [3, 'water', 4],
        'test:slab[type=bottom]': [16, null, 5],
        'test:slab[type=top]': [16, null, 6],
        'test:dirt_turned': [4 + 8 + 16, null, 7],
        'test:short_grass': [1, 'grass', 8],
        'test:seagrass': [1, null, 9],
        'test:sunflower': [1, null, 10],
        'test:shell_a': [16, null, 11],
        'test:shell_b': [16, null, 12],
        // 半透明（渲染层 2）：玻璃不是整格、标了花草（真表里染色玻璃板、力场就是这样）
        'test:ice': [2 + 8 + 16, null, 13],
        'test:glass': [2 + 8, null, 14],
        'test:force_field[east=true,west=false]': [2, null, 15],
        'test:force_field[east=false,west=true]': [2, null, 16],
        // 随机模型（变体表）：两个候选，第一个是石头的面、第二个是泥土的面，权重 1：3（只差贴图，着色器挑）；下半砖、上半砖两个候选（不是整块，网格挑）
        'test:random': [4 + 8 + 16, null, 0],
        'test:random_slab': [8 + 16, null, 5],
        'twilightforest:pink_castle_door': [1 + 8 + 16, null, 17],
      },
      '变体': { 'test:random': [0, [1, 0], [3, 1]], 'test:random_slab': [0, [1, 5], [3, 6]] },
    },
    biomeColor: { 群系: { 'minecraft:plains': { 草: '#91bd59', 叶: '#77ab2f', 水: '#3f76e4' } } },
  };
})();
const blockTable = buildBlockTable(testTable.blockTable as unknown as BlockTableData, buildBiomeColors(testTable.biomeColor));
const { buildSectionMesh } = sectionMesher(blockTable);
const { voxelFromState } = blockTable;

const [stone, dirt, grassBlock, leaf, water] = ['test:stone', 'test:dirt', 'test:grass_block', 'test:oak_leaves', 'test:water'].map((s) => voxelFromState(s));
/** 区段：核心 n×n、四周一圈 apron、nz 高；填 = (x, y, z) → 色板号（0 空气），x、y 是含 apron 的下标 */
const makeSectionGrid = (n: number, nz: number, valueAt: (x: number, y: number, z: number) => number): VoxelGrid => {
  const nx = n + 2;
  const vox = new Uint16Array(nx * nx * nz);
  for (let z = 0; z < nz; z++) for (let y = 0; y < nx; y++) for (let x = 0; x < nx; x++) vox[(z * nx + y) * nx + x] = valueAt(x, y, z);
  const palette = [
    { v: 0, c: [0, 0, 0] as [number, number, number] },
    { v: stone!, c: [255, 255, 255] as [number, number, number] },
    { v: dirt!, c: [255, 255, 255] as [number, number, number] },
    { v: grassBlock!, c: [145, 189, 89] as [number, number, number] },
    { v: leaf!, c: [119, 171, 47] as [number, number, number] },
    { v: water!, c: [63, 118, 228] as [number, number, number] },
  ];
  return { nx, ny: nx, nz, cell: 1, origin: [0, 0, 0], vox, palette };
};
/** 第 g 组（0～5：+x -x +y -y +z -z）有几个面 */
const groupFaceCount = (faceGroup: { segment: number[] }, g: number) => faceGroup.segment[g + 1]! - faceGroup.segment[g]!;

describe('区段网格', () => {
  it('六面直接写入和逐面挑选在树叶、染色、挡光线、裙边和拼缝上逐项一样', () => {
    // 重复同一张可合并的面，让它走多面模型的逐面逻辑。后写的面会盖住同一格同向的第一张。
    const faceTable = [...blockTable.faceTable];
    for (const v of [stone!, dirt!, grassBlock!, leaf!, water!]) {
      const f = faceTable[v]!;
      if (f.length !== faceStride * 6 || !f[29]) continue;
      const withExtra = new Float32Array(f.length + faceStride);
      withExtra.set(f);
      withExtra.set(f.subarray(0, faceStride), f.length);
      faceTable[v] = withExtra;
    }
    const normal = sectionMesher(blockTable, true);
    const general = sectionMesher({ faceTable, meshData: blockTable.meshData }, true);
    const grid = makeSectionGrid(34, 4, (x, y, z) => z === 0 ? 1 : (x * y + z * 5) % 6);
    const edges = sectionEdges(grid);
    for (const solid of [true, false]) {
      expect(normal.buildSectionMesh(grid, solid)).toEqual(general.buildSectionMesh(grid, solid));
      for (let side = 0; side < 4; side++) {
        const a = edges[side]!, b = edges[side ^ 1]!;
        expect(normal.buildSeamMesh(a, b, side, solid)).toEqual(general.buildSeamMesh(a, b, side, solid));
      }
    }
  });

  it('同一工人只传新模型，主网格与跨区段拼缝的面序和完整表一致', () => {
    const { take: update, rollback } = meshFaceUpdates(blockTable);
    const faces = new Array<Float32Array>(blockTable.faceTable.length);
    const worker = sectionMesher({ faceTable: faces, meshData: structuredClone(blockTable.meshData) }, true);
    const reference = sectionMesher(blockTable, true);
    const tile = (v: number, x: number) => {
      const grid = makeSectionGrid(4, 2, (i, j, k) => i && i <= 4 && j && j <= 4 && !k ? 1 : 0);
      grid.palette = [grid.palette[0]!, { v, c: [255, 255, 255] }];
      grid.origin[0] = x;
      grid.gameOrigin = [0, 0, 0];
      return grid;
    };
    const a = tile(voxelFromState('test:random_slab'), 0);
    const b = tile(voxelFromState('twilightforest:pink_castle_door'), 4);
    for (const [v, data] of structuredClone(update(a.palette))) faces[v] = data;
    expect(update(a.palette)).toEqual([]);
    expect(faces[b.palette[1]!.v]).toBeUndefined();
    expect(worker.buildSectionMesh(a, false)).toEqual(reference.buildSectionMesh(a, false));
    const left = sectionEdges(a)[0]!, right = sectionEdges(b)[1]!;
    const interrupted = update(left.palette, right.palette);
    rollback(interrupted);
    const retry = update(left.palette, right.palette);
    expect(retry).toEqual(interrupted);
    for (const [v, data] of structuredClone(retry)) faces[v] = data;
    expect(worker.buildSeamMesh(left, right, 0, false)).toEqual(reference.buildSeamMesh(left, right, 0, false));
    expect(worker.buildSeamMesh(right, left, 1, false)).toEqual(reference.buildSeamMesh(right, left, 1, false));
    expect(update(b.palette)).toEqual([]);
    expect(meshFaceUpdates(blockTable).take(b.palette).length).toBeGreaterThan(0);
  });
  it('随机模型：第 0 级、给了游戏原点的照游戏按方块坐标挑候选，只差贴图的交给着色器（顶点标套号、区段带游戏原点），别的网格逐块挑；没给原点、粗级的画第一个', () => {
    // 一整层（核心 4×4）放随机方块
    const layer = (v: number) => {
      const grid = makeSectionGrid(4, 1, (x, y) => (x >= 1 && x <= 4 && y >= 1 && y <= 4 ? 6 : 0));
      grid.palette.push({ v, c: [255, 255, 255] });
      return grid;
    };
    const origin: [number, number, number] = [-87, 96, -482];
    const placed = (v: number, cell = 1) => {
      const g = layer(v);
      g.gameOrigin = origin;
      g.origin = [8, 4, 2];
      g.cell = cell;
      return g;
    };
    // 场景格 (X, Y, Z) 是游戏方块 (X + ox, Z + oy, oz − 1 − Y)；区段的 game 换到顶点位置（格）上：(game[0] + x, game[1] + z, game[2] − y)
    const sectionGame = [origin[0] + 8, origin[1] + 2, origin[2] - 1 - 4];
    // 网格挑：下半砖、上半砖，顶面在格子中间还是格子顶；每格挑的和照 game 算的一样（着色器同一个式子）
    const slab = voxelFromState('test:random_slab')!;
    const slabMesh = buildSectionMesh(placed(slab), false);
    expect(slabMesh.game).toEqual(sectionGame);
    const top = slabMesh.实心;
    let upper = 0, cells = 0;
    for (let f = top.segment[4]!; f < top.segment[5]!; f++) {
      const p = top.pos.subarray(f * 12, f * 12 + 12), z = p[2]! / 64;
      const xs = [p[0]!, p[3]!, p[6]!, p[9]!].map((v) => v / 64), ys = [p[1]!, p[4]!, p[7]!, p[10]!].map((v) => v / 64);
      for (let x = Math.min(...xs); x < Math.max(...xs); x++)
        for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
          const want = pickWeighted(sectionGame[0]! + x, sectionGame[1]! + Math.floor(z - 0.25), sectionGame[2]! - y, 0, [1, 4], 0, 2);
          expect(z).toBe(want ? 1 : 0.5);
          upper += want;
          cells++;
        }
    }
    expect(cells).toBe(16);
    expect(upper).toBeGreaterThan(0);
    expect(upper).toBeLessThan(16);
    // 着色器挑：顶面照第一个候选（石头）并成一张，顶点标 1 + 朝向 + 8 × 套号；套那行是 (模式, 个数) 和每个候选的 (累计权重, 各朝向的贴图号 + 4096 × 转法)
    const random = voxelFromState('test:random')!;
    const set = blockTable.variants.shaderSet[random]!;
    expect(set).toBeGreaterThan(0);
    expect(blockTable.variants.shaderSet[slab]).toBe(0);
    const { data, width } = blockTable.variantShader;
    expect(Array.from(data.subarray((set - 1) * width * 4, (set - 1) * width * 4 + 20))).toEqual([0, 2, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 4, 1, 1, 1, 1, 1, 1, 0]);
    const tops = (mesh: { 实心: FaceGroup }) => {
      const m = mesh.实心;
      const out: [number, number][] = [];
      for (let f = m.segment[4]!; f < m.segment[5]!; f++) out.push([m.tex[f * 16]! & 4095, m.tex[f * 16 + 3]!]);
      return out;
    };
    const exact = buildSectionMesh(placed(random), false);
    expect(exact.game).toEqual(sectionGame);
    expect(tops(exact)).toEqual([[0, 1 + 4 + 8 * (set - 1)]]);
    // 没给原点、粗级：画第一个、不标
    expect(tops(buildSectionMesh(layer(random), false))).toEqual([[0, 0]]);
    const coarse = buildSectionMesh(placed(random, 2), false);
    expect(tops(coarse)).toEqual([[0, 0]]);
    expect(coarse.game).toBeUndefined();
    // 候选的属性照它的方块抄
    const { variants, blockProps, faceTable } = blockTable;
    const picked = blockTable.pickVariant(random, 0, 0, 0);
    expect(picked).toBeGreaterThanOrEqual(blockTable.voxelCount);
    expect(variants.base[picked]).toBe(random);
    expect(blockProps.full[picked]).toBe(1);
    expect(faceTable[picked]!.length).toBe(faceTable[random]!.length);
  });
  it('查方块状态：属性值按小写对（DH 的 LOD 库把枚举写成大写），表里没有的属性不看', () => {
    expect(voxelFromState('test:slab[type=TOP,waterlogged=false]')).toBe(voxelFromState('test:slab[type=top]'));
    expect(voxelFromState('test:slab[type=top]')).not.toBe(voxelFromState('test:slab[type=bottom]'));
  });
  it('写死候选：pinState 照给的坐标挑好写成「状态#n」，读回来是那个候选，网格照它画、不再按新位置挑', () => {
    const random = voxelFromState('test:random')!;
    for (const [x, y, z] of [[-87, 96, -482], [1, 2, 3], [5, 7, 9], [-3, 0, 11]] as const) {
      const pinned = blockTable.pinState('test:random', x, y, z);
      const want = blockTable.pickVariant(random, x, y, z);
      expect(pinned).toBe(`test:random#${want - blockTable.voxelCount}`);
      expect(voxelFromState(pinned)).toBe(want);
      expect(blockTable.stateName(want)).toBe(pinned);
    }
    // 不是随机模型、n 超了：原样 / 取方块本身
    expect(blockTable.pinState('test:stone', 0, 0, 0)).toBe('test:stone');
    expect(voxelFromState('test:random#9')).toBe(random);
    // 写死的候选（第 2 个，泥土）放进带游戏原点的第 0 级：顶面是泥土、不标着色器挑
    const grid = makeSectionGrid(4, 1, (x, y) => (x >= 1 && x <= 4 && y >= 1 && y <= 4 ? 6 : 0));
    grid.palette.push({ v: voxelFromState('test:random#1'), c: [255, 255, 255] });
    grid.gameOrigin = [0, 0, 0];
    const top = buildSectionMesh(grid, false).实心;
    const faces: [number, number][] = [];
    for (let f = top.segment[4]!; f < top.segment[5]!; f++) faces.push([top.tex[f * 16]! & 4095, top.tex[f * 16 + 3]!]);
    expect(faces).toEqual([[1, 0]]);
  });
  it('城堡门：照邻居是不是门挑顶面象限的连法（单独 NONE、北边有门 HORIZONTAL、北东都有没斜角 CORNER、斜角也有 CORNERLESS），符文层满亮', () => {
    const door = voxelFromState('twilightforest:pink_castle_door')!;
    // 核心 4×4，(2, 2) 那块看它的顶面第 0 象限；others 是另外放门的格（含 apron 的下标）
    const overlayAt = (others: [number, number][]) => {
      const grid = makeSectionGrid(4, 1, (x, y) => (x === 2 && y === 2 ? 6 : others.some(([a, b]) => a === x && b === y) ? 6 : 0));
      grid.palette.push({ v: door, c: [255, 0, 255] });
      const m = buildSectionMesh(grid, false).镂空;
      // 顶面里贴图 12～16 的、落在 (2, 2) 那格的
      const out: number[] = [];
      for (let f = m.segment[4]!; f < m.segment[5]!; f++) {
        const t = m.tex[f * 16]! & 4095;
        if (t >= 12 && Math.floor(m.pos[f * 12]! / 64) === 1 && Math.floor(m.pos[f * 12 + 1]! / 64) === 1) {
          out.push(t - 12);
          expect(m.tex[f * 16 + 3]).toBe(1);
        }
      }
      return out;
    };
    expect(overlayAt([])).toEqual([0]);
    expect(overlayAt([[2, 3]])).toEqual([3]);
    expect(overlayAt([[2, 3], [3, 2]])).toEqual([4]);
    expect(overlayAt([[2, 3], [3, 2], [3, 3]])).toEqual([1]);
  });
  it('暮色力场：相连的两块之间的板端互相剔掉、只剩外侧端帽；同种不连回来的照画；面都满亮', () => {
    const [east, west] = ['test:force_field[east=true,west=false]', 'test:force_field[east=false,west=true]'].map((s) => voxelFromState(s)!);
    // 石头地面上 x 2、3 两块（核心 1～4，都不贴区段边）；b 是 x 3 那块
    const build = (b: number) => {
      const grid = makeSectionGrid(4, 2, (x, y, z) => (z === 0 ? 1 : y === 2 && x === 2 ? 6 : y === 2 && x === 3 ? 7 : 0));
      grid.palette.push({ v: east, c: [255, 255, 255] }, { v: b, c: [255, 255, 255] });
      return buildSectionMesh(grid, false).半透明;
    };
    // 连回来：x 2 的东板端、x 3 的西板端都剔掉，剩 x 2 的西端帽（-x）、x 3 的东端帽（+x）
    const joined = build(west);
    expect([groupFaceCount(joined, 0), groupFaceCount(joined, 1)]).toEqual([1, 1]);
    for (let v = 0; v < joined.n * 4; v++) expect(joined.tex[v * 4 + 3]).toBe(1);
    // x 3 也只连东（不连回来）：x 2 的东板端照画（力场不吃同种半透明剔面），x 3 的东板端、西端帽也在
    const apart = build(east);
    expect([groupFaceCount(apart, 0), groupFaceCount(apart, 1)]).toEqual([2, 2]);
  });
  it('半透明（渲染层 2）进半透明组、不进花草；同种挨着的面剔掉，不同种的半透明之间照画', () => {
    // 石头地面上一排：冰、冰、玻璃（核心 x 1～3），x 4 是空气
    const grid = makeSectionGrid(4, 2, (x, y, z) => (z === 0 ? 1 : y === 2 && x >= 1 && x <= 3 ? (x === 3 ? 7 : 6) : 0));
    grid.palette.push({ v: voxelFromState('test:ice')!, c: [255, 255, 255] }, { v: voxelFromState('test:glass')!, c: [255, 255, 255] });
    const m = buildSectionMesh(grid, false);
    expect(m.花草.n + m.镂空.n).toBe(0);
    // 朝 +x：第二块冰（挨着玻璃）、玻璃（挨着空气）；第一块冰挨着冰，剔掉
    expect(groupFaceCount(m.半透明, 0)).toBe(2);
    // 朝 -x：玻璃（挨着冰）；第二块冰挨着冰剔掉；第一块冰贴着区段边，进裙边
    expect(groupFaceCount(m.半透明, 1)).toBe(1);
    expect(groupFaceCount(m.半透明, skirtGroupStart + 1)).toBe(1);
    // 底面压在石头上，剔掉
    expect(groupFaceCount(m.半透明, 5)).toBe(0);
  });
  it('一整层石头（apron 也是）：顶面并成一块，侧面贴着 apron 的进裙边（四组各并成一块）', () => {
    const m = buildSectionMesh(makeSectionGrid(8, 2, (_x, _y, z) => (z === 0 ? 1 : 0)), false);
    expect(groupFaceCount(m.实心, 4)).toBe(1);
    for (const g of [0, 1, 2, 3]) expect(groupFaceCount(m.实心, g)).toBe(0);
    for (const g of [8, 9, 10, 11]) expect(groupFaceCount(m.实心, g)).toBe(1);
    expect(m.实心.segment.length).toBe(groupCount + 1);
  });
  it('贴图、染色不同的面不合并；挨着的同种方块之间的面剔掉', () => {
    // 核心里一半石头一半泥土，上面一块草方块
    const m = buildSectionMesh(makeSectionGrid(4, 3, (x, y, z) => (z === 0 ? (x <= 2 ? 1 : 2) : z === 1 && x === 2 && y === 2 ? 3 : 0)), false);
    // 顶面：石头、泥土各并成一块（草方块压住的那格不画），草方块顶一块
    expect(groupFaceCount(m.实心, 4)).toBeGreaterThanOrEqual(3);
    // 草方块四个侧面露在外面
    for (const g of [0, 1, 2, 3]) expect(groupFaceCount(m.实心, g)).toBeGreaterThanOrEqual(1);
  });
  it('深度或贴图朝向不同的面不合并（下半砖挨上半砖、横放原木 x 挨 z）', () => {
    const topFaces = (a: string, b: string) => {
      const [va, vb] = [voxelFromState(a)!, voxelFromState(b)!];
      const grid = makeSectionGrid(4, 3, (x, y, z) => (z === 0 ? 1 : z === 1 && y === 1 && x === 1 ? 6 : z === 1 && y === 1 && x === 2 ? 7 : 0));
      grid.palette.push({ v: va, c: [255, 255, 255] }, { v: vb, c: [255, 255, 255] });
      const m = buildSectionMesh(grid, false);
      const out: { z: number; x0: number; x1: number; uv: number[] }[] = [];
      for (const g of [m.实心, m.花草])
        for (let f = g.segment[4]!; f < g.segment[5]!; f++) {
          const z = g.pos[f * 12 + 2]! / 64;
          if (z <= 1) continue;
          const xs = [0, 1, 2, 3].map((c) => g.pos[f * 12 + c * 3]! / 64);
          out.push({ z, x0: Math.min(...xs), x1: Math.max(...xs), uv: Array.from(g.uv.slice(f * 8, f * 8 + 8)) });
        }
      return out.sort((p, q) => p.x0 - q.x0);
    };
    const slabs = topFaces('test:slab[type=bottom]', 'test:slab[type=top]');
    expect(slabs.map((f) => [f.x0, f.x1, f.z])).toEqual([[0, 1, 1.5], [1, 2, 2]]);
    const logs = topFaces('test:dirt', 'test:dirt_turned');
    expect(logs.map((f) => [f.x0, f.x1])).toEqual([[0, 1], [1, 2]]);
    expect(logs[0]!.uv).not.toEqual(logs[1]!.uv);
    // 对照：同种方块照样并成一张
    expect(topFaces('test:dirt', 'test:dirt').map((f) => [f.x0, f.x1])).toEqual([[0, 2]]);
  });
  it('树叶第 0 级画进镂空（叶子之间的面也画），粗级画成实心树叶（叶子之间剔掉）', () => {
    const leafPile = makeSectionGrid(4, 3, (x, y, z) => (z >= 1 && x >= 2 && x <= 3 && y >= 2 && y <= 3 ? 4 : z === 0 ? 1 : 0));
    const fineMesh = buildSectionMesh(leafPile, false);
    const coarseMesh = buildSectionMesh(leafPile, true);
    expect(fineMesh.镂空.n).toBeGreaterThan(0);
    expect(coarseMesh.实心树叶.n).toBeGreaterThan(0);
    expect(coarseMesh.实心树叶.n).toBeLessThan(fineMesh.镂空.n);
  });
  it('花草正反成对的面只出一张、两面画，背面贴图镜像的记 S + 1；配不上的照旧两张单面', () => {
    const plantMesh = (state: string, cells: [number, number][]) => {
      const grid = makeSectionGrid(4, 2, (x, y, z) => (z === 0 ? 1 : cells.some(([cx, cy]) => cx === x && cy === y) ? 6 : 0));
      grid.palette.push({ v: voxelFromState(state)!, c: [145, 189, 89] });
      return buildSectionMesh(grid, false).花草;
    };
    const sides = (g: { tex: Uint16Array; segment: number[] }, group: number) => {
      const out: number[] = [];
      for (let f = g.segment[group]!; f < g.segment[group + 1]!; f++) for (let c = 0; c < 4; c++) out.push(g.tex[(f * 4 + c) * 4 + 3]! & 31);
      return [...new Set(out)];
    };
    // 草：两片十字面，背面 u = 16 − u
    const grass = plantMesh('test:short_grass', [[1, 1]]);
    expect(grass.n).toBe(2);
    expect(groupFaceCount(grass, crossGroup)).toBe(2);
    expect(sides(grass, crossGroup)).toEqual([17]);
    // 清草（材质.ts 的 plantClearVertex）：每个顶点往面心挪 0.4 格都落回草这一格（面心所在的格）
    for (let f = grass.segment[crossGroup]!; f < grass.segment[crossGroup + 1]!; f++) {
      const at = (v: number, a: number) => grass.pos[v * 3 + a]! / 64;
      const cell = [0, 1].map((a) => Math.floor([0, 1, 2, 3].reduce((s, c) => s + at(f * 4 + c, a), 0) / 4));
      for (let v = f * 4; v < f * 4 + 4; v++) {
        const toward = grass.tex[v * 4 + 3]! >> 5;
        expect([Math.floor(at(v, 0) + ((toward % 3) - 1) * 0.4), Math.floor(at(v, 1) + (Math.floor(toward / 3) - 1) * 0.4)]).toEqual(cell);
      }
    }
    // 海草：沿轴的面进「两面沿轴」组；沿 x 挨着的两格，朝 ±y 那片并成一张，朝 ±x 的各一张
    const seagrass = plantMesh('test:seagrass', [[1, 1], [2, 1]]);
    for (let g = 0; g < 6; g++) expect(groupFaceCount(seagrass, g)).toBe(0);
    expect(groupFaceCount(seagrass, twoSidedGroup)).toBe(1 + 2);
    expect(sides(seagrass, twoSidedGroup)).toEqual([17]);
    // 正反贴图不同：两张都出，单面
    const sunflower = plantMesh('test:sunflower', [[1, 1]]);
    expect(groupFaceCount(sunflower, crossGroup)).toBe(2);
    expect(sides(sunflower, crossGroup)).toEqual([0]);
  });
  it('海底层：顶面抬到真实高度，相邻两列之间、贴着围边的侧面不漏不叠，水草跟着抬，水不动', () => {
    // 核心 4×4，z 0 是石头，z 1～2 是水；每列（连围边）抬 raise/16 格，各列都不一样
    const n = 4, nx = n + 2, raise = Uint8Array.from({ length: nx * nx }, (_, c) => (c * 7 + 3) % 16);
    const grid = makeSectionGrid(n, 3, (x, y, z) => (z === 0 ? 1 : x === 2 && y === 2 && z === 1 ? 6 : 5));
    grid.palette.push({ v: voxelFromState('test:seagrass')!, c: [255, 255, 255] });
    grid.floorRaise = raise;
    const m = buildSectionMesh(grid, false), height = (x: number, y: number) => 1 + raise[y * nx + x]! / 16;
    const corners = (g: { pos: Int16Array | Float32Array | number[] }, f: number) => [0, 1, 2, 3].map((c) => [0, 1, 2].map((a) => g.pos[f * 12 + c * 3 + a]! / 64));
    // 顶面：每列一张、正在抬过的高度
    const tops = new Map<string, number>();
    for (let f = m.实心.segment[4]!; f < m.实心.segment[5]!; f++) {
      const c = corners(m.实心, f), z = c[0]![2]!;
      expect(c.every((p) => p[2] === z)).toBe(true);
      for (let y = Math.min(...c.map((p) => p[1]!)); y < Math.max(...c.map((p) => p[1]!)); y++)
        for (let x = Math.min(...c.map((p) => p[0]!)); x < Math.max(...c.map((p) => p[0]!)); x++) {
          expect(tops.has(`${x},${y}`)).toBe(false);
          tops.set(`${x},${y}`, z);
        }
    }
    for (let y = 1; y <= n; y++) for (let x = 1; x <= n; x++) expect(tops.get(`${x - 1},${y - 1}`)).toBeCloseTo(height(x, y), 5);
    // 侧面（连裙边）按竖直的单位边收集 z 区间：两列之间只有高的那列从低的顶面画到自己的顶面；贴着围边的从 0 画到自己的顶面
    const spans = new Map<string, [number, number][]>();
    for (const g of [0, 1, 2, 3, 8, 9, 10, 11])
      for (let f = m.实心.segment[g]!; f < m.实心.segment[g + 1]!; f++) {
        const c = corners(m.实心, f), alongX = (g & 3) < 2, fixed = c[0]![alongX ? 0 : 1]!, run = c.map((p) => p[alongX ? 1 : 0]!), zs = c.map((p) => p[2]!);
        for (let u = Math.min(...run); u < Math.max(...run); u++) {
          const key = `${alongX ? 'x' : 'y'}${fixed},${u}`;
          spans.set(key, [...(spans.get(key) ?? []), [Math.min(...zs), Math.max(...zs)]]);
        }
      }
    const covered = (key: string) => {
      const list = (spans.get(key) ?? []).sort((p, q) => p[0] - q[0]);
      for (let k = 1; k < list.length; k++) expect(list[k]![0]).toBeCloseTo(list[k - 1]![1], 5);
      return list.length ? [list[0]![0], list.at(-1)![1]] : null;
    };
    for (let y = 1; y <= n; y++)
      for (let x = 1; x <= n + 1; x++) {
        // x 面：列 (x − 1, y) 和 (x, y) 之间，场景坐标 x − 1
        const key = `x${x - 1},${y - 1}`, got = covered(key);
        if (x === 1 || x === n + 1) {
          expect(got![0]).toBeCloseTo(0, 5);
          expect(got![1]).toBeCloseTo(height(x === 1 ? 1 : n, y), 5);
        } else {
          const [a, b] = [height(x - 1, y), height(x, y)];
          if (a === b) expect(got).toBeNull();
          else expect(got!.map((v) => Math.round(v * 64))).toEqual([Math.min(a, b), Math.max(a, b)].map((v) => Math.round(v * 64)));
        }
      }
    for (let x = 1; x <= n; x++)
      for (let y = 1; y <= n + 1; y++) {
        const key = `y${y - 1},${x - 1}`, got = covered(key);
        if (y === 1 || y === n + 1) {
          expect(got![0]).toBeCloseTo(0, 5);
          expect(got![1]).toBeCloseTo(height(x, y === 1 ? 1 : n), 5);
        } else {
          const [a, b] = [height(x, y - 1), height(x, y)];
          if (a === b) expect(got).toBeNull();
          else expect(got!.map((v) => Math.round(v * 64))).toEqual([Math.min(a, b), Math.max(a, b)].map((v) => Math.round(v * 64)));
        }
      }
    // 水草底下贴着抬过的海底；水面还在 z 3
    const plant = m.花草, plantZ = Array.from({ length: plant.n * 4 }, (_, c) => plant.pos[c * 3 + 2]! / 64);
    expect(Math.min(...plantZ)).toBeCloseTo(height(2, 2), 5);
    const waterTop = Array.from({ length: (m.水.segment[5]! - m.水.segment[4]!) * 4 }, (_, c) => m.水.pos[m.水.segment[4]! * 12 + c * 3 + 2]! / 64);
    expect(new Set(waterTop)).toEqual(new Set([3]));
  });
  it.each(['乱填', '海底'])('拼缝（%s）：区段边上朝外的面全进裙边、不读 apron；本段普通组 + 拼缝 = 两段当一段建时交界上的面（邻段原点高一格、带海底层）', (kind) => {
    // 一片 2n × n 的地拆成 A（x < n）、B（x ≥ n）两段；B 存的从 z 1 起（以下当石头，整片地里也放石头）。A 的 apron 填乱的，结果不该变。
    // 乱填：每格随便放（剔面），A 里放 shell_a、B 里放 shell_b（里外两层，见小表）；海底：每列 1～2 格石头、泥土，上面是水（台阶）
    const n = 10, nz = 5, zb = 1, W = 2 * n + 2, H = n + 2;
    let seed = 7;
    const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
    const pick = [0, 0, 1, 2, 4, 5];
    const world = new Uint16Array(W * H * nz), raise = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const h = 1 + Math.floor(rand() * 2), ground = rand() < 0.5 ? 1 : 2;
      const shell = x <= n ? 6 : 7;
      for (let z = 0; z < nz; z++) world[(z * H + y) * W + x] = x >= n + 1 && z < zb ? 1 : kind === '乱填' ? (rand() < 0.2 ? shell : pick[Math.floor(rand() * pick.length)]!) : z < h ? ground : z < nz - 1 ? 5 : 0;
    }
    for (let c = 0; c < W * H; c++) raise[c] = rand() < (kind === '乱填' ? 0.4 : 0.8) ? 1 + Math.floor(rand() * 15) : 0;
    // 海底层抬的是这列最高的整格方块，烘焙时它总在区段存的范围里；B 这列最高的整格在存的范围以下的不抬（不然整片地里抬了、B 自己看不到）
    for (let y = 0; y < H; y++) for (let x = n + 1; x < W; x++) {
      let top = nz - 1;
      while (top >= 0 && ![1, 2].includes(world[(top * H + y) * W + x]!)) top--;
      if (top < zb) raise[y * W + x] = 0;
    }
    const palette = makeSectionGrid(1, 1, () => 0).palette;
    palette.push({ v: voxelFromState('test:shell_a')!, c: [255, 255, 255] }, { v: voxelFromState('test:shell_b')!, c: [255, 255, 255] });
    const whole: VoxelGrid = { nx: W, ny: H, nz, cell: 1, origin: [0, 0, 0], vox: world, palette, floorRaise: raise };
    const part = (x0: number, z0: number, ring: boolean): VoxelGrid => {
      const nx = n + 2, vox = new Uint16Array(nx * H * (nz - z0)), fr = new Uint8Array(nx * H);
      for (let z = z0; z < nz; z++) for (let y = 0; y < H; y++) for (let x = 0; x < nx; x++)
        vox[((z - z0) * H + y) * nx + x] = ring && (x === 0 || x === nx - 1) ? pick[Math.floor(rand() * pick.length)]! : world[(z * H + y) * W + x0 + x]!;
      for (let y = 0; y < H; y++) for (let x = 0; x < nx; x++) fr[y * nx + x] = raise[y * W + x0 + x]!;
      return { nx, ny: H, nz: nz - z0, cell: 1, origin: [x0, 0, z0], vox, palette, floorRaise: fr };
    };
    const a = part(0, 0, true), b = part(n, zb, true);
    // 邻段存的范围以下当 minecraft:stone（同区段最下一层下面），小表里加上它，不然当空气
    const withStone = { ...testTable.blockTable, 方块: { ...testTable.blockTable.方块, 'minecraft:stone': [4 + 8 + 16, null, 0] } };
    const { buildSectionMesh: meshOf, buildSeamMesh } = sectionMesher(buildBlockTable(withStone as unknown as BlockTableData, buildBiomeColors(testTable.biomeColor)));
    // 朝 dir、在 x = plane 那个面上的面，按 y 一格、z 1/16 格记（场景坐标）；同一处出两次也记下来
    const cover = (m: ReturnType<typeof buildSectionMesh>, groups: number[], dir: number, plane: number, ox: number, oz: number) => {
      const seen = new Map<string, number>();
      for (const g of ['实心', '实心树叶', '水', '花草'] as const) for (const group of groups) {
        const fg: FaceGroup = m[g];
        for (let f = fg.segment[group]!; f < fg.segment[group + 1]!; f++) {
          const c = [0, 1, 2, 3].map((k) => [0, 1, 2].map((ax) => fg.pos[f * 12 + k * 3 + ax]! / 64));
          if (c.some((p) => p[0] !== c[0]![0]) || c[0]![0]! + ox !== plane || (group & 7) !== dir) continue;
          const ys = c.map((p) => p[1]!), zs = c.map((p) => p[2]! + oz);
          for (let y = Math.min(...ys); y < Math.max(...ys); y++) for (let z = Math.round(Math.min(...zs) * 16); z < Math.round(Math.max(...zs) * 16); z++) {
            const key = `${g}${y},${z}`;
            seen.set(key, (seen.get(key) ?? 0) + 1);
          }
        }
      }
      return seen;
    };
    for (const solidLeaves of [false, true]) {
      const all = meshOf(whole, solidLeaves), ma = meshOf(a, solidLeaves), mb = meshOf(b, solidLeaves);
      const ea = sectionEdges(a), eb = sectionEdges(b);
      const seamA = buildSeamMesh(ea[0]!, eb[1]!, 0, solidLeaves), seamB = buildSeamMesh(eb[1]!, ea[0]!, 1, solidLeaves);
      for (const [dir, m, seam, ox, oz] of [[0, ma, seamA, 0, 0], [1, mb, seamB, n, zb]] as const) {
        // 边列上朝 ±x 的几个面：交界面朝外的（裙边那些），外加里外两层的里层、边列靠里那面（同格同向两张谁留下要靠邻段定）
        const inward = dir === 0 ? -1 : 1;
        for (const [plane, d] of [[n, dir], [n + inward / 16, dir ^ 1], [n + inward, dir ^ 1], [n + inward * 15 / 16, dir]] as const) {
          // B 存的范围以下它自己不画（埋着），整片地里那几格的面不算
          const want = new Map([...cover(all, [d], d, plane, 0, 0)].filter(([k]) => Number(k.split(',')[1]) >= oz * 16));
          expect([...want.values()].every((v) => v === 1)).toBe(true);
          if (d === dir && plane === n) expect(cover(m, [d], d, plane, ox, oz).size).toBe(0);
          const got = cover(seam, [d], d, plane, ox, oz);
          for (const [k, v] of cover(m, [d], d, plane, ox, oz)) got.set(k, (got.get(k) ?? 0) + v);
          expect(Object.fromEntries([...got].sort()), `朝 ${d}、x = ${plane}`).toEqual(Object.fromEntries([...want].sort()));
        }
        // 邻段不在画时画的裙边盖得住拼缝
        const got = cover(seam, [dir], dir, n, ox, oz), skirt = cover(m, [skirtGroupStart + dir], dir, n, ox, oz);
        for (const k of got.keys()) expect(skirt.has(k)).toBe(true);
      }
    }
  });
  it('一个小区段的网格（金样）', async () => {
    const valueAt = (x: number, y: number, z: number) => {
      if (z === 0) return (x + y) % 3 === 0 ? 2 : 1;
      if (z === 1) return x >= 3 && y <= 2 ? 5 : x === 1 && y === 4 ? 3 : 0;
      if (z === 2) return x === 1 && y === 4 ? 4 : 0;
      return 0;
    };
    const jsonLines: string[] = [];
    for (const coarse of [false, true]) {
      const m = buildSectionMesh(makeSectionGrid(5, 4, valueAt), coarse);
      for (const materialKind of ['实心', '镂空', '实心树叶', '水', '花草'] as const) {
        const faceGroup = m[materialKind];
        jsonLines.push(JSON.stringify({ coarse: coarse, material: materialKind, n: faceGroup.n, segment: faceGroup.segment, pos: Array.from(faceGroup.pos), uv: Array.from(faceGroup.uv), tex: Array.from(faceGroup.tex), col: Array.from(faceGroup.col) }));
      }
      jsonLines.push(JSON.stringify({ coarse: coarse, faceCount: m.faceCount }));
    }
    await expect(`[\n${jsonLines.join(',\n')}\n]\n`).toMatchFileSnapshot('./金样/网格.json');
  });
});

it('密集棋盘扩容后跨空块和不同宽度复用，压窄索引不改拼缝与顶点', () => {
  const small = makeSectionGrid(5, 6, (x, y, z) => z === 1 || (z === 4 && x === 3 && y === 2) ? 1 : 0);
  const before = buildSectionMesh(small, false);
  const dense = makeSectionGrid(64, 7, (x, y, z) => (x + y + z) % 2);
  const narrow = { ...dense, vox: new Uint8Array(dense.vox) };
  const mesh = buildSectionMesh(dense, false);
  expect(mesh.faceCount).toBeGreaterThan(65536);
  expect(sectionEdges(narrow)).toEqual(sectionEdges(dense));
  expect(buildSectionMesh(makeSectionGrid(7, 5, () => 0), false).faceCount).toBe(0);
  expect(buildSectionMesh(small, false)).toEqual(before);
  const rebuilt = buildSectionMesh(narrow, false);
  for (const key of ['pos', 'uv', 'col', 'tex'] as const)
    expect(Buffer.from(rebuilt.实心[key].buffer).equals(Buffer.from(mesh.实心[key].buffer))).toBe(true);
});

it('工人的逐面布局在区段和拼缝上还原全部顶点，纯深度遍只传位置，切主画面再补其他属性', () => {
  const grid = makeSectionGrid(36, 3, (x, y, z) => z === 0 ? 1 : (x + y + z) % 6);
  const edges = sectionEdges(grid);
  const normal = sectionMesher(blockTable);
  const packed = sectionMesher(blockTable, true);
  const uploaded: Buffer[] = [];
  const ctx = {
    createBuffer: () => ({}),
    bindBuffer: () => {},
    bufferData: (_target: number, data: ArrayBufferView) =>
      uploaded.push(Buffer.from(new Uint8Array(data.buffer, data.byteOffset, data.byteLength))),
  } as unknown as WebGL2RenderingContext;
  let saved = 0;
  for (const build of [
    (mesher: typeof normal) => mesher.buildSectionMesh(grid, false),
    (mesher: typeof normal) => mesher.buildSectionMesh(grid, true),
    (mesher: typeof normal) => mesher.buildSeamMesh(edges[0]!, edges[1]!, 0, false),
  ]) {
    const a = build(normal), b = build(packed);
    for (const key of ['实心', '镂空', '实心树叶', '花草', '水', '半透明', 'shadowPlanes'] as const) {
      const old = a[key], next = b[key];
      if (!next.perFace) {
        expect(next).toEqual(old);
        continue;
      }
      expect(next.segment).toEqual(old.segment);
      expect(next.pos.byteLength + next.uv.byteLength + next.tex.byteLength + next.col.byteLength).toBe(52 * old.n);
      saved += 36 * old.n;
      uploaded.length = 0;
      const item = buildBatchItem(ctx, next, false, grid.origin, 64, [0, 0, 0, 36, 36, 3]);
      item.upload(0);
      item.upload(0);
      expect(uploaded).toHaveLength(1);
      for (const i of [1, 2, 3, 2]) item.upload(i);
      expect(uploaded).toHaveLength(4);
      for (const [i, data] of [old.pos, old.uv, old.tex, old.col].entries()) {
        expect(item.attributes[i]!.count).toBe(old.n * 4);
        expect(uploaded[i]!.equals(Buffer.from(data.buffer))).toBe(true);
      }
    }
  }
  expect(saved).toBeGreaterThan(0);
});
