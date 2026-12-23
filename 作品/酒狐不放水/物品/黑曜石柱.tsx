// 黑曜石巨柱和它跟亚波伦之间那条紫线。形状照诡厄巫法 2.5.60.6 的 MonolithModel：一个 14×50×14 像素的方盒（uv 0,0，贴图 64×64），也就是 0.875×3.125 格；发光层是 obsidian_monolith_glow。
// 紫线照 ObsidianMonolithRenderer 的锁链：8×8 的小贴图沿线平铺、往她那头滚，宽 0.5 格，两片交叉。柱子在她就无敌，这条线是全片揭底的那一眼，所以镜头穿过基岩时才画。
// 劈开以后（split > 0）沿 y 方向裂成两半，各自往外挪、往外倒。坐标：Z 朝上，原点在柱子底面中心。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { png } from '@engine/model/贴图.ts';
import stoneTexture from 'asset:贴图/法术/黑曜石巨柱/obsidian_monolith';
import chainTexture from 'asset:贴图/法术/黑曜石巨柱/obsidian_monolith_chain';
import glowTexture from 'asset:贴图/法术/黑曜石巨柱/obsidian_monolith_glow';
import crackTexture from 'asset:贴图/法术/黑曜石巨柱/obsidian_monolith_crack_3';

const size = { w: 14 / 16, h: 50 / 16 } as const;
const load = (file: Parameters<typeof png>[0], repeat = false) => {
  const image = png(file), t = new THREE.DataTexture(image.px, image.w, image.h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
};

/** 方盒的一半（side ±1）或整根（0）：侧面、顶面照原版方盒的展开取 uv，断面另给 */
const boxGeometry = (side: -1 | 0 | 1) => {
  const h = size.w / 2, [y0, y1] = side === 0 ? [-h, h] : side < 0 ? [-h, 0] : [0, h];
  const pos: number[] = [], uv: number[] = [], nor: number[] = [];
  const u = (x: number) => x / 64, v = (y: number) => y / 64;
  const face = (c: readonly V3[], r: readonly [number, number, number, number], n: V3) => {
    const q = [[r[0], r[3]], [r[2], r[3]], [r[2], r[1]], [r[0], r[1]]] as const;
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...c[i]!);
      uv.push(u(q[i]![0]), v(q[i]![1]));
      nor.push(...n);
    }
  };
  const at = (y: number) => ((y + h) / size.w) * 14;
  const H = size.h;
  face([[-h, y1, 0], [-h, y0, 0], [-h, y0, H], [-h, y1, H]], [14 - at(y1), 14, 14 - at(y0), 64], [-1, 0, 0]);
  face([[h, y0, 0], [h, y1, 0], [h, y1, H], [h, y0, H]], [28 + at(y0), 14, 28 + at(y1), 64], [1, 0, 0]);
  face([[-h, y0, 0], [h, y0, 0], [h, y0, H], [-h, y0, H]], [14, 14, 28, 64], [0, -1, 0]);
  face([[h, y1, 0], [-h, y1, 0], [-h, y1, H], [h, y1, H]], [42, 14, 56, 64], [0, 1, 0]);
  face([[-h, y0, H], [h, y0, H], [h, y1, H], [-h, y1, H]], [14, 14 - at(y1), 28, 14 - at(y0)], [0, 0, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
};

/** half：只画南（−1）、北（1）那半根，站在原处不动，由外面的组带着走 */
export const Monolith: React.FC<{ sec: number; split?: number; glow?: number; half?: -1 | 1 }> = ({ sec, split = 0, glow = 1, half }) => {
  const m = useMemo(() => {
    const stone = load(stoneTexture), shine = load(glowTexture), crack = load(crackTexture);
    return {
      whole: boxGeometry(0), halves: [boxGeometry(-1), boxGeometry(1)] as const,
      stone: new THREE.MeshStandardMaterial({ map: stone, emissive: '#ffffff', emissiveMap: stone, emissiveIntensity: 0.55, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide }),
      shine: new THREE.MeshBasicMaterial({ map: shine, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide }),
      crack: new THREE.MeshBasicMaterial({ map: crack, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }),
    };
  }, []);
  m.shine.color.setScalar(glow * (1.5 + 0.5 * Math.sin(sec * 5)));
  const body = (g: THREE.BufferGeometry) => (
    <>
      <mesh geometry={g} material={m.stone} />
      <mesh geometry={g} material={m.shine} renderOrder={12} scale={1.002} />
      {(split > 0 || half) && <mesh geometry={g} material={m.crack} renderOrder={13} scale={1.003} />}
    </>
  );
  if (half) return body(m.halves[half < 0 ? 0 : 1]);
  if (split <= 0) return body(m.whole);
  return (
    <>
      {([-1, 1] as const).map((s, i) => (
        <group key={s} position={[0, s * split * 3.1, -split * split * 0.9]} rotation={[-s * split * 0.62, 0, 0]}>
          {body(m.halves[i]!)}
        </group>
      ))}
    </>
  );
};

/** 紫线：从柱子顶上拉到她身上 */
export const MonolithLink: React.FC<{ from: V3; to: V3; sec: number; strength?: number }> = ({ from, to, sec, strength = 1 }) => {
  const m = useMemo(() => {
    const texture = load(chainTexture, true);
    return { texture, chain: new THREE.MeshBasicMaterial({ map: texture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide }), halo: new THREE.MeshBasicMaterial({ color: '#8a2cff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide }), core: new THREE.MeshBasicMaterial({ color: '#e6c8ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }) };
  }, []);
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), length = a.distanceTo(b);
  const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  const pulse = 0.82 + 0.18 * Math.sin(sec * 9);
  m.texture.repeat.set(1, length * 2);
  m.texture.offset.set(0, -sec * 2.4);
  m.chain.opacity = strength;
  m.halo.opacity = 0.2 * strength * pulse;
  m.core.opacity = 0.9 * strength * pulse;
  if (strength <= 0) return null;
  return (
    <group position={a.clone().add(b).multiplyScalar(0.5)} quaternion={quaternion}>
      {[0, Math.PI / 2].map((r) => (
        <mesh key={r} material={m.chain} rotation={[0, r, 0]} renderOrder={14}>
          <planeGeometry args={[0.5, length]} />
        </mesh>
      ))}
      <mesh material={m.halo} renderOrder={13}>
        <cylinderGeometry args={[0.3, 0.3, length, 12, 1, true]} />
      </mesh>
      <mesh material={m.core} renderOrder={15}>
        <cylinderGeometry args={[0.05, 0.05, length, 8, 1, true]} />
      </mesh>
    </group>
  );
};
