// 两样摆东西的部件：Swarm 一大群小方块（触须、孢子、飞溅），BlockPile 一堆真方块（布景用）。
// Swarm 只有一个 InstancedMesh，每次渲染按时间重写位置、大小、颜色：同一秒永远一样，不逐帧随机。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { assemblyMeshes, type PlacedBlock } from '@engine/model/方块拼搭.tsx';
import { plainGlowMaterial } from './像素体.ts';

/** at 方块中心（米），size 边长，color 线性颜色（new THREE.Color('#…') 就是），glow 自发光倍数（只对 solid 有用） */
export type Put = (at: readonly number[], size: number | readonly number[], color: THREE.Color, turn?: THREE.Quaternion | null, glow?: number) => void;
export type SwarmProps = {
  /** 最多几块，写多了的不画 */
  max: number;
  /** solid 受光、有描边和影子；light 自己发亮、有描边；float 半透明、画在景深之后、不描边（光点、雪、烟）；add 同 float 但叠亮 */
  kind?: 'solid' | 'light' | 'float' | 'add';
  opacity?: number;
  shadow?: boolean;
  write: (put: Put) => void;
};

const flatMaterials = new Map<string, THREE.MeshBasicMaterial>();
const flatMaterial = (kind: 'light' | 'float' | 'add', opacity: number) => {
  const key = `${kind}|${opacity}`;
  let m = flatMaterials.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: kind !== 'light', opacity, depthWrite: kind === 'light', ...(kind === 'add' ? { blending: THREE.AdditiveBlending } : {}) });
    flatMaterials.set(key, m);
  }
  return m;
};

const at = new THREE.Vector3(), scale = new THREE.Vector3(), matrix = new THREE.Matrix4(), straight = new THREE.Quaternion();
export const Swarm: React.FC<SwarmProps> = ({ max, kind = 'solid', opacity = 1, shadow = false, write }) => {
  const { mesh, glow } = useMemo(() => {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(1), 3));
    const glowAttribute = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    geometry.setAttribute('glow', glowAttribute);
    const made = new THREE.InstancedMesh(geometry, kind === 'solid' ? plainGlowMaterial() : flatMaterial(kind, opacity), max);
    made.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    made.frustumCulled = false;
    return { mesh: made, glow: glowAttribute };
  }, [max, kind, opacity]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      mesh.dispose();
    },
    [mesh],
  );
  mesh.castShadow = shadow;
  mesh.receiveShadow = kind === 'solid';
  let count = 0;
  write((p, size, color, turn, shine = 0) => {
    if (count >= max) return;
    const [sx, sy, sz] = typeof size === 'number' ? [size, size, size] : size;
    if (sx! <= 0 || sy! <= 0 || sz! <= 0) return;
    mesh.setMatrixAt(count, matrix.compose(at.set(p[0]!, p[1]!, p[2]!), turn ?? straight, scale.set(sx!, sy!, sz!)));
    mesh.instanceColor!.setXYZ(count, color.r, color.g, color.b);
    glow.setX(count, shine);
    count++;
  });
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor!.needsUpdate = true;
  glow.needsUpdate = true;
  return <primitive object={mesh} />;
};

export type SplashProps = {
  at: V3;
  /** 溅起来以后几秒 */
  sec: number;
  count?: number;
  /** 往哪边溅（不用是单位向量），wide 是散得多开 */
  dir?: V3;
  wide?: number;
  /** 米每秒、米 */
  speed?: readonly [number, number];
  size?: readonly [number, number];
  gravity?: number;
  /** 落到多高的地上：碎块掉到这里停住，再缩没 */
  floor?: number;
  life?: number;
  colors: readonly THREE.Color[];
  /** 从多大一圈里出来（米） */
  from?: number;
  seed?: number;
  kind?: 'solid' | 'light';
};
const spinAxis = new THREE.Vector3(), spin = new THREE.Quaternion();
/** 一把碎块：先快后慢地飞出去，掉到地上停一下 */
export const Splash: React.FC<SplashProps> = ({ at: origin, sec, count = 40, dir = [0, 0, 1], wide = 0.8, speed = [1.5, 5], size = [0.03, 0.12], gravity = 11, floor = -Infinity, life = 0.8, colors, from = 0.1, seed = 1, kind = 'solid' }) => {
  if (sec < 0 || sec > life) return null;
  const long = Math.hypot(...dir) || 1;
  return (
    <Swarm
      max={count}
      kind={kind}
      write={(put) => {
        for (let i = 0; i < count; i++) {
          const r = (k: number) => hash2(i, seed * 61, k);
          const own = life * (0.55 + 0.45 * r(1));
          if (sec > own) continue;
          const v = [0, 1, 2].map((c) => (dir[c]! / long + (r(2 + c) * 2 - 1) * wide) * lerp(speed[0], speed[1], r(5)));
          const gone = (1 - Math.exp(-2.4 * sec)) / 2.4, s = lerp(size[0], size[1], r(6) ** 2);
          const z = origin[2] + v[2]! * gone - 0.5 * gravity * sec * sec;
          spinAxis.set(r(7) - 0.5, r(8) - 0.5, r(9) - 0.5).normalize();
          put(
            [origin[0] + (r(10) - 0.5) * 2 * from + v[0]! * gone, origin[1] + (r(11) - 0.5) * 2 * from + v[1]! * gone, Math.max(z, floor + s / 2)],
            s * clamp01((own - sec) / (0.3 * life)),
            colors[Math.floor(r(12) * colors.length)]!,
            spin.setFromAxisAngle(spinAxis, 6 * r(13) + (z > floor + s / 2 ? 9 * sec : 0)),
          );
        }
      }}
    />
  );
};

/** 真方块堆：blocks 要各次渲染同一个数组（useMemo 或模块常量） */
export const BlockPile: React.FC<{ blocks: readonly PlacedBlock[]; origin?: V3; castShadow?: boolean }> = ({ blocks, origin, castShadow = true }) => {
  const meshes = useMemo(() => {
    const made = assemblyMeshes(blocks, origin ? { origin } : {});
    for (const mesh of made) mesh.receiveShadow = true;
    return made;
  }, [blocks, origin?.[0], origin?.[1], origin?.[2]]);
  useEffect(() => () => meshes.forEach((mesh) => mesh.geometry.dispose()), [meshes]);
  for (const mesh of meshes) mesh.castShadow = castShadow;
  return (
    <>
      {meshes.map((mesh) => (
        <primitive key={mesh.name} object={mesh} />
      ))}
    </>
  );
};

export type Area = readonly [x0: number, y0: number, x1: number, y1: number];
/** 高度图 → 露在外面的方块。top(i, j) 是那一格顶面的高度（整数），给 null 就空着；block 按格子和「离顶面第几层」挑方块 */
export const columnBlocks = (area: Area, top: (i: number, j: number) => number | null, block: (i: number, j: number, k: number, below: number) => string, floor = -6): PlacedBlock[] => {
  const out: PlacedBlock[] = [];
  for (let i = area[0]; i < area[2]; i++) for (let j = area[1]; j < area[3]; j++) {
    const h = top(i, j);
    if (h === null) continue;
    const sides = [top(i + 1, j), top(i - 1, j), top(i, j + 1), top(i, j - 1)].map((v) => v ?? floor);
    const bottom = Math.max(floor, Math.min(h - 1, ...sides));
    for (let k = h - 1; k >= bottom; k--) out.push({ state: block(i, j, k, h - 1 - k), 位: [i, j, k] });
  }
  return out;
};
