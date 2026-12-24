// 地面上的黑曜石柱 `Pillars`：升起、连紫线、挨刀、碎成块、留下断桩和满地碎块。数据在 柱群项.ts。放在场景坐标那层。
// 柱身照诡厄巫法的方盒（14×50×14 像素，见 物品/黑曜石柱.tsx）切成小块，每块带自己那片贴图；碎块的路线是时间的纯函数：抛出去、落地弹一下、躺住，一直留到这一场完。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerpV, mulberry32 } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { bloomLayer } from '@库/特效/夜幕刀光/共用.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import stoneTexture from 'asset:贴图/法术/黑曜石巨柱/obsidian_monolith';
import glowTexture from 'asset:贴图/法术/黑曜石巨柱/obsidian_monolith_glow';
import crackTexture from 'asset:贴图/法术/黑曜石巨柱/obsidian_monolith_crack_3';
import { MonolithLink } from '../物品/黑曜石柱.tsx';
import { brokenFor, fallSec, risenAt, type Pillar } from './柱群项.ts';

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

const gravity = 26;
/** 抛出去 → 落地弹一下 → 躺住 */
const tumble = (from: V3, v: V3, rest: number, age: number): { p: V3; spin: number } => {
  const t1 = (v[2] + Math.sqrt(Math.max(0, v[2] * v[2] + 2 * gravity * Math.max(0, from[2] - rest)))) / gravity, a = Math.min(age, t1);
  const p: V3 = [from[0] + v[0] * a, from[1] + v[1] * a, Math.max(rest, from[2] + v[2] * a - 0.5 * gravity * a * a)];
  if (age <= t1) return { p, spin: age };
  const up = Math.max(0, gravity * t1 - v[2]) * 0.26, t2 = (2 * up) / gravity, e = Math.min(age - t1, t2);
  return { p: [p[0] + v[0] * 0.34 * e, p[1] + v[1] * 0.34 * e, rest + up * e - 0.5 * gravity * e * e], spin: t1 + e * 0.4 };
};

