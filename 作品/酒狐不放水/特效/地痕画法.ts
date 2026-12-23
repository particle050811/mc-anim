// 地痕画在基岩顶面的着色器里（地点/教堂外/战场材质.ts 调 `paintMarks`）：跟着一起受光、一像素一像素地糊，不另铺贴片。这里是那段着色器和它吃的数，由 地痕.tsx 每一刻填。
import * as THREE from 'three';
import { clamp01 } from '@engine/core/数学.ts';
import type { GroundMark } from './地痕项.ts';

export const markMax = 64;
const kinds: Record<GroundMark['kind'], number> = { scorch: 0, frost: 1, slash: 2, sweep: 3, crater: 4 };
export const markUniforms = {
  markCount: { value: 0 },
  markAt: { value: Array.from({ length: markMax }, () => new THREE.Vector4()) },
  markHow: { value: Array.from({ length: markMax }, () => new THREE.Vector4()) },
};
/** 还剩几成：到时候了，最后 0.7 秒收掉 */
export const markLeft = (m: GroundMark, sec: number) => (sec < m.sec ? 0 : m.hold === undefined ? 1 : clamp01((m.hold - (sec - m.sec)) / 0.7));
/** 多过 markMax 处时留新的 */
export const setMarks = (items: readonly GroundMark[], sec: number) => {
  const live = items.filter((m) => markLeft(m, sec) > 0).sort((a, b) => a.sec - b.sec).slice(-markMax);
  live.forEach((m, i) => {
    markUniforms.markAt.value[i]!.set(m.at[0], m.at[1], m.size, kinds[m.kind]);
    markUniforms.markHow.value[i]!.set(m.dir ? Math.atan2(m.dir[1], m.dir[0]) : 9, sec - m.sec, markLeft(m, sec), ((m.seed ?? Math.round(m.at[0] * 13 + m.at[1] * 7)) % 311) + 0.5);
  });
  markUniforms.markCount.value = live.length;
};

