// 看穿那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维）。这里是酒狐在上面剁的那一刀传到地下：整个洞顶一震，灰一股股漏下来，碎石跟着掉。洞顶本身不裂、不发光，一有亮线就像世界已经被切开了（用户 12-24）。几时剁在 看穿.ts。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32 } from '@engine/core/数学.ts';
import { Puff } from '@库/特效/烟尘计划.ts';
import { DustPuffs } from '@库/特效/烟尘团.tsx';
import { pillar } from '../../../地点/教堂外/战场.ts';
import { buildUnderground } from '../地下洞.ts';
import { chopAt } from './看穿.ts';

const center = [pillar.x, -pillar.z] as const;
/** 掉东西的一处：洞顶哪一点、震到这儿比剁下去晚几秒 */
type Spot = { at: V3; late: number };
/** 离柱心 near～far 格、不低于 lowest 的洞顶上随便挑 count 处。井口、垂下来的石锥不要；镜头往鬼脸推的那条路两边也让开，免得石头糊在镜头上 */
const ceilingSpots = (count: number, seed: number, near: number, far: number, lowest = -8): Spot[] => {
  const grid = buildUnderground(), r = mulberry32(seed), out: Spot[] = [];
  for (let i = 0; i < 4000 && out.length < count; i++) {
    const a = r() * Math.PI * 2, d = lerp(near, far, r() ** 0.8), x = center[0] + Math.cos(a) * d, y = center[1] + Math.sin(a) * d;
    const back = clamp01((center[1] - y) / 8.9), beside = Math.abs(x - (center[0] - 2.2 * back));
    if (y < center[1] && beside < 1.7) continue;
    let h = -8;
    if (grid.get(Math.floor(x), h, Math.floor(-y))) continue;
    while (h < 3 && !grid.get(Math.floor(x), h, Math.floor(-y))) h++;
    if (h >= 3 || h < lowest) continue;
    // 从她脚下传开，越远越晚
    out.push({ at: [x, y, h - 0.02], late: d / 70 });
  }
  return out;
};

const tones = ['#6b5f62', '#857775', '#94474a', '#7a3336', '#54484c'].map((c) => new THREE.Color(c)), gravity = 20;
/** 柱子的紫光照着，灰色的灰会像一团团紫火；蓝的抽掉一半，才看得出是石头灰（全抽掉又成了橙的，像火） */
const dustTone = [0.66, 0.58, 0.36] as const;
let made: { crumbs: (Spot & { v: V3; size: V3; spin: V3; tone: number })[]; dust: Puff[] } | undefined;
const fall = () => {
  if (made) return made;
  const r = mulberry32(1903);
  const crumbs = ceilingSpots(210, 1904, 0.9, 11).map((s, i) => {
    // 多数是渣，每隔几块夹一块大的
    const big = (i % 9 === 0 ? 0.34 : 0.08) + 0.2 * r() ** 2;
    return { at: s.at, late: s.late + 0.34 * r() ** 2, v: [(r() - 0.5) * 1.4, (r() - 0.5) * 1.4, -r() * 1.5] as V3, size: [big, big * lerp(0.6, 1, r()), big * lerp(0.5, 0.9, r())] as V3, spin: [r() * 9, r() * 9, r() * 6] as V3, tone: Math.floor(r() * tones.length) };
  });
  const dust = ceilingSpots(44, 1905, 0.9, 10, -1).flatMap((s) => Array.from({ length: 6 }, (_, k) => new Puff({
    sec: chopAt + s.late + 0.03 * k, p: [s.at[0] + (r() - 0.5) * 0.5, s.at[1] + (r() - 0.5) * 0.5, s.at[2] - 0.05], v: [(r() - 0.5) * 1.1, (r() - 0.5) * 1.1, -(3 + 7 * r())], drag: 2.2, rise: -1.5,
    r0: 0.22, r1: 0.7 + 0.6 * r(), grow: 0.25, life: 0.9 + 0.35 * r(), alpha: 0.44, color: dustTone, angle: r() * 6, spin: (r() - 0.5) * 1.2, tex: k % 4, floor: -40, stretch: 0.12,
  })));
  return (made = { crumbs, dust });
};

const Crumbs: React.FC<{ t: number }> = ({ t }) => {
  const { crumbs } = fall();
  const mesh = useMemo(() => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 }), crumbs.length); m.frustumCulled = false; crumbs.forEach((c, i) => m.setColorAt(i, tones[c.tone]!)); return m; }, [crumbs]);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  crumbs.forEach((c, n) => {
    const age = t - chopAt - c.late, a = Math.max(0, age), shown = age <= 0 ? 0 : 1;
    m.compose(new THREE.Vector3(c.at[0] + c.v[0] * a, c.at[1] + c.v[1] * a, c.at[2] - c.size[2] / 2 + c.v[2] * a - (gravity / 2) * a * a), q.setFromEuler(e.set(c.spin[0] * a, c.spin[1] * a, c.spin[2] * a)), new THREE.Vector3(...c.size).multiplyScalar(shown));
    mesh.setMatrixAt(n, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} />;
};

export const Extra: React.FC<{ t: number }> = ({ t }) => (t < chopAt || t > chopAt + 1.6 ? null : <><Crumbs t={t} /><DustPuffs puffs={fall().dust} sec={t} /></>);
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
