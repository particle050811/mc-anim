// 渲染入口和页面之间传地形信息用的环境变量名。纯模块：pipeline（pipeline/渲/地形注入.ts、Studio）和 engine/voxel 都引这一份。
/** 这一页能读的包 → 版本（JSON）。REMOTION_ 开头 Studio 才转给页面，render、still 走 envVariables 用同一个名字 */
export const terrainVersionEnv = 'REMOTION_ANIM_TERRAIN_PACKS';
/** <作品>/<段键>：给了才记地形用量（engine/voxel/地形用量.ts），pipeline 关页面前按它落到 run/地形用量/ */
export const terrainUsageSegEnv = 'ANIM_TERRAIN_USAGE_SEG';
/**
 * 这一页的加载计划（JSON，PlanEnv）：段键 → 计划文件（相对 public 目录，loadPlan/ 链到 <数据根>/cache/加载计划），和这一页要出的帧（闭区间，按出的先后；不给 = 不知道，Studio）。
 * 体素世界照它备区段、放区段，挑出计划外的区段就报错（engine/voxel/页面计划.ts）。REMOTION_ 开头 Studio 才转给页面
 */
export const terrainPlanEnv = 'REMOTION_ANIM_TERRAIN_PLAN';
export type PlanEnv = { plans: Record<string, string>; frames?: [number, number][] };
/** 计划文件的格式（pipeline/渲/加载计划.ts 写、页面读）：改了记法就加一，旧的当旧了重算 */
export const terrainPlanFormat = 2;
/**
 * 体素区段网格本机磁盘缓存（JSON，MeshCacheEnv）：pipeline/渲/区段网格缓存.ts 在会话期起本机 HTTP 端点，
 * 页面按 (地形包版本, 区段键, 挖洞平整哈希, 实心树叶) 批量取已建好的二进制 SectionMesh + EdgeStrip，命中跳过解码与贪婪合面。
 */
export const sectionMeshCacheEnv = 'REMOTION_ANIM_MESH_CACHE';
export type MeshCacheEnv = { url: string; ver: string };
