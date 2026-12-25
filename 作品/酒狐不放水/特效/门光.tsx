// 门里的灯光在地上铺出来的一条：从门口往外越铺越宽、越远越暗，人挡住的地方留一道影子。地上本来什么颜色就把它照亮几倍，树荫里近乎全黑的地方再垫一层很淡的暖色。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep } from '@engine/core/数学.ts';

export type DoorLight = {
  /** 门口的地面、照到的最远处 */
  from: V3;
  to: V3;
  /** 两头各多宽（半宽，格） */
  wide: readonly [number, number];
  /** 最亮处照亮几倍 */
  power: number;
  /** 谁站在光里（脚底） */
  body?: V3;
};
const rows = 60, cols = 28, /** 垫底那层是照亮倍数的几成 */ faint = 0.05;
export const DoorLane: React.FC<{ light: DoorLight }> = ({ light: { from, to, wide, power, body } }) => {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry(), index: number[] = [];
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((rows + 1) * (cols + 1) * 3), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array((rows + 1) * (cols + 1) * 3), 3));
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, c = a + cols + 1; index.push(a, a + 1, c, a + 1, c + 1, c); }
    g.setIndex(index);
    return g;
  }, []);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation }), []);
  const veil = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(faint, faint, faint), transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); veil.dispose(); }, [geometry, material, veil]);
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]), ahead = [(to[0] - from[0]) / long, (to[1] - from[1]) / long] as const, side = [ahead[1], -ahead[0]] as const;
  const near = body ? { along: (body[0] - from[0]) * ahead[0] + (body[1] - from[1]) * ahead[1], off: (body[0] - from[0]) * side[0] + (body[1] - from[1]) * side[1] } : undefined;
  const position = geometry.getAttribute('position') as THREE.BufferAttribute, color = geometry.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const u = i / rows, v = (2 * j) / cols - 1, half = lerp(wide[0], wide[1], u), off = v * half, along = u * long, k = i * (cols + 1) + j;
    const edge = 1 - smoothstep(0.62, 1, Math.abs(v)), fade = lerp(0.75, 0.6, u) * smoothstep(0, 0.45, u) * (1 - smoothstep(0.8, 1, u));
    const behind = near ? along - near.along : -1, girth = 0.34 + 0.02 * Math.max(0, behind), shade = near && behind > -0.15 ? (1 - smoothstep(girth * 0.7, girth * 1.35, Math.abs(off - near.off))) * clamp01((behind + 0.15) / 0.3) : 0, a = power * edge * fade * (1 - 0.92 * shade);
    position.setXYZ(k, from[0] + ahead[0] * along + side[0] * off, from[1] + ahead[1] * along + side[1] * off, lerp(from[2], to[2], u) + 0.03);
    color.setXYZ(k, a, 0.62 * a, 0.3 * a);
  }
  position.needsUpdate = color.needsUpdate = true;
  return <><mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={2} /><mesh geometry={geometry} material={veil} frustumCulled={false} renderOrder={3} /></>;
};
