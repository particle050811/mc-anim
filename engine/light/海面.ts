// 海面：三渲二光影的水面（engine/三渲二/光影/着色.ts，用户 11-05 定 2-日落划船 用 FFT 海）和体素世界主世界的海（engine/voxel/水面.ts）共用的一份：
// FFT 海的模拟（Ultra-Water 的 OceanSim）、按 FFT 坡度和坡度方差算法线和粗糙度、Lagarde 菲涅尔、透水（视线在水里每米按衰减变暗）。
// GLSL 段照光影那边原样拆出来（光影的着色器源码一字不变），用到的变量名由调用的一边先声明好，见各段的说明。
import * as THREE from 'three';
import { OceanSim, defaultOceanParams } from 'gelatin-game-engine/src/water/OceanSim.js';

/** 透水的默认每米衰减（线性 RGB，吸收 + 散射）：清澈大洋 Jerlov I 在 680/550/440 nm（光影选项.透水 不给 衰减 时用这个） */
export const jerlovIAttenuation: readonly [number, number, number] = [0.46, 0.07, 0.025];
/** 水散射不给色时的散射色（Ultra-Water 的清水，线性 RGB） */
export const defaultScatterColor: readonly [number, number, number] = [0, 0.05, 0.08];

/** 噪声和 Photon 式波纹的高度函数（gyHash12、gyVnoise、gyGer、gyPhotonH） */
export const seaWaveGlsl = /* glsl */ `
float gyHash12( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
float gyVnoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( gyHash12( i ), gyHash12( i + vec2( 1.0, 0.0 ) ), u.x ), mix( gyHash12( i + vec2( 0.0, 1.0 ) ), gyHash12( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}
// Photon（sixthsurge/photon include/surface/water_normal.glsl）的水面高度：6 道 Gerstner（sin² 尖浪顶），每道相位按噪声挪、方向按黄金角转，大范围浪高再按噪声起伏。
// 照它的参数自己写的（它的 noisetex 换成值噪声，256 格一周期同它的贴图）
float gyGer( vec2 c, vec2 dir, float t, float n, float wl ) {
  float k = 6.2831853 / wl;
  float x = sqrt( 9.8 * k ) * t - k * ( dot( dir, c ) + n );
  float s = sin( x ) * 0.5 + 0.5;
  return s * s;
}
float gyPhotonH( vec2 c, float t ) {
  vec2 dir = vec2( 0.8660254, 0.5 );
  mat2 rot = mat2( cos( 2.39996 ), sin( 2.39996 ), - sin( 2.39996 ), cos( 2.39996 ) );
  vec2 nc = ( c + vec2( 0.0, 0.25 * t ) ) * 0.007 * 256.0;
  float h = 0.0, amp = 1.0, freq = 0.7, wl = 1.0;
  for ( int i = 0; i < 6; i ++ ) {
    h += gyGer( c * freq, dir, t, gyVnoise( nc ) * 2.0, wl ) * amp;
    nc *= 2.5; amp *= 0.5; freq *= 1.7; wl *= 1.5; dir = rot * dir;
  }
  float hv = gyVnoise( ( c + vec2( 0.0, 0.1 * t ) ) * 0.001 * 256.0 );
  return h * max( 0.4, hv * 2.0 - 0.5 ) * ( 0.5 / ( 1.0 - pow( 0.5, 6.0 ) ) );
}
`;

/** FFT 四层坡度（含风带）：要先有 gyP0（世界 xz，米）、gyWq（取样点，像素版吸到格心）、vec2 gySl、gyVar（清零）、gyTime、gyWaveK、
 *  uniform gySlope0～3、gyFftLen，和 seaWaveGlsl；出 gySl（平均坡度）、gyVar（坡度方差）。
 *  detile：打破大尺度重复（要先有 seaDetileGlsl），光影那边不开，源码和原来一样 */
const fftSlopeGlsl = (detile: boolean) => `  vec2 gx = dFdx( gyP0 ), gy = dFdy( gyP0 );
${
  detile
    ? `  vec4 s0 = gySlopeDetile( gySlope0, gyWq, gx, gy, gyFftLen.x );
  vec4 s1 = gySlopeDetile( gySlope1, gyWq, gx, gy, gyFftLen.y );`
    : `  vec4 s0 = textureGrad( gySlope0, gyWq / gyFftLen.x, gx / gyFftLen.x, gy / gyFftLen.x );
  vec4 s1 = textureGrad( gySlope1, gyWq / gyFftLen.y, gx / gyFftLen.y, gy / gyFftLen.y );`
}
  vec4 s2 = textureGrad( gySlope2, gyWq / gyFftLen.z, gx / gyFftLen.z, gy / gyFftLen.z );
  vec4 s3 = textureGrad( gySlope3, gyWq / gyFftLen.w, gx / gyFftLen.w, gy / gyFftLen.w );
  // 风带（表面活性物质压住短浪）：远处分成平、糙的条带，不是一片均匀的噪点
  float slick = smoothstep( 0.3, 0.7, gyVnoise( gyP0 * 0.006 + gyTime * 0.01 ) );
  float sl2 = mix( 0.75, 1.0, slick ), sl3 = mix( 0.4, 1.0, slick );
  s2.xy *= sl2; s2.zw *= sl2 * sl2; s3.xy *= sl3; s3.zw *= sl3 * sl3;
  gySl = ( s0.xy + s1.xy + s2.xy + s3.xy ) * gyWaveK;
  gyVar = ( max( s0.zw - s0.xy * s0.xy, 0.0 ) + max( s1.zw - s1.xy * s1.xy, 0.0 ) + max( s2.zw - s2.xy * s2.xy, 0.0 ) + max( s3.zw - s3.xy * s3.xy, 0.0 ) ) * gyWaveK;${
    detile
      ? `
  // 浪强按几百米一片的噪声起伏（0.7～1.25 倍）：一片片海糙细不同，大尺度上看不出整齐的格子
  float gyAmp = mix( 0.7, 1.25, gyVnoise( gyP0 * 0.0015 + 31.7 ) );
  gySl *= gyAmp; gyVar *= gyAmp * gyAmp;`
      : ''
  }`;
