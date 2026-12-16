// 锻造台和成弓共用无尽贪婪的动图帧序。这里只取物品贴图，三维弓身、弦的着色和遮罩由展示镜头加载。
import { mod } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import idle from 'asset:贴图/天陨/待机';
import early from 'asset:贴图/天陨/蓄力初';
import mid from 'asset:贴图/天陨/蓄力中';
import full from 'asset:贴图/天陨/蓄力满';
import catalyst from 'asset:贴图/天陨/无尽催化剂';

// 1.12.2-3.3.0.37 的 idle.png.mcmeta 和 pull_*.png.mcmeta 共用同一条 20Hz 动图帧序。
const frames = [0,0,0,1,1,1,2,2,2,3,3,4,4,5,6,7,8,7,6,5,4,4,3,3,2,2,2,1,1,1];
export function animated(asset: string) {
  const { w, h, px } = png(asset);
  const sprites = Array.from({ length: h / w }, (_, i): Png => ({
    w, h: w, px: px.subarray(4 * i * w * w, 4 * (i + 1) * w * w),
  }));
  return (sec: number) => sprites[frames[mod(Math.floor(sec * 20), frames.length)]];
}

export const catalystAt = animated(catalyst);
const bows = [idle, early, mid, full].map(animated);
export const bowAt = (sec: number, phase = 0) => bows[phase](sec);
