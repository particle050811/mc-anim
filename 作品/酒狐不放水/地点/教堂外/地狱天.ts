// 地狱顶上的天，写成一个着色器函数 `hellSky(方向)`：穹顶（天光.tsx）、网格外的平地（远地.tsx）、基岩上的反光（战场材质.ts）都调它，颜色才接得上。
// 从上往下：头顶近黑，往下深酒红；贴着地平线一圈是底下岩浆海映上来的火光，一段旺一段弱，慢慢起伏，隔一会儿哪儿喷一下；
// 火光前面立着极远处的岩柱和断崖，照方块走台阶，有几根挂着岩浆瀑布。没有云、太阳、月亮、星星（用户 12-23），也没有绯红菌林（用户 12-22）。
// 出的是画面数值（sRGB），不过色调映射。方向是场景坐标，z 朝上。
import * as THREE from 'three';
import { azimuthToVec } from '@engine/light/环境.ts';

/** 火光最旺的那一边：西南偏西，贴着地平线。往北看教堂时光从左手边扫过来，正立面的起伏、人的半边身子都吃得到；影子有身高的四倍多长 */
export const fireFrom = azimuthToVec(238, 13);
/** 各处的材质共用这一份 uniform：x 压暗几成、y 火光多旺、z 星空照进来几成、w 场里的秒，画这片天的场景每一刻填；hellFire 是火光那一边（水平单位向量），不变 */
export const hellUniforms = { hellMood: { value: new THREE.Vector4() }, hellFire: { value: new THREE.Vector2(fireFrom[0], fireFrom[1]).normalize() } };

