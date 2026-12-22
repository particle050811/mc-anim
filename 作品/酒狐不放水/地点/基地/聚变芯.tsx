// 聚变堆里头的等离子体：三层套着的立方体各转各的、一胀一缩，照通用机械 RenderFusionReactor 的画法（青、红、橙三层，倍率 1±0.7～0.9，转速和温度成正比），
// 六面贴模组的能量核电路纹，颜色往白热提了一截，外面罩一圈辉光。放在 <ZUp> 里，时间由段给。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import corePng from 'asset:贴图/特效/聚变堆芯';
import { crop, png } from '@engine/model/贴图.ts';
import { reactor } from './机器.ts';

const center = [reactor.x + 0.5, -reactor.z - 0.5, reactor.y + 0.5] as const;
/** 每层：颜色（线性，过 1 是发光）、不透明度、胀缩幅度、每秒几度 [胀缩, 绕竖轴, 绕斜轴]、起始角、基准大小 */
const layers = [
  { color: [0.01, 0.05, 0.09], opacity: 0.5, swing: 0.14, spin: [62.8, -120, -140], from: [135, 0, 36], size: 2.3 },
  { color: [0.32, 0.022, 0.004], opacity: 0.8, swing: 0.18, spin: [60, 80, 80], from: [0, 0, 36], size: 1.95 },
  { color: [0.85, 0.13, 0.006], opacity: 1, swing: 0.12, spin: [80, 100, -60], from: [270, -35, 106], size: 1.5 },
] as const;
const tilt = new THREE.Vector3(1, 0, Math.SQRT1_2).normalize(), up = new THREE.Vector3(0, 0, 1), rad = Math.PI / 180;

/** 原图是四张一样的十六见方拼的，取一张 */
const coreTexture = () => {
  const t = new THREE.DataTexture(crop(png(corePng), 0, 0, 16), 16, 16, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
};

const glowMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { gain: { value: 1 } },
    vertexShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vAt;
void main() {
  vAt = position.xy;
  vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
  mvPosition.xy += position.xy * 2.6;
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float gain;
varying vec2 vAt;
void main() {
  #include <logdepthbuf_fragment>
  float d = clamp( 1.0 - length( vAt ), 0.0, 1.0 );
  gl_FragColor = vec4( vec3( 1.0, 0.42, 0.13 ) * d * d * gain, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });

export const FusionCore: React.FC<{ sec: number; /** 0 停机，1 满功率 */ power?: number }> = ({ sec, power = 1 }) => {
  const cube = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const plane = useMemo(() => new THREE.PlaneGeometry(2, 2), []);
  const glow = useMemo(glowMaterial, []);
  const map = useMemo(coreTexture, []);
  const materials = useMemo(
    () => layers.map((l) => new THREE.MeshBasicMaterial({ map, color: new THREE.Color(...l.color), transparent: l.opacity < 1, opacity: l.opacity, depthWrite: l.opacity === 1, blending: l.opacity < 1 ? THREE.AdditiveBlending : THREE.NormalBlending })),
    [map],
  );
  if (power <= 0) return null;
  glow.uniforms.gain!.value = 0.2 * power * (1 + 0.08 * Math.sin(sec * 5.1));
  return (
    <group position={center}>
      {layers.map((l, i) => {
        const size = l.size * power * (1 + l.swing * Math.sin((sec * l.spin[0] + l.from[0]) * rad));
        const q = new THREE.Quaternion().setFromAxisAngle(up, (sec * l.spin[1] + l.from[1]) * rad).multiply(new THREE.Quaternion().setFromAxisAngle(tilt, (sec * l.spin[2] + l.from[2]) * rad));
        return <mesh key={i} geometry={cube} material={materials[i]!} scale={size} quaternion={q} renderOrder={l.opacity < 1 ? 4 : 0} />;
      })}
      <mesh geometry={plane} material={glow} renderOrder={4} frustumCulled={false} />
    </group>
  );
};
