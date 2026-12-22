// 原版实体模型的长方体：按展开图贴 UV，合成一个几何。场景坐标：正面朝 −y，上是 +z，实体右手边是 −x；单位是米（16 像素 = 1 米）。
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import type { Png } from '@engine/model/贴图.ts';

export type PixelBox = {
  /** 盒子中心（米） */
  at: V3;
  /** 实际尺寸（米）宽 x、深 y、高 z */
  size: V3;
  /** 展开图上的像素尺寸：宽、高、深 */
  px: [number, number, number];
  /** 展开图左上角（像素） */
  uv: [number, number];
};

type Rect = [x: number, y: number, w: number, h: number];

/** 六个面各给一块贴图矩形（像素）的盒子，写进数组。矩形顺序：−x、−y（正面）、+x、+y、顶、底 */
const pushBox = (out: { pos: number[]; nor: number[]; uv: number[]; idx: number[] }, at: V3, size: V3, rects: readonly Rect[], sheet: [number, number]) => {
  const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2];
  const c = (x: number, y: number, z: number): V3 => [at[0] + x * hx, at[1] + y * hy, at[2] + z * hz];
  // 每面四个角从外面看：左上、右上、右下、左下
  const faces: [V3[], V3][] = [
    [[c(-1, 1, 1), c(-1, -1, 1), c(-1, -1, -1), c(-1, 1, -1)], [-1, 0, 0]],
    [[c(-1, -1, 1), c(1, -1, 1), c(1, -1, -1), c(-1, -1, -1)], [0, -1, 0]],
    [[c(1, -1, 1), c(1, 1, 1), c(1, 1, -1), c(1, -1, -1)], [1, 0, 0]],
    [[c(1, 1, 1), c(-1, 1, 1), c(-1, 1, -1), c(1, 1, -1)], [0, 1, 0]],
    [[c(-1, 1, 1), c(1, 1, 1), c(1, -1, 1), c(-1, -1, 1)], [0, 0, 1]],
    [[c(-1, -1, -1), c(1, -1, -1), c(1, 1, -1), c(-1, 1, -1)], [0, 0, -1]],
  ];
  faces.forEach(([corners, normal], i) => {
    const [x, y, w, h] = rects[i]!;
    const base = out.pos.length / 3;
    for (const p of corners) out.pos.push(...p);
    for (let k = 0; k < 4; k++) out.nor.push(...normal);
    // 往里收百分之一像素，多重采样时不取到隔壁
    const e = 0.01;
    const [u0, v0, u1, v1] = [(x + e) / sheet[0], (y + e) / sheet[1], (x + w - e) / sheet[0], (y + h - e) / sheet[1]];
    out.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    out.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  });
};

const toGeometry = (out: { pos: number[]; nor: number[]; uv: number[]; idx: number[] }) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  g.setIndex(out.idx);
  return g;
};

export const pixelBoxes = (boxes: readonly PixelBox[], sheet: [number, number]) => {
  const out = { pos: [] as number[], nor: [] as number[], uv: [] as number[], idx: [] as number[] };
  for (const { at, size, px: [w, h, d], uv: [u, v] } of boxes) {
    pushBox(out, at, size, [[u, v + d, d, h], [u + d, v + d, w, h], [u + d + w, v + d, d, h], [u + d + w + d, v + d, w, h], [u + d, v, w, d], [u + d + w, v, w, d]], sheet);
  }
  return toGeometry(out);
};

/** 每个面贴整张方块贴图的盒子。faces：−x、−y、+x、+y、顶、底各用拼图里第几张（拼图是横排的 16×16） */
export const blockBox = (at: V3, size: V3, faces: readonly [number, number, number, number, number, number], count: number, cell = 16) => {
  const out = { pos: [] as number[], nor: [] as number[], uv: [] as number[], idx: [] as number[] };
  pushBox(out, at, size, faces.map((i) => [i * cell, 0, cell, cell] as Rect), [count * cell, cell]);
  return toGeometry(out);
};

/** 几张同样大的方块贴图横排成一张 */
export const joinTextures = (images: readonly Png[]): Png => {
  const h = images[0]!.h, each = images[0]!.w;
  const px = new Uint8Array(each * images.length * h * 4);
  images.forEach((image, i) => {
    if (image.w !== each || image.h < h) throw new Error('拼图：几张贴图大小不一样');
    for (let y = 0; y < h; y++) px.set(image.px.subarray(y * each * 4, (y + 1) * each * 4), (y * each * images.length + i * each) * 4);
  });
  return { w: each * images.length, h, px };
};

/** 最近邻的贴图，同一份像素只建一次 */
const textures = new WeakMap<Png, THREE.DataTexture>();
export const pixelTexture = (image: Png) => {
  let t = textures.get(image);
  if (!t) {
    t = new THREE.DataTexture(image.px, image.w, image.h, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    textures.set(image, t);
  }
  return t;
};
