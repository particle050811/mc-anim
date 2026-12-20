// 三渲二光影层的 Photon 天（天色图支持 CPU 精确展开与 GPU 着色器展开）：
// 散射计算、日光/天光、地平线/水面天色与全局状态全部复用 `engine/light/大气.ts`，散射表与云噪声载入及写入槽复用 `./资源.ts`。
// Photon Shaders License Agreement, Copyright © 2021-2025 Benjamin Stott ("SixthSurge")，许可证全文见 engine/light/大气/Photon-LICENSE.txt。
import { useThree } from '@react-three/fiber';
import React, { useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender } from 'remotion';
import * as THREE from 'three';
import { useWriter } from '../../core/写入者.ts';
import { terrainPending } from '../../core/地形等待.ts';
import { ATMO_GAIN, ATMO_GEOM, ATMO_LUMA_2020, ATMO_M2020_709, ATMO_MIE_HALO, applyAtmosphere, atmosphere, disableAtmosphere, type CloudTextures } from '../大气.ts';
import { SKY_H, SKY_W } from './天色图.ts';
import { atmoLutNow, atmosphereSlot, cloudTexturesNow, loadAtmoLut, loadCloudTextures } from './资源.ts';

export type SkyColorAlgorithm = '精确' | 'GPU';
export type CloudNoise = CloudTextures;
export const getCloudNoise = loadCloudTextures;
export const CloudNoise = cloudTexturesNow;

// ---------- GPU 天色图展开（与 大气.ts 的 CPU 散射表查表同式，常数共用 ATMO_GEOM / ATMO_M2020_709） ----------
const { R, Ri, Ro, Hh, rho, shellThick, musA, cr, sr } = ATMO_GEOM;
const [M00, M01, M02] = ATMO_M2020_709[0]!, [M10, M11, M12] = ATMO_M2020_709[1]!, [M20, M21, M22] = ATMO_M2020_709[2]!;
const [L0, L1, L2] = ATMO_LUMA_2020;

