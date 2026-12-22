// 方块冰锥：十几到二十几米长的一束冰柱，截面和收尖都是一格格的台阶，蓝冰做芯、冰和浮冰在外，根部挂霜。
// 一根是一整块体素网格（尖在原点、身子往 −z 伸），几种样子各建一次，悬着、扎着、从地里刺出来都只摆矩阵。
// 用法：IceRing 绕着一个中心悬一圈、尖朝目标、能后缩蓄力；IceHits 扎在一组「位置加方向」上，根部炸冰花、往外爬霜；IceRows 从地里一排排刺出来。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, mulberry32, rad, smoothstep, type Rng } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { sway } from '../手书/摆动.ts';
import { Ink } from '../手书/画布.tsx';
import { iceMaterial, ownIceMaterial } from './材质.ts';
import { makeVoxels, putTile, tileAt, tiles, voxelGeometry, type Voxels } from './体素.ts';

/** 往格子里插一根收尖的冰柱：from 是根部格坐标，dir 单位向量，long 格长，wide 根部半宽（格）。一根柱子里各条长短不齐，尖上就是台阶 */
export const plantSpike = (v: Voxels, from: V3, dir: V3, long: number, wide: number, r: Rng, tileOf: (along: number, off: number) => number = () => tiles.packed) => {
  const seed = Math.floor(r() * 1e6);
  // 横截面的两根轴
  const up: V3 = Math.abs(dir[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const s0 = cross(dir, up), l = Math.hypot(...s0);
  const side: V3 = [s0[0] / l, s0[1] / l, s0[2] / l], lift = cross(side, dir);
  const reach = Math.ceil(wide + 1);
  for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) {
    // 八角截面，边上每条随机缩一点
    const off = Math.max(Math.abs(a), Math.abs(b), (Math.abs(a) + Math.abs(b)) * 0.72);
    if (off > wide) continue;
    const uneven = hash2(a + 40, b + 40, seed);
    const tip = long * (1 - (off / (wide + 0.6)) ** 1.15) - uneven * long * 0.10 * (off > 0 ? 1 : 0);
    const start = off > wide - 1 ? -uneven * 2 : -2;
    for (let t = start; t < tip; t += 0.5) {
      const p = [0, 1, 2].map((i) => Math.floor(from[i]! + dir[i]! * t + side[i]! * a + lift[i]! * b)) as V3;
      if (!tileAt(v, ...p)) putTile(v, ...p, tileOf(t / long, off / Math.max(wide, 1)));
    }
  }
};

export type IcicleShape = { long: number; wide: number; seed: number };
/** 一根冰锥（尖在原点，身子往 −z）。主柱外面贴两三根短的，像一簇晶体；根部断口参差、挂霜 */
export const icicleGeometry = ({ long, wide, seed }: IcicleShape) => {
  const r = mulberry32(seed);
  const half = Math.ceil(wide) + 6, n = half * 2 + 1;
  const v = makeVoxels(n, n, long + 4, [-half - 0.5, -half - 0.5, -long - 3]);
  const c = half;
  const rootAt = 3;
  const tile = (i: number, j: number, k: number) => {
    const root = 1 - (k - rootAt) / long;
    const h = hash2(i * 3 + 1, j * 5 + 2, seed), band = hash2(Math.floor((k + h * 9) / 5), i * 7 + j * 13, seed + 1);
    if (root > 0.80 + 0.14 * h) return h > 0.5 ? tiles.frost : tiles.snow;
    if (root > 0.70 && band > 0.72) return tiles.frost;
    const off = Math.max(Math.abs(i - c), Math.abs(j - c)) / Math.max(wide, 1);
    if (off < 0.35) return band > 0.4 ? tiles.blue : tiles.ice;
    return band > 0.68 ? tiles.blue : band > 0.34 ? tiles.packed : tiles.ice;
  };
  // 主柱：根部窄一点，三成处最粗，再收到一格
  const thick = (z: number, extra: number) => {
    const t = z / long;
    return (wide + 0.45) * Math.min(1, lerp(0.62, 1, smoothstep(0, 0.22, t))) * (1 - smoothstep(0.26, 1.02, t) * 0.96) + extra;
  };
  for (let k = 0; k < long; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [a, b] = [Math.abs(i - c), Math.abs(j - c)];
    const off = Math.max(a, b, (a + b) * 0.74);
    const uneven = hash2(i, j, seed + 7) * 0.55 * (off > 0.5 ? 1 : 0);
    if (k < hash2(i, j, seed + 3) * 3.4 && off > 0.5) continue;
    if (off <= thick(k + uneven * 5, 0) - uneven * 0.5) putTile(v, i, j, k + rootAt, tile(i, j, k + rootAt));
  }
  // 贴身的短柱：从根部长出来，和主柱几乎平行，尖稍稍朝外
  const turn = r() * Math.PI * 2;
  const buds = wide >= 2 ? 4 : 2;
  for (let s = 0; s < buds; s++) {
    const angle = turn + (s / buds) * Math.PI * 2 + (r() - 0.5) * 0.7, lean = 0.10 + 0.16 * r();
    const dir: V3 = [Math.cos(angle) * lean, Math.sin(angle) * lean, 1];
    const l = Math.hypot(...dir);
    const from: V3 = [c + 0.5 + Math.cos(angle) * wide * 0.85, c + 0.5 + Math.sin(angle) * wide * 0.85, rootAt + 1 + r() * long * 0.10];
    const size = long * (0.26 + 0.26 * r());
    plantSpike(v, from, [dir[0] / l, dir[1] / l, dir[2] / l], size, Math.max(0.9, wide * 0.42), r, (along) => (along < 0.12 ? tiles.frost : r() > 0.5 ? tiles.packed : tiles.ice));
  }
  return voxelGeometry(v, {
    spin: false,
    seed,
    // 尖和芯透光多，根上被霜盖住
    glow: (i, j, k) => {
      const t = (k - rootAt) / long;
      const off = Math.max(Math.abs(i - c), Math.abs(j - c)) / Math.max(wide, 1);
      return 0.22 + 0.62 * smoothstep(0.35, 1, t) + 0.25 * (1 - clamp01(off));
    },
  });
};

/** 几种长短粗细，挑着用 */
export const icicleShapes: readonly IcicleShape[] = [
  { long: 26, wide: 3, seed: 11 },
  { long: 21, wide: 3, seed: 29 },
  { long: 18, wide: 2, seed: 43 },
  { long: 23, wide: 2, seed: 57 },
  { long: 14, wide: 2, seed: 71 },
];
const built = new Map<number, THREE.BufferGeometry>();
const shapeGeometry = (i: number) => {
  let g = built.get(i);
  if (!g) built.set(i, (g = icicleGeometry(icicleShapes[i]!)));
  return g;
};

const zAxis = new THREE.Vector3(0, 0, 1);
/** 尖落在 tip、朝 dir 的摆法。roll 绕自己的轴转（度） */
export const icicleMatrix = (tip: V3, dir: V3, scale: number, roll = 0, out = new THREE.Matrix4()) => {
  const q = new THREE.Quaternion().setFromUnitVectors(zAxis, new THREE.Vector3(...dir).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(zAxis, rad(roll)));
  return out.compose(new THREE.Vector3(...tip), q, new THREE.Vector3(scale, scale, scale));
};

export type IciclePlace = { shape: number; tip: V3; dir: V3; scale: number; roll?: number };
/** 一批冰锥：同一种样子合进一个 InstancedMesh */
export const Icicles: React.FC<{ places: readonly IciclePlace[]; glow?: number; id?: number; reach?: number }> = ({ places, glow = 1, id = 20, reach = 6 }) => {
  const strength = useMemo(() => ({ value: 1 }), []);
  strength.value = glow;
  const material = useMemo(() => ownIceMaterial(strength), [strength]);
  const byShape = new Map<number, IciclePlace[]>();
  for (const p of places) byShape.set(p.shape, [...(byShape.get(p.shape) ?? []), p]);
  return (
    <Ink id={id} weight={1} reach={reach} unit={1.5}>
      {[...byShape].map(([shape, group]) => (
        <instancedMesh
          key={`${shape}-${group.length}`}
          args={[shapeGeometry(shape), material, group.length]}
          frustumCulled={false}
          castShadow
          receiveShadow
          ref={(mesh) => {
            if (!mesh) return;
            group.forEach((p, i) => mesh.setMatrixAt(i, icicleMatrix(p.tip, p.dir, p.scale, p.roll)));
            mesh.instanceMatrix.needsUpdate = true;
          }}
        />
      ))}
    </Ink>
  );
};

const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

export type IceRingProps = {
  /** 悬在谁周围 */
  center: V3;
  /** 尖朝哪一点 */
  aim: V3;
  /** 全片秒，起伏跟着拍子 */
  film: number;
  /** 离中心多远（米），圈是横向扁一点的椭圆 */
  radius?: number;
  count?: number;
  /** 一齐后缩 0～1 */
  pull?: number;
  /** 出现 0～1：从中心长出来 */
  grow?: number;
  seed?: number;
  id?: number;
};
/** 一圈悬着的冰锥，尖都朝 aim；随拍上下起伏，pull 往后缩、越缩越亮 */
export const IceRing: React.FC<IceRingProps> = ({ center, aim, film, radius = 30, count = 14, pull = 0, grow = 1, seed = 3, id }) => {
  const layout = useMemo(() => {
    const r = mulberry32(seed);
    return Array.from({ length: count }, (_, i) => ({
      angle: ((i + 0.5) / count) * Math.PI * 2 + (r() - 0.5) * 0.22,
      far: 0.82 + 0.42 * r(),
      along: (r() - 0.5) * 22,
      shape: Math.floor(r() * icicleShapes.length),
      scale: 0.9 + 0.4 * r(),
      roll: r() * 360,
      delay: r() * 0.09,
      flip: i % 2 === 1,
    }));
  }, [count, seed]);
  const axis = unit(add(aim, center, -1));
  const side = unit([-axis[1], axis[0], 0]);
  const lift: V3 = [side[1] * axis[2] - side[2] * axis[1], side[2] * axis[0] - side[0] * axis[2], side[0] * axis[1] - side[1] * axis[0]].map((x) => -x) as V3;
  const up = lift[2] < 0 ? (lift.map((x) => -x) as V3) : lift;
  const places = layout.map((p): IciclePlace => {
    const bob = sway(film, { delay: p.delay, flip: p.flip }) * 1.1;
    const out = radius * p.far * (0.35 + 0.65 * easeOutCubic(grow));
    let at = add(add(center, side, Math.cos(p.angle) * out * 0.92), up, Math.sin(p.angle) * out + bob);
    const long = icicleShapes[p.shape]!.long * p.scale;
    const dir = unit(add(aim, at, -1));
    // 尖在圈前面半根的地方；后缩时整根往回拉
    at = add(at, dir, p.along + long * 0.5 - pull * (9 + 5 * p.far));
    return { shape: p.shape, tip: at, dir, scale: p.scale * smoothstep(0, 0.6, grow), roll: p.roll };
  });
  return <Icicles places={places} glow={1 + pull * 1.3} {...(id ? { id } : {})} />;
};