export const hellSkyGlsl = /* glsl */ `
uniform vec4 hellMood;
uniform vec2 hellFire;
const float hellTurn = 6.2831853;
float hellHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
// 平滑噪声：x 一圈 n 格首尾相接，y 随便走
float hellRing( float x, float n, float y ) {
  vec2 i = floor( vec2( x, y ) ), f = fract( vec2( x, y ) );
  f = f * f * ( 3.0 - 2.0 * f );
  float a = mod( i.x, n ), b = mod( i.x + 1.0, n );
  return mix( mix( hellHash( vec2( a, i.y ) ), hellHash( vec2( b, i.y ) ), f.x ), mix( hellHash( vec2( a, i.y + 1.0 ) ), hellHash( vec2( b, i.y + 1.0 ) ), f.x ), f.y );
}
float hellAround( vec2 d ) { return atan( d.y, d.x ) / hellTurn + 0.5; }
float hellSide( vec2 d ) { return 0.5 + 0.5 * dot( normalize( d + 1e-6 ), hellFire ); }
// 这一段地平线的火有多旺：几大片慢慢变，里头细碎地跳
float hellBlaze( float u, float side ) {
  float broad = hellRing( u * 11.0, 11.0, hellMood.w * 0.13 ), fine = hellRing( u * 84.0, 84.0, hellMood.w * 0.6 );
  return ( 0.46 + 0.86 * broad ) * mix( 0.66, 1.18, side ) * ( 0.88 + 0.24 * fine );
}
// 不带轮廓的底子：h 仰角的正弦，u 方位（一圈 0～1）
vec3 hellGlow( float h, float u, float side ) {
  float ember = hellMood.y, blaze = hellBlaze( u, side );
  vec3 c = mix( vec3( 0.150, 0.042, 0.082 ), vec3( 0.078, 0.027, 0.074 ), smoothstep( 0.02, 0.28, h ) );
  c = mix( c, vec3( 0.014, 0.008, 0.020 ), smoothstep( 0.18, 0.80, h ) );
  // 热气一缕一缕往上走，火光跟着分出竖着的明暗
  float curtain = 1.0 + 0.7 * ( hellRing( u * 130.0, 130.0, hellMood.w * 0.16 - h * 2.4 ) - 0.5 ) * smoothstep( 0.03, 0.18, h );
  c += vec3( 0.64, 0.128, 0.062 ) * exp( - h * mix( 7.6, 5.2, ember ) ) * blaze * curtain * mix( 0.56, 1.0, ember );
  c += vec3( 0.95, 0.44, 0.14 ) * exp( - h * mix( 32.0, 22.0, ember ) ) * blaze * mix( 0.5, 0.95, ember );
  return c;
}
// 一层轮廓在第 i 列有多高（仰角的正弦）。shape：一圈几列、低处多高、起伏多大、隔几列一根岩柱；fall 带回这一列的岩浆瀑布有多亮
float hellRidge( float i, vec4 shape, float seed, out float fall ) {
  float n = shape.x, k = mod( i, n ), v = k / n, grid = hellTurn / n;
  float y = shape.y + shape.z * ( 0.60 * hellRing( v * 9.0 + seed, 9.0, seed ) + 0.28 * hellRing( v * 41.0, 41.0, seed ) + 0.12 * hellRing( v * 163.0, 163.0, seed ) );
  float s = floor( k / shape.w ), r = hellHash( vec2( s, seed + 3.0 ) );
  float mid = ( s + 0.32 + 0.36 * hellHash( vec2( s, seed + 5.0 ) ) ) * shape.w, wide = shape.w * mix( 0.05, 0.19, hellHash( vec2( s, seed + 7.0 ) ) );
  float x = k + 0.5 - mid, q = abs( x ) / wide, tall = shape.z * mix( 1.0, 3.1, hellHash( vec2( s, seed + 9.0 ) ) ) * step( 0.42, r );
  y += tall * ( q < 0.62 ? 1.0 - 0.08 * hellHash( vec2( k, seed ) ) : max( 0.0, 1.0 - ( q - 0.62 ) / 0.38 ) * 0.78 );
  fall = step( 0.70, r ) * step( abs( x + ( hellHash( vec2( s, seed + 11.0 ) ) - 0.5 ) * wide * 0.8 ), 0.4 + 1.3 * hellHash( vec2( s, seed + 13.0 ) ) );
  return floor( y / grid ) * grid;
}
// 这一点被这层轮廓盖住几成，边上按像素宽度抹平；fall 同上
float hellCover( float u, float h, vec4 shape, float seed, float px, out float fall ) {
  float x = u * shape.x, w = max( px * shape.x / hellTurn, 1e-3 ), left = floor( x - 0.5 * w ), right = floor( x + 0.5 * w ), t = right == left ? 0.0 : clamp( ( x + 0.5 * w - right ) / w, 0.0, 1.0 );
  float fa, fb, a = hellRidge( left, shape, seed, fa ), b = hellRidge( right, shape, seed, fb );
  fall = mix( fa * step( h, a * 0.82 ), fb * step( h, b * 0.82 ), t );
  return mix( clamp( ( a - h ) / px + 0.5, 0.0, 1.0 ), clamp( ( b - h ) / px + 0.5, 0.0, 1.0 ), t );
}
// 远处岩浆喷上来：先一亮，再是一把火块慢慢划着弧线落回去
vec3 hellBurst( float u, float h, float px ) {
  vec3 c = vec3( 0.0 );
  for ( int k = 0; k < 4; k ++ ) {
    float fk = float( k ), span = 4.3 + fk * 1.37, run = hellMood.w + 31.0 + fk * 2.9, j = floor( run / span ), t = run - j * span;
    float x = ( fract( u - hellHash( vec2( j, fk + 40.0 ) ) + 0.5 ) - 0.5 ) * hellTurn, power = 0.55 + 0.45 * hellHash( vec2( j, fk + 50.0 ) );
    if ( abs( x ) > 0.5 || h > 0.5 ) continue;
    c += vec3( 0.95, 0.27, 0.08 ) * power * smoothstep( 0.0, 0.2, t ) * exp( - max( 0.0, t - 0.2 ) * 0.9 ) * exp( - x * x * 34.0 - h * 7.0 );
    if ( abs( x ) > 0.16 ) continue;
    for ( int m = 0; m < 14; m ++ ) {
      float r1 = hellHash( vec2( float( m ) + j * 17.0, fk + 60.0 ) ), r2 = hellHash( vec2( float( m ) + j * 17.0, fk + 70.0 ) ), age = t - r1 * 0.7;
      if ( age < 0.0 ) continue;
      vec2 v = vec2( ( r2 - 0.5 ) * 0.075, ( 0.105 + 0.07 * r1 ) * power ), p = vec2( v.x * age, 0.05 + v.y * age - 0.026 * age * age ), q = vec2( x, h ) - p;
      float size = max( 0.0027 * ( 1.0 - 0.5 * r1 ), px * 0.7 );
      c += vec3( 1.0, 0.50, 0.16 ) * 1.4 * exp( - dot( q, q ) / ( size * size ) ) * exp( - age * 0.55 );
    }
  }
  return c * mix( 0.7, 1.1, hellMood.y );
}
vec3 hellFinish( vec3 c, float h ) {
  c = mix( c, c * vec3( 0.50, 0.58, 0.95 ) + vec3( 0.010, 0.018, 0.046 ) * ( 1.0 - h ), hellMood.z );
  return c * ( 1.0 - 0.9 * hellMood.x );
}
// 只有底子、没有轮廓：反光和远处的雾用
vec3 hellHaze( vec3 d ) { return hellFinish( hellGlow( max( d.z, 0.0 ), hellAround( d.xy ), hellSide( d.xy ) ), max( d.z, 0.0 ) ); }
// 整张天。px 是一个像素占多少弧度
vec3 hellSky( vec3 d, float px ) {
  float h = d.z, u = hellAround( d.xy ), side = hellSide( d.xy ), sec = hellMood.w;
  // 贴着地平线的热浪：轮廓跟着轻轻晃
  float heat = exp( - max( h, 0.0 ) * 11.0 ), wave = sin( h * 210.0 - sec * 3.6 + u * 700.0 ), sway = sin( u * 2300.0 + sec * 2.7 );
  float us = u + heat * 0.00020 * wave, hs = h + heat * 0.0010 * sway;
  vec3 base = hellGlow( max( h, 0.0 ), u, side ), c = base + hellBurst( us, hs, px );
  float blaze = hellBlaze( u, side ), low = exp( - max( hs, 0.0 ) * 13.0 );
  vec3 dark = vec3( 0.034, 0.012, 0.024 ), lit = vec3( 0.34, 0.066, 0.034 ) * blaze * low;
  for ( int k = 0; k < 3; k ++ ) {
    vec4 shape = k == 0 ? vec4( 1800.0, 0.030, 0.076, 100.0 ) : k == 1 ? vec4( 1260.0, 0.020, 0.062, 90.0 ) : vec4( 800.0, 0.012, 0.040, 80.0 );
    float seed = 17.0 + float( k ) * 23.0, haze = k == 0 ? 0.66 : k == 1 ? 0.36 : 0.14, fall, cover = hellCover( us, hs, shape, seed, px, fall );
    if ( cover <= 0.0 ) continue;
    vec3 body = mix( dark, base, haze ) + lit * ( 0.5 + 0.5 * haze );
    // 岩浆瀑布：往下淌，一段亮一段暗；底下溅起一团光
    float flow = 0.55 + 0.75 * hellRing( floor( us * shape.x ), shape.x, hs * 46.0 + sec * 1.1 );
    body += vec3( 1.0, 0.34, 0.08 ) * fall * flow * ( 0.40 - 0.07 * float( k ) ) * mix( 0.75, 1.15, hellMood.y );
    c = mix( c, body, cover );
  }
  return hellFinish( c, max( h, 0.0 ) );
}`;
