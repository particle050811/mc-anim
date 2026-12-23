// 亚波伦换嘴型时贴在脸上的那一小片（亚波伦嘴型.ts 按格子画的），挂在头的骨骼上。平时那条线照模型自己的，不画。
import React from 'react';
import * as THREE from 'three';
import type { HerMouth } from './亚波伦表情.ts';
import { mouthArt, mouthCell, mouthCenter, type MouthArt } from './亚波伦嘴型.ts';

// 和脸一样受光、受影子，帽檐的阴影里不会亮出来一块
const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
/** 头的骨骼坐标：X 往她右手边、正面 −Z，单位像素 */
const buildMouth = ({ wide, high, drop, at }: MouthArt) => {
  const position: number[] = [], color: number[] = [], normal: number[] = [], index: number[] = [], paint = new THREE.Color(), [cx, cy, z] = mouthCenter;
  for (let row = 0; row < high; row++) for (let col = 0; col < wide; col++) {
    const hex = at(col, row);
    if (hex === null) continue;
    const right = cx + (wide / 2 - col) * mouthCell, left = right - mouthCell, top = cy + (high / 2 - row - drop) * mouthCell, bottom = top - mouthCell, base = position.length / 3;
    position.push(right, top, z, left, top, z, left, bottom, z, right, bottom, z);
    paint.setHex(hex);
    for (let i = 0; i < 4; i++) { color.push(paint.r, paint.g, paint.b); normal.push(0, 0, -1); }
    index.push(base, base + 3, base + 2, base, base + 2, base + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
};
const mouths = Object.fromEntries(Object.entries(mouthArt).map(([name, art]) => { const geometry = buildMouth(art); return [name, { Head: <mesh geometry={geometry} material={skin} receiveShadow /> }]; })) as unknown as Record<Exclude<HerMouth, 'line'>, Record<string, React.ReactNode>>;
/** 挂到骨骼上的东西，摊给 <GirlYaBoLun attach /> */
export const mouthAttach = (mouth: HerMouth): Record<string, React.ReactNode> | undefined => (mouth === 'line' ? undefined : mouths[mouth]);
