// 看穿那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维）。这里是酒狐在上面剁的那一刀：洞顶从西到东划过一道蓝线，渣从划到的地方掉下来。几时划、多亮在 看穿.ts。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32 } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { pillar } from '../../../地点/教堂外/战场.ts';
import { buildUnderground } from '../地下洞.ts';
import { chopAt, scratch, scratchLight } from './看穿.ts';

/** 线走哪一排格子：柱心往北两格半，这一排洞顶最平、没有垂下来的石锥；从西头到东头（离柱心几格） */
const lane = { north: 2.5, from: -14, to: 13 } as const;
type Path = { points: V3[]; far: number[]; whole: number };
let traced: Path | undefined;
/** 贴着洞顶的格子底面走的折线：遇到台阶就顺着竖面上下。far 是走到每个点一共多远 */
const trace = (): Path => {
  if (traced) return traced;
  const grid = buildUnderground(), y = -pillar.z + lane.north, off = 0.03, ceiling = (x: number) => { let h = -9; while (h < 7 && !grid.get(x, h, Math.floor(-y))) h++; return h - off; };
  const west = Math.floor(pillar.x + lane.from), east = Math.floor(pillar.x + lane.to), points: V3[] = [[west, y, ceiling(west)]];
  for (let x = west; x < east; x++) {
    const here = ceiling(x), next = ceiling(x + 1), edge = x + 1 + (next > here ? off : -off);
    points.push([edge, y, here]);
    if (next !== here) points.push([edge, y, next]);
  }
  const far = points.map(() => 0);
  for (let i = 1; i < points.length; i++) far[i] = far[i - 1]! + Math.hypot(...points[i]!.map((v, k) => v - points[i - 1]![k]!));
  return (traced = { points, far, whole: far[far.length - 1]! });
};
const blue: Rgb = [0.3, 0.62, 1], pale: Rgb = [0.72, 0.9, 1];
const line = (t: number): GlowItem[] => {
  const lit = scratchLight(t);
  if (lit <= 0) return [];
  const { points, far, whole } = trace(), head = whole * clamp01((t - chopAt) / scratch.draw), out: GlowItem[] = [];
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [far[i - 1]!, far[i]!];
    if (p >= head) break;
    const end = points[i]!.map((v, k) => lerp(points[i - 1]![k]!, v, clamp01((head - p) / Math.max(1e-6, q - p)))) as V3;
    out.push(new Glow(points[i - 1]!, end, 0.34, blue, 0.6 * lit, 0, 0.15), new Glow(points[i - 1]!, end, 0.075, pale, lit, 0.85, 0.2));
  }
  // 刀尖正走到的地方最亮
  if (head < whole) { const i = far.findIndex((f) => f >= head), k = (head - far[i - 1]!) / Math.max(1e-6, far[i]! - far[i - 1]!), at = points[i]!.map((v, j) => lerp(points[i - 1]![j]!, v, k)) as V3; out.push(new Glow(at, undefined, 1.3, pale, 1, 0.6, 0.3)); }
  return out;
};

// ── 掉下来的渣 ──
const tones = ['#3a363c', '#55505a', '#6d6670', '#4a2226', '#2a2430'].map((c) => new THREE.Color(c)), count = 60, gravity = 20;
const crumbs = Array.from({ length: count }, (_, i) => {
  const r = mulberry32(1903 + i * 13), k = (i + r()) / count;
  return { k, late: r() * 0.14, side: (r() - 0.5) * 0.7, vx: (r() - 0.5) * 1.6, vy: (r() - 0.5) * 1.6, down: r() * 1.2, size: 0.09 + 0.27 * r() ** 2.2, spin: [r() * 9, r() * 9, r() * 6] as V3, tone: Math.floor(r() * tones.length) };
});
const Crumbs: React.FC<{ t: number }> = ({ t }) => {
  const mesh = useMemo(() => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 }), count); m.frustumCulled = false; crumbs.forEach((c, i) => m.setColorAt(i, tones[c.tone]!)); return m; }, []);
  const { points, far, whole } = trace(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  crumbs.forEach((c, n) => {
    const s = c.k * whole, i = Math.max(1, far.findIndex((f) => f >= s)), at = points[i - 1]!.map((v, j) => lerp(v, points[i]![j]!, (s - far[i - 1]!) / Math.max(1e-6, far[i]! - far[i - 1]!))) as V3;
    const age = t - chopAt - c.k * scratch.draw - c.late, a = Math.max(0, age);
    m.compose(new THREE.Vector3(at[0] + c.vx * a, at[1] + c.side + c.vy * a, at[2] - c.size * 0.6 - c.down * a - (gravity / 2) * a * a), q.setFromEuler(e.set(c.spin[0] * a, c.spin[1] * a, c.spin[2] * a)), new THREE.Vector3(1, 1, 1).multiplyScalar(age <= 0 ? 0 : c.size));
    mesh.setMatrixAt(n, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} />;
};

export const Extra: React.FC<{ t: number }> = ({ t }) => (t < chopAt || t > chopAt + 1.6 ? null : <><GlowQuads items={line(t)} /><Crumbs t={t} /></>);
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
