// 无尽星空：无尽贪婪里无尽物品身上那层流动的星空，用户 12-22 要世界斩斩过的地方盖上它。
// 着色器照 Re:Avaritia 1.4.5（MIT）的 assets/avaritia/shaders/core/cosmic.fsh 搬：十六层星图各绕一根随机轴转，按视线方向取经纬，每层分格撒十种小图，叠加。
// 和原版两处不同：物品上按镜头转角补正，这里直接用世界里的视线方向，镜头怎么动星空都钉在天外；多了 reveal，按方块格一格格褪掉，露出后面被劈开的方块。
import * as THREE from 'three';
import { png } from '@engine/model/贴图.ts';
import cosmic0 from 'asset:贴图/特效/无尽星空/cosmic_0';
import cosmic1 from 'asset:贴图/特效/无尽星空/cosmic_1';
import cosmic2 from 'asset:贴图/特效/无尽星空/cosmic_2';
import cosmic3 from 'asset:贴图/特效/无尽星空/cosmic_3';
import cosmic4 from 'asset:贴图/特效/无尽星空/cosmic_4';
import cosmic5 from 'asset:贴图/特效/无尽星空/cosmic_5';
import cosmic6 from 'asset:贴图/特效/无尽星空/cosmic_6';
import cosmic7 from 'asset:贴图/特效/无尽星空/cosmic_7';
import cosmic8 from 'asset:贴图/特效/无尽星空/cosmic_8';
import cosmic9 from 'asset:贴图/特效/无尽星空/cosmic_9';

/** 十张小图横着排成一条，各取动画第一帧 */
const strip = () => {
  const files = [cosmic0, cosmic1, cosmic2, cosmic3, cosmic4, cosmic5, cosmic6, cosmic7, cosmic8, cosmic9].map((f) => png(f));
  const px = new Uint8Array(160 * 16 * 4);
  files.forEach((image, i) => {
    for (let y = 0; y < 16; y++) px.set(image.px.subarray(y * image.w * 4, y * image.w * 4 + 64), (y * 160 + i * 16) * 4);
  });
  const t = new THREE.DataTexture(px, 160, 16, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
};
let stripTexture: THREE.DataTexture | undefined;

const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vWorld;
varying vec3 vLocal;
void main() {
  vec4 w = modelMatrix * vec4( position, 1.0 );
  vWorld = w.xyz;
  vLocal = position;
  gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vWorld;
varying vec3 vLocal;
uniform sampler2D icons;
uniform float time;
uniform float size;
uniform float gain;
uniform float reveal;
uniform vec3 span;
mat3 turn( vec3 axis, float angle ) {
  axis = normalize( axis );
  float s = sin( angle ), c = cos( angle ), oc = 1.0 - c;
  return mat3( oc * axis.x * axis.x + c, oc * axis.x * axis.y - axis.z * s, oc * axis.z * axis.x + axis.y * s,
    oc * axis.x * axis.y + axis.z * s, oc * axis.y * axis.y + c, oc * axis.y * axis.z - axis.x * s,
    oc * axis.z * axis.x - axis.y * s, oc * axis.y * axis.z + axis.x * s, oc * axis.z * axis.z + c );
}
float hash31( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
void main() {
  #include <logdepthbuf_fragment>
  // 褪掉：先远后近、每格早晚差一点；快褪到的那几格亮一下边
  float edge = 0.0;
  if ( reveal > 0.0 ) {
    vec3 cell = floor( vLocal + 0.001 );
    float late = hash31( cell ) * 0.34 + 0.66 * clamp( 1.0 - ( cell.x - span.x ) / span.y, 0.0, 1.0 );
    if ( late < reveal * 1.08 ) discard;
    edge = smoothstep( 0.10, 0.0, late - reveal * 1.08 );
  }
  vec3 dir = normalize( vWorld - cameraPosition );
  vec3 col = vec3( 0.0 );
  float pulse = fract( time / 20.0 ) * 6.2831853;
  col = vec3( 0.07, sin( pulse ) * 0.03 + 0.10, cos( pulse ) * 0.04 + 0.24 );
  for ( int i = 0; i < 16; i++ ) {
    int mult = 16 - i, j = i + 7, k = j + 1;
    float rand1 = float( j * j * 4321 + j * 8 ) * 2.0;
    float rand2 = float( k * k * k * 239 + k * 37 ) * 3.6;
    float rand3 = mod( rand1 * 347.4 + rand2 * 63.4, 6283.1853 );
    vec3 ray = dir * turn( vec3( sin( mod( rand1, 6.2831853 ) ), sin( mod( rand2, 6.2831853 ) ), cos( rand3 ) ), rand3 );
    float rawu = 0.5 + atan( ray.z, ray.x ) / 6.2831853, rawv = 0.5 + asin( clamp( ray.y, -1.0, 1.0 ) ) / 3.14159265;
    float scale = float( mult ) * 0.5 + 2.75;
    float u = rawu * scale * size, v = ( rawv + time * 0.004 / size ) * scale * 0.6 * size;
    int tu = int( mod( floor( u * 16.0 ), 16.0 ) ), tv = int( mod( floor( v * 16.0 ), 16.0 ) );
    int symbol = ( ( 171 * tu + 489 * tv + 303 * ( i + 31 ) + 17209 ) ^ 10 ) % 101;
    if ( symbol >= 10 ) continue;
    int rotation = ( ( tu * 7 + tv * 13 ) % 5 + tu + 3 + tv * i ) % 8;
    vec2 r = fract( vec2( u, v ) * 16.0 );
    if ( rotation >= 4 ) { rotation -= 4; r.x = 1.0 - r.x; }
    vec2 o = rotation == 1 ? vec2( 1.0 - r.y, r.x ) : rotation == 2 ? 1.0 - r : rotation == 3 ? vec2( r.y, 1.0 - r.x ) : r;
    float t = textureLod( icons, vec2( ( float( symbol ) + clamp( o.x, 0.02, 0.98 ) ) / 10.0, clamp( o.y, 0.02, 0.98 ) ), 0.0 ).r;
    float a = t * ( 0.5 + 1.0 / float( mult ) ) * ( 1.0 - smoothstep( 0.15, 0.48, abs( rawv - 0.5 ) ) );
    col += vec3( mod( rand1, 29.0 ) / 29.0 * 0.3 + 0.4, mod( rand2, 35.0 ) / 35.0 * 0.4 + 0.6, mod( rand1, 17.0 ) / 17.0 * 0.3 + 0.7 ) * a;
  }
  col = clamp( col * gain, 0.0, 1.0 ) + vec3( 0.5, 0.75, 1.0 ) * edge;
  gl_FragColor = vec4( col, 1.0 );
}`;

/** 一份星空材质。size 越大星越小越密；reveal 0～1 按方块格褪掉，span 是褪的方向：[从哪个 x 起, 往东多长] */
export const cosmicMaterial = (o: { side?: THREE.Side; size?: number; gain?: number } = {}) => {
  stripTexture ??= strip();
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: o.side ?? THREE.FrontSide,
    toneMapped: false,
    fog: false,
    uniforms: { icons: { value: stripTexture }, time: { value: 0 }, size: { value: o.size ?? 2.2 }, gain: { value: o.gain ?? 1.15 }, reveal: { value: 0 }, span: { value: new THREE.Vector3(0, 1, 0) } },
  });
};