/** 要先有 hellSkyGlsl 里的 hellHash、hellRing。p 是这一像素的中心；改石头的颜色、花瓣盖了几成、凹凸和反光，返回自己发的光 */
export const marksGlsl = /* glsl */ `
uniform int markCount;
uniform vec4 markAt[ ${markMax} ];  // 在哪（x、y）、多大、哪一种
uniform vec4 markHow[ ${markMax} ]; // 往哪（弧度，9 = 没有）、留下几秒了、还剩几成、随机数
float markRound( vec2 d, float n, float seed ) { return hellRing( ( atan( d.y, d.x ) / 6.2831853 + 0.5 ) * n, n, seed ); }
// 碎成一块块的：x 离块缝多远（格），y 这一块的随机数
vec2 markShard( vec2 p, float cell, float seed ) {
  vec2 i = floor( p / cell ), f = p / cell - i, id = vec2( 0.0 );
  float a = 9.0, b = 9.0;
  for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
    vec2 g = vec2( float( x ), float( y ) ), r = g + vec2( hellHash( i + g + seed ), hellHash( i + g + seed + 57.0 ) ) - f;
    float d = dot( r, r );
    if ( d < a ) { b = a; a = d; id = i + g; } else if ( d < b ) b = d;
  }
  return vec2( ( sqrt( b ) - sqrt( a ) ) * cell, hellHash( id + seed + 9.0 ) );
}
// 烧黑的底色偏冷一点：色调映射会把暗部的蓝吃掉，中性的黑出来是橄榄绿
const vec3 sooty = vec3( 0.050, 0.050, 0.068 );
vec3 paintMarks( vec2 p, float fine, inout vec3 col, inout float petals, inout vec2 tilt, inout float shine ) {
  vec3 glow = vec3( 0.0 );
  for ( int i = 0; i < markCount; i ++ ) {
    vec4 m = markAt[ i ], h = markHow[ i ];
    vec2 d = p - m.xy;
    float r = m.z, reach = m.w == 2.0 ? r * 0.5 + 0.6 : r * 1.95;
    if ( abs( d.x ) > reach || abs( d.y ) > reach ) continue;
    float age = h.y, left = h.z, seed = h.w, dist = length( d ), q = dist / r, grain = mix( 0.5, hellHash( floor( p * 16.0 ) + seed ), fine );
    vec2 out_ = dist > 0.01 ? d / dist : vec2( 0.0 );
    if ( m.w == 0.0 ) {
      // 焦痕：中间一片黑，往外炸出一道道；边上断断续续一圈余火，黑里剩几颗慢慢灭的炭
      float edge = q + 0.62 * ( markRound( d, 9.0, seed ) - 0.5 ) + 0.30 * ( markRound( d, 23.0, seed + 11.0 ) - 0.5 ) + 0.18 * ( grain - 0.5 ), burn = smoothstep( 1.0, 0.55, edge ), ray = smoothstep( 0.52, 0.85, markRound( d, 34.0, seed + 5.0 ) ) * smoothstep( 1.9, 0.7, q );
      float dark = left * max( burn, 0.75 * ray ), ember = hellRing( p.x * 2.3, 997.0, p.y * 2.3 + seed );
      col = mix( col, sooty * ( 0.75 + 0.5 * grain ), 0.88 * dark ); petals *= 1.0 - dark; shine *= 1.0 - 0.85 * dark;
      float rim = smoothstep( 0.13, 0.0, abs( edge - 0.86 ) ) * smoothstep( 0.35, 0.7, ember ), coal = step( 0.93, grain ) * burn * ( 0.35 + 0.65 * hellRing( grain * 900.0, 997.0, age * 2.1 + seed ) );
      glow += left * ( vec3( 1.5, 0.30, 0.04 ) * exp( - age / 0.16 ) * smoothstep( 1.0, 0.1, q ) + vec3( 0.80, 0.075, 0.010 ) * exp( - age / 1.3 ) * rim * ( 0.3 + 1.0 * grain ) + vec3( 0.75, 0.080, 0.010 ) * exp( - age / 5.0 ) * coal * fine );
    } else if ( m.w == 1.0 ) {
      // 冰霜：从中间往外长，边上是一根根冰针
      float grown = 0.25 + 0.75 * ( 1.0 - exp( - age * 9.0 ) ), e = q / grown, body = smoothstep( 0.95, 0.5, e + 0.5 * ( markRound( d, 8.0, seed ) - 0.5 ) ), spike = smoothstep( 0.45, 0.8, markRound( d, 27.0, seed + 3.0 ) ) * smoothstep( 1.8, 0.6, e );
      float icy = left * max( body * mix( 0.8, step( grain, 0.45 + body ), fine ), 0.85 * spike );
      col = mix( col, mix( vec3( 0.30, 0.42, 0.55 ), vec3( 0.62, 0.77, 0.88 ), grain ), 0.78 * icy ); petals *= 1.0 - 0.7 * icy; shine = mix( shine, 1.0, icy );
      tilt += ( vec2( hellHash( floor( p * 8.0 ) + seed ), hellHash( floor( p * 8.0 ) + seed + 31.0 ) ) - 0.5 ) * 0.7 * icy * fine;
      glow += left * icy * ( vec3( 0.05, 0.12, 0.20 ) * exp( - age / 0.4 ) + step( 0.98, grain ) * fine * vec3( 0.16, 0.30, 0.42 ) * hellRing( grain * 700.0, 997.0, age * 3.0 ) );
    } else if ( m.w == 2.0 ) {
      // 刀痕：一道两头尖的槽，刚划过发白，转橙、转暗红，最后只剩黑
      vec2 way = vec2( cos( h.x ), sin( h.x ) );
      float u = dot( d, way ), v = dot( d, vec2( - way.y, way.x ) ) + 0.12 * ( hellRing( u * 1.7 + 40.0, 997.0, seed ) - 0.5 ), x = clamp( abs( u ) / ( 0.5 * r ), 0.0, 1.0 );
      float wide = ( 0.020 + 0.020 * sqrt( r ) ) * pow( 1.0 - x * x, 0.6 ) * ( 0.7 + 0.6 * hellRing( u * 3.1 + 20.0, 997.0, seed + 4.0 ) ), in_ = smoothstep( 0.02, -0.02, abs( v ) - wide ) * step( x, 0.999 ), near = exp( - max( abs( v ) - wide, 0.0 ) * 11.0 ) * smoothstep( 1.0, 0.75, x );
      col *= 1.0 - left * ( 0.90 * in_ + 0.45 * near * ( 1.0 - in_ ) ); petals *= 1.0 - left * max( in_, near ); shine *= 1.0 - left * in_;
      tilt += vec2( - way.y, way.x ) * sign( v ) * 0.5 * near * ( 1.0 - in_ ) * left * fine;
      float core = in_ * ( 0.35 + 0.65 * smoothstep( wide, 0.0, abs( v ) ) ), hot = 0.55 + 0.9 * hellRing( u * 2.3 + 11.0, 997.0, seed + 8.0 );
      glow += left * ( core * ( vec3( 2.0, 1.05, 0.50 ) * exp( - age / 0.16 ) + vec3( 1.3, 0.20, 0.025 ) * hot * exp( - age / 0.7 ) + vec3( 0.36, 0.030, 0.008 ) * hot * exp( - age / 3.2 ) ) + near * vec3( 0.26, 0.030, 0.006 ) * exp( - age / 0.6 ) );
    } else if ( m.w == 3.0 ) {
      // 扫开：花瓣没了，地上留几道擦过的浅印
      float swept = left * smoothstep( 1.05, 0.7, q ) * smoothstep( 0.0, 0.22, age );
      petals *= 1.0 - swept;
      col *= 1.0 + 0.16 * swept * ( hellRing( ( h.x < 8.0 ? dot( d, vec2( - sin( h.x ), cos( h.x ) ) ) : dist ) * 5.0 + 60.0, 997.0, seed ) - 0.35 );
    } else {
      // 砸坑：表皮碎成一块块往下陷，裂缝长短不一地往外窜；缝里先烧红，慢慢暗下去
      float wob = markRound( d, 7.0, seed ), e = q + 0.46 * ( wob - 0.5 ) + 0.16 * ( markRound( d, 19.0, seed + 6.0 ) - 0.5 ), in_ = smoothstep( 1.02, 0.94, e );
      vec2 shard = markShard( p + 0.05 * r * ( markRound( d, 13.0, seed + 1.0 ) - 0.5 ), 0.32 * r, seed );
      float a = atan( d.y, d.x ) / 6.2831853 + 0.5, k = floor( a * 13.0 ), lone = hellHash( vec2( k, seed + 2.0 ) ), line = ( k + 0.2 + 0.6 * hellHash( vec2( k, seed ) ) ) / 13.0 + 0.030 * ( hellRing( q * 5.0, 997.0, k + seed ) - 0.5 );
      float ray = step( 0.38, lone ) * step( 0.6, q ) * smoothstep( 0.022, -0.012, abs( a - line ) * 6.2831853 * dist - 0.050 * r * max( 0.0, 1.0 - q / ( 0.95 + 0.95 * lone ) ) );
      float seam = max( in_ * smoothstep( 0.060, 0.012, shard.x ), ray ), fell = in_ * smoothstep( 1.0, 0.0, q ), ember = 0.35 + 0.9 * hellRing( p.x * 1.9, 997.0, p.y * 1.9 + seed );
      col *= mix( vec3( 1.0 ), vec3( 0.92, 0.96, 1.12 ) * ( 0.45 + 0.85 * shard.y ) * ( 1.0 - 0.4 * fell ), left * in_ ); col *= 1.0 - left * ( 0.88 * seam + 0.35 * smoothstep( 1.55, 0.95, e ) * ( 1.0 - in_ ) );
      petals *= 1.0 - left * smoothstep( 1.5, 0.95, e ); shine *= 1.0 - 0.8 * left * in_;
      // 盆底往中间斜，碎块各歪各的；坑沿翘起来一圈
      tilt += left * ( - out_ * 0.62 * q * in_ + ( vec2( shard.y, fract( shard.y * 7.3 ) ) - 0.5 ) * 0.95 * in_ + out_ * 0.55 * smoothstep( 0.92, 1.0, e ) * smoothstep( 1.34, 1.04, e ) );
      glow += left * ember * ( seam * ( vec3( 1.5, 0.30, 0.04 ) * exp( - age / 0.30 ) + vec3( 0.62, 0.060, 0.009 ) * exp( - age / 1.9 ) + vec3( 0.17, 0.014, 0.005 ) * exp( - age / 7.0 ) ) + vec3( 0.13, 0.014, 0.004 ) * exp( - age / 0.7 ) * smoothstep( 1.35, 0.95, e ) );
    }
  }
  return glow;
}`;
