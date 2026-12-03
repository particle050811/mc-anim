// 黄叛的风矢（弓前鼓风机虚影推着的箭，6-4-3a 风矢同款）：几段共用的箭尖位置和每一箭的故事秒。纯函数。
// 第一箭（6-追兵落城 拉满 → 6-风矢借道 起转 1.4 秒后放）370 米射兵营东墙沿上的李樱，箭速取 300 米/秒（飞 1.2 秒，够切放箭、跟箭、他拔刀三镜；
//   旧古城的满风 1000 米/秒 0.37 秒就到，看不清这一箭的过程）。
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import { storyAt } from '../时钟.ts';

/**
 * 拉满弓时箭尖的位置（近似）：左手（持弓手）平伸在肩高前方，箭尖再往前 0.35 米。
 * 画面里搭在弦上的箭是弓的贴图（弓拉2）按 弓.tsx 的 bowPointWorld 精确画，飞出去的箭从这里起：差几厘米看不出（放箭那一帧箭就飞出去一米多）。
 * 这里不能引 弓.tsx（带 three 和贴图，戏要给场时间线用，得是纯模块）。
 */
export const bowTip = (feet: V3, yaw: number, pitchDeg: number): V3 => {
  const fx = -Math.sin(rad(yaw));
  const fy = Math.cos(rad(yaw));
  const p = rad(pitchDeg);
  const reach = 0.91 * Math.cos(p);
  const leftX = -fy; // 朝向左手边
  const leftY = fx;
  return [feet[0] + fx * reach + leftX * 0.22, feet[1] + fy * reach + leftY * 0.22, feet[2] + 1.24 + 0.91 * Math.sin(p)];
};

/** 第一箭：放箭的故事秒、风扇种子（风扇在 6-追兵落城 化出，到放箭后 0.25 秒不再出风） */
export const firstShot = { release: storyAt('6-风矢借道', 1.4), seed: 71, speed: 300 };
