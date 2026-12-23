// 地面上的黑曜石柱 `Pillars`：升起、连紫线、挨刀、碎成块、留下断桩和满地碎块。数据在 柱群项.ts。放在场景坐标那层。
// 柱身照诡厄巫法的方盒（14×50×14 像素，见 物品/黑曜石柱.tsx）切成小块，每块带自己那片贴图；碎块的路线是时间的纯函数：抛出去、落地弹一下、躺住，一直留到这一场完。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, mulberry32 } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import stoneTexture from 'asset:贴图/法术/黑曜石巨柱/obsidian_monolith';
import glowTexture from 'asset:贴图/法术/黑曜石巨柱/obsidian_monolith_glow';
import crackTexture from 'asset:贴图/法术/黑曜石巨柱/obsidian_monolith_crack_3';
import { MonolithLink } from '../物品/黑曜石柱.tsx';
import { risenAt, type Pillar } from './柱群项.ts';

const px = 1 / 16, wide = 14, tall = 50;
/** 横着切两刀、竖着切九刀；像素数加起来是整根 */
const cols = [0, 5, 10, 14] as const, rows = [0, 5, 11, 16, 22, 28, 33, 39, 44, 50] as const;
type Chunk = { lo: V3; hi: V3; col: readonly [number, number]; row: number };
const chunks: readonly Chunk[] = rows.slice(1).flatMap((z1, r) => cols.slice(1).flatMap((y1, j) => cols.slice(1).map((x1, i): Chunk => ({ lo: [cols[i]! - 7, cols[j]! - 7, rows[r]!], hi: [x1 - 7, y1 - 7, z1], col: [i, j], row: r }))));
/** 一块六个面：顶点（像素）、贴图坐标。外面那几面照整根的展开取，里面的断面借柱身中间一片 */
const faces = (c: Chunk) => {
  const [x0, y0, z0] = c.lo, [x1, y1, z1] = c.hi, side = (u0: number, u1: number, v0: number, v1: number) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  const v = (z: number) => 64 - z, inner = side(18, 18 + (x1 - x0), 40, 40 + Math.min(10, z1 - z0));
  return [
    { p: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], n: [0, -1, 0], uv: y0 === -7 ? side(21 + x0, 21 + x1, v(z0), v(z1)) : inner },
    { p: [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], n: [0, 1, 0], uv: y1 === 7 ? side(49 - x1, 49 - x0, v(z0), v(z1)) : inner },
    { p: [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], n: [-1, 0, 0], uv: x0 === -7 ? side(7 - y1, 7 - y0, v(z0), v(z1)) : inner },
    { p: [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], n: [1, 0, 0], uv: x1 === 7 ? side(35 + y0, 35 + y1, v(z0), v(z1)) : inner },
    { p: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], n: [0, 0, 1], uv: z1 === tall ? side(21 + x0, 21 + x1, 7 - y0, 7 - y1) : inner },
    { p: [[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]], n: [0, 0, -1], uv: inner },
  ];
};
const shape = chunks.map(faces);
const vertsPer = 36;

/** 断口：各块从哪一层起掉下来。slice 斜着切，别的参差不齐 */
const cutRow = (p: Pillar, c: Chunk, rand: number) => (p.style === 'slice' ? 3.2 + (c.col[0] - 1) * 0.9 + (c.col[1] - 1) * 0.5 : p.style === 'topple' ? 0.4 + rand * 0.8 : p.style === 'pierce' ? 2.4 + rand * 1.4 : 0.6 + rand * 1.9);
const gravity = 26;
/** 抛出去 → 落地弹一下 → 躺住 */
const tumble = (from: V3, v: V3, rest: number, age: number): { p: V3; spin: number } => {
  const land = (z: number, vz: number) => (vz + Math.sqrt(Math.max(0, vz * vz + 2 * gravity * Math.max(0, z - rest)))) / gravity;
  const t1 = land(from[2], v[2]), a = Math.min(age, t1), p: V3 = [from[0] + v[0] * a, from[1] + v[1] * a, from[2] + v[2] * a - 0.5 * gravity * a * a];
  if (age <= t1) return { p, spin: age };
  const up = Math.max(0, gravity * t1 - v[2]) * 0.26, t2 = (2 * up) / gravity, e = Math.min(age - t1, t2);
  return { p: [p[0] + v[0] * 0.34 * e, p[1] + v[1] * 0.34 * e, rest + up * e - 0.5 * gravity * e * e], spin: t1 + e * 0.4 };
};

