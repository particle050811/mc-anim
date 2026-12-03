// 追踪迫击炮的画面 `HomingMortarFx`：照 追踪弹道.ts 的路径画苦力怕头（铁魔法 creeper_head 原样，同 苦力怕迫击炮.tsx，只是绕头的中心摆：路径点是弹心）、
//   追踪迫击炮计划.ts 的烟带、绿光、尾焰、火星，被刀劈开的两半（按原方盒的面裁成两半，切口一面压暗），炸开的接 爆炸.tsx（explosionFx）。
// 扭曲、震屏、动态光交给画布：homingMortarShocks / homingMortarImpacts / homingMortarLights（爆炸的光也在里面）。爆炸事件 homingMortarBlasts 同时给爆炸那一路。
// 放在场景那层（场景坐标、Z 朝上）。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '../../engine/core/坐标.ts';
import { entityCubeFaces, ownPartGeometry, type EntityModelData } from '../../engine/model/实体模型.tsx';
import { entityTexture } from '../../engine/model/贴图方盒.tsx';
import { png } from '../../engine/model/贴图.ts';
import raw from 'asset:模型/特效/苦力怕头';
import texHead from 'asset:贴图/特效/苦力怕头';
import type { FxLight } from './动态光.tsx';
import { GlowQuads } from './光片.tsx';
import { ExplosionFx } from './爆炸.tsx';
import { explosionFx, type ExplosionPlan } from './爆炸计划.ts';
import type { Shock } from './冲击扭曲状态.ts';
import type { Impact } from './震屏.ts';
import { ParticleQuads } from './粒子面片.tsx';
import { softPuffTexture } from './风矢.tsx';
import { mortarGlows, mortarLights, mortarSmoke, shellStateAt } from './追踪迫击炮计划.ts';
import { halfStateAt, pathBlast, type BlastEvent, type CutHalf, type CutShell, type HomingPath } from './追踪弹道.ts';

const HEAD_MODEL = (raw as unknown as { models: Record<string, EntityModelData> }).models['苦力怕头']!;
const HEAD_PART = HEAD_MODEL.root.children[0]!;
const HEAD_CUBE = HEAD_PART.cubes[0]!;
/** 方盒中心（模型像素） */
const HEAD_CENTER = new THREE.Vector3(HEAD_CUBE.from[0]! + HEAD_CUBE.size[0]! / 2, HEAD_CUBE.from[1]! + HEAD_CUBE.size[1]! / 2, HEAD_CUBE.from[2]! + HEAD_CUBE.size[2]! / 2);

const gameToScene = new THREE.Matrix4().makeRotationX(Math.PI / 2);
/** SkullProjectileRenderer 的朝向（苦力怕迫击炮.tsx 的 CreeperHead 同一套）：速度 → 模型像素到场景的线性部分 */
const headLinear = (vel: V3) => {
  const [gx, gy, gz] = [vel[0], vel[2], -vel[1]];
  const yr = -((Math.atan2(gz, gx) * 180) / Math.PI + 90);
  const xr = -((Math.atan2(Math.hypot(gx, gz), gy) * 180) / Math.PI - 90);
  return new THREE.Matrix4()
    .multiply(gameToScene)
    .multiply(new THREE.Matrix4().makeRotationY((yr * Math.PI) / 180))
    .multiply(new THREE.Matrix4().makeRotationX((xr * Math.PI) / 180))
    .multiply(new THREE.Matrix4().makeScale(-1 / 16, -1 / 16, 1 / 16));
};

let headMat: THREE.MeshStandardMaterial | null = null;
let capMat: THREE.MeshStandardMaterial | null = null;
const materials = () => {
  if (!headMat) {
    const map = entityTexture(png(texHead));
    headMat = new THREE.MeshStandardMaterial({ map, alphaTest: 0.1, roughness: 0.9, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.4 });
    // 切口：同一张贴图压暗、偏绿（里面），自己发一点绿光
    capMat = new THREE.MeshStandardMaterial({ map, roughness: 0.9, color: '#5f7a52', emissive: '#3dff4a', emissiveIntensity: 0.35 });
  }
  return { head: headMat, cap: capMat! };
};