export const seaFftSlopeGlsl = fftSlopeGlsl(false);
/** 同 seaFftSlopeGlsl，加打破重复：最大两层（600、85 米一周期，高空看得出平铺）各取两遍，第二遍转 20° 再错开，按约 300 米一片的噪声混（比最大一层的周期小，一个周期里就换着用），
 *  混的时候保住坡度的方差（两份不相关的场直接平均会变平）；再按噪声调浪强。要先有 seaWaveGlsl、seaDetileGlsl */
export const seaFftSlopeDetiledGlsl = fftSlopeGlsl(true);
/** seaFftSlopeDetiledGlsl 用的取样函数（放在 seaWaveGlsl 后面） */
export const seaDetileGlsl = /* glsl */ `
vec4 gySlopeDetile( sampler2D tex, vec2 p, vec2 gx, vec2 gy, float len ) {
  const mat2 rot = mat2( 0.9396926, 0.3420201, - 0.3420201, 0.9396926 );
  vec4 a = textureGrad( tex, p / len, gx / len, gy / len );
  vec4 b = textureGrad( tex, ( rot * p + vec2( 173.0, 291.0 ) ) / len, ( rot * gx ) / len, ( rot * gy ) / len );
  // 方差在转之前算（转 20° 两个方向的方差差不多，不再换算）；平均坡度的方向转回来，浪还是顺着同一个风向
  vec2 va = max( a.zw - a.xy * a.xy, 0.0 ), vb = max( b.zw - b.xy * b.xy, 0.0 );
  vec2 bm = b.xy * rot;
  float w = smoothstep( 0.25, 0.75, gyVnoise( p * 0.003 + 7.3 ) );
  float n = inversesqrt( ( 1.0 - w ) * ( 1.0 - w ) + w * w );
  vec2 m = ( a.xy * ( 1.0 - w ) + bm * w ) * n;
  vec2 v = va * ( 1.0 - w ) + vb * w;
  return vec4( m, v + m * m );
}
`;

/** 法线、粗糙度（坡度方差 + 法线在屏幕上的变化）、Lagarde 菲涅尔（粗糙的远处不发白）：要先有 gySl、gyVar、gyVv（指向镜头）；
 *  出 gyN、alpha（GGX）、NoV、F90、gyFr。用到导数，要在一致的控制流里 */
export const seaFresnelGlsl = `vec3 gyN = normalize( vec3( - gySl.x, 1.0, - gySl.y ) );
vec3 dndx = dFdx( gyN ), dndy = dFdy( gyN );
float geoVar = min( 0.25 * ( dot( dndx, dndx ) + dot( dndy, dndy ) ), 0.18 );
float alpha = sqrt( 0.0004 + gyVar.x + gyVar.y + geoVar );
float NoV = max( dot( gyN, gyVv ), 1e-4 );
float F90 = max( 1.0 - 0.7 * sqrt( alpha ), 0.02 );
float gyFr = 0.02 + ( F90 - 0.02 ) * pow( 1.0 - NoV, 5.0 );`;

/** 透水：海底那一点在水面下 dz 米、视线在水里走 L 米（折射后比直线短），每米按 gyAtt 衰减，出 Tv（视线那段的透过）、Tb（连光照下去那段），
 *  gyLin = 水下 × Tb + gyLin ×（1 − Tv）。要先有 vSeaW（水面这点）、gyV（从镜头出发的视线）、bg（rgb 水下画面、a 视深）、dw（水面这点的视深）、
 *  s2w（距离 ÷ 视深）、NoV、gyAtt、vec3 gyLin */
export const seaThroughGlsl = `      float dz = max( vSeaW.y - ( cameraPosition.y + gyV.y * bg.a * s2w ), 0.0 );
      float cosT = sqrt( max( 1.0 - ( 1.0 - NoV * NoV ) / 1.769, 1e-4 ) );
      float L = min( max( bg.a - dw, 0.0 ) * s2w, dz / cosT );
      vec3 Tv = exp( - gyAtt * min( L, 1e4 ) );
      vec3 Tb = Tv * exp( - gyAtt * min( dz, 1e4 ) );
      vec3 under = pow( max( bg.rgb, 0.0 ), vec3( 2.2 ) );
      gyLin = under * Tb + gyLin * ( 1.0 - Tv );`;

// FFT 海：Ultra-Water 的模拟（4 层 256² 的谱，按画面秒数直接算到那一刻，不靠上一帧，乱序出帧一样；它的白沫要逐帧累积，这里不用）。
// 每个渲染器一份，风速、涌浪变了重算谱
const fftSims = new WeakMap<THREE.WebGLRenderer, OceanSim>();
export const prepareFftSea = (gl: THREE.WebGLRenderer, sec: number, windSpeed: number, swell: number): OceanSim => {
  let sim = fftSims.get(gl);
  if (!sim) {
    sim = new OceanSim(gl, defaultOceanParams());
    fftSims.set(gl, sim);
  }
  if (sim.params.windSpeed !== windSpeed || sim.params.swellScale !== swell) {
    sim.params.windSpeed = windSpeed;
    sim.params.swellScale = swell;
    sim.dirty = true;
  }
  sim.time = sec % 300;
  sim.update(0);
  return sim;
};
