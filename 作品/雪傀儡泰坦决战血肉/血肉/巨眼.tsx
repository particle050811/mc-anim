// 血肉泰坦的眼睛：半米一格的像素拼成的大眼球，品红虹膜、竖瞳、带血丝的眼白，自己发光；上下眼皮是一排排血肉方块，沿着眼球滑，边上长着獠牙：睁眼时撑在眼睛四周，闭眼就像合上一张嘴。
// 山顶的獠牙冠（獠牙冠.tsx）和 S08 的肉墙（肉墙.tsx）用同一只。本地坐标：眼眶开口的中心在原点，朝 −y 看，+z 朝上；尺寸按 15 米宽写，用 scale 放缩。
// 眼球颜色在着色器里按格子算（格子中心代进去），转眼珠、缩瞳孔就是一格格像素在变，不会糊。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { Ink } from '../手书/画布.tsx';
import { BlockCloud, PropCloud, type PutBlock, type PutProp } from './块云.tsx';
import { bakeBoxes, fangBoxes } from './盒子.ts';
import { greyTint, shadeTint } from './料.ts';

/** 眼球半径、球心在开口平面后面多深、一格多大（米） */
export const eyeball = { radius: 9, depth: 5, cell: 0.5 };
/** 开口：半宽、上缘和下缘离中线多高。上缘压得平，看着凶 */
export const eyeSlot = { half: 7.3, top: 4.7, bottom: 5.6 };

export type EyeState = {
  /** 睁多大：0 闭上，1 正常睁开，1.15 瞪圆 */
  open?: number;
  /** 看哪边（度）：yaw 正 = 往本地 +x（正对着它看是画面右边），pitch 正 = 往上 */
  gaze?: readonly [yaw: number, pitch: number];
  /** 瞳孔：0.25 一条线，1 平常，2 放大 */
  pupil?: number;
  /** 亮度倍数，1 平常，过载给 3～5 */
  glow?: number;
  /** 被劈开 0～1：两半错开，缝里是烧白的核 */
  split?: number;
  /** 核往外涨 0～1（S22a 过载） */
  surge?: number;
  /** 结霜 0～1，从 frostFrom 那一侧爬过来 */
  frost?: number;
  frostFrom?: V3;
  /** 眼皮这一处掉了几成 0～1（獠牙冠塌掉半边时，那边的眼皮没了，露出整个眼球），坐标是眼睛本地的 x、z */
  lostAt?: (x: number, z: number) => number;
  /** 眼皮上第 i 颗牙掉了没：0 还在，0～1 正飞出去，1 没了 */
  toothGone?: (index: number) => number;
};

// ---------- 裂缝：一条折来折去的竖线，眼球、眼皮、獠牙冠按它分左右两半 ----------
/** 高度 z（眼睛本地，米）处裂缝在 x 上的位置 */
export const crackAt = (z: number) => {
  const k = z / 2.1, i = Math.floor(k), f = k - i;
  const at = (j: number) => (hash2(j, 41, 7) - 0.5) * 2.6 + (j % 2 === 0 ? 0.7 : -0.7);
  return lerp(at(i), at(i + 1), f);
};
/** 劈开时一半的错位（眼睛本地坐标）：绕下面的一点往外倒。side −1 左半、1 右半 */
export const splitFrame = (side: number, split: number, pivotZ = -20, out = new THREE.Matrix4()) => {
  const a = rad(6.5) * split * side;
  return out.makeTranslation(0.35 * split * side, 0, pivotZ).multiply(new THREE.Matrix4().makeRotationY(a)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -pivotZ));
};

