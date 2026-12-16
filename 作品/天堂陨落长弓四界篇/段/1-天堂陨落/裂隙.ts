// 命中点周围按静止格记录共用面。只有相邻的两个实体属于不同碎块时，表面才有会裂开的缝。
// 六个方向各占一位，纹理用整数格读取，翻滚期间裂口跟随原材质。
import * as T from 'three';
import type { fractureField } from './岩层切分.ts';

type Debris = ReturnType<typeof fractureField>['debris'];
const width = 192, height = 112, below = 80;
const plane = width * height;

export function faultMask({ site, extent, parcel }: Debris) {
  const owners = new Uint32Array(plane * width);
  const mask = new Uint8Array(owners.length);
  for (let k = 0; k < site.length; k += 4) {
    const kind = extent[k + 3];
    if (kind === 3 || kind === 4 || kind === 5 || kind === 7) continue;
    const x = site[k] + width / 2, z = site[k + 2] + width / 2;
    if (x < 0 || x >= width || z < 0 || z >= width) continue;
    const y = Math.floor(site[k + 1] - extent[k + 1] * .5) + below;
    for (let j = Math.max(0, -y); j < extent[k + 1] && j + y < height; j++) {
      owners[x + (y + j) * width + z * plane] = parcel[k] + 1;
    }
  }
  function mark(i: number, next: number, bit: number) {
    if (owners[next] && owners[next] !== owners[i]) {
      mask[i] |= bit;
      mask[next] |= bit << 1;
    }
  }
  for (let z = 0; z < width; z++) for (let y = 0; y < height; y++) {
    let i = z * plane + y * width;
    for (let x = 0; x < width; x++, i++) {
      if (!owners[i]) continue;
      if (x + 1 < width) mark(i, i + 1, 1);
      if (y + 1 < height) mark(i, i + width, 4);
      if (z + 1 < width) mark(i, i + plane, 16);
    }
  }
  const tex = new T.Data3DTexture(mask, width, height, width);
  tex.format = T.RedIntegerFormat;
  tex.type = T.UnsignedByteType;
  tex.needsUpdate = true;
  return tex;
}

export const faultGLSL = /* glsl */ `
uniform highp usampler3D faults;
vec2 splitAt(vec3 point,vec3 face,float footprint) {
  vec3 p=point+vec3(${width / 2 + .5},${below}.,${width / 2 + .5})-.015*face;
  ivec3 cell=ivec3(floor(p));
  if(any(lessThan(cell,ivec3(0)))||any(greaterThanEqual(cell,textureSize(faults,0))))return vec2(0.);
  uint cuts=texelFetch(faults,cell,0).r;
  vec3 positive=vec3(uvec3(cuts)&uvec3(1,4,16))/vec3(1.,4.,16.);
  vec3 negative=vec3(uvec3(cuts)&uvec3(2,8,32))/vec3(2.,8.,32.);
  float inside=dot(max(face,vec3(0.)),positive)+dot(max(-face,vec3(0.)),negative);
  vec3 f=fract(p);
  float aa=clamp(.54*footprint,.008,.18);
  vec3 line=positive*(1.-smoothstep(.045-aa,.045+aa,1.-f))+negative*(1.-smoothstep(.045-aa,.045+aa,f));
  line*=1.-abs(face);
  float seam=max(max(line.x,line.y),line.z)*(1.-smoothstep(.06,.23,footprint));
  return vec2(seam,inside);
}`;
