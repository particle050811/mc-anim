// 网格门面：算法与数据结构在无方块表依赖的 网格核心.ts（供网格工人零 JSON 打包），这里绑定默认真实方块表供主线程调用。
import { defaultBlockTable } from './真实方块表.ts';
import { sectionMesher } from './网格核心.ts';

export * from './网格核心.ts';
const defaultMesher = sectionMesher(defaultBlockTable);
export const buildSectionMesh = defaultMesher.buildSectionMesh;
export const buildSeamMesh = defaultMesher.buildSeamMesh;