// ---------- 眼球 ----------
const eyeballGeometry = (side: -1 | 1) => {
  const { radius, depth, cell } = eyeball;
  const n = Math.ceil(radius / cell);
  const depthAt = (i: number, k: number) => {
    const x = (i + 0.5) * cell, z = (k + 0.5) * cell, r2 = x * x + z * z, limit = radius - 0.15;
    if (r2 > limit * limit) return null;
    if ((x > crackAt(z) ? 1 : -1) !== side) return null;
    return depth - Math.round(Math.sqrt(radius * radius - r2) / 0.5) * 0.5;
  };
  const pos: number[] = [], nor: number[] = [], at: number[] = [], idx: number[] = [];
  const quad = (corners: readonly V3[], normal: V3, x: number, z: number) => {
    const base = pos.length / 3;
    for (const c of corners) {
      pos.push(...c);
      nor.push(...normal);
      at.push(x, z, Math.abs(x - crackAt(z)));
    }
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  };
  for (let i = -n; i < n; i++) for (let k = -n; k < n; k++) {
    const y = depthAt(i, k);
    if (y === null) continue;
    const x0 = i * cell, x1 = x0 + cell, z0 = k * cell, z1 = z0 + cell, x = x0 + cell / 2, z = z0 + cell / 2;
    quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, -1, 0], x, z);
    const back = (ni: number, nk: number) => depthAt(ni, nk) ?? depth;
    const [l, r, u, d] = [back(i - 1, k), back(i + 1, k), back(i, k + 1), back(i, k - 1)];
    if (l > y) quad([[x0, l, z1], [x0, y, z1], [x0, y, z0], [x0, l, z0]], [-1, 0, 0], x, z);
    if (r > y) quad([[x1, y, z1], [x1, r, z1], [x1, r, z0], [x1, y, z0]], [1, 0, 0], x, z);
    if (u > y) quad([[x0, u, z1], [x1, u, z1], [x1, y, z1], [x0, y, z1]], [0, 0, 1], x, z);
    if (d > y) quad([[x0, y, z0], [x1, y, z0], [x1, d, z0], [x0, d, z0]], [0, 0, -1], x, z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aCell', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(idx);
  return g;
};
let eyeballs: Record<-1 | 1, THREE.BufferGeometry> | null = null;
const eyeballOf = (side: -1 | 1) => (eyeballs ??= { [-1]: eyeballGeometry(-1), 1: eyeballGeometry(1) } as Record<-1 | 1, THREE.BufferGeometry>)[side];

