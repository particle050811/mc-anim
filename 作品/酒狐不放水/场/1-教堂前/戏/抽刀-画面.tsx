// 抽刀那一段自己的画面：裂缝、甩出去的面具、刀上的光、第二把鞘，都在 双刀-抽刀-画面.tsx，这里按整场的钟递给它；另加闪过来时身上还带着的火。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { StreamRibbons } from '../../../特效/流光.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { hues } from '../../../特效/颜色.ts';
import { Band } from '../../../特效/逐帧件.ts';
import { actionSec, foxStateAt } from '../全场.ts';
import { b, starts } from './交接.ts';
import { row } from './小工具.ts';
import { scene } from './抽刀.ts';
import { DrawExtra } from './双刀-抽刀-画面.tsx';

const stateAt = (x: number) => foxStateAt(actionSec(x)), { start, dash } = scene.when;

/** 结界里带出来的火：贴着袖子、裙摆、尾巴的十几缕，滑停的时候一缕缕灭掉，剩几丝烟。正面只留腰以下的，脸和胸口不挡 */
const out = b(10, 1.75), smokeOut = b(10, 2.6), steps = 7;
const clinging = (t: number): Ribbon[] => {
  const { loc } = stateAt(t), ahead = scene.way([0, 1, 0]), right = scene.way([1, 0, 0]);
  return row(30, (i): Ribbon[] => {
    const rand = mulberry32(3100 + i * 41), smoke = i >= 24, a = rand() * 6.2832, front = Math.cos(a) > 0.2, h = front ? lerp(0.2, 0.7, rand()) : lerp(0.3, 1.45, rand()), wide = lerp(0.34, 0.52, rand()), dies = lerp(0.45, 1, rand()), beat = lerp(8, 13, rand()), thick = lerp(0.045, 0.1, rand());
    const k = smoke ? smoothstep(start + 0.08, out, t) * (1 - smoothstep(out, smokeOut, t)) : 1 - smoothstep(dies * 0.55, dies, (t - start) / (out - start));
    if (k <= 0.03) return [];
    const long = (smoke ? 0.75 : 0.8) * lerp(0.55, 1, rand()) * lerp(0.4, 1, k);
    // 他往后滑，火梢往前飘、往上窜，一路左右抖
    const path = row(steps + 1, (j): V3 => {
      const u = 1 - j / steps, x = wide * Math.sin(a) + 0.09 * u * Math.sin(t * beat - 5 * u + a), y = wide * 0.8 * Math.cos(a) + (front ? 0.02 : 0.16) * u * k;
      return [loc[0] + right[0] * x + ahead[0] * y, loc[1] + right[1] * x + ahead[1] * y, loc[2] + h + long * u];
    });
    return [new Band(path, path.map((_, j) => thick * (0.08 + 0.92 * (j / steps) ** 0.7) * (j === steps ? 0.4 : 1)), smoke ? 'wind' : 'fire', smoke ? hues.soot : hues.fire, (smoke ? 0.45 : 1) * k, 3150 + i, smoke ? 0 : 0.5, smoke ? undefined : 7)];
  }).flat();
};

export const Extra: React.FC<{ t: number }> = ({ t }) => (t < start || t > dash + 1 ? null : (
  <>
    <DrawExtra t={t} scene={scene} stateAt={stateAt} />
    {t < smokeOut && t >= starts.draw && <StreamRibbons items={clinging(t)} sec={t} renderOrder={24} />}
  </>
));
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
