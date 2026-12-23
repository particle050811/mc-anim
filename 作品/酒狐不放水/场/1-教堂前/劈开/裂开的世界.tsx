// 站在场地里看，世界裂开以后的样子：北半边原地不动（镜头、酒狐都跟着它），南半边照 戏/世界斩.ts 的 southPose 往外漂。
// 每半边是一整套刚体：战场的地面和教堂、底下的剖面、网格外一直到天边的平地和断面、头顶半个地狱天，外加淌着的岩浆、半根黑曜石柱、地上断柱的碎块。两半中间只剩天外。
// 从维度外面看的那一镜另有一份（大全景.tsx）。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { baseLight } from '../../../地点/基地/材质.ts';
import type { SlabLook } from '../../../地点/下界剖面/材质.ts';
import { Carry, WorldHalf } from '../../../地点/下界剖面/剖面.tsx';
import { slab } from '../../../地点/下界剖面/体素.ts';
import { carried, unmoved, type HalfPose, type Side } from '../../../地点/下界剖面/姿态.ts';
import { pillar } from '../../../地点/教堂外/战场.ts';
import { FarPlain, farSize } from '../../../地点/教堂外/远地.tsx';
import { Monolith } from '../../../物品/黑曜石柱.tsx';
import { sliceMaterial, voidMaterial } from '../../../特效/星空.ts';
import { buildUnderground } from '../地下洞.ts';
import { ageAt, cosmicClock, coverAt, openSec, pillarSpan, southPose } from '../戏/世界斩.ts';
import { LavaFalls } from './岩浆瀑.tsx';
import { Overgrowth } from './过很久.tsx';
import { Passersby } from './过客.tsx';
import { bigShell, SkyShell } from './天壳.tsx';

/** 天外：罩住全场，最先画 */
export const VoidDome: React.FC<{ clock: number; gain?: number }> = ({ clock, gain = 1 }) => {
  const m = useMemo(() => voidMaterial(), []);
  m.uniforms.time!.value = clock * 5;
  m.uniforms.gain!.value = gain;
  return <mesh material={m} frustumCulled={false} renderOrder={-90}><sphereGeometry args={[1, 48, 32]} /></mesh>;
};

const cutY = -slab.cutZ;
/** 剖面只有三百来格长，两头往外一直到天边接上同样的星空断面 */
const FarCut: React.FC<{ clock: number }> = ({ clock }) => {
  const m = useMemo(() => {
    const g = new THREE.BufferGeometry(), at = (x0: number, x1: number) => [x0, cutY, slab.y0, x1, cutY, slab.y0, x1, cutY, slab.y1, x0, cutY, slab.y0, x1, cutY, slab.y1, x0, cutY, slab.y1];
    g.setAttribute('position', new THREE.Float32BufferAttribute([...at(slab.x0 - farSize, slab.x0), ...at(slab.x1, slab.x1 + farSize)], 3));
    const mesh = new THREE.Mesh(g, sliceMaterial());
    mesh.frustumCulled = false;
    return mesh;
  }, []);
  m.material.uniforms.time!.value = clock * 5;
  return <primitive object={m} />;
};

/** 断口上沿的亮边：一段段接起来，远近一样粗 */
export const rimGlows = (pose: HalfPose, eye: V3, heat: number): GlowItem[] => {
  if (heat <= 0.01) return [];
  const xs = [-400, -200, -96, -40, 0, 16, 26, 32, 36, 40, 46, 56, 74, 104, 150, 224, 330, 500, 760], points = xs.map((x) => carried([x, cutY, slab.y1 + 0.03], pose));
  return points.slice(1).flatMap((b, i): GlowItem[] => {
    const a = points[i]!, d = Math.max(1.2, Math.hypot((a[0] + b[0]) / 2 - eye[0], (a[1] + b[1]) / 2 - eye[1], (a[2] + b[2]) / 2 - eye[2]));
    return [{ a, b, w: 0.012 + 0.0016 * d, color: [0.72, 0.86, 1], alpha: heat, hot: 1 }, { a, b, w: 0.09 + 0.008 * d, color: [0.20, 0.42, 1], alpha: 0.4 * heat, hot: 0 }];
  });
};

/** 躺在南半边的东西跟着走：给出那一点该乘的变换 */
export const southMatrix = (t: number): THREE.Matrix4 => {
  const o = carried([0, 0, 0], southPose(t)), [x, y, z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((e) => { const p = carried([...e], southPose(t)); return new THREE.Vector3(p[0] - o[0], p[1] - o[1], p[2] - o[2]); });
  return new THREE.Matrix4().makeBasis(x!, y!, z!).setPosition(...o);
};

export const SplitWorld: React.FC<{ t: number; eye: V3; church: React.ReactNode }> = ({ t, eye, church }) => {
  const age = ageAt(t), clock = cosmicClock(t), since = openSec(t), south = southPose(t), heat = Math.max(0, since < 0 ? 0 : 0.10 + 1.1 * Math.exp(-since / 0.7));
  // 地底那一镜照看穿那一段的光：洞里暗，柱子周围一团紫，底下岩浆往上映一点红
  const deep = t >= pillarSpan[0] && t < pillarSpan[1];
  const look: SlabLook = {
    sec: t, cosmicSec: clock * 5, reveal: 1 - coverAt(t), bare: 1.4, cover: 1, sear: since < 0 ? 0 : (deep ? 0.12 : 0.5) * Math.exp(-since / 0.4), exterior: deep ? 0.14 : 0.5, red: deep ? 0.34 : 1.5, lamp: deep ? 0.3 : 1, haze: 0.0011,
    spots: deep ? [{ at: [pillar.x, pillar.y + 2.6, pillar.z + 0.6], far: 14, color: [2.6, 0.95, 4.6] }, { at: [pillar.x - 4, pillar.y - 6, pillar.z + 5], far: 17, color: [1.9, 0.5, 0.1] }, { at: [pillar.x + 7, pillar.y - 7, pillar.z - 5], far: 17, color: [1.9, 0.5, 0.1] }] : undefined,
  };
  baseLight.block.value = 3;
  baseLight.glow.value = 1.6;
  baseLight.floor.value = 0.1;
  const half = (side: Side, pose: HalfPose, extra?: React.ReactNode) => (
    <WorldHalf side={side} pose={pose} look={look} cave={buildUnderground}>
      {extra}
      <FarPlain half={side} />
      <FarCut clock={clock} />
      <SkyShell side={side} shape={bigShell} eye={eye} heat={heat} />
      <LavaFalls side={side} since={since} sec={t} drained={0.92 * age} />
      <Overgrowth side={side} age={age} />
      <group position={[pillar.x, -pillar.z, pillar.y]}><Monolith sec={t} half={side === 'north' ? 1 : -1} glow={1 - coverAt(t) > 0.5 ? 0.25 : 0.7} /></group>
    </WorldHalf>
  );
  return (
    <>
      <VoidDome clock={clock} />
      {half('north', unmoved, <>{church}{age > 0 && age < 1 && <Passersby age={age} />}</>)}
      {half('south', south)}
      <GlowQuads items={[...rimGlows(unmoved, eye, heat), ...rimGlows(south, eye, heat)]} />
    </>
  );
};
export { Carry };
