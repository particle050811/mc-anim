// 她起手的阵：几十发不从杖尖一个点挤出来，在她四周张开一大圈，一发一个阵、阵面朝着酒狐，她在正中露得清清楚楚。出手那一下跳出来、转半圈就散；光束的阵一直亮着。
import React, { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32, rad, smoothstep01 } from '@engine/core/数学.ts';
import { vNorm, vSub } from '@库/特效/向量.ts';
import type { Hue } from '../../../特效/斩光.ts';
import { apollyonAt } from '../全场.ts';
import { b, slashSpot } from './交接.ts';
import { groundY } from './小工具.ts';
import { wall, type Beam, type Flyer, type WallSpell } from './蓄势-法术阵项.ts';
import { focus, stopAt } from './蓄势-机位.ts';

/** 从杖尖出去的几道，别的都从四周的阵里出来 */
export const fromWand = new Set(['corruption', 'shocking']);
type Caster = Flyer | Beam;
const isCaster = (s: WallSpell): s is Caster => s.kind === 'fly' || (s.kind === 'beam' && !s.from && !fromWand.has(s.id));
const casters = wall.filter(isCaster);
/** 每个阵在她身边哪个方向（度，0 正北、90 头顶）、多远：按要飞去的方向排开，路不打架；里外三圈错着放 */
const places = new Map(casters.map((s) => [s, Math.atan2(s.at[2] - groundY + 0.5, s.at[1] - slashSpot[1])] as const).sort((p, q) => p[1] - q[1]).map(([s], i) => [s, { deg: lerp(-28, 208, (i + 0.5) / casters.length), away: [2.3, 3.2, 4.3][i % 3]! + 0.4 * mulberry32(s.seed)() }] as const));
/** 它的阵 t 这一刻在哪：跟着她一起往后退 */
export const mouthAt = (s: Caster, t: number): V3 => {
  const { deg, away } = places.get(s)!, p = apollyonAt(Math.min(t, stopAt));
  return [p[0] - 0.5, p[1] + away * Math.cos(rad(deg)), Math.max(groundY + 0.8, p[2] + 1.2 + away * Math.sin(rad(deg)))];
};

// ── 阵的样子 ──
const grid = 64;
/** 画成像素：两圈、一颗六芒星、星尖上六个小圈、一圈刻度 */
const paint = (x: number, y: number): number => {
  const d = Math.hypot(x, y), a = Math.atan2(y, x), stroke = (v: number, w: number) => Math.abs(v) < w;
  if (stroke(d - 30.2, 1) || stroke(d - 13, 0.7)) return 255;
  if (d > 27 && d < 30 && Math.abs(((a / rad(15) + 1000.5) % 1) - 0.5) < 0.16) return 255;
  for (let i = 0; i < 6; i++) { const q = rad(60 * i + 30), e = Math.hypot(x - 24 * Math.cos(q), y - 24 * Math.sin(q)); if (stroke(e - 3, 0.8)) return 255; if (e < 2.4) return 0; }
  for (let i = 0; i < 6; i++) { const q = rad(60 * i + 90), along = x * Math.cos(q) + y * Math.sin(q); if (stroke(along - 12, 0.7) && d < 24) return 210; }
  return d < 30 ? 22 : 0;
};
let sheet: THREE.DataTexture | undefined;
const circleMap = () => {
  if (sheet) return sheet;
  const data = new Uint8Array(grid * grid * 4);
  for (let i = 0; i < grid * grid; i++) data.fill(paint((i % grid) - grid / 2 + 0.5, Math.floor(i / grid) - grid / 2 + 0.5), i * 4, i * 4 + 4);
  sheet = new THREE.DataTexture(data, grid, grid, THREE.RGBAFormat);
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.magFilter = THREE.NearestFilter;
  sheet.minFilter = THREE.LinearMipmapLinearFilter;
  sheet.generateMipmaps = true;
  sheet.needsUpdate = true;
  return sheet;
};
const dummy = new THREE.Object3D(), tint = new THREE.Color(), forward = new THREE.Vector3(0, 0, 1), aim = new THREE.Vector3();

/** clock 法术墙的钟；hueOf 每一发的颜色 */
export const CastCircles: React.FC<{ spells: readonly WallSpell[]; clock: number; hueOf: (s: Caster) => Hue }> = ({ spells, clock, hueOf }) => {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: circleMap(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }), casters.length);
    m.frustumCulled = false;
    m.renderOrder = 25;
    return m;
  }, []);
  useLayoutEffect(() => {
    let n = 0;
    for (const s of spells.filter(isCaster)) {
      const start = b(31, s.beat), age = clock - start + 0.1;
      if (age <= 0) continue;
      const fade = s.kind === 'beam' ? 0.8 : Math.exp(-Math.max(0, age - 0.2) / 0.16);
      if (fade < 0.02) continue;
      const u = clamp01(age / 0.1) - 1, pop = 1 + 2.7 * u ** 3 + 1.7 * u ** 2, at = mouthAt(s, s.kind === 'beam' ? clock : start);
      dummy.position.set(...at);
      dummy.quaternion.setFromUnitVectors(forward, aim.set(...vNorm(vSub(focus, at))));
      dummy.rotateZ(s.seed + (s.seed % 2 ? 1 : -1) * 5 * Math.min(age, 0.5 + 0.2 * age));
      dummy.scale.setScalar(Math.max(0.01, (0.42 + 0.17 * s.size) * pop * (1 + 0.3 * smoothstep01(1 - fade))));
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      mesh.setColorAt(n++, tint.setRGB(...hueOf(s).body, THREE.SRGBColorSpace).multiplyScalar(1.2 * fade));
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <primitive object={mesh} />;
};