/** 整颗头：中心在 at（路径点），朝着 vel */
export const HomingHead: React.FC<{ at: V3; vel: V3 }> = ({ at, vel }) => {
  const matrix = new THREE.Matrix4().makeTranslation(at[0], at[1], at[2]).multiply(headLinear(vel)).multiply(new THREE.Matrix4().makeTranslation(-HEAD_CENTER.x, -HEAD_CENTER.y, -HEAD_CENTER.z));
  return (
    <group matrix={matrix} matrixAutoUpdate={false}>
      <mesh geometry={ownPartGeometry(HEAD_PART, HEAD_MODEL.texSize)} material={materials().head} castShadow receiveShadow />
    </group>
  );
};

// ---------- 劈开的半个头 ----------
type Vert = { p: number[]; uv: number[] };
/** 凸多边形按 axis 轴上 keep·(x − c) ≥ 0 裁掉一半（贴图坐标跟着插） */
const clipPoly = (verts: Vert[], axis: number, c: number, keep: number): Vert[] => {
  const out: Vert[] = [];
  const inside = (q: Vert) => keep * (q.p[axis]! - c) >= -1e-9;
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i]!;
    const b = verts[(i + 1) % verts.length]!;
    if (inside(a)) out.push(a);
    if (inside(a) !== inside(b)) {
      const t = (c - a.p[axis]!) / (b.p[axis]! - a.p[axis]!);
      out.push({ p: a.p.map((x, k) => x + (b.p[k]! - x) * t), uv: a.uv.map((x, k) => x + (b.uv[k]! - x) * t) });
    }
  }
  return out;
};
const halfGeoCache = new Map<string, { body: THREE.BufferGeometry; cap: THREE.BufferGeometry }>();
/** 半个头的几何（模型像素）：axis 0/1/2 是沿哪根轴劈，keep ±1 留哪一半；切口那面另成一份（压暗的材质） */
const halfHeadGeometry = (axis: number, keep: number) => {
  const key = `${axis}${keep}`;
  const hit = halfGeoCache.get(key);
  if (hit) return hit;
  const [texW, texH] = HEAD_MODEL.texSize as [number, number];
  const faces = entityCubeFaces(HEAD_CUBE, texW, texH);
  const c = HEAD_CENTER.getComponent(axis);
  const build = (polys: { verts: Vert[]; n: number[] }[]) => {
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (const poly of polys) {
      if (poly.verts.length < 3) continue;
      const base = pos.length / 3;
      poly.verts.forEach((q) => {
        pos.push(...q.p);
        nor.push(...poly.n);
        uv.push(...q.uv);
      });
      const a = new THREE.Vector3(...poly.verts[0]!.p);
      const geomN = new THREE.Vector3(...poly.verts[1]!.p).sub(a).cross(new THREE.Vector3(...poly.verts[2]!.p).sub(a));
      const flip = geomN.dot(new THREE.Vector3(...poly.n)) < 0;
      for (let i = 1; i + 1 < poly.verts.length; i++) idx.push(...(flip ? [base, base + i + 1, base + i] : [base, base + i, base + i + 1]));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return geo;
  };
  const body = build(faces.map((f) => ({ verts: clipPoly(f.verts as Vert[], axis, c, keep), n: f.n })));
  // 切口：那根轴上被裁掉一半的那面（法线 −keep）的贴图块铺在 x = c 的正方形上
  const src = faces.find((f) => f.n[axis] === -keep) ?? faces[0]!;
  const capVerts = src.verts.map((q) => ({ p: q.p.map((x, k) => (k === axis ? c : x)), uv: q.uv }));
  const capN = [0, 0, 0];
  capN[axis] = -keep;
  const cap = build([{ verts: capVerts as Vert[], n: capN }]);
  const pair = { body, cap };
  halfGeoCache.set(key, pair);
  return pair;
};

/** 劈开的那一刻，世界里的劈开面法向落在头的哪根轴上（取最接近的那根）：轴号、这根轴的正向在法向的哪边 */
const cutAxis = (cut: CutShell) => {
  const lin = headLinear(cut.vel);
  const inv = new THREE.Matrix4().copy(lin).invert();
  const nm = new THREE.Vector3(...cut.normal).transformDirection(inv);
  const comps = [Math.abs(nm.x), Math.abs(nm.y), Math.abs(nm.z)];
  const axis = comps.indexOf(Math.max(...comps));
  return { axis, sign: Math.sign(nm.getComponent(axis)) || 1, lin };
};

export const CreeperHalf: React.FC<{ cut: CutShell; half: CutHalf; sec: number }> = ({ cut, half, sec }) => {
  const st = halfStateAt(cut, half, sec);
  const { axis, sign, lin } = useMemo(() => cutAxis(cut), [cut]);
  if (!st) return null;
  const keep = half.side * sign;
  const geo = halfHeadGeometry(axis, keep);
  // 这一半的中心（模型像素）：方盒中心往留下的那边挪 1/4 边长
  const local = HEAD_CENTER.clone();
  local.setComponent(axis, local.getComponent(axis) + keep * (HEAD_CUBE.size[axis]! / 4));
  const spin = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...half.spinAxis), (st.spinDeg * Math.PI) / 180);
  const matrix = new THREE.Matrix4().makeTranslation(st.p[0], st.p[1], st.p[2]).multiply(spin).multiply(lin).multiply(new THREE.Matrix4().makeTranslation(-local.x, -local.y, -local.z));
  const mats = materials();
  return (
    <group matrix={matrix} matrixAutoUpdate={false}>
      <mesh geometry={geo.body} material={mats.head} castShadow receiveShadow />
      <mesh geometry={geo.cap} material={mats.cap} />
    </group>
  );
};