const pose = (p: Pillar, c: Chunk, i: number, sec: number): THREE.Matrix4 | null => {
  const m = new THREE.Matrix4(), k = risenAt(p, sec), center: V3 = [((c.lo[0] + c.hi[0]) / 2) * px, ((c.lo[1] + c.hi[1]) / 2) * px, ((c.lo[2] + c.hi[2]) / 2) * px];
  const age = p.breakAt === undefined ? -1 : sec - p.breakAt, rand = mulberry32(p.seed * 131 + i * 17);
  const r = [rand(), rand(), rand(), rand(), rand(), rand()] as const;
  if (age < 0 || c.row + 0.5 < cutRow(p, c, r[0])) {
    const hit = Math.max(0, ...(p.chips ?? []).map((t) => (sec >= t ? Math.exp(-(sec - t) * 16) : 0)), age >= 0 ? Math.exp(-age * 14) : 0), d = p.breakDir ?? [1, 0, 0];
    return m.makeTranslation(p.at[0] + d[0] * 0.05 * hit, p.at[1] + d[1] * 0.05 * hit, p.at[2] - (1 - k) * (tall * px + 0.05));
  }
  const d = p.breakDir ?? [1, 0, 0], h = c.row / 9, out: V3 = [(c.col[0] - 1) * 1.6, (c.col[1] - 1) * 1.6, 0], size = Math.min(c.hi[0] - c.lo[0], c.hi[2] - c.lo[2]) * px;
  // 炸开的快而散；切断、塌下来的上半截先整块滑一段再散
  const kick = p.style === 'burst' || !p.style ? 7 + r[1] * 9 : p.style === 'topple' ? 3 + h * 7 : 2.2 + r[1] * 2.4, lift = p.style === 'burst' || !p.style ? 2 + r[2] * 7 : p.style === 'pierce' ? 0.5 + r[2] * 2 : 0.4 + h * 1.2;
  const { p: q, spin } = tumble([p.at[0] + center[0], p.at[1] + center[1], p.at[2] + center[2]], [d[0] * kick + out[0] * (0.6 + r[3]), d[1] * kick + out[1] * (0.6 + r[4]), lift], p.at[2] + size * 0.42, age);
  const wild = p.style === 'burst' || !p.style ? 9 : 3.4;
  m.makeRotationFromEuler(new THREE.Euler((r[3] - 0.5) * wild * spin, (r[4] - 0.5) * wild * spin, (r[5] - 0.5) * wild * spin));
  return new THREE.Matrix4().makeTranslation(...q).multiply(m).multiply(new THREE.Matrix4().makeTranslation(-center[0], -center[1], -center[2]));
};

