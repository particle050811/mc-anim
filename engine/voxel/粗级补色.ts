// 粗级补色：导入的粗级照 Mipper 合并（远景.ts 文件头），水面和海底同格时露出海底、水草和地面草花挤掉，远处海色、草地色和第 0 级交界上会跳一下（用户 10-10 指出陆地色差）。
// 这里把它们补回：水面那格补成水（结冰的补冰），海底补水草，地面补草花，比例照第 0 级量的（远景海底.ts、远景地面草.ts），和远景同一规则。
// 主世界合包烘焙时用（pipeline/世界/远景/航线烘焙.ts），烘进包里，渲染时不再补、也不再读远景网格。纯模块，Node 里跑。
// 加的方块经 add 进色板：给方块状态和定颜色的群系（null = 不染色），返回色板号；颜色由读包时按群系算。
import { blockNames, blockProps, voxelFromState } from './真实方块表.ts';
import { coarseHeightAt, type CoarseHeightMap } from './区段包.ts';
import type { VoxelGrid } from './生成.ts';
import { waterFreezes, distantBiome, distantTop, type DistantGrid } from './远景.ts';
import { coarseSeaPlant } from './远景海底.ts';
import { coarseGroundPlant } from './远景地面草.ts';

export type AddEntry = (state: string, biome: string | null) => number;
/** 只补这些列（并列里来自存档、照抄的列）；不给就全补 */
type ColumnFilter = ((colIdx: number) => boolean) | undefined;

// 场景矩形 [x0, x0 + s) × [y0, y0 + s) 里粗高度图（16 米一格）最高的顶；全没数据是 −Infinity
const coarseAreaTop = (coarseHeights: CoarseHeightMap, x0: number, y0: number, sizeM: number) => {
  const gridM = coarseHeights.cell;
  let top = -Infinity;
  for (let y = Math.floor(y0 / gridM) * gridM; y < y0 + sizeM; y += gridM) for (let x = Math.floor(x0 / gridM) * gridM; x < x0 + sizeM; x += gridM) top = Math.max(top, coarseHeightAt(coarseHeights, x + gridM / 2, y + gridM / 2));
  return top;
};

// 认水：这格跨着 y 62（场景 z −2）、是这列最上面一格，粗高度图里这列最高不过水面（−1），离线网格这列也是水（最高实心方块 y ≤ 61：y 62 的沙滩和水面一样平，光看粗高度分不出）
// （主世界海平面 63、oy 64 时的数；别的维度按远景包的 海平面 和包原点的 oy 换算）
const fillWaterSurface = (voxels: VoxelGrid, coarseHeights: CoarseHeightMap, grid: DistantGrid, origin: readonly number[], add: AddEntry, want: ColumnFilter) => {
  const cellM = voxels.cell;
  const waterTopZ = grid.seaLevel - 1 - origin[1]; // 最上一格水的场景 z（主世界 −2）
  const k = Math.floor((waterTopZ - voxels.origin[2]) / cellM);
  if (k < 0 || k >= voxels.nz) return;
  const colCount = voxels.nx * voxels.ny;
  const waterVoxel = voxelFromState('minecraft:water');
  const iceVoxel = voxelFromState('minecraft:ice');
  for (let colIdx = 0; colIdx < colCount; colIdx++) {
    if (want && !want(colIdx)) continue;
    const paletteIdx = voxels.vox[k * colCount + colIdx];
    if (!paletteIdx || voxels.palette[paletteIdx].v === waterVoxel || voxels.palette[paletteIdx].v === iceVoxel) continue;
    let covered = false;
    for (let kk = k + 1; kk < voxels.nz && !covered; kk++) covered = voxels.vox[kk * colCount + colIdx] !== 0;
    if (covered) continue;
    const X0 = voxels.origin[0] + ((colIdx % voxels.nx) - 1) * cellM;
    const Y0 = voxels.origin[1] + (Math.floor(colIdx / voxels.nx) - 1) * cellM;
    if (coarseAreaTop(coarseHeights, X0, Y0, cellM) > waterTopZ + 1) continue;
    const gx = X0 + origin[0] + cellM / 2, gz = origin[2] - Y0 - cellM / 2;
    if (distantTop(grid, gx, gz) > grid.seaLevel - 1.5) continue;
    const biome = distantBiome(grid, gx, gz);
    const frozen = waterFreezes(grid, biome, X0 + origin[0] + cellM - 1, origin[2] - Y0 - 1); // 格子东南角那一块（远景.ts 水面结冰 的注释）
    voxels.vox[k * colCount + colIdx] = frozen ? add('minecraft:ice', null) : add('minecraft:water', biome);
  }
};