const toDoubleLiteral = (x: number) => x.toPrecision(17);
const skyFragmentShader = /* glsl */ `
precision highp float;
precision highp sampler3D;
uniform sampler3D tLut;
uniform vec3 uSun;
uniform mat3 uM;
out highp vec4 oCol;
#define SR ${toDoubleLiteral(R)}
#define SRi ${toDoubleLiteral(Ri)}
#define SHH ${toDoubleLiteral(Hh)}
#define SHH2 ${toDoubleLiteral(Ro * Ro - Ri * Ri)}
#define SRHO ${toDoubleLiteral(rho)}
#define SRHO2 ${toDoubleLiteral(R * R - Ri * Ri)}
#define SSHELL ${toDoubleLiteral(shellThick)}
#define SMUSA ${toDoubleLiteral(musA)}
#define SCR ${toDoubleLiteral(cr)}
#define SSR ${toDoubleLiteral(sr)}
float uvr(float v, float n) { return v * (1.0 - 1.0 / n) + 0.5 / n; }
vec3 lutUv(float nu, float mu, float mus) {
  float h = sqrt(max((1.0 - mu * mu) * (1.0 - mus * mus), 0.0));
  float a = mu * mus - h;
  float b = mu * mus + h;
  float unu = uvr(a == b ? a : (nu - a) / (b - a), 16.0);
  if (mu > 0.0) mu *= sqrt(sqrt(mu));
  float rmu = SR * mu;
  float disc = rmu * rmu - SRHO2;
  float umu;
  if (mu < 0.0 && disc >= 0.0) {
    float d = SRHO2 / (-rmu + sqrt(max(disc, 0.0)));
    umu = 0.5 - 0.5 * uvr((d - 1000.0) / (SRHO - 1000.0), 32.0);
  } else {
    float q = sqrt(disc + SHH2);
    float d = rmu > 0.0 ? (SHH2 - SRHO2) / (q + rmu) : q - rmu;
    umu = 0.5 + 0.5 * uvr((d - 110000.0) / (SRHO + SHH - 110000.0), 32.0);
  }
  float m = SRi * mus;
  float s = sqrt(SHH2 + m * m);
  float is = m > 0.0 ? SHH2 / (s + m) : s - m;
  float ad = (is - SSHELL) / (SHH - SSHELL);
  float umus = uvr(max(1.0 - ad / SMUSA, 0.0) / (1.0 + ad), 32.0);
  return vec3(unu, umu, umus);
}
vec3 texel(vec3 t) {
  vec3 f = t * vec3(32.0, 64.0, 32.0) - 0.5;
  vec3 i = floor(f);
  vec3 w = f - i;
  ivec3 a = clamp(ivec3(i), ivec3(0), ivec3(31, 63, 31));
  ivec3 b = clamp(ivec3(i) + 1, ivec3(0), ivec3(31, 63, 31));
  vec3 c = vec3(0.0);
  for (int z = 0; z < 2; z++)
    for (int y = 0; y < 2; y++)
      for (int x = 0; x < 2; x++) {
        ivec3 q = ivec3(x == 0 ? a.x : b.x, y == 0 ? a.y : b.y, z == 0 ? a.z : b.z);
        float k = (x == 0 ? 1.0 - w.x : w.x) * (y == 0 ? 1.0 - w.y : w.y) * (z == 0 ? 1.0 - w.z : w.z);
        c += texelFetch(tLut, q, 0).rgb * k;
      }
  return c;
}
float mie(float nu, float g) {
  float mu = nu > SCR ? 1.0 : nu * SCR + sqrt(max(0.0, 1.0 - nu * nu)) * SSR;
  float gg = g * g;
  return ((1.0 - gg) * (1.0 + mu * mu)) / (3.14159265358979 * pow(1.0 + gg - 2.0 * g * mu, 1.5) * 4.0 * (1.0 + (1.0 + 2.0 * gg) / 3.0));
}
void main() {
  vec2 ij = gl_FragCoord.xy - 0.5;
  float s = (2.0 * (ij.y + 0.5)) / ${SKY_H}.0 - 1.0;
  float mu = sign(s) * s * s;
  float ch = sqrt(1.0 - mu * mu);
  float az = ((ij.x + 0.5) / ${SKY_W}.0 - 0.5) * 6.28318530717959;
  float nu = ch * (cos(az) * uSun.x + sin(az) * uSun.y) + mu * uSun.z;
  float mus = uSun.z;
  float t = clamp((mus + 0.05) / 0.15, 0.0, 1.0);
  mu = max(mu, -0.01 + 0.04 * (t * t * (3.0 - 2.0 * t)));
  vec3 uvw = lutUv(nu, mu, mus);
  vec3 a = texel(vec3(uvw.x * 0.5, uvw.yz));
  vec3 b = texel(vec3(uvw.x * 0.5 + 0.5, uvw.yz));
  vec3 c = a + b * vec3(mie(nu, 0.85), mie(nu, 0.86), mie(nu, 0.87)) * (0.2 * ${ATMO_MIE_HALO});
  float l = dot(c, vec3(${L0}, ${L1}, ${L2}));
  vec3 st = (l + (c - l) * 1.1) * 7.0;
  oCol = vec4(max(uM * st * ${ATMO_GAIN}, 0.0), 1.0);
}`;