const eyeGlsl = /* glsl */ `
varying vec3 vCell;
uniform vec4 uGaze;   // 视线（眼睛本地，单位向量），瞳孔
uniform vec4 uEye;    // 亮度、秒、劈开、睁多大
uniform vec4 uFrost;  // 霜从哪边来、量
uniform float uSurge;
vec3 eyeGlow;
float eyeHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float eyeNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( eyeHash( i ), eyeHash( i + vec2( 1, 0 ) ), f.x ), mix( eyeHash( i + vec2( 0, 1 ) ), eyeHash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
vec3 eyeHex( float r, float g, float b ) { return pow( vec3( r, g, b ) / 255.0, vec3( 2.2 ) ); }
vec3 eyeAlbedo() {
  const float R = ${eyeball.radius.toFixed(1)};
  vec2 c = vCell.xy;
  vec2 id = floor( c * 2.0 + 0.01 );
  float grain = eyeHash( id + 7.0 );
  vec3 n = normalize( vec3( c.x, - sqrt( max( R * R - dot( c, c ), 0.01 ) ), c.y ) );
  vec3 g = uGaze.xyz, right = normalize( cross( vec3( 0.0, 0.0, 1.0 ), g ) ), up = cross( g, right );
  vec2 q = vec2( dot( n, right ), dot( n, up ) );
  float r = dot( n, g ) > 0.0 ? length( q ) : 2.0;
  float k = r / 0.60, turn = atan( q.y, q.x );
  float ray = eyeHash( vec2( floor( turn * 6.4 ), floor( k * 2.6 ) ) ), breath = 0.5 + 0.5 * sin( uEye.y * 9.67 - k * 5.0 );
  vec3 color; eyeGlow = vec3( 0.0 );
  if ( k < 1.0 ) {
    // 虹膜：从外圈的紫黑一档档亮到瞳孔边的粉白，一丝丝放射的纹
    vec3 iris = k > 0.9 ? eyeHex( 30.0, 2.0, 44.0 ) : k > 0.74 ? eyeHex( 104.0, 16.0, 168.0 ) : k > 0.56 ? eyeHex( 186.0, 22.0, 206.0 ) : k > 0.36 ? eyeHex( 244.0, 44.0, 214.0 ) : k > 0.22 ? eyeHex( 255.0, 122.0, 232.0 ) : eyeHex( 255.0, 206.0, 250.0 );
    iris *= k > 0.9 ? 1.0 : ray > 0.66 ? 1.4 : ray < 0.3 ? 0.42 : 0.9;
    color = iris * 0.3;
    eyeGlow = iris * mix( 0.95, 1.25, breath ) * ( k > 0.9 ? 0.5 : k < 0.36 ? 1.45 : 1.0 );
    float h = 0.52, w = 0.105 * uGaze.w * sqrt( max( 1.0 - q.y * q.y / ( h * h ), 0.0 ) );
    if ( abs( q.x ) < w ) { color = eyeHex( 9.0, 0.0, 10.0 ); eyeGlow = vec3( 0.0 ); }
  } else {
    // 眼白：靠虹膜是骨白，往眼角转成充血的红，血丝发一点光
    float corner = smoothstep( 1.0, 1.75, k );
    color = mix( eyeHex( 246.0, 218.0, 210.0 ), eyeHex( 176.0, 62.0, 84.0 ), corner ) * ( 0.8 + 0.3 * grain );
    float vein = abs( eyeNoise( vec2( turn * 4.0, k * 5.0 ) ) - 0.5 ) + 0.05 * ( grain - 0.5 );
    if ( vein < 0.055 ) { color = eyeHex( 150.0, 8.0, 40.0 ); eyeGlow = eyeHex( 255.0, 20.0, 120.0 ) * 0.35; }
    eyeGlow += eyeHex( 255.0, 40.0, 210.0 ) * 0.5 * exp( - ( k - 1.0 ) * 5.0 );
  }
  // 湿眼珠上的两块高光，不跟着眼珠转
  vec2 a = abs( c - vec2( - 2.5, 2.75 ) ), b = abs( c - vec2( - 0.75, 1.75 ) );
  if ( ( a.x < 0.8 && a.y < 0.8 ) || ( b.x < 0.3 && b.y < 0.3 ) ) { color = vec3( 1.0 ); eyeGlow = vec3( 0.75, 0.7, 0.78 ); }
  eyeGlow *= uEye.x;
  // 上眼皮压下来的影子
  float seam = - 0.7 + 0.35 * sin( c.x * 1.7 ) - 0.008 * c.x * c.x;
  float top = mix( seam, ${eyeSlot.top.toFixed(1)} * pow( max( 1.0 - pow( abs( c.x ) / ${eyeSlot.half.toFixed(1)}, 2.6 ), 0.0 ), 0.7 ) - 0.9 * max( 0.0, 1.0 - abs( c.x ) / 4.5 ), uEye.w );
  float under = smoothstep( 1.9, 0.6, top - c.y );
  color *= 1.0 - 0.6 * under; eyeGlow *= 1.0 - 0.55 * under;
  // 裂缝：边上烧白，再往外一圈焦黑
  if ( uEye.z > 0.0 ) {
    float d = vCell.z - 0.25;
    if ( d < 0.5 ) { color = vec3( 1.0, 0.7, 0.95 ); eyeGlow = vec3( 5.0, 1.6, 4.6 ) * min( uEye.z * 3.0, 1.0 ); }
    else if ( d < 0.5 + 1.4 * uEye.z * eyeHash( id + 3.0 ) ) { color *= 0.12; eyeGlow *= 0.15; }
  }
  // 过载：一圈圈白光从瞳孔往外推
  if ( uSurge > 0.0 ) {
    float ring = fract( k * 0.9 - uEye.y * 3.1 );
    eyeGlow = mix( eyeGlow, vec3( 2.2, 1.0, 2.1 ), uSurge * step( k, 0.35 + 1.1 * uSurge ) * step( 0.62, ring + 0.3 * grain ) );
  }
  if ( uFrost.w > 0.0 ) {
    float d = dot( normalize( vec3( c.x, - 2.0, c.y ) ), uFrost.xyz ) * 0.5 + 0.5;
    float front = uFrost.w * 1.5 - 0.25;
    float m = step( 1.0 - d, front - 0.28 * ( eyeNoise( c * 0.55 ) * 0.7 + grain * 0.3 ) );
    vec3 ice = grain > 0.8 ? eyeHex( 126.0, 184.0, 250.0 ) : grain > 0.45 ? eyeHex( 188.0, 222.0, 255.0 ) : eyeHex( 236.0, 247.0, 255.0 );
    color = mix( color, ice, m ); eyeGlow = mix( eyeGlow, eyeGlow * 0.12, m );
  }
  return color;
}`;

