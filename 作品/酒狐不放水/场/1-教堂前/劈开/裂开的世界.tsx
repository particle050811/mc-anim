// 站在场地里看，世界裂开以后的样子：北半边原地不动（镜头、酒狐都跟着它），南半边照 戏/世界斩.ts 的 southPose 往外漂。
// 每半边是一整套刚体：战场的地面和教堂、底下的剖面、网格外一直到天边的平地和断面、头顶半个地狱天，外加淌着的岩浆、半根黑曜石柱、地上的碎石、花瓣和断柱的碎块。两半中间只剩天外。
// 从维度外面看的那一镜另有一份（大全景.tsx）。
import { useThree } from '@react-three/fiber';
import React, { useEffect, useMemo, useState } from 'react';
import { cancelRender, continueRender, delayRender } from 'remotion';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { applyFarLook, farCutMaterial, type SlabLook } from '../../../地点/下界剖面/材质.ts';
import { WorldHalf } from '../../../地点/下界剖面/剖面.tsx';
import { slab } from '../../../地点/下界剖面/体素.ts';
import { carried, unmoved, type HalfPose, type Side } from '../../../地点/下界剖面/姿态.ts';
import { groundY, pillar } from '../../../地点/教堂外/战场.ts';
import { Pebbles } from '../../../地点/教堂外/碎石.tsx';
import { lightLamps } from '../../../地点/教堂外/战场景.tsx';
import { FarPlain, farSize } from '../../../地点/教堂外/远地.tsx';
import { Monolith } from '../../../物品/黑曜石柱.tsx';
import { aimGalaxy, loadGalaxy, voidMaterial, type GalaxyAim } from '../../../特效/星空.ts';
import type { PetalFieldProps } from '../../../特效/花瓣.tsx';
import { buildUnderground } from '../地下洞.ts';
import { ageAt, cosmicClock, coverAt, galaxyAt, lookSpan, openAt, openSec, outsidePose, pillarSpan, southPose } from '../戏/世界斩.ts';
import { LavaFalls } from './岩浆瀑.tsx';
import { Overgrowth } from './过很久.tsx';
import { Passersby } from './过客.tsx';
import { bigShell, SkyShell } from './天壳.tsx';

/** 天外：罩住全场，最先画。银河那两张图由它等着读完，这一镜怎么摆也由它写给天外和断面 */
export const VoidDome: React.FC<{ aim: GalaxyAim }> = ({ aim }) => {
  const m = useMemo(() => voidMaterial(), []), advance = useThree((s) => s.advance);
  const [handle] = useState(() => delayRender('取银河贴图'));
  useEffect(() => {
    let here = true;
    loadGalaxy().then(() => { if (here) advance(performance.now()); continueRender(handle); }, cancelRender);
    return () => { here = false; };
  }, [handle, advance]);
  aimGalaxy(aim);
  return <mesh material={m} frustumCulled={false} renderOrder={-90}><sphereGeometry args={[1, 48, 32]} /></mesh>;
};

const cutY = -slab.cutZ;
/** 剖面只有三百来格长，两头往外一直到天边接上现画的断面；剖面两端的洞口拿一片暗红堵上，不然从洞里望过去是天外 */
const FarCut: React.FC<{ side: Side; look: SlabLook }> = ({ side, look }) => {
  const [cut, plug] = useMemo(() => {
    const flat = (points: number[], material: THREE.Material) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); const m = new THREE.Mesh(g, material); m.frustumCulled = false; return m; };
    const wall = (x0: number, x1: number) => [x0, cutY, slab.y0, x1, cutY, slab.y0, x1, cutY, slab.y1, x0, cutY, slab.y0, x1, cutY, slab.y1, x0, cutY, slab.y1], top = groundY - 0.1, away = side === 'north' ? 1 : -1;
    const end = (x: number) => { const [y0, y1] = [cutY + away * 0.02, cutY + away * 260]; return [x, y0, slab.y0, x, y1, slab.y0, x, y1, top, x, y0, slab.y0, x, y1, top, x, y0, top]; };
    return [flat([...wall(slab.x0 - farSize, slab.x0), ...wall(slab.x1, slab.x1 + farSize)], farCutMaterial(side === 'north' ? 1 : 0.47)), flat([...end(slab.x0 + 0.02), ...end(slab.x1 - 0.02)], new THREE.ShaderMaterial({ vertexShader: plugVertex, fragmentShader: plugFragment, side: THREE.DoubleSide, toneMapped: false, fog: false }))] as const;
  }, [side]);
  applyFarLook(cut.material as THREE.ShaderMaterial, look);
  return <><primitive object={cut} /><primitive object={plug} /></>;
};
const plugVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying float vHigh;
void main() {
  vHigh = position.z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  #include <logdepthbuf_vertex>
}`;
const plugFragment = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying float vHigh;
void main() {
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4( mix( vec3( 0.20, 0.036, 0.024 ), vec3( 0.50, 0.15, 0.03 ), exp( - max( 0.0, vHigh + 89.0 ) / 28.0 ) ), 1.0 );
}`;

