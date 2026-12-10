// 当前画布上仍在异步备数据（如体素世界冷建区段）的挂起句柄集合。
// 放在 engine/core/ 供 engine/voxel 与 engine/light 共用，避免循环依赖：
// 体素未齐时其他组件（云、大气）完成初始化后不必重复触发 advance() 空绘，待体素建齐后由体素世界统一重画。
export const scenePending = new Set<object>();
