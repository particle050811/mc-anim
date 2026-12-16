// 多个世界可能共用画布，多个画布也可能同页。区段或拼缝就绪时只重画自己所在的画布。
// 只跳过最后的绘制和后期，照常更新相机、动作和数据。世界释放最后一个句柄前要先 advance 画完。
import type { WebGLRenderer } from 'three';

export const pendingWorlds = new Map<object, WebGLRenderer>();
export const terrainPending = (renderer: WebGLRenderer) => {
  for (const owner of pendingWorlds.values()) if (owner === renderer) return true;
  return false;
};