/** 断口上沿的亮边：一段段接起来，远近一样粗 */
export const rimGlows = (pose: HalfPose, eye: V3, heat: number): GlowItem[] => {
  if (heat <= 0.01) return [];
  const xs = [-400, -200, -96, -40, 0, 16, 26, 32, 36, 40, 46, 56, 74, 104, 150, 224, 330, 500, 760], points = xs.map((x) => carried([x, cutY, slab.y1 + 0.03], pose));
  return points.slice(1).flatMap((b, i): GlowItem[] => {
    const a = points[i]!, d = Math.max(1.2, Math.hypot((a[0] + b[0]) / 2 - eye[0], (a[1] + b[1]) / 2 - eye[1], (a[2] + b[2]) / 2 - eye[2]));
    return [{ a, b, w: 0.012 + 0.0016 * d, color: [0.72, 0.86, 1], alpha: heat, hot: 1 }, { a, b, w: 0.09 + 0.008 * d, color: [0.20, 0.42, 1], alpha: 0.4 * heat, hot: 0 }];
  });
};

/** 半边世界的摆法写成矩阵：躺在那半边的东西乘上它就跟着走 */
const poseMatrix = (pose: HalfPose): THREE.Matrix4 => {
  const o = carried([0, 0, 0], pose), [x, y, z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((e) => { const p = carried([...e], pose); return new THREE.Vector3(p[0] - o[0], p[1] - o[1], p[2] - o[2]); });
  return new THREE.Matrix4().makeBasis(x!, y!, z!).setPosition(...o);
};
export const southMatrix = (t: number): THREE.Matrix4 => poseMatrix(southPose(t));

/** 地上的花瓣（花瓣.tsx）：刀口南边的跟着那半块地走；过了很久，越积越厚 */
export const petals = (t: number): Pick<PetalFieldProps, 'carry' | 'pile'> => ({ carry: { edge: cutY, by: southMatrix(t) }, pile: ageAt(t) });

/** 地上断柱的碎块、砸坑的碎渣跟着哪半边走（柱群.tsx、地痕.tsx 的 carry）：各跟各的半边；正好压在断口沿上的滑进裂口里掉下去。outside 是从维度外面看的那一镜 */
export const rubbleCarry = (t: number, outside = false): ((at: V3) => THREE.Matrix4 | null) => {
  const north = outside ? poseMatrix(outsidePose('north', t)) : null, south = outside ? poseMatrix(outsidePose('south', t)) : southMatrix(t), age = Math.max(0, t - openAt), slid = Math.min(1.6, 5 * age);
  const lost = (half: THREE.Matrix4 | null, y: number) => new THREE.Matrix4().makeTranslation(0, y, -11 * age * age).premultiply(half ?? new THREE.Matrix4());
  const [lostNorth, lostSouth] = [lost(north, -slid), lost(south, slid)];
  return ([, y]) => (y < cutY ? (cutY - y < 1.1 ? lostSouth : south) : y - cutY < 1.1 ? lostNorth : north);
};

export const SplitWorld: React.FC<{ t: number; eye: V3; church: React.ReactNode }> = ({ t, eye, church }) => {
  const age = ageAt(t), clock = cosmicClock(t), since = openSec(t), south = southPose(t), heat = Math.max(0, since < 0 ? 0 : 0.10 + 1.1 * Math.exp(-since / 0.7));
  // 地底那一镜照看穿那一段的光：洞里暗，柱子周围一团紫，底下岩浆往上映一点红
  const deep = t >= pillarSpan[0] && t < pillarSpan[1];
  // 从裂口里仰看酒狐那一镜，断面上的星空一直盖到沿，沿上也不留一格格的亮边：碎光环衬在星空上，不和基岩的花纹搅在一起
  const looking = t >= lookSpan[0] && t < lookSpan[1];
  const look: SlabLook = {
    sec: t, cosmicSec: clock * 5, reveal: 1 - coverAt(t), bare: 1.4, cover: 1, sear: since < 0 ? 0 : (deep ? 0.12 : 0.5) * Math.exp(-since / 0.4), exterior: deep ? 0.14 : 0.5, red: deep ? 0.34 : 1.5, lamp: deep ? 0.3 : 1, haze: 0.0011,
    spots: deep ? [{ at: [pillar.x, pillar.y + 2.6, pillar.z + 0.6], far: 11, color: [0.42, 0.3, 2.0] }, { at: [pillar.x - 4, pillar.y - 6, pillar.z + 5], far: 17, color: [1.9, 0.5, 0.1] }, { at: [pillar.x + 7, pillar.y - 7, pillar.z - 5], far: 17, color: [1.9, 0.5, 0.1] }] : undefined,
  };
  lightLamps();
  const half = (side: Side, pose: HalfPose, extra?: React.ReactNode) => (
    <WorldHalf side={side} pose={pose} look={side === 'north' && looking ? { ...look, bare: -9 } : look} cave={buildUnderground}>
      {extra}
      <Pebbles half={side} />
      <FarPlain half={side} />
      <FarCut side={side} look={look} />
      <SkyShell side={side} shape={bigShell} eye={eye} heat={deep ? 0 : heat} />
      <LavaFalls side={side} since={since} sec={t} drained={0.92 * age} />
      <Overgrowth side={side} age={age} />
      <group position={[pillar.x, -pillar.z, pillar.y]}><Monolith sec={t} half={side === 'north' ? 1 : -1} glow={1 - coverAt(t) > 0.5 ? 0.25 : 0.7} /></group>
    </WorldHalf>
  );
  return (
    <>
      <VoidDome aim={galaxyAt(t)} />
      {half('north', unmoved, <>{church}{age > 0 && age < 1 && <Passersby age={age} />}</>)}
      {half('south', south)}
      <GlowQuads items={[...rimGlows(unmoved, eye, heat), ...rimGlows(south, eye, heat)]} />
    </>
  );
};
