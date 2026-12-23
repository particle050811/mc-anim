// 无尽星空：无尽贪婪里无尽物品身上那层流动的星空，用户 12-22 要世界斩斩过的地方盖上它。
// 图标层照 Re:Avaritia 1.4.5（MIT）的 assets/avaritia/shaders/core/cosmic.fsh 搬：十六层星图各绕一根随机轴转，按视线方向取经纬，每层分格撒十种小图，叠加。物品上按镜头转角补正，这里直接用世界里的视线方向，镜头怎么动星空都钉在天外。
// 整片铺开只有图标层就是一张平的壁纸，所以另加三样分出远近：压到近黑的底、扭着的星云、两层细碎的远星；图标里大而亮的算近、小而暗的算远。
// cosmicMaterial 贴在东西表面用（像开了个洞）；voidMaterial 是罩住全场的天外，gap 给了就只露出天裂开的那一条。剖面材质直接拿 cosmicGlsl 里的函数用。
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
/** 图标条：用 cosmicGlsl 的材质都要挂这一个 uniform */
export const cosmicIcons = () => ({ value: (stripTexture ??= strip()) });

/** 着色函数（颜色都是画面数值，直接写出去）：cosmicLayers 只有图标，cosmicSurface 贴在表面上的那种，starVoid 天外。dir 是世界里的视线方向（three 的坐标，Y 朝上） */
export const cosmicGlsl = /* glsl */ `
uniform sampler2D icons;
mat3 cosmicTurn( vec3 axis, float angle ) {
  axis = normalize( axis );
  float s = sin( angle ), c = cos( angle ), oc = 1.0 - c;
  return mat3( oc * axis.x * axis.x + c, oc * axis.x * axis.y - axis.z * s, oc * axis.z * axis.x + axis.y * s,
    oc * axis.x * axis.y + axis.z * s, oc * axis.y * axis.y + c, oc * axis.y * axis.z - axis.x * s,
    oc * axis.z * axis.x - axis.y * s, oc * axis.y * axis.z + axis.x * s, oc * axis.z * axis.z + c );
}
float cosmicHash( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float cosmicNoise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( cosmicHash( i ), cosmicHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( cosmicHash( i + vec3( 0, 1, 0 ) ), cosmicHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( cosmicHash( i + vec3( 0, 0, 1 ) ), cosmicHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( cosmicHash( i + vec3( 0, 1, 1 ) ), cosmicHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float cosmicFbm( vec3 p ) { float s = 0.0, a = 0.5; for ( int i = 0; i < 5; i++ ) { s += a * cosmicNoise( p ); p = p * 2.03 + vec3( 17.1, 5.3, 9.7 ); a *= 0.5; } return s; }
/* 第 from 层到第 to 层；size 越大图标越小越密；keep 留下几成 */
vec3 cosmicLayers( vec3 dir, float time, float size, int from, int to, float keep ) {
  vec3 col = vec3( 0.0 );
  for ( int i = from; i < to; i++ ) {
    int mult = 16 - i, j = i + 7, k = j + 1;
    float rand1 = float( j * j * 4321 + j * 8 ) * 2.0;
    float rand2 = float( k * k * k * 239 + k * 37 ) * 3.6;
    float rand3 = mod( rand1 * 347.4 + rand2 * 63.4, 6283.1853 );
    vec3 ray = dir * cosmicTurn( vec3( sin( mod( rand1, 6.2831853 ) ), sin( mod( rand2, 6.2831853 ) ), cos( rand3 ) ), rand3 );
    float rawu = 0.5 + atan( ray.z, ray.x ) / 6.2831853, rawv = 0.5 + asin( clamp( ray.y, -1.0, 1.0 ) ) / 3.14159265;
    float scale = float( mult ) * 0.5 + 2.75;
    float u = rawu * scale * size, v = ( rawv + time * 0.004 / size ) * scale * 0.6 * size;
    int tu = int( mod( floor( u * 16.0 ), 16.0 ) ), tv = int( mod( floor( v * 16.0 ), 16.0 ) );
    int symbol = ( ( 171 * tu + 489 * tv + 303 * ( i + 31 ) + 17209 ) ^ 10 ) % 101;
    if ( symbol >= 10 || ( keep < 1.0 && cosmicHash( vec3( float( tu ), float( tv ), float( i ) * 3.7 ) + floor( vec3( u, v, 0.0 ) ) * 17.0 ) > keep ) ) continue;
    int rotation = ( ( tu * 7 + tv * 13 ) % 5 + tu + 3 + tv * i ) % 8;
    vec2 r = fract( vec2( u, v ) * 16.0 );
    if ( rotation >= 4 ) { rotation -= 4; r.x = 1.0 - r.x; }
    vec2 o = rotation == 1 ? vec2( 1.0 - r.y, r.x ) : rotation == 2 ? 1.0 - r : rotation == 3 ? vec2( r.y, 1.0 - r.x ) : r;
    float t = textureLod( icons, vec2( ( float( symbol ) + clamp( o.x, 0.02, 0.98 ) ) / 10.0, clamp( o.y, 0.02, 0.98 ) ), 0.0 ).r;
    float a = t * ( 0.5 + 1.0 / float( mult ) ) * ( 1.0 - smoothstep( 0.15, 0.48, abs( rawv - 0.5 ) ) );
    col += vec3( mod( rand1, 29.0 ) / 29.0 * 0.3 + 0.4, mod( rand2, 35.0 ) / 35.0 * 0.4 + 0.6, mod( rand1, 17.0 ) / 17.0 * 0.3 + 0.7 ) * a;
  }
  return col;
}
/* 细碎的星：把方向放到 n 格的立方格里，每格最多一颗；亮度拉得很开，少数几颗特别亮 */
vec3 cosmicDust( vec3 d, float n, float density, float px ) {
  vec3 p = d * n, c = floor( p );
  float h = cosmicHash( c + n );
  if ( h > density ) return vec3( 0.0 );
  vec3 at = c + 0.25 + 0.5 * vec3( cosmicHash( c + 11.3 ), cosmicHash( c + 27.9 ), cosmicHash( c + 41.7 ) );
  float far = length( cross( normalize( at ), d ) ) * n, lum = pow( cosmicHash( c + 63.1 ), 5.0 ), r = max( px * n, 0.035 + 0.05 * lum );
  float k = smoothstep( r, r * 0.25, far ) * min( 1.0, ( 0.035 + 0.05 * lum ) / ( px * n ) );
  return mix( vec3( 1.0, 0.80, 0.70 ), vec3( 0.66, 0.80, 1.0 ), cosmicHash( c + 80.2 ) ) * k * ( 0.16 + 1.3 * lum );
}
/* 贴在东西表面上的：深蓝底、图标全开，一眼认得是无尽那层 */
vec3 cosmicSurface( vec3 dir, float time, float size ) {
  float pulse = fract( time / 20.0 ) * 6.2831853;
  return vec3( 0.07, sin( pulse ) * 0.03 + 0.10, cos( pulse ) * 0.04 + 0.24 ) + cosmicLayers( dir, time, size, 0, 16, 1.0 );
}
/* 一层离表面 back 格深的星，跟着 drift 慢慢流。at 是表面上的点、cam 是镜头（都在这块东西自己的坐标里，表面朝 y），cell 几格一颗：镜头一动，深浅几层互相错开，看得出表面后头是空的 */
vec3 cosmicDeep( vec3 at, vec3 cam, float back, float cell, vec2 drift, float px ) {
  vec3 v = normalize( at - cam );
  vec3 hit = at + v * back / max( 0.04, abs( v.y ) );
  vec2 q = ( hit.xz - drift ) / cell, c = floor( q );
  float keep = cosmicHash( vec3( c, back ) );
  if ( keep > 0.55 ) return vec3( 0.0 );
  vec2 own = c + 0.2 + 0.6 * vec2( cosmicHash( vec3( c, back + 3.1 ) ), cosmicHash( vec3( c, back + 7.7 ) ) );
  vec3 star = vec3( own.x * cell + drift.x, hit.y, own.y * cell + drift.y );
  float far = length( cross( star - at, v ) ), lum = pow( cosmicHash( vec3( c, back + 13.3 ) ), 3.0 ), size = cell * ( 0.035 + 0.075 * lum ), seen = px * length( star - cam ), r = max( size, seen );
  float k = smoothstep( r, r * 0.2, far ) * min( 1.0, size / seen );
  return mix( vec3( 0.62, 0.86, 1.0 ), vec3( 0.95, 0.72, 1.0 ), cosmicHash( vec3( c, back + 21.9 ) ) ) * k * ( 0.35 + 1.5 * lum );
}
/* 断面上的无尽：底下是流着的星河，图标、三层深浅不一的近星。比天外亮、密，一眼分得开 */
vec3 cosmicSlice( vec3 dir, vec3 at, vec3 cam, float time, float size, float px ) {
  vec3 q = dir * 5.0 + vec3( time * 0.012, - time * 0.020, 0.0 ), w = vec3( cosmicFbm( q ), cosmicFbm( q + 19.7 ), cosmicFbm( q + 41.3 ) ) - 0.5;
  float river = cosmicFbm( dir * 8.0 + w * 4.2 + vec3( 0.0, - time * 0.035, time * 0.015 ) ), veil = cosmicFbm( dir * 5.0 - w * 3.0 + 60.0 );
  vec3 col = mix( vec3( 0.045, 0.075, 0.27 ), vec3( 0.13, 0.07, 0.36 ), smoothstep( 0.38, 0.62, veil ) );
  col += vec3( 0.06, 0.30, 0.62 ) * pow( smoothstep( 0.44, 0.78, river ), 1.4 ) + vec3( 0.42, 0.16, 0.62 ) * pow( smoothstep( 0.50, 0.82, veil * 0.55 + river * 0.45 ), 2.0 );
  // 最大的几层另缩一号，不然一颗比旁边的树还大
  col += ( cosmicLayers( dir, time, size, 0, 12, 1.0 ) + cosmicLayers( dir, time, size * 1.45, 12, 16, 1.0 ) ) * 1.15;
  col += cosmicDeep( at, cam, 7.0, 5.0, vec2( time * 0.30, - time * 0.10 ), px ) + cosmicDeep( at, cam, 26.0, 7.0, vec2( time * 0.34, - time * 0.12 ), px ) * 0.9 + cosmicDeep( at, cam, 80.0, 11.0, vec2( time * 0.4, - time * 0.15 ), px ) * 0.8;
  return col;
}
/* 天外：近黑的底、斜着一道星云、两层碎星、图标。px 是一个像素张多大的角（弧度）。星云只留一道，别处压到近黑，前面的东西才跳得出来 */
vec3 starVoid( vec3 dir, float time, float px ) {
  vec3 q = dir * 1.7 + vec3( 0.0, 0.0, time * 0.004 ), w = vec3( cosmicFbm( q + 3.1 ), cosmicFbm( q + 19.7 ), cosmicFbm( q + 41.3 ) ) - 0.5;
  float cloud = cosmicFbm( dir * 2.7 + w * 2.4 + vec3( time * 0.006, 0.0, 0.0 ) ), dust = cosmicFbm( dir * 6.0 - w * 3.0 + 9.0 );
  float off = dot( dir, normalize( vec3( 0.10, 0.80, -0.60 ) ) ) + 0.10, band = exp( - pow( off * 2.9 + ( w.x + w.y ) * 1.0, 2.0 ) );
  float body = smoothstep( 0.46, 0.80, cloud + band * 0.22 ) * ( 0.12 + 0.88 * band );
  vec3 tint = mix( vec3( 0.07, 0.11, 0.40 ), vec3( 0.27, 0.08, 0.42 ), smoothstep( 0.40, 0.66, cosmicFbm( dir * 2.1 + 60.0 ) ) );
  tint = mix( tint, vec3( 0.03, 0.30, 0.40 ), smoothstep( 0.54, 0.70, cosmicFbm( dir * 2.7 + 90.0 ) ) * 0.8 );
  vec3 col = vec3( 0.006, 0.008, 0.024 ) + vec3( 0.010, 0.014, 0.05 ) * band + tint * body * ( 0.45 + 0.55 * smoothstep( 0.3, 0.6, dust ) ) * 0.85;
  col += vec3( 0.70, 0.55, 0.85 ) * pow( body, 5.0 ) * band * 0.16;
  col *= 1.0 - 0.65 * band * smoothstep( 0.48, 0.66, dust );
  float thick = 0.30 + 0.9 * band;
  col += cosmicDust( dir, 190.0, 0.12 * thick, px ) * 0.8 + cosmicDust( dir, 74.0, 0.035 * thick, px );
  // 图标收小、收暗、收稀：天外只是背景，亮的、密的留给断面
  col += cosmicLayers( dir, time, 7.0, 4, 12, 0.22 ) * ( 0.14 + 0.14 * band );
  return col;
}`;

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
uniform float time;
uniform float size;
uniform float gain;
uniform float reveal;
uniform vec3 span;
${cosmicGlsl}
void main() {
  #include <logdepthbuf_fragment>
  // 褪掉：先远后近、每格早晚差一点；快褪到的那几格亮一下边
  float edge = 0.0;
  if ( reveal > 0.0 ) {
    vec3 cell = floor( vLocal + 0.001 );
    float late = cosmicHash( cell ) * 0.34 + 0.66 * clamp( 1.0 - ( cell.x - span.x ) / span.y, 0.0, 1.0 );
    if ( late < reveal * 1.08 ) discard;
    edge = smoothstep( 0.10, 0.0, late - reveal * 1.08 );
  }
  gl_FragColor = vec4( clamp( cosmicSurface( normalize( vWorld - cameraPosition ), time, size ) * gain, 0.0, 1.0 ) + vec3( 0.5, 0.75, 1.0 ) * edge, 1.0 );
}`;

/** 一份贴在表面上的星空材质。size 越大星越小越密；reveal 0～1 按方块格褪掉，span 是褪的方向：[从哪个 x 起, 往东多长] */
export const cosmicMaterial = (o: { side?: THREE.Side; size?: number; gain?: number } = {}) =>
  new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: o.side ?? THREE.FrontSide,
    toneMapped: false,
    fog: false,
    uniforms: { icons: cosmicIcons(), time: { value: 0 }, size: { value: o.size ?? 2.2 }, gain: { value: o.gain ?? 1.15 }, reveal: { value: 0 }, span: { value: new THREE.Vector3(0, 1, 0) } },
  });

const sliceVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vAt;
varying vec3 vWorld;
flat varying vec3 vCam;
void main() {
  vAt = position;
  vCam = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz;
  vec4 w = modelMatrix * vec4( position, 1.0 );
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
}`;
const sliceFragment = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vAt;
varying vec3 vWorld;
flat varying vec3 vCam;
uniform float time;
uniform float gain;
${cosmicGlsl}
void main() {
  #include <logdepthbuf_fragment>
  vec3 view = normalize( vWorld - cameraPosition );
  gl_FragColor = vec4( clamp( cosmicSlice( view, vAt, vCam, time, 3.0, length( fwidth( view ) ) * 0.7 ) * gain, 0.0, 1.0 ), 1.0 );
}`;
/** 断面那种星空单独铺一片（朝着 y 的平面）：剖面那一块以外、一直通到天边的断面用 */
export const sliceMaterial = () => new THREE.ShaderMaterial({ vertexShader: sliceVertex, fragmentShader: sliceFragment, side: THREE.DoubleSide, toneMapped: false, fog: false, uniforms: { icons: cosmicIcons(), time: { value: 0 }, gain: { value: 1 } } });

const voidVertex = /* glsl */ `
varying vec3 vDir;
void main() { vDir = mat3( modelMatrix ) * position; gl_Position = projectionMatrix * viewMatrix * vec4( cameraPosition + vDir * 500.0, 1.0 ); }`;
const voidFragment = /* glsl */ `
varying vec3 vDir;
uniform float time;
uniform float gain;
${cosmicGlsl}
void main() {
  vec3 dir = normalize( vDir );
  gl_FragColor = vec4( clamp( starVoid( dir, time, length( fwidth( dir ) ) * 0.7 ) * gain, 0.0, 1.0 ), 1.0 );
}`;
/** 天外：套在单位球上，跟着镜头走，永远在最后面（不测深度、最先画） */
export const voidMaterial = () => new THREE.ShaderMaterial({ vertexShader: voidVertex, fragmentShader: voidFragment, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false, fog: false, uniforms: { icons: cosmicIcons(), time: { value: 0 }, gain: { value: 1 } } });
