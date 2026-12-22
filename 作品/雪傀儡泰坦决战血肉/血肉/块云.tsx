// 一大群方块：一个实例网格，每帧由 write 把每一块的位置、大小、贴图、染色、结霜、发光写进去。触手、眼皮、碎块、酸液这类会动的都用它。
// write 是时间的纯函数，在渲染时同步跑完，出帧顺序不影响画面。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { bakedMaterial, blockMaterial, tileIndex, type Rgb, type TileName } from './料.ts';

const cube = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1);
  // three 的方盒 uv 朝上是 v = 1，贴图第一行在上，翻过来
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  return g;
})();

export type BlockLook = {
  tile: TileName;
  tint: Rgb;
  /** 自发光：乘在这块自己的颜色上，大于 1 会泛光 */
  glow?: number;
  /** 结霜 0～1 */
  frost?: number;
  /** 每块一个 0～1 的固定数：错开花纹、霜的先后 */
  seed?: number;
  /** 一张贴图铺几米，默认正好铺满这一块最短的边 */
  tileM?: number;
};
/** 放一块：frame 是它的位置和朝向（盒子中心），size 是三边长 */
export type PutBlock = (frame: THREE.Matrix4, size: readonly [number, number, number], look: BlockLook) => void;

export type BlockBuffer = { mesh: THREE.InstancedMesh; begin: () => void; put: PutBlock; end: () => void };

export const createBlocks = (capacity: number, material: THREE.Material = blockMaterial()): BlockBuffer => {
  // 顶点缓冲每份自己带：共用的话，一个镜头卸载时会把别人还在画的缓冲一起删掉
  const geometry = cube.clone();
  const tile = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
  const fx = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  geometry.setAttribute('aTile', tile);
  geometry.setAttribute('aFx', fx);
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  const color = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  mesh.instanceColor = color;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const m = mesh.instanceMatrix.array as Float32Array;
  const c = color.array as Float32Array, t = tile.array as Float32Array, f = fx.array as Float32Array;
  let n = 0;
  return {
    mesh,
    begin: () => {
      n = 0;
    },
    put: (frame, size, look) => {
      if (n >= capacity) throw new Error(`块云：放不下，容量 ${capacity}`);
      const e = frame.elements, o = n * 16;
      for (let axis = 0; axis < 3; axis++) for (let k = 0; k < 3; k++) m[o + axis * 4 + k] = e[axis * 4 + k]! * size[axis]!;
      m[o + 3] = m[o + 7] = m[o + 11] = 0;
      m[o + 12] = e[12]!;
      m[o + 13] = e[13]!;
      m[o + 14] = e[14]!;
      m[o + 15] = 1;
      c.set(look.tint, n * 3);
      t[n] = tileIndex[look.tile];
      f[n * 4] = look.frost ?? 0;
      f[n * 4 + 1] = look.glow ?? 0;
      f[n * 4 + 2] = look.seed ?? 0;
      f[n * 4 + 3] = look.tileM ?? Math.min(size[0], size[1], size[2]);
      n++;
    },
    end: () => {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = color.needsUpdate = tile.needsUpdate = fx.needsUpdate = true;
    },
  };
};

export const BlockCloud: React.FC<{
  capacity: number;
  write: (put: PutBlock) => void;
  /** 给了就只在它变的时候重写（不动的东西） */
  still?: unknown;
  castShadow?: boolean;
}> = ({ capacity, write, still, castShadow = true }) => {
  const state = useMemo(() => ({ buffer: createBlocks(capacity), last: Symbol() as unknown }), [capacity]);
  useEffect(() => () => {
    state.buffer.mesh.geometry.dispose();
    state.buffer.mesh.dispose();
  }, [state]);
  if (still === undefined || state.last !== still) {
    state.buffer.begin();
    write(state.buffer.put);
    state.buffer.end();
    state.last = still;
  }
  state.buffer.mesh.castShadow = castShadow;
  return <primitive object={state.buffer.mesh} />;
};

/** 放一件：frame 带大小；frost 结霜 0～1；tint 乘在烘好的颜色上 */
export type PutProp = (frame: THREE.Matrix4, options?: { frost?: number; seed?: number; tint?: Rgb }) => void;
const white: Rgb = [1, 1, 1];

/** 一大群同样的小件（獠牙、骨刺、吸盘）：几何是 盒子.ts 的 bakeBoxes 烘好的，每帧写每一件的位置、大小、结霜 */
export const PropCloud: React.FC<{ geometry: THREE.BufferGeometry; capacity: number; write: (put: PutProp) => void; castShadow?: boolean }> = ({ geometry, capacity, write, castShadow = true }) => {
  const state = useMemo(() => {
    const own = geometry.clone();
    const each = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
    own.setAttribute('aEach', each);
    const mesh = new THREE.InstancedMesh(own, bakedMaterial(), capacity);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return { mesh, each };
  }, [geometry, capacity]);
  useEffect(() => () => {
    state.mesh.geometry.dispose();
    state.mesh.dispose();
  }, [state]);
  let n = 0;
  write((frame, { frost = 0, seed = 0, tint = white } = {}) => {
    if (n >= capacity) throw new Error(`小件云：放不下，容量 ${capacity}`);
    state.mesh.setMatrixAt(n, frame);
    state.mesh.instanceColor!.array.set(tint, n * 3);
    state.each.array.set([frost, seed], n * 2);
    n++;
  });
  state.mesh.count = n;
  state.mesh.castShadow = castShadow;
  state.mesh.instanceMatrix.needsUpdate = state.mesh.instanceColor!.needsUpdate = state.each.needsUpdate = true;
  return <primitive object={state.mesh} />;
};
