// 界面后面的景：基地崖顶的锻冶场，夜里，冶炼炉烧着，正中一张拔刀剑锻造台。只当背景，界面开着的时候压暗、虚掉；每落一件部件炉火跟着亮一下。
// 锻造台的形状照匠魂拔刀剑附属的 models/block/blade_forge.json：一块台面、一圈台帮、四条腿；腿在游戏里用什么金属块合成就是什么样，这里是水晶矩阵块。
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import React, { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { fovToLens, type Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { easeInOutCubic, lerpV, mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { png } from '@engine/model/贴图.ts';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import legPng from 'asset:贴图/锻刀/台腿';
import topPng from 'asset:贴图/锻刀/台面';
import { level } from '../../../地点/基地/布局.ts';
import { BaseSky } from '../../../地点/基地/光景.tsx';
import { BaseScene } from '../../../地点/基地/场景.tsx';
import { openAt } from './时刻.ts';
import { strikeAtTable } from './工具台.tsx';

const floor = level.court + 1;
/** 锻造台占的那一格（场景坐标，x 东、y 北、z 上） */
const table: V3 = [19.5, 9.5, floor];

const texture = (url: string) => {
  const image = png(url), t = new THREE.DataTexture(image.px.slice(0, image.w * image.w * 4), image.w, image.w, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
};
/** 一批方盒（单位 1/16 格，场景坐标的朝向），贴图按位置铺，和方块上一样 */
const boxes = (list: readonly (readonly [number, number, number, number, number, number])[]) => {
  const g = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (const [x0, y0, z0, x1, y1, z1] of list) {
    const cube = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed(), p = cube.getAttribute('position'), n = cube.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i) + (x0 + x1) / 2, p.getY(i) + (y0 + y1) / 2, p.getZ(i) + (z0 + z1) / 2] as const, nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      pos.push(v[0] / 16 - 0.5, v[1] / 16 - 0.5, v[2] / 16);
      nor.push(nx, ny, nz);
      uv.push((nx ? v[1] : v[0]) / 16, nz ? v[1] / 16 : 1 - v[2] / 16);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
};
const ForgeBlock: React.FC<{ glow: number }> = ({ glow }) => {
  const made = useMemo(() => {
    const top = boxes([[0, 0, 15, 16, 16, 16]]), body = boxes([[0, 0, 12, 16, 16, 15], [0, 0, 0, 4, 4, 12], [12, 0, 0, 16, 4, 12], [12, 12, 0, 16, 16, 12], [0, 12, 0, 4, 16, 12]]);
    const topMap = texture(topPng), legMap = texture(legPng);
    return { top, body, topSkin: new THREE.MeshStandardMaterial({ map: topMap, roughness: 0.7 }), bodySkin: new THREE.MeshStandardMaterial({ map: legMap, emissiveMap: legMap, emissive: '#ffffff', roughness: 0.35, metalness: 0.1 }) };
  }, []);
  made.bodySkin.emissiveIntensity = glow;
  return (
    <group position={table}>
      <mesh geometry={made.top} material={made.topSkin} castShadow receiveShadow />
      <mesh geometry={made.body} material={made.bodySkin} castShadow receiveShadow />
    </group>
  );
};

const cam = (pos: V3, tgt: V3, fov: number, roll = 0): Cam => ({ pos, tgt, lens: fovToLens(fov, 16 / 9), roll });
/** 镜头从东南角的水缸边往里推，正对锻造台，后面是庭院和本殿的红墙 */
const rigAt = (t: number): Cam => {
  const k = easeInOutCubic((t - openAt + 0.5) / 1.1);
  return cam([...lerpV([23.4, 7.15, floor + 2.0] as V3, [22.55, 7.45, floor + 1.72] as V3, k)], [...lerpV([19.7, 9.55, floor + 1.3] as V3, [19.6, 9.6, floor + 1.24] as V3, k)], 47);
};

/** 炉口、锻造台上飘起来的火星 */
const embers = (t: number, heat: number): GlowItem[] => {
  const rand = mulberry32(5261), out: GlowItem[] = [];
  for (let i = 0; i < 220; i++) {
    const near = i < 70, x = near ? table[0] + (rand() - 0.5) * 1.5 : 18 + rand() * 7.5, y = near ? table[1] + (rand() - 0.5) * 1.5 : 8 + rand() * 6, rise = 0.3 + 0.75 * rand(), u = mod(rand() + t * rise * 0.42, 1), z = floor + (near ? 1 : 0.1) + u * (near ? 1.6 : 3.6), sway = 0.16 * Math.sin(u * 7 + i), size = 0.006 + 0.014 * rand() ** 3;
    out.push({ a: [x + sway, y, z], b: [x + sway + 0.01, y, z + 0.05 + 0.05 * rand()], w: size, color: i % 5 === 0 ? [0.5, 0.86, 1] : [1, 0.42 + 0.3 * rand(), 0.12], alpha: Math.sin(Math.PI * u) * (0.7 + heat), hot: 0.4 });
  }
  return out;
};

const Rig: React.FC<{ rig: Cam }> = ({ rig }) => {
  placeCamera(useThree().camera as THREE.PerspectiveCamera, rig, 16 / 9, { near: 0.05, far: 4000 });
  return null;
};
export const Smithy: React.FC<{ t: number }> = ({ t }) => {
  const heat = strikeAtTable(t), flicker = 1 + 0.08 * Math.sin(t * 23) + 0.06 * Math.sin(t * 13.7 + 1), lit = smoothstep(openAt - 0.4, openAt + 0.1, t), rig = rigAt(t);
  return (
    <AbsoluteFill>
      <ThreeCanvas width={1280} height={720} shadows="percentage" gl={{ antialias: true, logarithmicDepthBuffer: true }} dpr={canvasDpr(1)}>
        <BaseSky mood="night" eye={rig.pos} exposure={1.15} />
        <Rig rig={rig} />
        <ScreenAo />
        <group rotation={[-Math.PI / 2, 0, 0]}>
          <BaseScene sec={t} light={{ block: 2.1, glow: 1.7, floor: 0.02 }} />
          <ForgeBlock glow={0.42 + 0.5 * heat} />
          <pointLight position={[table[0], table[1], floor + 1.7]} color="#8fe6ff" intensity={2.4 * lit + 5 * heat} distance={6} decay={1.6} />
          <pointLight position={[23.4, 8.7, floor + 1.5]} color="#ff7a2a" intensity={(9 + 10 * heat) * flicker} distance={8} decay={1.5} />
          <pointLight position={[21.4, 11.2, floor + 2.6]} color="#ff9b4a" intensity={(4 + 6 * heat) * flicker} distance={7} decay={1.5} />
          <GlowQuads items={embers(t, heat)} nearFade={[0.15, 0.5]} />
        </group>
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