// 认海底：这列最上面一格是跨着海面的水，往下穿过水碰到的第一格；水草放它上面一格（不放进水面那格）
const fillSeagrass = (voxels: VoxelGrid, grid: DistantGrid, origin: readonly number[], add: AddEntry, want: ColumnFilter) => {
  const cellM = voxels.cell;
  if (voxels.waterLevel === undefined) return;
  const level = Math.round(Math.log2(cellM));
  const colCount = voxels.nx * voxels.ny;
  const waterVoxel = voxelFromState('minecraft:water');
  for (let colIdx = 0; colIdx < colCount; colIdx++) {
    if (want && !want(colIdx)) continue;
    let k = voxels.nz - 1;
    while (k >= 0 && !voxels.vox[k * colCount + colIdx]) k--;
    const topK = k;
    if (k < 0 || voxels.palette[voxels.vox[k * colCount + colIdx]].v !== waterVoxel) continue;
    const z0 = voxels.origin[2] + k * cellM;
    if (!(z0 <= voxels.waterLevel - 1 && voxels.waterLevel - 1 < z0 + cellM)) continue;
    while (k >= 0 && voxels.vox[k * colCount + colIdx] && voxels.palette[voxels.vox[k * colCount + colIdx]].v === waterVoxel) k--;
    if (k < 0 || !voxels.vox[k * colCount + colIdx] || k + 1 >= topK) continue;
    const X0 = voxels.origin[0] + ((colIdx % voxels.nx) - 1) * cellM;
    const Y0 = voxels.origin[1] + (Math.floor(colIdx / voxels.nx) - 1) * cellM;
    const gx0 = X0 + origin[0], gz0 = origin[2] - Y0 - cellM;
    const plantName = coarseSeaPlant(distantBiome(grid, gx0 + cellM / 2, gz0 + cellM / 2), voxels.waterLevel - (voxels.origin[2] + (k + 1) * cellM), gx0, gz0, level);
    if (plantName) voxels.vox[(k + 1) * colCount + colIdx] = add(plantName, null);
  }
};

// 认地面：这列最上面一格是整格不透明方块（不是树叶、不是积雪的草方块），植物放它上面一格；在这块最上面一格的，整块往上加一格
const fillGroundPlants = (voxels: VoxelGrid, grid: DistantGrid, origin: readonly number[], add: AddEntry, want: ColumnFilter) => {
  const cellM = voxels.cell;
  const level = Math.round(Math.log2(cellM));
  const colCount = voxels.nx * voxels.ny;
  const { full: FULL, leaf: LEAF } = blockProps;
  const placements: [number, number, number][] = []; // [列, 格, 色板号]
  for (let colIdx = 0; colIdx < colCount; colIdx++) {
    if (want && !want(colIdx)) continue;
    let k = voxels.nz - 1;
    while (k >= 0 && !voxels.vox[k * colCount + colIdx]) k--;
    if (k < 0) continue;
    const voxel = voxels.palette[voxels.vox[k * colCount + colIdx]].v;
    if (!FULL[voxel] || LEAF[voxel]) continue;
    const surfaceName = blockNames[voxel - 1];
    if (surfaceName.includes('snowy=true')) continue;
    const X0 = voxels.origin[0] + ((colIdx % voxels.nx) - 1) * cellM;
    const Y0 = voxels.origin[1] + (Math.floor(colIdx / voxels.nx) - 1) * cellM;
    const gx0 = X0 + origin[0], gz0 = origin[2] - Y0 - cellM;
    const biome = distantBiome(grid, gx0 + cellM / 2, gz0 + cellM / 2);
    const plantName = coarseGroundPlant(biome, surfaceName, gx0, gz0, level, true);
    if (plantName) placements.push([colIdx, k + 1, add(plantName, biome)]);
  }
  if (!placements.length) return;
  if (placements.some(([, k]) => k >= voxels.nz)) {
    const vox = new Uint16Array(colCount * (voxels.nz + 1));
    vox.set(voxels.vox);
    voxels.vox = vox;
    voxels.nz++;
  }
  for (const [colIdx, k, i] of placements) voxels.vox[k * colCount + colIdx] = i;
};

/** 就地补一个粗级块（第 0 级不动）；voxels.waterLevel 要先设成海面的场景 z。返回补没补过 */
export const fillCoarseColor = (voxels: VoxelGrid, coarseHeights: CoarseHeightMap, grid: DistantGrid, origin: readonly number[], add: AddEntry, want?: ColumnFilter) => {
  if (voxels.cell < 2) return false;
  fillWaterSurface(voxels, coarseHeights, grid, origin, add, want);
  fillSeagrass(voxels, grid, origin, add, want);
  fillGroundPlants(voxels, grid, origin, add, want);
  return true;
};
