import type { VoxelSource } from './生成.ts';
import { sectionBounds } from './区段.ts';

type Region = { x: number; y: number; radius: number };

// 局部替换地表或叠加第二层地形时使用。调用方须保证这些圆以外的像素本来就不可见，包括投影和反射。
// 圆心用地形坐标（X 朝东、Y 朝北）。先做原来源的换级，再按实际区段大小多留两格给接缝、植被和取整。
export const terrainInRegions = (source: VoxelSource, regions: readonly Region[]): VoxelSource => ({
  ...source,
  resolveSections(requests) {
    const resolved = source.resolveSections?.(requests) ?? requests;
    return resolved.filter((q) => {
      const [x, y, size] = sectionBounds(q);
      const pad = 2 * 2 ** q.L;
      return regions.some((region) => {
        const dx = Math.max(0, x - region.x, region.x - x - size);
        const dy = Math.max(0, y - region.y, region.y - y - size);
        const reach = region.radius + pad;
        return dx * dx + dy * dy <= reach * reach;
      });
    });
  },
});
