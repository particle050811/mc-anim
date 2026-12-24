// 天启长弓（启示录 goety_revelation:bow_of_revelation）：亚波伦射「机枪箭」时拿的弓。照原版物品的做法把 24×24 的贴图挤成一片，弓高约 1.3 格。
// 它是一张薄片：从箭路的正后方、正前方看只剩一条边，看不出是弓。要让人认出来，机位和箭路至少错开 40 度，侧面或斜后方约 64 度最清楚；她正对着镜头射的时候只能靠弓口的闪光和箭来认。
// 弓自己的空间：原点在握把那颗珠子，+Y 箭飞出去的方向，+Z 上弓臂，单位格。摆的时候照箭的方向给（亚波伦拉弓.ts 的 bowLine），别跟着手骨转：手是方块，骨骼差几度箭就歪了。
// 贴图上箭沿对角线往左上角飞，握把的珠子在 (9.5, 9.5)（左上角为原点）；箭尖、搭箭的地方在哪见 亚波伦拉弓.ts 的 bowReach。
import React from 'react';
import * as THREE from 'three';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { png, type Png } from '@engine/model/贴图.ts';
import burningPng from 'asset:贴图/物品/天启长弓/full';
import loosePng from 'asset:贴图/物品/天启长弓/pulling_1';
import drawnPng from 'asset:贴图/物品/天启长弓/pulling_2';
import { bowScale } from '../角色/亚波伦拉弓.ts';

/** 弦松着、拉满、整把烧起来（满弦，只在重拍上闪一帧，一直用就成了一团火格子） */
export type BowString = 'loose' | 'drawn' | 'burning';

/** 弓身的木头最亮的一格是 139，火和珠子都在 170 以上：分成两张，火自己亮，木头受场里的光 */
const parted = (image: Png, fire: boolean): Png => {
  const px = new Uint8Array(image.px);
  for (let i = 0; i < px.length; i += 4) if (Math.max(px[i]!, px[i + 1]!, px[i + 2]!) >= 170 !== fire) px[i + 3] = 0;
  return { w: image.w, h: image.h, px };
};
const layersOf = (source: string) => { const image = png(source); return { wood: [{ tex: parted(image, false) }], fire: [{ tex: parted(image, true) }] }; };
const strings = { loose: layersOf(loosePng), drawn: layersOf(drawnPng), burning: layersOf(burningPng) } as const satisfies Record<BowString, unknown>;

/** 贴图的空间（中心为原点、上方 +Y、正面 +Z）→ 弓自己的空间。厚薄照手持模型的比例（1.35 比 0.9）压 */
const placed = (() => {
  const s = Math.SQRT1_2, grip = (0.5 - 9.5 / 24) * Math.SQRT2;
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -s, s), new THREE.Vector3(0, s, s), new THREE.Vector3(-1, 0, 0)).setPosition(0, -grip * bowScale, 0).multiply(new THREE.Matrix4().makeScale(bowScale, bowScale, bowScale / 1.5));
})();
export const RevelationBow: React.FC<{ string: BowString }> = ({ string }) => (
  <group matrix={placed} matrixAutoUpdate={false}>
    <ItemSprite layers={strings[string].wood} emissive={0.18} />
    <ItemSprite layers={strings[string].fire} emissive={0.9} shadow={false} />
  </group>
);
