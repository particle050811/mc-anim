// 断面上盖着的星空：每半边世界一整张平面，贴在刀口面前头两厘米，东西一直伸到天边、往下伸到看不见，把洞、岩浆海一起盖住，看上去是一刀切平的。
// 过了很久它一格格退掉（drain），后头就是剖面真正的方块。颜色都是画面数值。放在半边世界的组里（坐标是没挪过的场景坐标）。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { farthestGlsl } from '../../../地点/下界剖面/材质.ts';
import { slab } from '../../../地点/下界剖面/体素.ts';
import type { Side } from '../../../地点/下界剖面/姿态.ts';
import { hellSkyGlsl, hellUniforms } from '../../../地点/教堂外/地狱天.ts';
import { groundY } from '../../../地点/教堂外/战场.ts';
import { cosmicGlsl, galaxyUniforms } from '../../../特效/星空.ts';

const cutY = -slab.cutZ, reach = 3000;
const vertexShader = /* glsl */ `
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

/** 银河往 g（银道坐标里的方向）看过去是什么样：冷色，先看见大块的明暗，再看见细节，亮星只有寥寥几颗 */
const paneSkyGlsl = /* glsl */ `
const vec3 lumOf = vec3( 0.3, 0.6, 0.1 );
/* 看到底是什么颜色 */
const vec3 abyss = vec3( 0.022, 0.055, 0.150 );
vec3 frost( float k ) {
  vec3 c = mix( vec3( 0.012, 0.027, 0.078 ), vec3( 0.030, 0.078, 0.235 ), smoothstep( 0.0, 0.28, k ) );
  c = mix( c, vec3( 0.120, 0.270, 0.600 ), smoothstep( 0.22, 0.52, k ) );
  c = mix( c, vec3( 0.50, 0.70, 0.96 ), smoothstep( 0.46, 0.78, k ) );
  return mix( c, vec3( 0.97, 0.98, 1.0 ), smoothstep( 0.76, 1.0, k ) );
}
/* 真银河这一点：x 细节多亮（线性光）、y 偏不偏红、z 糊掉细节以后这一大片多亮。银心那一片用密的那张，别处用全天那张 */
vec3 milkyLight( vec3 g ) {
  float lon = atan( g.y, g.x ), lat = asin( clamp( g.z, -1.0, 1.0 ) );
  vec2 uv = vec2( 0.5 - lon / 6.2831853, 0.5 - lat / 1.5707963 ), dx = dFdx( uv ), dy = dFdy( uv ), cu = vec2( 0.5 - lon / 1.5707963, 0.5 - lat / 0.5235988 );
  dx.x -= floor( dx.x + 0.5 );
  dy.x -= floor( dy.x + 0.5 );
  float core = smoothstep( 0.0, 0.16, min( min( cu.x, 1.0 - cu.x ), min( cu.y, 1.0 - cu.y ) * 0.8 ) );
  vec3 light = galaxyLight( mix( textureGrad( galaxy, uv, dx * 5.0, dy * 5.0 ).rgb, textureGrad( cloud, clamp( cu, 0.0, 1.0 ), dx * vec2( 4.0, 3.0 ), dy * vec2( 4.0, 3.0 ) ).rgb, core ) );
  vec3 wide = vec3( 0.0 );
  for ( int i = 0; i < 4; i ++ ) wide += 0.25 * textureLod( galaxy, uv + ( vec2( float( i & 1 ), float( i >> 1 ) ) - 0.5 ) * vec2( 0.012, 0.048 ), 6.0 ).rgb;
  return vec3( dot( light, lumOf ), clamp( ( light.r / max( light.b, 0.00001 ) - 1.1 ) * 0.5, 0.0, 1.0 ), dot( galaxyLight( wide ), lumOf ) );
}
float milkyTone( float l ) { return pow( 1.0 - exp( - max( l - 0.0014, 0.0 ) * 21.0 ), 0.80 ); }
/* 寥寥几颗亮星：n 是把天分成几格，density 几成的格里有。实心的小点，外头一圈很淡的晕，晕到格子边正好没了 */
vec3 loneStar( vec3 d, float n, float density, float px ) {
  vec3 p = d * n, c = floor( p ), q = abs( p - c - 0.5 );
  if ( cosmicHash( c + n ) > density ) return vec3( 0.0 );
  vec3 at = normalize( c + 0.38 + 0.24 * vec3( cosmicHash( c + 11.3 ), cosmicHash( c + 27.9 ), cosmicHash( c + 41.7 ) ) );
  float far = length( cross( at, d ) ), lum = pow( cosmicHash( c + 63.1 ), 2.0 ), room = smoothstep( 0.0, 0.16, 0.5 - max( q.x, max( q.y, q.z ) ) );
  float core = starSpot( far, 0.0010 + 0.0011 * lum, px ), halo = ( 0.30 * exp( - far * 420.0 ) + 0.10 * exp( - far * 110.0 ) ) * ( 0.3 + 0.7 * lum ) * room;
  return mix( vec3( 1.0, 0.90, 0.80 ), vec3( 0.78, 0.88, 1.0 ), smoothstep( 0.1, 0.3, cosmicHash( c + 80.2 ) ) ) * ( core * ( 0.75 + 0.6 * lum ) + halo );
}
vec3 paneSky( vec3 g, float px ) {
  vec3 l = milkyLight( g );
  float k = milkyTone( l.x ), broad = milkyTone( l.z );
  vec3 c = frost( min( 1.0, 0.98 * k + 0.12 * broad ) ) + vec3( 0.022, 0.068, 0.205 ) * broad * ( 1.0 - 0.6 * k );
  c *= 1.0 + l.y * smoothstep( 0.35, 0.9, k ) * vec3( 0.30, 0.02, -0.16 );
  // 银河以外也不是空的：从带子边上往外一路淡下去的蓝，里头有大团的深浅，稀稀落落几颗小星
  c += ( 1.0 - k ) * vec3( 0.032, 0.084, 0.226 ) * ( 0.30 + 1.1 * smoothstep( 0.30, 0.80, cosmicFbm( g * 2.6 + 7.0 ) ) ) * ( 0.32 + exp( - g.z * g.z * 4.0 ) );
  return c + cosmicDust( g, 150.0, 0.014 + 0.05 * k, px ) * 0.24 + cosmicDust( g, 40.0, 0.05, px ) * 0.8 + loneStar( g, 9.0, 0.10, px );
}`;

const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vAt;
varying vec3 vWorld;
flat varying vec3 vCam;
uniform float drain;
uniform float heat;
uniform vec3 anchor;
uniform vec2 slip;
${cosmicGlsl}
${hellSkyGlsl}
${paneSkyGlsl}
/* 墙里头的天离得极远，不是无穷远：镜头挪了，它跟着慢慢错开。顺着墙飞的时候错得少，不然一秒就转走了 */
vec3 paneFrame( vec3 v ) {
  vec3 d = normalize( v + ( vCam - anchor ) * vec3( 0.0004, 0.0045, 0.0030 ) );
  d.xz = mat2( slip.x, slip.y, - slip.y, slip.x ) * d.xz;
  return galaxyFrame * vec3( d.x, d.z, - d.y );
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 ray = vAt - vCam;
  float dist = length( ray ), down = ${groundY.toFixed(1)} - vAt.z;
  vec3 v = ray / dist;
  float px = length( fwidth( v ) ) * 0.7;
  vec3 star = paneSky( paneFrame( v ), px );
  // 退掉：从上沿往下，像水一道道往下淌，照方块格走
  vec2 cell = floor( vAt.xz + 0.001 );
  float late = 0.70 * clamp( down / 118.0, 0.0, 1.0 ) + 0.20 * cosmicNoise( vec3( cell.x * 0.045, cell.y * 0.012, 4.0 ) ) + 0.05 * cosmicNoise( vec3( cell.x * 0.33, cell.y * 0.04, 9.0 ) ) + 0.03 * cosmicHash( vec3( cell, 7.0 ) ), left = late - drain * 1.03 + 0.01;
  if ( drain > 0.0 && left < 0.0 ) discard;
  star += step( 0.0001, drain ) * ( vec3( 0.50, 0.76, 1.0 ) * exp( - left * 120.0 ) + vec3( 0.03, 0.12, 0.34 ) * exp( - left * 22.0 ) );
  // 刚切开的上沿：窄窄一道往下漫的亮
  star += vec3( 0.42, 0.62, 1.0 ) * heat * 0.5 * exp( - down * 0.9 );
  // 越往下越沉，沉到底也还是深蓝，不到死黑
  star *= 0.66 + 0.34 * exp( - max( down, 0.0 ) / 240.0 );
  float fog = 1.0 - exp( - pow( dist / 900.0, 1.6 ) );
  vec3 haze = mix( abyss, hellHaze( normalize( vec3( ray.xy, 0.0 ) ) ) * vec3( 0.62, 0.50, 0.50 ), exp( - max( down, 0.0 ) / 70.0 ) );
  gl_FragColor = vec4( mix( star, haze, fog ), 1.0 );
}`;