const makeEyeMaterial = () => {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  const uniforms = { uGaze: { value: new THREE.Vector4(0, -1, 0, 1) }, uEye: { value: new THREE.Vector4(1, 0, 0, 1) }, uFrost: { value: new THREE.Vector4(-1, 0, 0, 0) }, uSurge: { value: 0 } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCell; varying vec3 vCell;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCell = aCell;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${eyeGlsl}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = eyeAlbedo();')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += eyeGlow;');
  };
  m.customProgramCacheKey = () => '血肉-巨眼';
  return { material: m, uniforms };
};

// ---------- 眼皮 ----------
const lidRadius = eyeball.radius + 0.62;
const columns = 15, columnWide = 1.12, rowHigh = 1.05, rows = 8;
/** 第 x 米处：上缘、下缘、闭上时的那条缝 */
const topAt = (x: number) => eyeSlot.top * Math.max(0, 1 - Math.abs(x / eyeSlot.half) ** 2.6) ** 0.7 - 0.9 * Math.max(0, 1 - Math.abs(x) / 4.5);
const bottomAt = (x: number) => -eyeSlot.bottom * Math.max(0, 1 - Math.abs(x / eyeSlot.half) ** 2.1) ** 0.75;
const seamAt = (x: number) => -0.7 + 0.35 * Math.sin(x * 1.7) - 0.008 * x * x;

/** 贴在眼球外面一层的点：位置和朝外的架子（局部 −y 朝外、+z 沿眼球往上） */
const onLid = (x: number, z: number, lift: number, out: THREE.Matrix4) => {
  const r = lidRadius + lift, inside = r * r - x * x - z * z;
  const y = -Math.sqrt(Math.max(inside, 0.01));
  const n = new THREE.Vector3(x, y, z).normalize();
  const up = new THREE.Vector3(0, 0, 1).addScaledVector(n, -n.z).normalize();
  const right = new THREE.Vector3().crossVectors(up, n);
  out.makeBasis(right, n.clone().negate(), up);
  return out.setPosition(x, y + eyeball.depth, z);
};

/** 眼皮边上的牙：上下错开，睁眼时撑在眼睛四周，闭眼时咬合。x、长、粗（米） */
const lidTeeth: readonly { upper: boolean; x: number; long: number; wide: number }[] = [
  ...([[-6, 2.5, 1.2], [-4.4, 4.4, 1.7], [-2.5, 6, 2.1], [-0.7, 3.6, 1.5], [1.2, 5.2, 1.9], [3, 6.6, 2.2], [4.7, 4, 1.6], [6.1, 2.4, 1.2]] as const).map(([x, long, wide]) => ({ upper: true, x, long, wide })),
  ...([[-5.2, 2.6, 1.3], [-3.4, 4, 1.7], [-1.5, 4.8, 1.9], [0.3, 2.8, 1.4], [2.1, 5, 1.9], [3.9, 3.3, 1.6], [5.4, 2.2, 1.2]] as const).map(([x, long, wide]) => ({ upper: false, x, long, wide })),
];
export const lidToothCount = lidTeeth.length;
const toothShape = { width: 0.36, bend: 46 };
const tooth = bakeBoxes(fangBoxes({ length: 1, ...toothShape, steps: 6, tip: 0.12 }));