type GpuSky = { rt: THREE.WebGLRenderTarget; scene: THREE.Scene; material: THREE.ShaderMaterial; machine: THREE.Camera; lut: THREE.Data3DTexture };
let gpu: GpuSky | null = null;
const getGpu = (data: Float32Array) => {
  if (gpu) return gpu;
  const n = 32 * 64 * 32;
  const px = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    px[i * 4] = data[i * 3]!;
    px[i * 4 + 1] = data[i * 3 + 1]!;
    px[i * 4 + 2] = data[i * 3 + 2]!;
    px[i * 4 + 3] = 1;
  }
  const lutTex = new THREE.Data3DTexture(px, 32, 64, 32);
  lutTex.format = THREE.RGBAFormat;
  lutTex.type = THREE.FloatType;
  lutTex.minFilter = lutTex.magFilter = THREE.NearestFilter;
  lutTex.generateMipmaps = false;
  lutTex.unpackAlignment = 1;
  lutTex.needsUpdate = true;
  const rt = new THREE.WebGLRenderTarget(SKY_W, SKY_H, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  rt.texture.wrapS = THREE.RepeatWrapping;
  rt.texture.wrapT = THREE.ClampToEdgeWrapping;
  rt.texture.colorSpace = THREE.NoColorSpace;
  const m3 = new THREE.Matrix3().set(M00, M01, M02, M10, M11, M12, M20, M21, M22);
  const material = new THREE.ShaderMaterial({
    uniforms: { tLut: { value: lutTex }, uSun: { value: new THREE.Vector3() }, uM: { value: m3 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: skyFragmentShader,
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quadMesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quadMesh);
  return (gpu = { rt, scene, material, machine: new THREE.OrthographicCamera(), lut: lutTex });
};

/** GPU 天色图要画的太阳方向（场景坐标、单位长）；画布的 useFrame 里调 prepareSkyColorMap 才真画 */
let pendingSun: number[] | null = null;

/** 光影层每帧开头调：GPU 天色图要换太阳了就画一遍 */
export const prepareSkyColorMap = (gl: THREE.WebGLRenderer) => {
  if (!pendingSun || !gpu) return;
  (gpu.material.uniforms.uSun!.value as THREE.Vector3).set(pendingSun[0]!, pendingSun[1]!, pendingSun[2]!);
  const prevRenderTarget = gl.getRenderTarget();
  gl.setRenderTarget(gpu.rt);
  gl.render(gpu.scene, gpu.machine);
  gl.setRenderTarget(prevRenderTarget);
  pendingSun = null;
};

/** 放进画布里打开：sun = 场景坐标指向太阳；far = 地形远端（米）；algorithm = 天色图怎么展开 */
export const PhotonSky: React.FC<{ sun: readonly [number, number, number]; far: number; algorithm: SkyColorAlgorithm }> = ({ sun, far, algorithm }) => {
  useWriter(atmosphereSlot, disableAtmosphere);
  atmosphere.cloudsOnly = false;
  atmosphere.cloudLight = null;
  const gl = useThree((s) => s.gl);
  const advance = useThree((s) => s.advance);
  const [data, setData] = useState(cloudTexturesNow() && atmoLutNow());
  const [release] = useState(() => {
    if (cloudTexturesNow() && atmoLutNow()) return () => {};
    const handle = delayRender('Photon 天的散射表和云的噪声');
    let done = false;
    return () => {
      if (!done) continueRender(handle);
      done = true;
    };
  });
  useEffect(() => {
    if (!data)
      Promise.all([loadAtmoLut(), loadCloudTextures()]).then(
        ([l, c]) => {
          atmosphere.clouds = c;
          setData(l);
        },
        (e) => cancelRender(e),
      );
  }, [data]);
  if (data) {
    atmosphere.clouds ??= cloudTexturesNow();
    applyAtmosphere(
      data,
      sun,
      far,
      algorithm === 'GPU'
        ? {
            keyPrefix: 'gpu:',
            buildSky: (unitSun) => {
              const g = getGpu(data);
              pendingSun = unitSun;
              return { texture: g.rt.texture as unknown as THREE.DataTexture, external: true };
            },
          }
        : undefined,
    );
  }
  useEffect(() => {
    if (!data) return;
    if (!terrainPending(gl)) advance(performance.now());
    release();
  }, [data, gl, advance, release]);
  return null;
};