/** 整块先当一个硬东西动（滑、倒），到 end 秒摔散。返回的是它自己的坐标（原点在柱底中心）里的变换；null = 这一块留在桩上 */
type Rigid = { at: (age: number) => THREE.Matrix4; end: number; kick: number; lift: number; wild: number } | null;
const about = (pivot: V3, axis: V3, angle: number) => new THREE.Matrix4().makeTranslation(...pivot).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...axis), angle)).multiply(new THREE.Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]));
const quarter = Math.PI / 2, half = (wide / 2) * px;
const motion = (p: Pillar, c: Chunk, d: V3, r: readonly number[]): Rigid => {
  const style = p.style ?? 'burst', side: V3 = [-d[1], d[0], 0], h = c.row / 9;
  const cx = ((c.lo[0] + c.hi[0]) / 2) * px, cy = ((c.lo[1] + c.hi[1]) / 2) * px, along = cx * d[0] + cy * d[1], across = cx * side[0] + cy * side[1], end = fallSec[style];
  const still = (kick: number, lift: number, wild: number): Rigid => ({ at: () => new THREE.Matrix4(), end: 0, kick, lift, wild });
  // 留断桩：每一竖列自己定留到哪，顺着刀走的那边低一点，断口就参差不齐
  if (p.stump !== undefined && (c.row + 0.5) * (tall / 9) * px < p.stump - along * 0.5 + (mulberry32(p.seed * 53 + c.col[0] * 7 + c.col[1] * 3)() - 0.5) * 0.9) return null;
  if (style === 'burst') return c.row + 0.5 < 0.6 + r[0]! * 1.9 ? null : still(7 + r[1]! * 9, 2 + r[2]! * 7, 9);
  if (style === 'slice') {
    // 断口斜着，顺着刀走的方向往下滑
    if (c.row + 0.5 < 3.4 - along * 4.4 + r[0]! * 0.4) return null;
    return { at: (a) => new THREE.Matrix4().makeTranslation(d[0] * 5.4 * a * a, d[1] * 5.4 * a * a, -5.6 * a * a).multiply(about([d[0] * half, d[1] * half, 1.2], side, 0.8 * (a / end) ** 2)), end, kick: 1.6, lift: 0.6, wild: 3 };
  }
  if (style === 'pierce') {
    if (c.row < 2 || (c.row === 2 && r[0]! < 0.6)) return null;
    if (c.row <= 4) return still(9 + r[1]! * 9, 1 + r[2]! * 3, 9);
    // 中间打空了，上半截直直掉下来，再往来刀那边歪倒
    return { at: (a) => { const drop = Math.min(0.95, 0.5 * gravity * a * a), late = Math.max(0, a - 0.24); return new THREE.Matrix4().makeTranslation(0, 0, -drop).multiply(about([-d[0] * half, -d[1] * half, 1.9], side, -1.1 * (late / (end - 0.24)) ** 2)); }, end, kick: 1.4, lift: 0.5, wild: 3 };
  }
  if (style === 'topple') return c.row + 0.5 < 0.3 + r[0]! * 0.7 ? null : { at: (a) => about([d[0] * half, d[1] * half, 0.1], side, quarter * (a / end) ** 2), end, kick: 1 + 3 * h, lift: 1.2 * h, wild: 4 };
  if (style === 'split' && p.strips) {
    if (c.row === 0 && r[0]! < 0.6) return null;
    // 两边的往外、往前斜着倒，中间那条顺着刀倒
    const lane = across < -0.12 ? 0 : across > 0.12 ? 2 : 1, wait = p.strips[lane]!, w = new THREE.Vector3(d[0] * 0.7 + side[0] * (lane - 1), d[1] * 0.7 + side[1] * (lane - 1), 0).normalize(), axis: V3 = [-w.y, w.x, 0];
    return { at: (a) => { const u = Math.max(0, a - wait), open = Math.min(0.3, u * 1.6); return new THREE.Matrix4().makeTranslation(w.x * open, w.y * open, 0).multiply(about([w.x * half * 0.6, w.y * half * 0.6, 0.12], axis, quarter * Math.min(1, u / (end - 0.1)) ** 2.3)); }, end: end - 0.1 + wait, kick: 1.4, lift: 0.8, wild: 3 };
  }
  if (style === 'split') {
    if (c.row === 0) return null;
    const s = across + (r[0]! - 0.5) * 0.1 >= 0 ? 1 : -1, axis: V3 = [-side[1] * s, side[0] * s, 0];
    return { at: (a) => new THREE.Matrix4().makeTranslation(side[0] * s * 0.5 * a, side[1] * s * 0.5 * a, 0).multiply(about([side[0] * s * half, side[1] * s * half, 0.3], axis, quarter * (a / end) ** 2.4)), end, kick: 1.2, lift: 0.8, wild: 3 };
  }
  // dice：从上往下一片片切开，左右错着滑出去
  const slab = Math.floor((c.row + 1) / 2), wait = (4 - slab) * 0.05, s = slab % 2 ? 1 : -1;
  if (slab === 0) return null;
  return { at: (a) => { const u = Math.max(0, a - wait); return new THREE.Matrix4().makeTranslation(side[0] * s * 3.4 * u + d[0] * 1.6 * u, side[1] * s * 3.4 * u + d[1] * 1.6 * u, -Math.min(0.12, u)); }, end: end - wait * 0.4, kick: 0.6, lift: 0.4, wild: 2.4 };
};

const pose = (p: Pillar, c: Chunk, i: number, sec: number): THREE.Matrix4 => {
  const k = risenAt(p, sec), d = p.breakDir ?? [1, 0, 0], age = brokenFor(p, sec), rand = mulberry32(p.seed * 131 + i * 17), r = [rand(), rand(), rand(), rand(), rand(), rand()];
  const base = new THREE.Matrix4().makeTranslation(...p.at), rigid = age < 0 ? null : motion(p, c, d, r);
  if (!rigid) {
    const hit = Math.max(0, ...(p.chips ?? []).map((t) => (sec >= t ? Math.exp(-(sec - t) * 16) : 0)), age >= 0 ? Math.exp(-age * 14) : 0);
    return base.multiply(new THREE.Matrix4().makeTranslation(d[0] * 0.05 * hit, d[1] * 0.05 * hit, -(1 - k) * (tall * px + 0.05)));
  }
  if (age < rigid.end) return base.multiply(rigid.at(age));
  // 摔散：接着刚才的速度往外飞
  const center = new THREE.Vector3(((c.lo[0] + c.hi[0]) / 2) * px, ((c.lo[1] + c.hi[1]) / 2) * px, ((c.lo[2] + c.hi[2]) / 2) * px), last = rigid.at(rigid.end);
  const q = center.clone().applyMatrix4(last), before = center.clone().applyMatrix4(rigid.at(Math.max(0, rigid.end - 0.02))), size = Math.min(c.hi[0] - c.lo[0], c.hi[2] - c.lo[2]) * px;
  const speed = rigid.end > 0 ? 0.42 / 0.02 : 0, spray = rigid.end > 0 ? 3.4 : 11, v: V3 = [(q.x - before.x) * speed + d[0] * rigid.kick + (r[3]! - 0.5) * spray, (q.y - before.y) * speed + d[1] * rigid.kick + (r[4]! - 0.5) * spray, rigid.lift * (0.5 + r[2]!) + (rigid.end > 0 ? 1.4 * r[1]! : 0)];
  const { p: at, spin } = tumble([p.at[0] + q.x, p.at[1] + q.y, Math.max(p.at[2] + size * 0.42, p.at[2] + q.z)], v, p.at[2] + size * 0.42, age - rigid.end);
  const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((r[3]! - 0.5) * rigid.wild * spin, (r[4]! - 0.5) * rigid.wild * spin, (r[5]! - 0.5) * rigid.wild * spin));
  return new THREE.Matrix4().makeTranslation(...at).multiply(turn).multiply(new THREE.Matrix4().extractRotation(last)).multiply(new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z));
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