type LidWriter = { blocks: (put: PutBlock) => void; teeth: (put: PutProp) => void };
const lidWriter = (s: Required<Pick<EyeState, 'open' | 'split' | 'frost' | 'frostFrom' | 'lostAt' | 'toothGone'>>): LidWriter => {
  const halves = { [-1]: splitFrame(-1, s.split), 1: splitFrame(1, s.split) } as Record<number, THREE.Matrix4>;
  const from = new THREE.Vector3(...s.frostFrom).normalize();
  const frostAt = (x: number, z: number, seed: number) => (s.frost <= 0 ? 0 : clamp01((s.frost * 1.5 - 0.25 - (0.5 - 0.5 * new THREE.Vector3(x, -3, z).normalize().dot(from)) - 0.2 * seed) * 4));
  const frame = new THREE.Matrix4(), local = new THREE.Matrix4();
  const edge = (x: number, upper: boolean) => lerp(seamAt(x), upper ? topAt(x) : bottomAt(x), s.open);
  return {
    blocks: (put) => {
      for (const upper of [true, false]) for (let i = 0; i < columns; i++) {
        const x = (i - (columns - 1) / 2) * columnWide;
        const z0 = edge(x, upper), dir = upper ? 1 : -1;
        for (let r = 0; r < rows; r++) {
          const seed = hash2(i, r, upper ? 3 : 4);
          const z = z0 + dir * (r + 0.42) * rowHigh;
          if (x * x + z * z > lidRadius * lidRadius) break;
          if (s.lostAt(x, z) > 0.5) continue;
          // 一排排叠着：越靠边越往外翻，像一层层褶
          onLid(x, z, (r === 0 ? 0.28 : 0) + (r % 2 ? 0.12 : -0.05) + 0.22 * seed, frame);
          const side = x > crackAt(z) ? 1 : -1;
          local.multiplyMatrices(halves[side]!, frame);
          const high = rowHigh * (1.06 + 0.12 * seed);
          put(local, [columnWide * (1 + 0.12 * hash2(i, r, 9)), 1.15, high], {
            tile: r === 0 ? 'flesh' : r % 2 ? 'smooth' : 'primal',
            tint: r === 0 ? shadeTint(1.5, 1.05, 1.15) : r % 2 ? shadeTint(0.82, 0.62, 0.8) : shadeTint(0.62, 0.42, 0.62),
            seed,
            frost: frostAt(x, z, seed),
          });
        }
      }
    },
    teeth: (put) => {
      lidTeeth.forEach(({ upper, x, long, wide }, i) => {
        const gone = s.toothGone(i);
        const z = edge(x, upper) + (upper ? 0.5 : -0.5);
        if (gone >= 1 || s.lostAt(x, z) > 0.5) return;
        onLid(x, z, 0.2, frame);
        local.multiplyMatrices(halves[x > crackAt(z) ? 1 : -1]!, frame);
        // 局部 −y 朝外：牙先朝外伸，再往开口中间扣；下排转半圈，扣的方向才朝上
        local.multiply(new THREE.Matrix4().makeRotationX(rad(upper ? 112 : 66)));
        if (!upper) local.multiply(new THREE.Matrix4().makeRotationZ(Math.PI));
        if (gone > 0) flingFang(local, new THREE.Vector3(x * 0.5, -9, z * 0.5 + 4), gone, hash2(i, 8, 1));
        put(local.scale(new THREE.Vector3(wide / toothShape.width, wide / toothShape.width, long)), { frost: frostAt(x, z, 0.3), seed: hash2(i, 8, 1) });
      });
    },
  };
};

