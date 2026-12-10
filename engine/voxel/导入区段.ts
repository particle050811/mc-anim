// 导入区段门面：算法在无方块表依赖的 导入区段核心.ts（供区段工人零 JSON 打包），这里绑定默认真实方块表供主线程与单测调用。
import { defaultBlockTable, type BlockTable } from './真实方块表.ts';
import type { SectionData } from './区段数据.ts';
import type { VoxelGrid } from './生成.ts';
import { importedSectionVoxelsCore, type SectionContext } from './导入区段核心.ts';

export * from './导入区段核心.ts';

export const importedSectionVoxels = (data: SectionData, ctx: SectionContext, table: BlockTable = defaultBlockTable): VoxelGrid =>
  importedSectionVoxelsCore(data, ctx, {
    stoneVoxel: table.voxelFromState('minecraft:stone'),
    voxelFromState: table.voxelFromState,
    blockProps: table.blockProps,
    blockTint: table.blockTint,
  });
