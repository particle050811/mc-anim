// 各镜共用的主角：带好描边号的小雪傀儡，和泰坦眼嘴里那点冰蓝光。
import type React from 'react';
import type { GlowSpot } from '../角色/方块材质.ts';
import { SnowGolem, type PumpkinGlow } from '../角色/雪傀儡.tsx';
import { accent } from '../演出/卡点.ts';
import { Ink } from '../演出/画布.tsx';

export const Hero: React.FC<React.ComponentProps<typeof SnowGolem>> = (props) => (
  <Ink id={5} weight={1} reach={2}>
    <SnowGolem {...props} />
  </Ink>
);
export const iceLight = '#8fe9ff';
export const spot = (k: number, color = iceLight): GlowSpot => ({ k, color });
/** 两眼和嘴一样亮 */
export const allLit = (k: number, color = iceLight): PumpkinGlow => ({ left: spot(k, color), right: spot(k, color), mouth: spot(k * 0.8, color) });
/** 眼里的光逐拍跳一下 */
export const eyeBeat = (film: number, base = 0.85) => base + 0.25 * accent(film);