/** 一颗牙崩飞：先朝 out 弹出去，边翻边往下掉。gone 0～1 */
export const flingFang = (m: THREE.Matrix4, out: THREE.Vector3, gone: number, seed: number) => {
  const far = out.normalize().multiplyScalar(36 * gone);
  m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(gone * 5 * (seed + 0.4), gone * 4, gone * 3)));
  m.elements[12] = m.elements[12]! + far.x;
  m.elements[13] = m.elements[13]! + far.y;
  m.elements[14] = m.elements[14]! + far.z - 20 * gone * gone;
};

// ---------- 裂缝里的核 ----------
const coreCount = 46;
const coreWriter = (split: number, surge: number, glow: number, film: number) => (put: PutBlock) => {
  if (split <= 0 && surge <= 0) return;
  const frame = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < coreCount; i++) {
    const z = lerp(-8.4, 8.4, (i + 0.5) / coreCount);
    const [a, b, c] = [hash2(i, 1, 17), hash2(i, 2, 17), hash2(i, 3, 17)];
    const grow = (0.5 + 0.5 * Math.sin(film * 9.67 + a * 6)) * 0.18 * surge;
    // 核只塞在眼球肚子里，劈开多少露多少；过载时顶出来
    const out = -Math.sqrt(Math.max(0, 62 - z * z)) + 1.2 - surge * (2.2 + 3.4 * b);
    const size = (0.9 + 1.3 * c) * (0.6 + 0.4 * split + 1.1 * surge + grow);
    e.set(a * 3, b * 3, c * 3);
    frame.makeRotationFromQuaternion(q.setFromEuler(e)).setPosition(crackAt(z) + (a - 0.5) * (0.4 + 2.6 * surge), eyeball.depth + out * (0.55 + 0.45 * b), z * (1 + 0.1 * surge));
    const hot = c > 0.45;
    put(frame, [size, size, size], { tile: 'plainGrey', tint: hot ? greyTint('#ffc4f6') : greyTint('#f02fd6'), glow: (hot ? 1.9 : 1.15) * glow, seed: a });
  }
};

const nothingLost = () => 0;
export const GiantEye: React.FC<EyeState & { film: number; lids?: boolean }> = ({ open = 1, gaze = [0, 0], pupil = 1, glow = 1, split = 0, surge = 0, frost = 0, frostFrom = [-1, 0, 0], lostAt = nothingLost, toothGone = nothingLost, film, lids = true }) => {
  const eye = useMemo(makeEyeMaterial, []);
  useEffect(() => () => eye.material.dispose(), [eye]);
  const yaw = rad(clamp(gaze[0], -50, 50)), pitch = rad(clamp(gaze[1], -40, 40));
  eye.uniforms.uGaze.value.set(Math.sin(yaw) * Math.cos(pitch), -Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), pupil);
  eye.uniforms.uEye.value.set(glow, film, split, open);
  const from = new THREE.Vector3(...frostFrom).normalize();
  eye.uniforms.uFrost.value.set(from.x, from.y, from.z, frost);
  eye.uniforms.uSurge.value = smoothstep01(surge);
  const lid = lidWriter({ open, split, frost, frostFrom, lostAt, toothGone });
  return (
    <group>
      <Ink id={15} weight={0}>
        {([-1, 1] as const).map((side) => (
          <group key={side} matrixAutoUpdate={false} matrix={splitFrame(side, split)}>
            <mesh geometry={eyeballOf(side)} material={eye.material} receiveShadow />
          </group>
        ))}
      </Ink>
      <BlockCloud capacity={coreCount} write={coreWriter(split, surge, glow, film)} castShadow={false} />
      {lids && <BlockCloud capacity={columns * rows * 2} write={lid.blocks} />}
      {lids && (
        <Ink id={14} weight={1} reach={10} unit={4}>
          <PropCloud geometry={tooth} capacity={lidTeeth.length} write={lid.teeth} />
        </Ink>
      )}
    </group>
  );
};
