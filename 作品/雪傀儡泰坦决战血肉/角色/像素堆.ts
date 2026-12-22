// 原版实体模型的长方体改成一个贴图像素一格地堆：能挖掉一块、露出里面，外皮的颜色照旧是展开图上那个像素。只在要缺口时用，平时用 像素箱.ts。
import { srgbToLinear } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { Png } from '@engine/model/贴图.ts';
import type { BlockPile, FaceDir, Rgb } from './方块堆.ts';
import { tileIndex } from './方块材质.ts';

export type PixelPile = {
  image: Png;
  /** 展开图上的像素尺寸：宽、高、深，和左上角（同 像素箱.ts 的 PixelBox） */
  px: [number, number, number];
  uv: [number, number];
  /** 哪些格没了（x 自己左手边、y 往后、z 往上，都从 0 数） */
  gone: (x: number, y: number, z: number) => boolean;
  /** 断面的几种颜色，随格子挑 */
  inside: readonly Rgb[];
};

/** 几何以盒子底面中心为原点，一格是 1；摆的时候再乘盒子的实际尺寸 */
export const pixelPile = ({ image, px: [w, h, d], uv: [u, v], gone, inside }: PixelPile): BlockPile => {
  const solid = (x: number, y: number, z: number) => x >= 0 && y >= 0 && z >= 0 && x < w && y < d && z < h && !gone(x, y, z);
  // 每个朝向在展开图上的左上角，和这一格对着的列、行
  const pixelAt = (x: number, y: number, z: number, dir: FaceDir): Rgb => {
    const down = h - 1 - z;
    const [px, py] =
      dir === 0 ? [u + d - 1 - y, v + d + down] : dir === 1 ? [u + d + w + y, v + d + down] : dir === 2 ? [u + d + x, v + d + down] : dir === 3 ? [u + d + w + d + w - 1 - x, v + d + down] : dir === 5 ? [u + d + x, v + d - 1 - y] : [u + d + w + x, v + y];
    return [0, 1, 2].map((c) => srgbToLinear(image.px[(py * image.w + px) * 4 + c]! / 255)) as unknown as Rgb;
  };
  const size: V3 = [w, d, h];
  return {
    size,
    origin: [-w / 2, -d / 2, 0],
    solid,
    look: (x, y, z, dir) => {
      const onSkin = dir === 0 ? x === 0 : dir === 1 ? x === w - 1 : dir === 2 ? y === 0 : dir === 3 ? y === d - 1 : dir === 4 ? z === 0 : z === h - 1;
      return { tile: tileIndex.snow, color: onSkin ? pixelAt(x, y, z, dir) : inside[Math.floor(hash2(x * 7 + z * 31, y * 5 + dir, 19) * inside.length)]! };
    },
  };
};