const load = (file: Parameters<typeof png>[0]) => {
  const image = png(file), t = new THREE.DataTexture(image.px, image.w, image.h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
};

/** 碎的那一下：从断口往外喷的紫火星 */
const sparks = (p: Pillar, sec: number): GlowItem[] => {
  const age = p.breakAt === undefined ? -1 : sec - p.breakAt;
  if (age < 0 || age > 0.6) return [];
  const rand = mulberry32(p.seed * 7 + 3), d = p.breakDir ?? [1, 0, 0], out: GlowItem[] = [];
  for (let i = 0; i < 46; i++) {
    const v: V3 = [d[0] * (5 + rand() * 14) + (rand() - 0.5) * 12, d[1] * (5 + rand() * 14) + (rand() - 0.5) * 12, 1 + rand() * 9], z = p.at[2] + 0.5 + rand() * 2.2, life = 0.25 + rand() * 0.35;
    if (age > life) continue;
    const at = (a: number): V3 => [p.at[0] + v[0] * a, p.at[1] + v[1] * a, z + v[2] * a - 9 * a * a];
    out.push({ a: at(Math.max(0, age - 0.05)), b: at(age), w: 0.022, color: [0.72, 0.34, 1], alpha: 1 - age / life, hot: 0.45 });
  }
  return out;
};

export const Pillars: React.FC<{ items: readonly Pillar[]; sec: number; /** 紫线连到她身上哪一点 */ to: V3; link?: number }> = ({ items, sec, to, link = 1 }) => {
  const live = items.filter((p) => sec >= p.riseAt), count = items.length * chunks.length * vertsPer;
  const { geometry, stone, shine, crack } = useMemo(() => {
    const g = new THREE.BufferGeometry(), attr = (n: number, size: number) => new THREE.BufferAttribute(new Float32Array(n * size), size);
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['wound', 1]] as const) g.setAttribute(name, attr(count, size));
    const stoneMap = load(stoneTexture);
    return {
      geometry: g,
      stone: new THREE.MeshStandardMaterial({ map: stoneMap, emissive: '#ffffff', emissiveMap: stoneMap, emissiveIntensity: 0.4, roughness: 0.5, metalness: 0.1 }),
      shine: new THREE.MeshBasicMaterial({ map: load(glowTexture), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1 }),
      crack: new THREE.MeshBasicMaterial({ map: load(crackTexture), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    };
  }, [count]);
  let n = 0;
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute, nor = geometry.getAttribute('normal') as THREE.BufferAttribute, uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  const a = new THREE.Vector3(), normal = new THREE.Matrix3();
  for (const p of live)
    chunks.forEach((c, i) => {
      const m = pose(p, c, i, sec);
      if (!m) return;
      normal.setFromMatrix4(m);
      for (const f of shape[i]!)
        for (const k of [0, 1, 2, 0, 2, 3]) {
          a.set(...(f.p[k] as V3)).multiplyScalar(px).applyMatrix4(m);
          pos.setXYZ(n, a.x, a.y, a.z);
          a.set(...(f.n as V3)).applyMatrix3(normal);
          nor.setXYZ(n, a.x, a.y, a.z);
          uv.setXY(n, f.uv[k]![0]! / 64, f.uv[k]![1]! / 64);
          n++;
        }
    });
  pos.needsUpdate = nor.needsUpdate = uv.needsUpdate = true;
  geometry.setDrawRange(0, n);
  shine.color.setScalar(1.3 + 0.4 * Math.sin(sec * 5));
  if (!live.length) return null;
  const cracked = live.some((p) => (p.chips ?? []).some((t) => sec >= t) || (p.breakAt !== undefined && sec >= p.breakAt));
  return (
    <>
      <mesh geometry={geometry} material={stone} castShadow receiveShadow frustumCulled={false} />
      <mesh geometry={geometry} material={shine} renderOrder={12} frustumCulled={false} />
      {cracked && <mesh geometry={geometry} material={crack} renderOrder={13} frustumCulled={false} />}
      {live.map((p, i) => {
        const gone = p.breakAt === undefined ? 0 : clamp01((sec - p.breakAt) / 0.12);
        return <MonolithLink key={i} from={[p.at[0], p.at[1], p.at[2] + tall * px * risenAt(p, sec)]} to={to} sec={sec} strength={link * clamp01((sec - p.riseAt - 0.2) / 0.2) * (1 - gone)} />;
      })}
      <GlowQuads items={live.flatMap((p) => sparks(p, sec))} />
    </>
  );
};