// ---------- 爆炸、扭曲、光 ----------
/** 这一轮所有的爆炸事件：每发打中、撞地撞墙的那一下（被劈开的不算），劈开以后炸的那半 */
export const homingMortarBlasts = (paths: readonly HomingPath[], cuts: readonly (CutShell | undefined)[] = [], size = 3): BlastEvent[] =>
  paths.flatMap((path, i) => {
    const cut = cuts[i];
    if (cut) return cut.blasts;
    const b = pathBlast(path, size);
    return b ? [b] : [];
  });

const planCache = new WeakMap<readonly BlastEvent[], ExplosionPlan[]>();
/** 爆炸事件 → 爆炸计划（爆炸计划.ts；地面环贴在 groundZ） */
export const homingMortarExplosions = (blasts: readonly BlastEvent[], groundZ?: number): ExplosionPlan[] => {
  const hit = planCache.get(blasts);
  if (hit) return hit;
  const plans = blasts.map((b) => explosionFx({ at: b.at, sec: b.sec, size: b.size, ground: groundZ, seed: b.seed }));
  planCache.set(blasts, plans);
  return plans;
};
export const homingMortarShocks = (plans: readonly ExplosionPlan[]): Shock[] => plans.flatMap((p) => p.shocks);
export const homingMortarImpacts = (plans: readonly ExplosionPlan[]): Impact[] => plans.flatMap((p) => p.impacts);
/** 动态光：弹头、劈开、爆炸（爆炸一盏暖光，0.35 秒褪完） */
export const homingMortarLights = (paths: readonly HomingPath[], sec: number, cuts: readonly (CutShell | undefined)[] = [], plans: readonly ExplosionPlan[] = []): FxLight[] => [
  ...mortarLights(paths, sec, cuts),
  ...plans.flatMap((p) => {
    const tau = sec - p.sec;
    return tau >= 0 && tau < 0.35 ? [{ at: [p.at[0], p.at[1], p.at[2] + 0.5] as V3, color: '#ffb35a', intensity: 25 * p.size * (1 - tau / 0.35) ** 2, distance: 4 * p.size }] : [];
  }),
];

/** 一轮迫击炮：弹头、劈开的两半、烟、光、爆炸 */
export const HomingMortarFx: React.FC<{ paths: readonly HomingPath[]; sec: number; cuts?: readonly (CutShell | undefined)[]; explosions?: readonly ExplosionPlan[] }> = ({ paths, sec, cuts = [], explosions = [] }) => {
  const smoke = mortarSmoke(paths, sec, cuts).map((q) => ({ p: q.p, half: q.half, uv: [0, 0, 1, 1] as [number, number, number, number], color: [q.color[0], q.color[1], q.color[2]] as [number, number, number], alpha: q.alpha }));
  return (
    <>
      {paths.map((path, i) => {
        const st = shellStateAt(path, sec, cuts[i]);
        return st ? <HomingHead key={i} at={st.p} vel={st.v} /> : null;
      })}
      {cuts.map((cut, i) => (cut ? cut.halves.map((half, j) => <CreeperHalf key={`${i}-${j}`} cut={cut} half={half} sec={sec} />) : null))}
      {smoke.length > 0 && <ParticleQuads tex={softPuffTexture()} items={smoke} translucent depthWrite={false} alphaTest={0.002} />}
      <GlowQuads items={mortarGlows(paths, sec, cuts)} />
      {explosions.map((plan, i) => (sec >= plan.sec - 0.01 && sec < plan.sec + 3 ? <ExplosionFx key={i} plan={plan} sec={sec} seed={i + 1} /> : null))}
    </>
  );
};
