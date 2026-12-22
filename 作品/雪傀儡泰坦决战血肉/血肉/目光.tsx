// 巨眼扫出来的一束光：从眼睛往外张开的方筒，里外三层平涂的品红，边是硬的；里面浮着被照亮的灰块。落点上的光斑由镜头的灯照。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { mod } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { Ink } from '../演出/画布.tsx';
import { BlockCloud, type PutBlock } from './块云.tsx';
import { greyTint } from './料.ts';

/** 眼睛那头的粗细是落点的几成 */
const neck = 0.2;
/** 单位方筒：沿 +z 从 0 到 1，落点那头边长 1；越远越淡 */
const funnel = () => {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const steps = 6;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps, half = (neck + (1 - neck) * t) / 2, light = (1 - t) ** 1.4 * 0.85 + 0.15;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      pos.push(x * half, y * half, t);
      col.push(light, light, light);
    }
  }
  for (let s = 0; s < steps; s++) for (let q = 0; q < 4; q++) {
    const a = s * 4 + q, b = s * 4 + ((q + 1) % 4);
    idx.push(a, b, b + 4, a, b + 4, a + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

export type GazeBeamProps = {
  film: number;
  from: V3;
  to: V3;
  /** 落点那头多宽（米） */
  width: number;
  /** 亮度 0～1 */
  power: number;
  motes?: number;
};
export const GazeBeam: React.FC<GazeBeamProps> = ({ film, from, to, width, power, motes = 60 }) => {
  const shape = useMemo(funnel, []);
  const skins = useMemo(() => [0.1, 0.13, 0.17].map((opacity) => new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.1, 0.72), vertexColors: true, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), []);
  useEffect(() => () => {
    shape.dispose();
    for (const skin of skins) skin.dispose();
  }, [shape, skins]);
  if (power <= 0.01) return null;
  skins.forEach((skin, i) => (skin.opacity = [0.1, 0.13, 0.17][i]! * power));
  const a = new THREE.Vector3(...from), way = new THREE.Vector3(...to).sub(a), long = way.length(), z = way.clone().normalize();
  const y = new THREE.Vector3(0, 0, 1).addScaledVector(z, -z.z).normalize(), x = new THREE.Vector3().crossVectors(y, z);
  const basis = new THREE.Matrix4().makeBasis(x, y, z).setPosition(a), turn = new THREE.Quaternion().setFromRotationMatrix(basis);
  const m = new THREE.Matrix4(), rest = new THREE.Matrix4();
  const dust = (put: PutBlock) => {
    for (let i = 0; i < motes; i++) {
      const [h, g, k] = [hash2(i, 1, 210), hash2(i, 2, 210), hash2(i, 3, 210)], t = mod(h + film * 0.05 * (0.5 + g), 1), half = (width * (neck + (1 - neck) * t)) / 2;
      const big = (0.25 + 0.5 * k) * Math.min(1, width / 10) * (0.4 + t) * power;
      rest.makeRotationZ(h * 9 + film).setPosition((g * 2 - 1) * half * 0.85, (k * 2 - 1) * half * 0.85, t * long);
      put(m.multiplyMatrices(basis, rest), [big, big, big], { tile: 'plainGrey', tint: greyTint(k > 0.6 ? '#ffd2f4' : '#ff5fdc'), glow: 0.9, seed: h });
    }
  };
  return (
    <>
      {[1, 0.66, 0.36].map((k, i) => <mesh key={k} geometry={shape} material={skins[i]!} position={a} quaternion={turn} scale={[width * k, width * k, long]} />)}
      <Ink id={28} weight={0}>
        <BlockCloud capacity={motes} write={dust} castShadow={false} />
      </Ink>
    </>
  );
};
