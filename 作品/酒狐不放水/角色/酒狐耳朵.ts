// 酒狐单只耳朵抽一下：盖在 酒狐飘动.ts 给的骨骼上面（姿势里的 ears 两只一起动，飘动里自己抖的那下时刻又不由人）。纯函数。
import { clamp01 } from '@engine/core/数学.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';

/** side 她的右耳、左耳；deg 往后折几度 */
export type EarFlick = { t: number; side: 'R' | 'L'; deg: number };
/** 一下多长：折下去快，弹回来过一点再停 */
const flickSec = 0.2;
const shape = (u: number) => (u <= 0 || u >= 1 ? 0 : u < 0.28 ? Math.sin((u / 0.28) * (Math.PI / 2)) : Math.cos(((u - 0.28) / 0.72) * Math.PI * 1.5) * (1 - (u - 0.28) / 0.72));
export const flickEars = (bones: Record<string, BonePose>, flicks: readonly EarFlick[], t: number): Record<string, BonePose> => {
  const out = { ...bones };
  for (const { t: from, side, deg } of flicks) {
    const a = deg * shape(clamp01((t - from) / flickSec)), name = side === 'R' ? 'Right_ear' : 'Left_ear';
    if (!a) continue;
    // 转的方向同 酒狐骨骼.ts 的 earFold
    const [x, y, z] = (out[name]?.rot ?? [0, 0, 0]) as readonly number[];
    out[name] = { ...out[name], rot: [x! - 0.7 * a, y!, z! + (side === 'L' ? a : -a)] };
  }
  return out;
};
