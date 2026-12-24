// 无尽贪婪的动图：无尽块、无尽催化剂、无尽系工具共用一条帧序（1.12.2-3.3.0.37 各图旁边的 .png.mcmeta），一秒二十刻，帧竖着排。
import { mod } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';

const frames = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8, 7, 6, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 1] as const;
/** 给一张竖条贴图，得到「第几秒是哪一帧」 */
export const animated = (asset: string) => {
  const { w, h, px } = png(asset), sprites = Array.from({ length: h / w }, (_, i): Png => ({ w, h: w, px: px.subarray(4 * i * w * w, 4 * (i + 1) * w * w) }));
  return (sec: number): Png => sprites[frames[mod(Math.floor(sec * 20), frames.length)]!]!;
};
