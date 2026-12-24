// 花瓣 `PetalField`：铺在基岩上的和飘在空中的樱花瓣，贴图是原版 cherry_leaves 粒子那 12 张。放在场景坐标那层。
// 地上的怎么铺见 地点/教堂外/落花.ts；风来了从风口往外推，推到哪就躺在哪，不回去。
// 掀到半空的是另外一批：风头扫到哪、哪儿的就窜起来，翻着转、慢慢落；人贴地冲过去，身后带起一溜。
// 空中的：几千片绕着镜头循环，跟着风漂，风大时斜着飞、拉成短线；贴着镜头的收小不画，另有十来片大的偶尔从画面边上掠过去。
// 镜头到人头、上身之间的那几片收小不画，不挡表情（keepClear）。
// 每一刻只看时间，不靠上一帧。
import React, { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { mulberry32 } from '@engine/core/数学.ts';
import { pngDir } from '@engine/model/贴图.ts';
import { assetDir } from '@engine/core/资产目录.ts';
import cherry0 from 'asset:贴图/粒子/樱花/cherry_0';
import cherry1 from 'asset:贴图/粒子/樱花/cherry_1';
import cherry2 from 'asset:贴图/粒子/樱花/cherry_2';
import cherry3 from 'asset:贴图/粒子/樱花/cherry_3';
import cherry4 from 'asset:贴图/粒子/樱花/cherry_4';
import cherry5 from 'asset:贴图/粒子/樱花/cherry_5';
import cherry6 from 'asset:贴图/粒子/樱花/cherry_6';
import cherry7 from 'asset:贴图/粒子/樱花/cherry_7';
import cherry8 from 'asset:贴图/粒子/樱花/cherry_8';
import cherry9 from 'asset:贴图/粒子/樱花/cherry_9';
import cherry10 from 'asset:贴图/粒子/樱花/cherry_10';
import cherry11 from 'asset:贴图/粒子/樱花/cherry_11';
import { hellUniforms } from '../地点/教堂外/地狱天.ts';
import { petalPile, scatterPetals } from '../地点/教堂外/落花.ts';
import { outdoorOnly } from '../地点/教堂外/战场材质.ts';
import { groundY, trench } from '../地点/教堂外/战场.ts';
import type { GroundMark } from './地痕项.ts';
import type { Gust } from './花瓣项.ts';

/** 一条里有几张花瓣 */
export const petalFrames = 12;
const frames = petalFrames, frameSize = 3;
/** 12 张 3×3 的小图横着排成一条 */
export const petalStrip = () => {
  const dir = pngDir(assetDir({ './0.png': cherry0, './1.png': cherry1, './2.png': cherry2, './3.png': cherry3, './4.png': cherry4, './5.png': cherry5, './6.png': cherry6, './7.png': cherry7, './8.png': cherry8, './9.png': cherry9, './10.png': cherry10, './11.png': cherry11 }));
  const px = new Uint8Array(frames * frameSize * frameSize * 4);
  for (let f = 0; f < frames; f++) for (let y = 0; y < frameSize; y++) px.set(dir[f]!.px.subarray(y * frameSize * 4, (y + 1) * frameSize * 4), (y * frames + f) * frameSize * 4);
  const t = new THREE.DataTexture(px, frames * frameSize, frameSize, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
};

// ── 一股股的风（打击、落地、出刀）：躺在地上的花瓣被推走，在顶点着色器里算 ──
const gustMax = 128;
/** 哪几种地痕会把花瓣清开、清到半径的几倍 */
const cleared: Partial<Record<GroundMark['kind'], number>> = { sweep: 1, scorch: 1.05, crater: 1.3 };
const gustKinds = { ring: 0, wake: 1, lift: 2, sweep: 3 } as const;
/** 最多给几处让开视线 */
const clearMax = 4;
const windUniforms = () => ({
  petalTime: { value: 0 },
  gustCount: { value: 0 },
  gustAt: { value: Array.from({ length: gustMax }, () => new THREE.Vector4()) },
  gustHow: { value: Array.from({ length: gustMax }, () => new THREE.Vector4()) },
  drift: { value: new THREE.Vector3() },
  gale: { value: new THREE.Vector3() },
  slot: { value: 0 },
  usual: { value: 0 },
  carryEdge: { value: -1e9 },
  carryBy: { value: new THREE.Matrix4() },
  clearSpot: { value: Array.from({ length: clearMax }, () => new THREE.Vector4()) },
});
type WindUniforms = ReturnType<typeof windUniforms>;
const windGlsl = /* glsl */ `
uniform float petalTime;
uniform int gustCount;
uniform vec4 gustAt[ ${gustMax} ];  // 在哪（x、y）、几时起、吹多远
uniform vec4 gustHow[ ${gustMax} ]; // 往哪（x、y）、多猛、哪一种
uniform float slot;
// 往上一蹿，随后慢慢飘着落：离地多高
float petalHop( float rise, float s, float sink ) { return max( 0.0, rise / 3.0 * ( 1.0 - exp( - 3.0 * s ) ) - sink * s ); }
// p 是躺着的位置，吹到哪就改到哪；r 是这片花瓣自己的随机数。返回离地多高
float petalFly( inout vec2 p, vec3 r ) {
  float up = 0.0, sink = 0.7 + 0.8 * r.x;
  for ( int i = 0; i < gustCount; i ++ ) {
    vec4 g = gustAt[ i ], w = gustHow[ i ];
    float t = petalTime - g.z, far = g.w, power = w.z;
    vec2 d = p - g.xy;
    float dist = length( d ), near = 1.0 - dist / far;
    if ( t <= 0.0 || ( w.w != 1.0 && near <= 0.0 ) ) continue;
    vec2 away = dist > 0.08 ? d / dist : vec2( cos( r.x * 6.2832 ), sin( r.x * 6.2832 ) );
    if ( w.w == 0.0 ) {
      // 一圈往外推：风头越走越慢，走到哪掀到哪
      float s = t + log( 1.0 - 0.97 * dist / far ) / 5.5, q = power * ( 0.2 + 0.8 * near );
      if ( s <= 0.0 ) continue;
      up += petalHop( q * ( 2.4 + 5.6 * r.z ), s, sink );
      p += away * q * ( 2.4 + 3.6 * r.y ) * ( 1.0 - exp( - 2.4 * s ) );
    } else if ( w.w == 1.0 ) {
      // 顺着一道拖过去
      vec2 side = vec2( - w.y, w.x );
      float along = dot( d, w.xy ), off = dot( d, side ), wide = 1.8 * sqrt( power ), s = t - max( along, 0.0 ) / 34.0;
      if ( s <= 0.0 || along < - 0.8 || along > far || abs( off ) > wide ) continue;
      float q = power * ( 1.0 - abs( off ) / wide );
      up += petalHop( q * ( 2.2 + 4.2 * r.z ), s, sink );
      p += ( w.xy * ( 1.4 + 2.8 * r.y ) + side * sign( off ) * ( 0.7 + 1.5 * r.x ) ) * q * ( 1.0 - exp( - 2.4 * s ) );
    } else if ( w.w == 2.0 ) {
      // 往上卷：绕着中间转着升
      float s = t - 0.35 * dist / far, q = power * ( 0.35 + 0.65 * near );
      if ( s <= 0.0 ) continue;
      float a = q * ( 3.2 + 3.4 * r.y ) * ( 1.0 - exp( - 1.2 * s ) );
      p = g.xy + mat2( cos( a ), sin( a ), - sin( a ), cos( a ) ) * d * ( 1.0 + 0.5 * q * ( 1.0 - exp( - 0.9 * s ) ) );
      up += petalHop( q * ( 5.0 + 8.0 * r.z ), s, sink );
    } else {
      // 扫开：圈里清干净，堆到边上；给了方向就往那边扫
      float s = t - 0.12 * dist / far, k = 1.0 - exp( - 7.0 * max( s, 0.0 ) );
      if ( s <= 0.0 ) continue;
      vec2 aim = length( w.xy ) > 0.5 ? normalize( away + w.xy * 1.6 ) : away;
      p = mix( p, g.xy + aim * far * ( 0.92 + 0.4 * r.y * r.y ), k );
      up += petalHop( 1.0 + 2.0 * r.z, s, 1.2 );
    }
  }
  return up;
}
// 世界劈成两半以后，刀口南边的跟着那半块地一起走
uniform float carryEdge;
uniform mat4 carryBy;
void petalCarry( float y, inout vec3 at, inout mat3 turn ) { if ( y < carryEdge ) { at = ( carryBy * vec4( at, 1.0 ) ).xyz; turn = mat3( carryBy ) * turn; } }
// 别挡着人：从镜头看过去，落在这几处（x、y、z、半径）前头的收小，越近收得越干净
uniform vec4 clearSpot[ ${clearMax} ];
float petalClear( vec3 at, float spare ) {
  vec3 eye = vec3( cameraPosition.x, - cameraPosition.z, cameraPosition.y ), d = at - eye;
  float keep = 1.0;
  for ( int i = 0; i < ${clearMax}; i ++ ) {
    vec4 c = clearSpot[ i ];
    if ( c.w <= 0.0 ) continue;
    vec3 to = c.xyz - eye;
    float far = length( to ), along = dot( d, to ) / max( far, 0.01 );
    if ( along <= 0.0 || along > far + 0.1 ) continue;
    float off = max( length( d - to / far * along ) - spare, 0.0 );
    keep *= smoothstep( 1.0, 1.6, off / ( c.w * along / far ) );
  }
  return keep;
}
mat3 petalTurn( float spin, float tilt ) {
  float a = cos( spin ), b = sin( spin ), c = cos( tilt ), d = sin( tilt );
  return mat3( a, b, 0.0, - b * c, a * c, d, b * d, - a * d, c );
}`;

/** 地上的：bed 躺在哪、垫多高、朝哪；trait 哪张贴图、多大、随机数 */
const lyingGlsl = /* glsl */ `
attribute vec4 bed;
attribute vec4 trait;
uniform float usual;
void petalPlace( out vec3 at, out mat3 turn, out float size, out vec3 streak ) {
  streak = vec3( 0.0 );
  vec3 r = vec3( trait.zw, fract( trait.z * 7.13 + trait.w * 3.71 ) );
  vec2 p = bed.xy;
  // 过了很久才落下来的，没赶上先前那些风
  float up = float( gl_InstanceID ) < usual ? petalFly( p, r ) : 0.0;
  at = vec3( p, ${(groundY + 0.012).toFixed(3)} + bed.z + up );
  // 躺着微微翘；飞起来按升了多高翻着转，落回去正好还原
  turn = petalTurn( bed.w + up * ( 2.0 + 3.0 * r.x ), 0.10 + 0.55 * r.y * r.y + up * ( 1.6 + 3.2 * r.z ) );
  size = trait.y;
  if ( slot > 0.5 && p.x > ${trench.x0.toFixed(1)} && abs( p.y + ${trench.z.toFixed(1)} ) < ${trench.half.toFixed(1)} ) size = 0.0;
  petalCarry( p.y, at, turn );
}`;
/** 空中飘着几片；前头几片是掠过镜头的大片，个头超过 bigPetal 的就是 */
const adriftCount = 4200, bigCount = 12, bigPetal = 0.135;
/** 空中的：seed 在盒子里的位置；drift 是风从头吹到现在把花瓣带出去多远，gale 是这一刻的风 */
const adriftGlsl = /* glsl */ `
attribute vec4 seed;
attribute vec4 trait;
uniform vec3 drift;
uniform vec3 gale;
void petalPlace( out vec3 at, out mat3 turn, out float size, out vec3 streak ) {
  // 大的那十来片另走一个贴身的小盒子：偶尔有一两片从镜头边上掠过去
  bool big = trait.y > ${bigPetal.toFixed(3)};
  vec3 box = big ? vec3( 11.0, 11.0, 5.0 ) : vec3( 58.0, 58.0, 22.0 );
  vec3 r = vec3( trait.zw, seed.w ), eye = vec3( cameraPosition.x, - cameraPosition.z, cameraPosition.y ), mid = eye + vec3( 0.0, 0.0, big ? 0.0 : 2.0 );
  float keen = 0.75 + 0.5 * r.y, fall = 0.4 + 0.55 * r.x;
  vec3 p = seed.xyz * box + vec3( drift.xy * keen, drift.z - fall * petalTime );
  p += vec3( 0.55 * sin( petalTime * ( 0.8 + r.x ) + r.y * 40.0 ), 0.55 * sin( petalTime * ( 0.7 + r.y ) + r.z * 40.0 ), 0.24 * sin( petalTime * ( 1.3 + r.z ) + r.x * 40.0 ) );
  vec3 q = mid + mod( p - mid + 0.5 * box, box ) - 0.5 * box, edge = abs( q - mid ) / ( 0.5 * box );
  // 一股风过来，近旁飘着的被推开、又慢慢漂回来
  for ( int i = 0; i < gustCount; i ++ ) {
    vec4 g = gustAt[ i ], w = gustHow[ i ];
    vec3 d = q - vec3( g.xy, ${(groundY + 1).toFixed(1)} );
    float dist = length( d ), s = petalTime - g.z - 0.03 * dist;
    if ( s <= 0.0 || s > 4.0 || dist > g.w * 1.3 || w.w > 2.5 ) continue;
    q += normalize( mix( d, vec3( w.xy * dist, 0.0 ), w.w == 1.0 ? 0.7 : 0.0 ) + vec3( 0.0, 0.0, 0.4 * dist + 0.01 ) ) * w.z * 5.0 * ( 1.0 - dist / ( g.w * 1.3 ) ) * s * exp( - 1.5 * s );
  }
  bool inChurch = q.x > 21.0 && q.x < 66.0 && q.y > - 78.0 && q.y < - 16.0 && q.z < 34.0;
  at = q;
  turn = petalTurn( petalTime * ( 0.8 + 2.4 * r.x ) + r.y * 6.2832, petalTime * ( 1.0 + 2.2 * r.z ) + r.x * 6.2832 );
  // 快门开着的这会儿飘出去多远：风大时拉成斜着的短线
  streak = vec3( gale.xy * keen, gale.z - fall ) * ( big ? 0.012 : 0.021 );
  float near = distance( q, eye );
  size = trait.y * smoothstep( big ? 1.0 : 1.4, big ? 1.5 : 3.2, near ) * ( 1.0 + 0.5 * smoothstep( 7.0, 26.0, near ) ) * ( 1.0 - smoothstep( 0.82, 1.0, max( edge.x, max( edge.y, edge.z ) ) ) );
  if ( big ) {
    // 掠过镜头的只从画面边上走，不从人脸上过
    vec4 c = projectionMatrix * viewMatrix * vec4( q.x, q.z, - q.y, 1.0 );
    size *= smoothstep( 0.5, 0.75, length( c.xy / max( c.w, 0.01 ) ) );
  }
  size *= petalClear( q, 0.6 * size );
  if ( inChurch || q.z < ${(groundY + 0.05).toFixed(2)} ) size = 0.0;
}`;

/** 掀到半空的：spot 在哪、多大；way 哪张贴图、转了多少、翻了多少；rush 这一刻的速度 */
const kickedGlsl = /* glsl */ `
attribute vec4 spot;
attribute vec4 way;
attribute vec4 rush;
void petalPlace( out vec3 at, out mat3 turn, out float size, out vec3 streak ) {
  at = spot.xyz;
  turn = petalTurn( way.y, way.z );
  float near = distance( at, vec3( cameraPosition.x, - cameraPosition.z, cameraPosition.y ) );
  size = spot.w * smoothstep( 1.0, 2.8, near ) * ( 1.0 + 0.5 * smoothstep( 7.0, 26.0, near ) );
  streak = rush.xyz * 0.016 * smoothstep( 1.4, 3.4, near );
  size *= petalClear( at, 0.6 * size );
  petalCarry( at.y, at, turn );
}`;

const petalMaterial = (name: string, place: string, map: THREE.Texture, uniforms: WindUniforms) => {
  const which = name === '掀起' ? 'way.x' : 'trait.x';
  const m = new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, roughness: 0.9, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => `花瓣-${name}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = outdoorOnly(s.fragmentShader);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${windGlsl}\n${place}`)
      // 离得远了四个缺角只会闪，整片取中间那个颜色
      .replace('#include <uv_vertex>', `vec3 petalAt, petalStreak; mat3 petalFace; float petalSize;\n  petalPlace( petalAt, petalFace, petalSize, petalStreak );\n  float petalFar = smoothstep( 16.0, 30.0, distance( petalAt, vec3( cameraPosition.x, - cameraPosition.z, cameraPosition.y ) ) );\n  vMapUv = vec2( ( ${which} + mix( 0.002 + 0.996 * uv.x, 0.5, petalFar ) ) / ${frames}.0, mix( uv.y, 0.5, petalFar ) );\n  vEmissiveMapUv = vMapUv;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = petalFace * vec3( 0.0, 0.0, 1.0 );')
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3( 0.0, 0.0, - 1e4 );\n  if ( petalSize > 0.0 ) { vec3 o = petalFace * vec3( ( uv - 0.5 ) * petalSize, 0.0 ); transformed = petalAt + o + petalStreak * clamp( dot( o, petalStreak ) / ( 0.5 * petalSize * ( length( petalStreak ) + 1e-4 ) ), -1.0, 1.0 ); }');
  };
  return m;
};
const petalGeometry = (attributes: Record<string, Float32Array>, count: number) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, data] of Object.entries(attributes)) g.setAttribute(name, new THREE.InstancedBufferAttribute(data, 4));
  g.instanceCount = count;
  return g;
};

const build = () => {
  const map = petalStrip(), uniforms = windUniforms(), ground = scatterPetals(), rand = mulberry32(733);
  uniforms.usual.value = ground.usual;
  const seed = Float32Array.from({ length: adriftCount * 4 }, rand), trait = new Float32Array(adriftCount * 4);
  for (let i = 0; i < adriftCount; i++) trait.set([Math.floor(rand() * frames), i < bigCount ? bigPetal + 0.01 + 0.03 * rand() : 0.075 + 0.05 * rand(), rand(), rand()], i * 4);
  const lying = new THREE.Mesh(petalGeometry({ bed: ground.bed, trait: ground.trait }, ground.usual), petalMaterial('地上', lyingGlsl, map, uniforms));
  const adrift = new THREE.Mesh(petalGeometry({ seed, trait }, adriftCount), petalMaterial('空中', adriftGlsl, map, uniforms));
  const kicked = new THREE.Mesh(petalGeometry({ spot: new Float32Array(kickedMax * 4), way: new Float32Array(kickedMax * 4), rush: new Float32Array(kickedMax * 4) }, 0), petalMaterial('掀起', kickedGlsl, map, uniforms));
  for (const m of [lying, adrift, kicked]) {
    m.frustumCulled = false;
    m.receiveShadow = true;
  }
  [lying.name, adrift.name, kicked.name] = ['花瓣-地上', '花瓣-空中', '花瓣-掀起'];
  return { lying, adrift, kicked, uniforms, ground };
};

// ── 风把花瓣带出去多远：从 0 秒起按固定的小格累加，问哪一刻都一样，不会因为风变了整片跳 ──
const windStep = 1 / 30;
const drifts = new WeakMap<(sec: number) => V3, number[][]>();
const driftAt = (wind: (sec: number) => V3, sec: number): V3 => {
  let table = drifts.get(wind);
  if (!table) drifts.set(wind, (table = [[0, 0, 0]]));
  const x = Math.max(0, sec) / windStep, i = Math.floor(x);
  while (table.length < i + 2) {
    const n = table.length, a = wind((n - 1) * windStep), b = wind(n * windStep), last = table[n - 1]!;
    table.push(last.map((v, j) => v + ((a[j]! + b[j]!) / 2) * windStep));
  }
  const [p, q] = [table[i]!, table[i + 1]!];
  return p.map((v, j) => v + (q[j]! - v) * (x - i)) as V3;
};
// ── 掀到半空的：一股风起，风头扫到哪、哪儿的花瓣就窜起来，边飘边翻、慢慢落；人贴地冲过去，身后带起一溜 ──
const kickedMax = 6000;
/** 跑过去的人每秒带起几片、往回看几秒 */
const wakeRate = 240, wakeSec = 2;
/** 一片：从哪起来、多大劲、落得多快、起来几秒了 */
type Kick = { from: V3; v: V3; sink: number; age: number; sec: number };
const drag = 2.3;
const kick = (gusts: readonly Gust[], sec: number, runs: ((ago: number) => readonly V3[]) | undefined, wind: (sec: number) => V3, mesh: THREE.Mesh, since = -Infinity) => {
  const geometry = mesh.geometry as THREE.InstancedBufferGeometry, [spot, way, rush] = ['spot', 'way', 'rush'].map((k) => (geometry.getAttribute(k) as THREE.InstancedBufferAttribute).array as Float32Array);
  const now = driftAt(wind, sec);
  let n = 0;
  const put = (rand: () => number, k: Kick) => {
    if (n >= kickedMax || k.age <= 0) return;
    // 往上窜的劲头很快耗完，然后匀速落；落地就停在那儿，过一会儿收掉
    const high = (a: number) => (k.v[2] / 3) * (1 - Math.exp(-3 * a)) - k.sink * a;
    let land = k.v[2] / 3 / k.sink;
    for (let i = 0; i < 3; i++) land = ((k.v[2] / 3) * (1 - Math.exp(-3 * land))) / k.sink;
    const a = Math.min(k.age, land), out = (1 - Math.exp(-drag * a)) / drag, fast = Math.exp(-drag * a), gone = k.age - land, frame = Math.floor(rand() * frames), big = 0.072 + 0.05 * rand(), r1 = rand(), r2 = rand();
    if (gone > 2.2) return;
    const then = driftAt(wind, k.sec - k.age), carried = driftAt(wind, Math.min(sec, k.sec - k.age + land)), keen = gone > 0 ? carried : now, up = Math.max(0, high(a));
    const sway = 0.16 * Math.min(1, up);
    spot!.set([k.from[0] + k.v[0] * out + 0.7 * (keen[0] - then[0]) + sway * Math.sin(a * 5 + r1 * 40), k.from[1] + k.v[1] * out + 0.7 * (keen[1] - then[1]) + sway * Math.sin(a * 4.3 + r2 * 40), k.from[2] + 0.02 + up, big * Math.min(1, (2.2 - gone) / 0.7)], n * 4);
    way!.set([frame, r1 * 6.28 + up * 3 + a * 5 * r2, 0.15 + up * (2 + 3 * r2), 0], n * 4);
    rush!.set(gone > 0 ? [0, 0, 0, 0] : [k.v[0] * fast, k.v[1] * fast, k.v[2] * Math.exp(-3 * a) - k.sink, 0], n * 4);
    n++;
  };
  for (const g of gusts) {
    const age = sec - g.sec, [x, y] = g.at, far = g.radius;
    if (age <= 0 || age > 7 || g.sec < since) continue;
    const rand = mulberry32(Math.round(g.sec * 977 + x * 31 + y * 17)), count = Math.round((g.kind === 'wake' ? 20 : 46) * far * Math.sqrt(g.power)), l = g.dir ? Math.hypot(g.dir[0], g.dir[1]) || 1 : 1, dx = (g.dir?.[0] ?? 1) / l, dy = (g.dir?.[1] ?? 0) / l;
    for (let i = 0; i < count; i++) {
      const turn = rand() * Math.PI * 2, u = Math.sqrt(rand()), own = mulberry32(i * 7919 + Math.round(g.sec * 60)), sink = 0.75 + 0.8 * own();
      if (g.kind === 'wake') {
        const along = rand() * far, off = (rand() - 0.5) * 2.4, v = g.power * (3 + 5 * own());
        put(own, { from: [x + dx * along - dy * off, y + dy * along + dx * off, groundY], v: [dx * v - dy * off * 2.4, dy * v + dx * off * 2.4, g.power * (3 + 7 * own())], sink, age: age - along / 34, sec });
        continue;
      }
      const r = far * 0.74 * u, wait = g.kind === 'lift' ? (0.35 * r) / far : -Math.log(1 - (0.97 * r) / far) / 5.5, q = g.power * (1 - (0.7 * r) / far), c = Math.cos(turn), s = Math.sin(turn);
      if (g.kind === 'lift') {
        const v = q * (4 + 5 * own());
        put(own, { from: [x + c * r, y + s * r, groundY], v: [-s * v - c * r * 0.4, c * v - s * r * 0.4, q * (9 + 11 * own())], sink, age: age - wait, sec });
      } else {
        const v = q * (4.5 + 8.5 * own());
        put(own, { from: [x + c * r, y + s * r, groundY], v: [c * v, s * v, q * (3.4 + 9 * own() ** 1.4)], sink, age: age - wait, sec });
      }
    }
  }
  if (runs) {
    // 出生时刻钉在固定的小格上，哪一帧来看都是同一批
    const first = Math.ceil(Math.max(sec - wakeSec, since) * 60), last = Math.floor(sec * 60), step = 1 / 60, each = wakeRate / 60;
    const past = Array.from({ length: Math.max(0, last - first + 2) }, (_, i) => runs(sec - (first - 1 + i) * step));
    for (let j = first; j <= last; j++) {
      const here = past[j - first + 1]!, before = past[j - first]!;
      here.forEach((p, who) => {
        const q = before[who];
        if (!q || p[2] - groundY > 1.5) return;
        const [vx, vy] = [(p[0] - q[0]) / step, (p[1] - q[1]) / step], speed = Math.hypot(vx, vy);
        if (speed < 7 || speed > 150) return;
        const own = mulberry32(j * 613 + who * 7 + 5), k = Math.min(1.25, speed / 26), [fx, fy] = [vx / speed, vy / speed];
        for (let m = 0; m < each; m++) {
          const back = own(), off = (own() - 0.5) * 1.5, ahead = k * (1.5 + 5 * own());
          put(own, { from: [p[0] - vx * step * back - fy * off, p[1] - vy * step * back + fx * off, groundY], v: [fx * ahead - fy * off * 3.4 * k, fy * ahead + fx * off * 3.4 * k, k * (2.6 + 6.4 * own() ** 1.3)], sink: 0.75 + 0.8 * own(), age: sec - (j - back) * step, sec });
        }
      });
    }
  }
  geometry.instanceCount = n;
  for (const k of ['spot', 'way', 'rush']) (geometry.getAttribute(k) as THREE.InstancedBufferAttribute).needsUpdate = true;
};
/** 平常的微风：从西南往东北，一阵大一阵小 */
const breeze = (t: number): V3 => [1.5 + 0.6 * Math.sin(t * 0.37) + 0.35 * Math.sin(t * 1.1 + 2), 0.95 + 0.5 * Math.sin(t * 0.43 + 1), 0.12 * Math.sin(t * 0.8)];

export type PetalFieldProps = {
  /** 花瓣走到第几秒（和 gusts 的时刻同一个钟）；这只钟停住，花瓣就停在半空 */
  sec: number;
  gusts: readonly Gust[];
  /** 飘着的花瓣跟着这股风走（格/秒，场景坐标），不给就是平常的微风 */
  wind?: (sec: number) => V3;
  /** 几秒以前人在哪，一个人一个位置。跑得快又贴着地，身后就拖起一溜 */
  runs?: (ago: number) => readonly V3[];
  /** 地上的痕迹：被扫开、烧焦、砸坑的地方花瓣清到边上 */
  marks?: readonly GroundMark[];
  /** 这一秒以前掀到半空的都当已经落定，不画。踩在切镜上用：下一镜是长焦，满天花瓣会把远处的人盖住 */
  settledBy?: number;
  /** 比平时多积了多厚，0～1（过了很久） */
  pile?: number;
  /** 飘在空中的留几成，不写是 1 */
  adrift?: number;
  /** 地上开了竖槽：槽口上方的花瓣不画 */
  cut?: boolean;
  /** 世界劈成两半：场景 y 小于 edge 的那些花瓣跟着 by 走 */
  carry?: { edge: number; by: THREE.Matrix4 } | null;
  /** 别挡着这几处：在哪、让开多大一圈（格），最多 4 处 */
  keepClear?: readonly { at: V3; radius: number }[];
};
export const PetalField: React.FC<PetalFieldProps> = ({ sec, gusts, wind = breeze, runs, marks = [], settledBy, pile = 0, adrift: amount = 1, cut = false, carry, keepClear = [] }) => {
  const { lying, adrift, kicked, uniforms: u, ground } = useMemo(build, []);
  (adrift.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(adriftCount * amount);
  const past = [
    ...gusts.map((g) => ({ sec: g.sec, at: g.at, far: g.radius, power: g.power, dir: g.dir, kind: gustKinds[g.kind] as number })),
    ...marks.filter((m) => cleared[m.kind]).map((m) => ({ sec: m.sec, at: m.at, far: m.size * cleared[m.kind]!, power: 1, dir: m.kind === 'sweep' ? m.dir : undefined, kind: gustKinds.sweep as number })),
  ].filter((g) => g.sec < sec).sort((a, b) => a.sec - b.sec).slice(-gustMax);
  past.forEach((g, i) => {
    const n = g.dir ? Math.hypot(g.dir[0], g.dir[1]) || 1 : 1;
    u.gustAt.value[i]!.set(g.at[0], g.at[1], g.sec, g.far);
    u.gustHow.value[i]!.set((g.dir?.[0] ?? 0) / n, (g.dir?.[1] ?? 0) / n, g.power, g.kind);
  });
  u.gustCount.value = past.length;
  u.petalTime.value = sec;
  u.clearSpot.value.forEach((v, i) => { const c = keepClear[i]; if (c) v.set(...c.at, c.radius); else v.set(0, 0, 0, 0); });
  kick(gusts, sec, runs, wind, kicked, settledBy);
  u.drift.value.set(...driftAt(wind, sec));
  u.gale.value.set(...wind(sec));
  u.slot.value = cut ? 1 : 0;
  u.carryEdge.value = carry ? carry.edge : -1e9;
  if (carry) u.carryBy.value.copy(carry.by);
  petalPile.value = Math.min(1, Math.max(0, pile));
  useLayoutEffect(() => () => { petalPile.value = 0; }, []);
  (lying.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(ground.usual + (ground.total - ground.usual) * petalPile.value);
  const [dim, , star] = hellUniforms.hellMood.value.toArray();
  for (const m of [lying, adrift, kicked]) (m.material as THREE.MeshStandardMaterial).emissiveIntensity = (m === lying ? 0.05 : 0.1) * (1 - 0.95 * dim!) + 0.03 * star!;
  return <><primitive object={lying} /><primitive object={adrift} /><primitive object={kicked} /></>;
};