const flat = new Map<Side, THREE.BufferGeometry>();
const geometryOf = (side: Side) => {
  let g = flat.get(side);
  if (!g) {
    const y = cutY - (side === 'north' ? 0.02 : -0.02), [x0, x1, lo, hi] = [slab.x0 - reach, slab.x1 + reach, -reach, groundY];
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, lo, x1, y, lo, x1, y, hi, x0, y, lo, x1, y, hi, x0, y, hi], 3));
    flat.set(side, g);
  }
  return g;
};
export type PaneLook = {
  /** 退掉几成 */
  drain: number;
  /** 刀口多热（0～1） */
  heat: number;
  /** 南半边的天错开几度（绕墙的法线转） */
  slip: number;
  /** 墙里头的天对着谁摆：裂开那一刻镜头在哪（这半边自己的坐标） */
  anchor: V3;
};
export const StarPane: React.FC<{ side: Side; look: PaneLook }> = ({ side, look }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(geometryOf(side), new THREE.ShaderMaterial({
      vertexShader, fragmentShader, side: THREE.DoubleSide, toneMapped: false, fog: false,
      uniforms: { ...galaxyUniforms(), ...hellUniforms, drain: { value: 0 }, heat: { value: 0 }, anchor: { value: new THREE.Vector3() }, slip: { value: new THREE.Vector2(1, 0) } },
    }));
    m.frustumCulled = false;
    return m;
  }, [side]);
  const u = mesh.material.uniforms;
  u.drain!.value = look.drain;
  u.heat!.value = look.heat;
  u.anchor!.value.set(...look.anchor);
  const turn = side === 'south' ? (look.slip * Math.PI) / 180 : 0;
  u.slip!.value.set(Math.cos(turn), Math.sin(turn));
  return look.drain >= 1 ? null : <primitive object={mesh} />;
};

