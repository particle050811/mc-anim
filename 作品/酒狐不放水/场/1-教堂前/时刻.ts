// 下单、接材料、拼刀的时刻（纯数据）：画面和声音都从这里取。
import { clamp01, lerp } from '@engine/core/数学.ts';
import { barAt as b } from '../../配乐/雨爱.ts';

/** 4-01 终端：打开、打字、点物品、填 44、下一步、开始。一拍点一下 */
export const terminal = { opened: b(20, 0.4), typed: [b(20, 0.8), b(20, 1.8)], picked: b(20, 2), amount: [b(20, 2.6), b(20, 3)], next: b(20, 4), start: b(20, 5) } as const;

/** 4-03 催化剂一共 44 颗，第 i 颗几时蹦出来；几时并成锭 */
export const catalysts = 44;
export const bornAt = (i: number) => b(24, 0.15) + ((b(25, 2.4) - b(24, 0.15)) * i) / (catalysts - 1);
export const mergeAt = b(25, 3);

/** 5-01 刀身分十二格长，一拍一格；第 i 格几时咬住 */
export const forging = { steps: 12, first: b(26, 0), last: b(29, 0) } as const;
export const stepAt = (i: number) => lerp(forging.first, forging.last, i / forging.steps);
export const grownAt = (t: number) => {
  if (t >= forging.last) return 1;
  const i = Math.floor(clamp01((t - forging.first) / (forging.last - forging.first)) * forging.steps + 1e-6);
  return clamp01((i + clamp01((t - stepAt(i)) / 0.09) * 0.999) / forging.steps);
};
