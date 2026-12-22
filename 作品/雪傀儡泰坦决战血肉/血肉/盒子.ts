// 把一串大小、朝向、贴图、染色各不相同的盒子烘成一个几何：獠牙、骨刺、肋骨、吸盘这类形状固定的小件，一件一次绘制，也能再做成实例。
// 每个盒子一种颜色，颜色一节节跳着变（牙根血红 → 粉 → 骨白），不抹成渐变。
import * as THREE from 'three';
import { lerp, rad } from '@engine/core/数学.ts';
import { greyTint, mixRgb, tileIndex, type Rgb, type TileName } from './料.ts';

export type BakedBox = {
  /** 盒子中心的位置和朝向 */
  frame: THREE.Matrix4;
  size: readonly [number, number, number];
  tile: TileName;
  tint: Rgb;
  glow?: number;
  frost?: number;
  seed?: number;
  /** 一张贴图铺几米 */
  tileM: number;
};

// 六个面：法线轴、朝哪边、面的宽轴和高轴（从外面看，左上角起顺时针）
const faces = [
  { n: 0, s: 1, u: 1, v: 2, du: 1 },
  { n: 0, s: -1, u: 1, v: 2, du: -1 },
  { n: 1, s: 1, u: 0, v: 2, du: -1 },
  { n: 1, s: -1, u: 0, v: 2, du: 1 },
  { n: 2, s: 1, u: 0, v: 1, du: 1 },
  { n: 2, s: -1, u: 0, v: 1, du: -1 },
] as const;

export const bakeBoxes = (boxes: readonly BakedBox[]): THREE.BufferGeometry => {
  const verts = boxes.length * 24;
  const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), uv = new Float32Array(verts * 2), col = new Float32Array(verts * 3);
  const tile = new Float32Array(verts), fx = new Float32Array(verts * 4), face = new Float32Array(verts * 4);
  const idx: number[] = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  let k = 0;
  boxes.forEach((box, i) => {
    const half = box.size.map((x) => x / 2) as [number, number, number];
    for (const f of faces) {
      const base = k;
      const w = box.size[f.u]! / box.tileM, h = box.size[f.v]! / box.tileM;
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
        const local: [number, number, number] = [0, 0, 0];
        local[f.n] = f.s * half[f.n]!;
        local[f.u] = f.du * (a * 2 - 1) * half[f.u]!;
        local[f.v] = (1 - b * 2) * half[f.v]!;
        p.set(...local).applyMatrix4(box.frame).toArray(pos, k * 3);
        n.set(f.n === 0 ? f.s : 0, f.n === 1 ? f.s : 0, f.n === 2 ? f.s : 0).transformDirection(box.frame).toArray(nor, k * 3);
        uv.set([a, b], k * 2);
        col.set(box.tint, k * 3);
        tile[k] = tileIndex[box.tile];
        fx.set([box.frost ?? 0, box.glow ?? 0, box.seed ?? (i * 0.6180339) % 1, box.tileM], k * 4);
        face.set([a * w, b * h, w, h], k * 4);
        k++;
      }
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aTile', new THREE.BufferAttribute(tile, 1));
  g.setAttribute('aFx', new THREE.BufferAttribute(fx, 4));
  g.setAttribute('aFace', new THREE.BufferAttribute(face, 4));
  g.setIndex(idx);
  return g;
};

/** 从 stops（位置 0～1、颜色）里取一段段跳变的颜色 */
export const rampTint = (stops: readonly (readonly [number, string])[], t: number): Rgb => {
  let i = 1;
  while (i < stops.length - 1 && stops[i]![0] < t) i++;
  const [t0, c0] = stops[i - 1]!, [t1, c1] = stops[i]!;
  return mixRgb(greyTint(c0), greyTint(c1), Math.min(1, Math.max(0, (t - t0) / Math.max(t1 - t0, 1e-6))));
};

/** 温床的獠牙：牙根泡在血里，中段粉，牙尖骨白 */
export const fangRamp = [[0, '#5d1024'], [0.16, '#a8405a'], [0.36, '#dc93a2'], [0.62, '#f6d3d0'], [1, '#fff6ea']] as const;
/** 骨刺、肋骨：牙根一点血，很快就是骨白 */
export const boneRamp = [[0, '#6b1020'], [0.14, '#b5705c'], [0.3, '#dcc4a0'], [0.7, '#f1e4c8'], [1, '#fffaf0']] as const;

export type FangShape = {
  length: number;
  /** 牙根粗（米） */
  width: number;
  /** 从根到尖一共弯多少度，往局部 −y 弯 */
  bend: number;
  /** 几节 */
  steps: number;
  ramp?: readonly (readonly [number, string])[];
  /** 尖头粗是牙根的几成 */
  tip?: number;
  seed?: number;
  /** 粗细怎么收：stair 分五档（獠牙），even 一节节匀着收、左右错着（骨刺：直的分档会像高楼） */
  taper?: 'stair' | 'even';
  /** 牙尖自己带的一点亮：红光、夜里牙也还是白的，轮廓认得出来 */
  gleam?: number;
};

/** 一颗獠牙的盒子：根在原点，往 +z 长、往 −y 弯。粗细分五档，一颗牙身上只有四道台阶：档多了每节都描一圈边，近看全是横纹 */
export const fangBoxes = ({ length, width, bend, steps, ramp = fangRamp, tip = 0.12, seed = 0, gleam = 0.2, taper = 'stair' }: FangShape): BakedBox[] => {
  const out: BakedBox[] = [];
  const at = new THREE.Vector3();
  const step = length / steps;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps, a = rad(bend) * ((i + 0.5) / steps) ** 1.15;
    const dir = new THREE.Vector3(0, -Math.sin(a), Math.cos(a));
    const w = width * (taper === 'even' ? lerp(1, tip, t ** 0.9) : lerp(tip, 1, t < 0.3 ? 1 : t < 0.55 ? 0.76 : t < 0.77 ? 0.5 : t < 0.91 ? 0.24 : 0));
    const center = at.clone().addScaledVector(dir, step / 2);
    at.addScaledVector(dir, step);
    const frame = new THREE.Matrix4().makeRotationX(a);
    if (taper === 'even') {
      frame.multiply(new THREE.Matrix4().makeRotationZ(rad((i % 2 ? 1 : -1) * 7)));
      center.x += (i % 2 ? 1 : -1) * w * 0.05;
    }
    frame.setPosition(center);
    // 弯的牙相邻两节侧面正好共面，会花：一节比一节窄一丝
    out.push({ frame, size: [w * (1 - i * 0.012), w * 0.88, step * 1.16], tile: 'boneGrey', tint: rampTint(ramp, t), glow: gleam * t, tileM: Math.max(width * 0.62, 0.05), seed: (seed + i * 0.37) % 1 });
  }
  return out;
};

/** 摆一颗牙、一根刺用的架子：根在 at、往 dir 长、往 bendTo 那边弯 */
export const standFrame = (at: THREE.Vector3, dir: THREE.Vector3, bendTo: THREE.Vector3, out = new THREE.Matrix4()) => {
  const z = dir.clone().normalize(), y = bendTo.clone().negate().addScaledVector(z, bendTo.dot(z)).normalize();
  return out.makeBasis(new THREE.Vector3().crossVectors(y, z), y, z).setPosition(at);
};