const domeVertex = /* glsl */ `
varying vec3 vDir;
void main() { vDir = mat3( modelMatrix ) * position; gl_Position = projectionMatrix * viewMatrix * vec4( cameraPosition + vDir * 500.0, 1.0 ); }`;
const domeFragment = /* glsl */ `
varying vec3 vDir;
uniform float ember;
${cosmicGlsl}
${hellSkyGlsl}
${paneSkyGlsl}
${farthestGlsl}
void main() {
  vec3 dir = normalize( vDir );
  float px = length( fwidth( dir ) ) * 0.7;
  // 天上那道口子越贴近地平线越淹在红雾里，断口就收成天边一个点；地平线底下只在两面墙合到一起的那条缝里露一线，颜色同墙的最深处
  vec3 haze = hellHaze( normalize( vec3( dir.x, - dir.z, 0.0001 ) ) ) * vec3( 0.62, 0.50, 0.50 );
  gl_FragColor = vec4( clamp( dir.y > 0.0 ? mix( paneSky( galaxyFrame * dir, px ), haze, exp( - dir.y * 26.0 ) ) : mix( mix( abyss, haze, exp( dir.y * 14.0 ) ), farthest( dir ), ember ), 0.0, 1.0 ), 1.0 );
}`;
/** 天上那道口子外头：同一片天。套在单位球上，跟着镜头走，永远在最后面（不测深度、最先画）。ember 星空退掉几成：底下那条缝跟着从深蓝变成岩浆映红的雾 */
export const domeMaterial = () => new THREE.ShaderMaterial({ vertexShader: domeVertex, fragmentShader: domeFragment, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false, fog: false, uniforms: { ...galaxyUniforms(), ...hellUniforms, ember: { value: 0 } } });
