// 浮雕：把实体贴图按像素推高推低（牙往外凸、嘴往里凹、眼珠鼓出来），原模型平贴的五官凑近了也有立体的边。
// 输入是「每四个顶点一张面」的几何（engine/model/基岩骨骼.ts、角色/像素箱.ts 都这样排：左上、右上、右下、左下）。
import * as THREE from 'three';
import type { Png } from '@engine/model/贴图.ts';
import { texelHex, type GlowMaterial } from './像素体.ts';

/** 这个像素推多高（像素，正 = 往外）、自发光几倍 */
export type Relief = { rise: number; glow?: number };

/** Biomancy 几张生物贴图共用的几组颜色（逐像素数出来的），按颜色认五官 */
export const fleshPalette = {
  eyeWhite: new Set([0xebe7e7, 0xd1c5c5]),
  pupil: new Set([0x5b3839, 0x492c2f]),
  bone: new Set([0xeccfb5, 0xd6b193, 0xb08d6f, 0xecc8b0, 0xdba88f, 0xb9886c, 0x976b7c, 0xae7b8d, 0xb88695]),
  maw: new Set([0x621e39, 0x6f273c, 0x401234, 0x4b1841]),
  /** 原始血肉上发紫光的小点 */
  spark: new Set([0x641379, 0x72198b, 0xc52dee]),
};

type Out = { pos: number[]; nor: number[]; uv: number[]; glow: number[]; idx: number[] };
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const push = (out: Out, corners: readonly THREE.Vector3[], normal: THREE.Vector3, uvs: readonly (readonly [number, number])[], glow: number) => {
  // 绕向不对就倒过来，双面材质靠它认正反
  a.subVectors(corners[1]!, corners[0]!);
  b.subVectors(corners[2]!, corners[0]!);
  const flip = c.crossVectors(a, b).dot(normal) < 0;
  const base = out.pos.length / 3;
  for (const i of flip ? [3, 2, 1, 0] : [0, 1, 2, 3]) {
    out.pos.push(corners[i]!.x, corners[i]!.y, corners[i]!.z);
    out.nor.push(normal.x, normal.y, normal.z);
    out.uv.push(uvs[i]![0], uvs[i]![1]);
    out.glow.push(glow);
  }
  out.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
};

/** unit：一个像素在这份几何里多长（基岩骨骼是 1，米制的像素箱是 1/16）。classify 返回 null 的像素是平的 */
export const reliefGeometry = (source: THREE.BufferGeometry, image: Png, unit: number, classify: (color: number, x: number, y: number) => Relief | null) => {
  const pos = source.getAttribute('position'), nor = source.getAttribute('normal'), uv = source.getAttribute('uv');
  const out: Out = { pos: [], nor: [], uv: [], glow: [], idx: [] };
  const vertex = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, i);
  for (let q = 0; q + 3 < pos.count; q += 4) {
    const [p0, p1, p2, p3] = [vertex(q), vertex(q + 1), vertex(q + 2), vertex(q + 3)];
    const normal = new THREE.Vector3().fromBufferAttribute(nor, q);
    const [u0, v0, u1, v1] = [uv.getX(q) * image.w, uv.getY(q) * image.h, uv.getX(q + 2) * image.w, uv.getY(q + 2) * image.h];
    const [w, h] = [Math.round(Math.abs(u1 - u0)), Math.round(Math.abs(v1 - v0))];
    const [du, dv] = [Math.sign(u1 - u0), Math.sign(v1 - v0)];
    const texel = (i: number, j: number): [number, number] => [Math.floor(Math.min(u0, u0 + du) + 0.02) + 0 + du * i, Math.floor(Math.min(v0, v0 + dv) + 0.02) + dv * j];
    const cells: (Relief | null)[] = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const [x, y] = texel(i, j);
      const color = texelHex(image, x, y);
      cells.push(color === null ? null : classify(color, x, y));
    }
    if (!w || !h || cells.every((r) => !r)) {
      push(out, [p0, p1, p2, p3], normal, [[uv.getX(q), uv.getY(q)], [uv.getX(q + 1), uv.getY(q + 1)], [uv.getX(q + 2), uv.getY(q + 2)], [uv.getX(q + 3), uv.getY(q + 3)]], 0);
      continue;
    }
    const eu = p1.clone().sub(p0).divideScalar(w), ev = p3.clone().sub(p0).divideScalar(h);
    const outward = [eu.clone().negate().normalize(), eu.clone().normalize(), ev.clone().negate().normalize(), ev.clone().normalize()];
    const riseAt = (i: number, j: number) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : (cells[j * w + i]?.rise ?? 0));
    const point = (i: number, j: number, rise: number) => p0.clone().addScaledVector(eu, i).addScaledVector(ev, j).addScaledVector(normal, rise * unit);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const rise = riseAt(i, j), glow = cells[j * w + i]?.glow ?? 0;
      const [x, y] = texel(i, j);
      const e = 0.02;
      const [ua, ub] = [(x + (du > 0 ? e : 1 - e)) / image.w, (x + (du > 0 ? 1 - e : e)) / image.w];
      const [va, vb] = [(y + (dv > 0 ? e : 1 - e)) / image.h, (y + (dv > 0 ? 1 - e : e)) / image.h];
      push(out, [point(i, j, rise), point(i + 1, j, rise), point(i + 1, j + 1, rise), point(i, j + 1, rise)], normal, [[ua, va], [ub, va], [ub, vb], [ua, vb]], glow);
      const middle: [number, number] = [(x + 0.5) / image.w, (y + 0.5) / image.h];
      const edges = [[-1, 0, i, j, i, j + 1], [1, 0, i + 1, j, i + 1, j + 1], [0, -1, i, j, i + 1, j], [0, 1, i, j + 1, i + 1, j + 1]] as const;
      edges.forEach(([di, dj, ai, aj, bi, bj], side) => {
        const beside = riseAt(i + di, j + dj);
        const outside = i + di < 0 || j + dj < 0 || i + di >= w || j + dj >= h;
        if (rise > beside + 1e-6) push(out, [point(ai, aj, beside), point(bi, bj, beside), point(bi, bj, rise), point(ai, aj, rise)], outward[side]!, [middle, middle, middle, middle], glow * 0.6);
        else if (outside && rise < -1e-6) push(out, [point(ai, aj, rise), point(bi, bj, rise), point(bi, bj, 0), point(ai, aj, 0)], outward[side]!.clone().negate(), [middle, middle, middle, middle], glow * 0.6);
      });
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  g.setAttribute('glow', new THREE.Float32BufferAttribute(out.glow, 1));
  g.setIndex(out.idx);
  return g;
};

