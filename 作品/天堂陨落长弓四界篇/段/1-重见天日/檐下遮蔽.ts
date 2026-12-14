// 近处的柱廊、岩阶和洞口随整片地形翻转。像月壳一样在原坐标记录遮挡体积，采样随法线走。
// 八片断板各占一格纹理空间。会剥落的边砖不写入静态体积，避免飞走以后影子还贴在墙上。
import { Data3DTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat } from 'three';
import type { Airborne } from './云下航线.ts';
import type { fallenField } from './坠岛来源.ts';

export function overhangs(tracks: Airborne[], { site, extent }: ReturnType<typeof fallenField>['attributes']) {
  const near = tracks.filter(t => t.close);
  const count = Math.ceil(Math.cbrt(near.length));
  const half = Math.ceil(Math.max(...near.map(t => t.body.radius))) + 7;
  const width = 2 * half * count;
  const bytes = new Uint8Array(width ** 3);
  const slots = new Int16Array(tracks.length);
  near.forEach((track, slot) => {
    const { body } = track;
    const carrier = tracks.indexOf(track);
    slots[carrier] = slot + 1;
    const x = half + 2 * half * (slot % count);
    const y = half + 2 * half * (Math.floor(slot / count) % count);
    const z = half + 2 * half * Math.floor(slot / (count * count));
    const cell = (i: number) => Math.round(site[i] - extent[i] / 2);
    for (let i = 4 * body.first; i < 4 * body.end; i += 4) {
      if (site[i + 3] !== carrier || extent[i + 3] === 3) continue;
      const start = x + cell(i) + width * (y + cell(i + 1) + width * (z + cell(i + 2)));
      for (let k = 0; k < extent[i + 2]; k++) for (let j = 0; j < extent[i + 1]; j++) {
        const row = start + (j + k * width) * width;
        bytes.fill(255, row, row + extent[i]);
      }
    }
  });
  const map = new Data3DTexture(bytes, width, width, width);
  map.format = RedFormat;
  map.generateMipmaps = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return { slots, map, uniforms: { overhang: { value: map }, pitch: { value: 2 * half }, rows: { value: count } } };
}

export const shade = /* glsl */ `
uniform highp sampler3D overhang;
uniform float pitch,rows;
float cover(vec3 p,vec3 n,float number){
  if(number<.5)return 1.;
  float k=number-1.;
  vec3 tile=vec3(mod(k,rows),mod(floor(k/rows),rows),floor(k/(rows*rows)));
  float unit=1./(pitch*rows);
  vec3 origin=(tile+.5)/rows+p*unit;
  float pocket=textureLod(overhang,origin+n*.59*unit,0.).r;
  float wall=textureLod(overhang,origin+n*1.34*unit,1.24).r;
  float roof=textureLod(overhang,origin+n*2.8*unit,2.23).r;
  return 1.-clamp(.69*pocket+.7*wall+.52*roof,0.,.77);
}`;