export const Pillars: React.FC<{ items: readonly Pillar[]; sec: number; /** 紫线连到她身上哪一点 */ to: V3; link?: number; /** 世界劈成两半以后，躺在那一点的碎块跟着哪半边走；不给就都不动 */ carry?: (at: V3) => THREE.Matrix4 | null }> = ({ items, sec, to, link = 1, carry }) => {
  const wounded = (p: Pillar) => (p.chips ?? []).some((t) => sec >= t) || (p.breakAt !== undefined && sec >= p.breakAt);
  // 挨过刀的排前面：裂纹那一遍只画到它们为止
  const live = items.filter((p) => sec >= p.riseAt && sec < (p.clearAt ?? Infinity)).sort((a, b) => Number(wounded(b)) - Number(wounded(a))), count = items.length * chunks.length * vertsPer;
  const { geometry, cracks, stone, shine, crack, mask } = useMemo(() => {
    const g = new THREE.BufferGeometry(), only = new THREE.BufferGeometry(), attr = (n: number, size: number) => new THREE.BufferAttribute(new Float32Array(n * size), size);
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) { const a = attr(count, size); g.setAttribute(name, a); only.setAttribute(name, a); }
    const stoneMap = load(stoneTexture);
    // 泛光那一遍（夜幕刀光）单独画、不认场景深度，柱子后面的刀光会透过来：往那一层里垫一份只写深度的柱子
    const shade = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false }));
    shade.layers.set(bloomLayer);
    shade.renderOrder = -1;
    shade.frustumCulled = false;
    return {
      mask: shade,
      geometry: g,
      cracks: only,
      stone: new THREE.MeshStandardMaterial({ map: stoneMap, emissive: '#ffffff', emissiveMap: stoneMap, emissiveIntensity: 0.4, roughness: 0.92 }),
      shine: new THREE.MeshBasicMaterial({ map: load(glowTexture), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1 }),
      crack: new THREE.MeshBasicMaterial({ map: load(crackTexture), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    };
  }, [count]);
  let n = 0, hurt = 0;
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute, nor = geometry.getAttribute('normal') as THREE.BufferAttribute, uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  const a = new THREE.Vector3(), normal = new THREE.Matrix3();
  for (const p of live) {
    chunks.forEach((c, i) => {
      const m = pose(p, c, i, sec), away = carry?.(a.set((c.lo[0] + c.hi[0]) / 2, (c.lo[1] + c.hi[1]) / 2, (c.lo[2] + c.hi[2]) / 2).multiplyScalar(px).applyMatrix4(m).toArray() as V3);
      if (away) m.premultiply(away);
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
    if (wounded(p)) hurt = n;
  }
  pos.needsUpdate = nor.needsUpdate = uv.needsUpdate = true;
  geometry.setDrawRange(0, n);
  cracks.setDrawRange(0, hurt);
  shine.color.setScalar(1.3 + 0.4 * Math.sin(sec * 5));
  if (!live.length) return null;
  return (
    <>
      <mesh geometry={geometry} material={stone} castShadow receiveShadow frustumCulled={false} />
      <primitive object={mask} />
      <mesh geometry={geometry} material={shine} renderOrder={12} frustumCulled={false} />
      {hurt > 0 && <mesh geometry={cracks} material={crack} renderOrder={13} frustumCulled={false} />}
      {live.map((p, i) => {
        // 断了以后线头往她那边抽回去
        const gone = p.breakAt === undefined ? 0 : clamp01(brokenFor(p, sec) / 0.16), top: V3 = [p.at[0], p.at[1], p.at[2] + tall * px * (risenAt(p, sec) - 0.5)];
        return gone >= 1 ? null : <MonolithLink key={i} from={lerpV(top, to, gone)} to={to} sec={sec} strength={link * clamp01((sec - p.riseAt - 0.2) / 0.2) * (1 + gone)} />;
      })}
      <GlowQuads items={live.flatMap((p) => sparks(p, sec))} />
    </>
  );
};