/** 贴图上连成一片的几种颜色在几何的哪里（找眼珠）：中心、横竖两个方向（一个像素长）、朝外的方向、几个像素宽高 */
export type Spot = { center: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; normal: THREE.Vector3; w: number; h: number };
export const findSpots = (source: THREE.BufferGeometry, image: Png, colors: (color: number) => boolean): Spot[] => {
  const pos = source.getAttribute('position'), nor = source.getAttribute('normal'), uv = source.getAttribute('uv');
  const spots: Spot[] = [];
  const vertex = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, i);
  for (let q = 0; q + 3 < pos.count; q += 4) {
    const [u0, v0, u1, v1] = [uv.getX(q) * image.w, uv.getY(q) * image.h, uv.getX(q + 2) * image.w, uv.getY(q + 2) * image.h];
    const [w, h] = [Math.round(Math.abs(u1 - u0)), Math.round(Math.abs(v1 - v0))];
    if (!w || !h) continue;
    const p0 = vertex(q), eu = vertex(q + 1).sub(p0).divideScalar(w), ev = vertex(q + 3).sub(p0).divideScalar(h);
    const left = new Set<number>();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const color = texelHex(image, Math.floor(u0 + Math.sign(u1 - u0) * (i + 0.5)), Math.floor(v0 + Math.sign(v1 - v0) * (j + 0.5)));
      if (color !== null && colors(color)) left.add(j * w + i);
    }
    while (left.size) {
      const queue = [left.values().next().value!], cells: number[] = [];
      left.delete(queue[0]!);
      for (let k = queue.pop(); k !== undefined; k = queue.pop()) {
        cells.push(k);
        for (const next of [k % w ? k - 1 : -1, k % w < w - 1 ? k + 1 : -1, k - w, k + w]) if (left.delete(next)) queue.push(next);
      }
      const [is, js] = [cells.map((k) => k % w), cells.map((k) => Math.floor(k / w))];
      const [i0, i1, j0, j1] = [Math.min(...is), Math.max(...is) + 1, Math.min(...js), Math.max(...js) + 1];
      // 两三个像素的碎点不是眼睛
      if (cells.length < 5) continue;
      spots.push({ center: p0.clone().addScaledVector(eu, (i0 + i1) / 2).addScaledVector(ev, (j0 + j1) / 2), u: eu.clone(), v: ev.clone(), normal: new THREE.Vector3().fromBufferAttribute(nor, q), w: i1 - i0, h: j1 - j0 });
    }
  }
  return spots;
};
/** 把几种颜色换成一种（眼珠子挪走，留下眼白） */
export const repaint = (image: Png, from: ReadonlySet<number>, to: number): Png => {
  const px = new Uint8Array(image.px);
  for (let i = 0; i < px.length; i += 4) if (from.has((px[i]! << 16) | (px[i + 1]! << 8) | px[i + 2]!)) px.set([to >> 16, (to >> 8) & 255, to & 255], i);
  return { ...image, px };
};

/** 贴图皮肤：贴图受光，几何里带 glow 的像素再自己发光（眼睛、喉咙）；没有 glow 的几何也能用，当 0 */
export const makeSkinMaterial = (map: THREE.Texture): GlowMaterial => {
  const glow = { value: 0 }, tint = { value: new THREE.Vector4(1, 1, 1, 0) };
  const material = new THREE.MeshStandardMaterial({ map, roughness: 1, alphaTest: 0.5, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.skinGlow = glow;
    shader.uniforms.skinTint = tint;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vSkinGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSkinGlow = glow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSkinGlow;\nuniform float skinGlow;\nuniform vec4 skinTint;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += mix( diffuseColor.rgb, skinTint.rgb, skinTint.a ) * vSkinGlow * skinGlow;\n  diffuseColor.rgb *= 1.0 - 0.9 * clamp( vSkinGlow * skinGlow, 0.0, 1.0 );');
  };
  material.customProgramCacheKey = () => '生物-贴图皮肤';
  return { material, glow, tint };
};
/** 眼睛的红：线性颜色，乘上亮度后才超过 1 */
export const eyeRed = new THREE.Vector4(1, 0.035, 0.02, 1);
