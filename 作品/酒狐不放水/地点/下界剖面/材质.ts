// 下界剖面的材质：方块贴图取图集，光全是烘好的（遮蔽、方块光、岩浆海往上映的红光），不吃场景的灯；洞里越深越沉进下界的红雾。
// 剖面只有三百来格长，再往外一直到天边的断面用 farCutMaterial：石头、洞、岩浆海都是现画的，盖着的星空跟着一起褪。
// 外侧面（flags 8）往下、往两头暗下去，亮的只留给断口附近和洞口一圈。断面（flags 2）上盖着染蓝的银河：靠近断面边缘的几格一开始就露着方块；reveal 从 0 到 1 时从边上往里褪，尘带里暗的先透出石头，云收成一缕缕，最后剩几颗星一颗颗灭。空腔不盖，从断面看进去是亮着的洞。
import * as THREE from 'three';
import { blockAtlas } from '@engine/voxel/真实方块图集.ts';
import { cosmicGlsl, galaxyUniforms } from '../../特效/星空.ts';
import { lavaGlsl } from '../../特效/岩浆面.ts';
import { slab } from './体素.ts';

/** 褪到一半的样子：看这一点有多亮，暗的先透、亮的后灭。late 这一格轮到第几格褪，edge 现在褪到第几格，span 断面有剖面的几倍高 */
const meltGlsl = /* glsl */ `
vec3 melting( vec3 stone, vec3 star, float late, float edge, float span ) {
  float bright = clamp( dot( star, vec3( 0.36, 0.5, 0.14 ) ) * 1.25, 0.0, 1.0 );
  float shown = smoothstep( 0.0, 6.0 * span, min( late, 0.55 * late + 20.0 * span * bright ) - edge );
  return mix( stone, star, shown ) + star * 0.35 * shown * ( 1.0 - shown );
}`;
const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 tile;
attribute vec4 lit;
attribute float rim;
uniform vec4 atlasGrid;
varying vec2 vUvAt;
varying vec4 vLit;
varying vec3 vAt;
varying vec3 vWorld;
flat varying vec4 vRect;
flat varying vec3 vN;
flat varying float vRim;
flat varying float vFlags;
flat varying vec3 vCam;
void main() {
  float col = mod( tile.x, atlasGrid.x ), row = floor( tile.x / atlasGrid.x );
  vUvAt = vec2( ( col + tile.y / 1024.0 ) / atlasGrid.x, ( row + tile.z / 1024.0 ) / atlasGrid.y );
  vRect = vec4( ( col + atlasGrid.z ) / atlasGrid.x, ( row + atlasGrid.z ) / atlasGrid.y, ( col + 1.0 - atlasGrid.z ) / atlasGrid.x, ( row + 1.0 - atlasGrid.z ) / atlasGrid.y );
  vLit = lit;
  vFlags = tile.w;
  vRim = rim;
  vN = normalize( mat3( modelMatrix ) * normal );
  vAt = position / 64.0;
  vCam = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz / 64.0;
  vec4 w = modelMatrix * vec4( position, 1.0 );
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vUvAt;
varying vec4 vLit;
varying vec3 vAt;
varying vec3 vWorld;
flat varying vec4 vRect;
flat varying vec3 vN;
flat varying float vRim;
flat varying float vFlags;
flat varying vec3 vCam;
uniform sampler2D map;
uniform float sec;
uniform float cosmicSec;
uniform float reveal;
uniform float bare;
uniform float cover;
uniform float sear;
uniform float exterior;
uniform float lamp;
uniform float cutAt;
uniform vec3 keyDir;
uniform vec3 keyColor;
uniform vec3 fill;
uniform vec3 fogColor;
uniform float red;
uniform float haze;
uniform vec3 hazeColor;
uniform vec4 spots[ 4 ];
uniform vec3 spotColors[ 4 ];
${cosmicGlsl}
${meltGlsl}
${lavaGlsl}
vec3 encode( vec3 c ) {
  #ifdef TONE_MAPPING
  c = toneMapping( c );
  #endif
  return linearToOutputTexel( vec4( c, 1.0 ) ).rgb;
}
void main() {
  #include <logdepthbuf_fragment>
  int flags = int( vFlags + 0.5 );
  bool glow = ( flags & 1 ) > 0, cutFace = ( flags & 2 ) > 0, lava = ( flags & 4 ) > 0, west = ( flags & 8 ) > 0;
  vec4 tex = texture2D( map, clamp( vUvAt, vRect.xy, vRect.zw ) );
  if ( tex.a < 0.5 ) discard;
  vec3 view = normalize( vWorld - cameraPosition );
  float ao = vLit.x, near = vLit.y, up = vLit.z, deep = vLit.w, mouth = exp( - deep * 7.0 );
  // 洞外的面吃星光（主光加一点环境光），进洞几格就没了；洞里靠方块光和岩浆映上来的红
  float fromCut = abs( vAt.y - cutAt ), outer = exterior * ( 0.10 + 0.90 * exp( - fromCut / 46.0 ) ) * ( 0.30 + 0.70 * smoothstep( -118.0, 2.0, vAt.z ) );
  vec3 light = fill * outer * mix( 0.05, 1.0, mouth ) * ( 0.72 + 0.28 * vN.y );
  light += keyColor * outer * max( 0.0, dot( vN, keyDir ) ) * mouth * mouth;
  // 洞里的光映到外侧面洞口一圈，低处靠着岩浆海的更黄；断面上的星光从棱上漫过来
  if ( west ) light += mix( vec3( 1.0, 0.36, 0.09 ), vec3( 1.0, 0.16, 0.05 ), smoothstep( -90.0, -30.0, vAt.z ) ) * ( 0.95 * exp( - vRim * 0.34 ) + 0.34 * exp( - vRim * 0.085 ) ) * exterior * 1.5 + vec3( 0.30, 0.52, 1.25 ) * exp( - fromCut * 0.22 ) * exterior * 1.3;
  light += vec3( 1.0, 0.50, 0.19 ) * near * near * ( 0.5 + near ) * 3.0 * lamp;
  light += vec3( 1.0, 0.20, 0.045 ) * up * ( 1.25 - 0.45 * vN.y ) * red;
  for ( int i = 0; i < 4; i++ ) {
    if ( spots[ i ].w <= 0.0 ) continue;
    vec3 to = spots[ i ].xyz - vWorld;
    float d = length( to ), k = max( 0.0, 1.0 - d / spots[ i ].w );
    light += spotColors[ i ] * k * k * ( 0.35 + 0.65 * max( 0.0, dot( vN, to / max( d, 0.01 ) ) ) );
  }
  // 大片的深浅：同一种石头铺几百格，远看不能是一整块平的颜色
  float broad = 0.62 + 0.62 * cosmicNoise( vAt * vec3( 0.045, 0.045, 0.10 ) ) + 0.22 * ( cosmicNoise( vAt * 0.21 + 30.0 ) - 0.5 );
  vec3 c = tex.rgb * light * mix( 0.42, 1.0, ao ) * mix( broad, 1.0, up );
  if ( glow && ! lava ) c = tex.rgb * tex.rgb * 2.6;
  float fog = 1.0 - exp( - deep * deep * 5.6 );
  c = mix( c, fogColor * ( 0.55 + 1.5 * up ), fog );
  vec3 col = encode( c );
  if ( lava ) {
    vec2 at = abs( vN.y ) > 0.5 ? vAt.xy : vec2( abs( vN.x ) > abs( vN.z ) ? vAt.y : vAt.x, vAt.z * 0.55 );
    col = mix( lavaColor( at, sec ), encode( fogColor * 3.0 ), fog * 0.75 );
  }
  if ( cutFace && ! lava ) {
    vec2 cell = floor( vec2( vAt.x, vAt.z ) + 0.001 ), in01 = fract( vec2( vAt.x, vAt.z ) );
    float h = cosmicHash( vec3( cell, 7.0 ) ), patchy = cosmicNoise( vec3( cell * 0.16, 3.0 ) ), late = vRim - 1.0 + h * 1.7 - patchy * 3.4;
    // 褪到第几格：bare 是一开始就露着的，reveal 推着它往里走
    float edge = bare + reveal * 40.0, k = late - edge;
    if ( k > 0.0 && cover > 0.0 ) {
      float line = 1.0 - smoothstep( 0.0, 0.09, min( min( in01.x, 1.0 - in01.x ), min( in01.y, 1.0 - in01.y ) ) );
      vec3 star = cosmicSlice( vAt, vCam, cosmicSec, length( fwidth( view ) ) * 0.7 );
      // 没褪的时候照方块格盖着：边上一圈亮，近边的格子还认得出
      vec3 whole = star + vec3( 0.10, 0.18, 0.40 ) * line * 0.5 * exp( - k * 0.16 ) + dot( tex.rgb, vec3( 0.33 ) ) * vec3( 0.05, 0.07, 0.16 ) + vec3( 0.42, 0.70, 1.0 ) * exp( - k * 1.6 ) * 0.32;
      col = mix( col, mix( whole, melting( col, star, late, edge, 1.0 ), smoothstep( 0.0, 0.06, reveal ) ), cover );
    }
    // 刚切开那一下，断面从边缘往里烧着
    col += vec3( 0.42, 0.66, 1.0 ) * sear * exp( - ( vRim - 1.0 ) * 0.35 );
  }
  col = mix( col, hazeColor, 1.0 - exp( - haze * length( vWorld - cameraPosition ) ) );
  gl_FragColor = vec4( col, 1.0 );
}`;

/** 这一刻的样子。颜色是线性的（hazeColor 是画面数值） */
export type SlabLook = {
  /** 场里的秒（岩浆流动）、星空自己的钟 */
  sec: number;
  cosmicSec: number;
  /** 星空褪到几成 */
  reveal: number;
  /** 一开始边上就露着几格 */
  bare: number;
  /** 盖没盖着星空（0 = 刚切开还没盖上） */
  cover: number;
  /** 断面边缘刚切开的灼光 */
  sear: number;
  /** 洞外那层光多亮、主光从哪来 */
  exterior: number;
  /** 岩浆海往上映多红 */
  red: number;
  /** 洞里萤石、岩浆这些方块光几成，不给就是 1 */
  lamp?: number;
  /** 隔得远的雾（每格）、雾是什么颜色（不给就是冷的深蓝） */
  haze: number;
  hazeColor?: readonly [number, number, number];
  /** 另外几盏近处的灯：three 坐标、照多远、颜色 */
  spots?: readonly { at: readonly [number, number, number]; far: number; color: readonly [number, number, number] }[];
};
export const slabMaterial = () => {
  const { original, rows, cols, cell } = blockAtlas();
  return new THREE.ShaderMaterial({
    vertexShader, fragmentShader, toneMapped: true, fog: false,
    uniforms: {
      ...galaxyUniforms(), map: { value: original }, atlasGrid: { value: new THREE.Vector4(cols, rows, 0.5 / cell, 0) },
      sec: { value: 0 }, cosmicSec: { value: 0 }, reveal: { value: 0 }, bare: { value: 1.1 }, cutAt: { value: -slab.cutZ }, cover: { value: 1 }, sear: { value: 0 }, exterior: { value: 1 }, lamp: { value: 1 }, red: { value: 1 }, haze: { value: 0 },
      keyDir: { value: new THREE.Vector3(-0.62, 0.55, 0.56).normalize() }, keyColor: { value: new THREE.Color(2.5, 2.3, 2.3) }, fill: { value: new THREE.Color(0.72, 0.68, 0.86) },
      fogColor: { value: new THREE.Color(0.16, 0.022, 0.012) }, hazeColor: { value: new THREE.Vector3(0.03, 0.035, 0.10) },
      spots: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, spotColors: { value: Array.from({ length: 4 }, () => new THREE.Color(0, 0, 0)) },
    },
  });
};
export const applyLook = (m: THREE.ShaderMaterial, look: SlabLook) => {
  const u = m.uniforms;
  for (const k of ['sec', 'cosmicSec', 'reveal', 'bare', 'cover', 'sear', 'exterior', 'red', 'haze'] as const) u[k]!.value = look[k];
  u.lamp!.value = look.lamp ?? 1;
  if (look.hazeColor) (u.hazeColor!.value as THREE.Vector3).set(...look.hazeColor);
  for (let i = 0; i < 4; i++) {
    const s = look.spots?.[i];
    (u.spots!.value as THREE.Vector4[])[i]!.set(...(s ? s.at : [0, 0, 0] as const), s ? s.far : 0);
    (u.spotColors!.value as THREE.Color[])[i]!.setRGB(...(s ? s.color : [0, 0, 0] as const));
  }
};

const farVertex = /* glsl */ `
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
const farFragment = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vAt;
varying vec3 vWorld;
flat varying vec3 vCam;
uniform float sec;
uniform float cosmicSec;
uniform float reveal;
uniform float bare;
uniform float haze;
uniform vec3 hazeColor;
uniform vec2 ends;
uniform float shade;
${cosmicGlsl}
${meltGlsl}
${lavaGlsl}
void main() {
  #include <logdepthbuf_fragment>
  vec3 view = normalize( vWorld - cameraPosition );
  // 越往外一格画得越宽：擦着墙看过去，横着的一格早就比一个像素细了。宽度钉在世界里，镜头动也不跳
  float high = vAt.z, off = max( ends.x - vAt.x, vAt.x - ends.y ), wide = off < 24.0 ? 1.0 : off < 72.0 ? 2.0 : off < 200.0 ? 4.0 : off < 600.0 ? 8.0 : 24.0;
  vec2 cell = floor( ( vAt.xz + 0.001 ) / vec2( wide, 1.0 ) ) * vec2( wide, 1.0 ), foot = fwidth( vAt.xz ), q = cell + vec2( 0.5 * wide, 0.5 );
  float fine = 1.0 - smoothstep( 0.6, 1.8, max( foot.x / wide, foot.y ) ), h = mix( 0.5, cosmicHash( vec3( cell, 7.0 ) ), fine );
  // 洞：噪声高过 th 的地方是空的，横着连成长长的一层；挨着剖面那一头收成实心，接得上
  float th = 0.06, room = cosmicFbm( vec3( q.x * 0.011, q.y * 0.045, 3.0 ) ) - 0.5 + 0.05 * ( cosmicNoise( vec3( q * vec2( 0.11, 0.34 ), 8.0 ) ) - 0.5 ) - 0.4 * exp( - off / 9.0 ) - 0.3 * smoothstep( -16.0, 0.0, high ) - 0.3 * smoothstep( -108.0, -120.0, high );
  vec3 col;
  if ( room > th ) {
    // 洞里：顶上暗、底下叫岩浆映亮，地上高高低低堆着绯红的一层
    float heap = cosmicNoise( vec3( q.x * 0.05, 4.0, 1.0 ) ) * 0.05, low = exp( - max( 0.0, high + 89.0 ) / 30.0 );
    col = high < -89.0 ? lavaColor( vec2( vAt.x, high * 0.55 ), sec ) : mix( vec3( 0.15, 0.022, 0.018 ), vec3( 0.46, 0.12, 0.03 ), low );
    if ( high > -88.0 && room - th < 0.03 + heap && cosmicFbm( vec3( q.x * 0.011, ( q.y - 6.0 ) * 0.045, 3.0 ) ) - 0.5 < th ) col = mix( vec3( 0.34, 0.03, 0.03 ), vec3( 0.46, 0.09, 0.03 ), low ) * ( 0.7 + 0.6 * h );
  } else {
    float broad = 0.62 + 0.72 * cosmicNoise( vec3( vAt.xz * vec2( 0.03, 0.09 ), 5.0 ) ) + 0.2 * ( cosmicNoise( vec3( vAt.xz * vec2( 0.13, 0.30 ), 9.0 ) ) - 0.5 ), rim = min( min( 7.0 - high, high + 121.0 ), ( th - room ) * 85.0 );
    col = vec3( 0.335, 0.034, 0.055 ) * broad * ( 0.80 + 0.40 * h );
    // 顶上几格基岩，越往下越稀；远得分不出一格一格时按掺了几成的颜色画
    float grit = clamp( ( 6.0 - high ) / 5.0, 0.0, 1.0 ), rock = mix( 1.0 - grit, step( grit, h ), fine );
    col = mix( col, vec3( 0.27, 0.25, 0.27 ) * ( 0.55 + 0.7 * h ), rock );
    col += vec3( 0.30, 0.06, 0.02 ) * exp( - ( th - room ) * 30.0 );
    float patchy = cosmicNoise( vec3( cell * 0.16, 3.0 ) ), late = rim - 1.0 + h * 1.7 - patchy * 3.4, edge = bare + reveal * 66.0;
    col *= shade;
    if ( late > edge ) {
      vec3 star = cosmicSlice( vAt, vCam, cosmicSec, length( fwidth( view ) ) * 0.7 );
      col = mix( star + vec3( 0.42, 0.70, 1.0 ) * exp( ( edge - late ) * 1.6 ) * 0.32 * fine, melting( col, star, late, edge, 1.65 ), smoothstep( 0.0, 0.06, reveal ) );
    }
  }
  gl_FragColor = vec4( mix( col, hazeColor, 1.0 - exp( - haze * length( vWorld - cameraPosition ) ) ), 1.0 );
}`;
/** 剖面那一块以外的断面，朝着 y 的平面；颜色都是画面数值。shade 这一面石头的明暗，照剖面那边量的 */
export const farCutMaterial = (shade: number) => new THREE.ShaderMaterial({
  vertexShader: farVertex, fragmentShader: farFragment, side: THREE.DoubleSide, toneMapped: false, fog: false,
  uniforms: { ...galaxyUniforms(), sec: { value: 0 }, cosmicSec: { value: 0 }, reveal: { value: 0 }, bare: { value: 1.1 }, haze: { value: 0 }, hazeColor: { value: new THREE.Vector3(0.03, 0.035, 0.10) }, ends: { value: new THREE.Vector2(slab.x0, slab.x1) }, shade: { value: shade } },
});
export const applyFarLook = (m: THREE.ShaderMaterial, look: SlabLook) => { for (const k of ['sec', 'cosmicSec', 'reveal', 'bare', 'haze'] as const) m.uniforms[k]!.value = look[k]; };
