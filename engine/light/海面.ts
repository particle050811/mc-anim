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
 *  detile：打破重复（要先有 seaDetileGlsl）。'hex' 四层六边形随机铺，'pair' 旧的最大两层两份混（试看 去重复: '两份' 对比用）；
 *  光影那边是 'off'，源码和原来一样 */
type SeaDetile = 'off' | 'hex' | 'pair';
// 六边形格心距 = 周期 × 系数：比周期小，一格里只露出一小块；四层系数各不同，格子不跟着 600≈7×85≈49×12 对齐
const hexCell = ['0.37', '0.41', '0.43', '0.47'] as const;
const hexSeed = ['0.0', '17.31', '41.87', '73.13'] as const;
const slopeTap = (detile: SeaDetile, i: number) => {
  const tex = `gySlope${i}`, len = `gyFftLen.${'xyzw'[i]}`;
  if (detile === 'hex') return `  vec4 s${i} = gySlopeHex( ${tex}, gyWq, gx, gy, ${len}, ${len} * ${hexCell[i]}, ${hexSeed[i]} );`;
  if (detile === 'pair' && i < 2) return `  vec4 s${i} = gySlopeDetile( ${tex}, gyWq, gx, gy, ${len} );`;
  return `  vec4 s${i} = textureGrad( ${tex}, gyWq / ${len}, gx / ${len}, gy / ${len} );`;
};
const fftSlopeGlsl = (detile: SeaDetile) => `  vec2 gx = dFdx( gyP0 ), gy = dFdy( gyP0 );
${[0, 1, 2, 3].map((i) => slopeTap(detile, i)).join('\n')}
  // 风带（表面活性物质压住短浪）：远处分成平、糙的条带，不是一片均匀的噪点
  float slick = smoothstep( 0.3, 0.7, gyVnoise( gyP0 * 0.006 + gyTime * 0.01 ) );
  float sl2 = mix( 0.75, 1.0, slick ), sl3 = mix( 0.4, 1.0, slick );
  s2.xy *= sl2; s2.zw *= sl2 * sl2; s3.xy *= sl3; s3.zw *= sl3 * sl3;
  gySl = ( s0.xy + s1.xy + s2.xy + s3.xy ) * gyWaveK;
  gyVar = ( max( s0.zw - s0.xy * s0.xy, 0.0 ) + max( s1.zw - s1.xy * s1.xy, 0.0 ) + max( s2.zw - s2.xy * s2.xy, 0.0 ) + max( s3.zw - s3.xy * s3.xy, 0.0 ) ) * gyWaveK;${
    detile !== 'off'
      ? `
  // 浪强按几百米一片的噪声起伏（0.7～1.25 倍）：一片片海糙细不同，大尺度上看不出整齐的格子
  float gyAmp = mix( 0.7, 1.25, gyVnoise( gyP0 * 0.0015 + 31.7 ) );
  gySl *= gyAmp; gyVar *= gyAmp * gyAmp;`
      : ''
  }`;
export const seaFftSlopeGlsl = fftSlopeGlsl('off');
/** 同 seaFftSlopeGlsl，四层都按六边形随机铺打破重复（见 seaDetileGlsl 的 gySlopeHex），再按噪声调浪强。要先有 seaWaveGlsl、seaDetileGlsl */
export const seaFftSlopeHexGlsl = fftSlopeGlsl('hex');
/** 旧做法（试看 去重复: '两份'）：最大两层各取两遍，第二遍转 20° 再错开，按约 300 米一片的噪声混；12、2.1 米两层不动 */
export const seaFftSlopePairGlsl = fftSlopeGlsl('pair');
/** 打破重复用的取样函数（放在 seaWaveGlsl 后面） */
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
// 六边形随机铺（Mikkelsen 2022 "Practical Real-Time Hex-Tiling"，源自 Heitz & Neyret 2018 "High-Performance By-Example Noise using a Histogram-Preserving Blending Operator"）：
// 平面铺成六边形格（三角网格的顶点就是格心），每格从贴图里随机挖一块（错开随机、绕格心转 ±15°，浪基本还顺着风向），
// 每点取所在三角形三个格心那份、按重心权重混。哪一点都不是贴图的平移复制，没有周期；权重连续，格边没有缝。
// 混三份不相关的坡度会变平，平均坡度除以 √(Σw²) 保住方差（Heitz & Neyret 的保方差混合；FFT 坡度均值是 0，不用先减均值）
vec3 gyHash32( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
  p3 += dot( p3, p3.yxz + 33.33 );
  return fract( ( p3.xxy + p3.yzz ) * p3.zyx );
}
// 格心 k（斜坐标的整数格）那份，按权重 w 加进 m（平均坡度，转回世界方向）、v（坡度方差，按转角换算到世界的 x、z）
void gyHexTap( sampler2D tex, vec2 p, vec2 gx, vec2 gy, float len, float cell, vec2 k, float seed, float w, inout vec2 m, inout vec2 v ) {
  vec3 r = gyHash32( k + seed );
  float an = ( r.z - 0.5 ) * 0.5235988;
  float c = cos( an ), s = sin( an );
  mat2 rot = mat2( c, s, - s, c );
  // 绕格心转（离格心近，世界坐标几万米也不丢精度），错开取 [0,1) 个周期
  vec2 o = vec2( k.x + 0.5 * k.y, 0.8660254 * k.y ) * cell;
  vec4 t = textureGrad( tex, rot * ( p - o ) / len + r.xy, rot * gx / len, rot * gy / len );
  vec2 tv = max( t.zw - t.xy * t.xy, 0.0 );
  m += w * ( t.xy * rot );
  v += w * vec2( c * c * tv.x + s * s * tv.y, s * s * tv.x + c * c * tv.y );
}
vec4 gySlopeHex( sampler2D tex, vec2 p, vec2 gx, vec2 gy, float len, float cell, float seed ) {
  vec2 q = p / cell;
  vec2 sk = vec2( q.x - 0.5773503 * q.y, 1.1547005 * q.y );
  vec2 b = floor( sk ), f = sk - b;
  float z = 1.0 - f.x - f.y;
  float up = step( 0.0, - z ), sg = 2.0 * up - 1.0;
  vec3 w = vec3( - z * sg, up - f.y * sg, up - f.x * sg );
  vec2 m = vec2( 0.0 ), v = vec2( 0.0 );
  gyHexTap( tex, p, gx, gy, len, cell, b + vec2( up ), seed, w.x, m, v );
  gyHexTap( tex, p, gx, gy, len, cell, b + vec2( up, 1.0 - up ), seed, w.y, m, v );
  gyHexTap( tex, p, gx, gy, len, cell, b + vec2( 1.0 - up, up ), seed, w.z, m, v );
  m *= inversesqrt( dot( w, w ) );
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

/** 远处的平均菲涅尔（Bruneton、Neyret、Holzschuch 2010「Real-time Realistic Ocean Lighting using Seamless Transitions from Geometry to BRDF」）：
 *  一个像素里有一片坡度方差 σ² 的小镜面，菲涅尔按坡度分布平均。照 Scrawk/Brunetons-Ocean 的 Ocean.shader 的 meanFresnel、MeanFresnel
 *  （Bruneton 原作 Copyright (c) 2009 INRIA，BSD 三条款，许可全文见 engine/light/Bruneton-LICENSE.txt）。
 *  V 指向镜头、N 平均法线（世界，Y 朝上），s2 世界 x、z 两向的坡度方差；返回 0.02 + 0.98 × 平均（同原作），不再乘 Lagarde 的 F90：两个都是「糙的远处不到 1」，叠用会压两遍 */
export const seaMeanFresnelGlsl = /* glsl */ `
float gyMeanFresnel( vec3 V, vec3 N, vec2 s2 ) {
  vec2 t = V.xz * V.xz / max( 1.0 - V.y * V.y, 1e-6 );
  float sV = sqrt( dot( t, s2 ) );
  float c = clamp( dot( V, N ), 0.0, 1.0 );
  return 0.02 + 0.98 * pow( 1.0 - c, 5.0 * exp( - 2.69 * sV ) ) / ( 1.0 + 22.7 * pow( sV, 1.5 ) );
}
`;

/** 太阳光路的碎光（照 Ultra-Water：一个像素里有几个朝着太阳的小镜面按泊松抽，近处碎成点、远处平滑）：同光影那边 着色.ts 里内联的一段
 *  （那边的源码不动，这里是同一算法的函数版），返回乘在太阳高光上的倍数（期望 1）。D、NoH、VoH 是 GGX 太阳的；p 世界 xz（米）、fw = fwidth(p)
 *  要在一致的控制流里先求好；dist 离镜头多远（4～30 米渐变进来，近处照旧平滑高光）；t 画面秒数（碎光每秒换三次） */
export const seaGlintGlsl = /* glsl */ `
float gyGlint( float D, float NoH, float VoH, vec2 p, vec2 fw, float dist, float t ) {
  float lf = log2( max( max( fw.x, fw.y ), 1e-3 ) ) + 1.0;
  float l0 = floor( lf );
  float lam1 = 2e4 * D * NoH * 6.8e-5 / ( 4.0 * max( VoH, 0.05 ) );
  float m = 0.0;
  for ( int j = 0; j < 2; j ++ ) {
    float l = l0 + float( j ), sz = exp2( l );
    vec2 cell = floor( p / sz );
    float lam = lam1 * sz * sz;
    float u = clamp( gyHash12( cell * 1.31 + floor( t * 3.0 + gyHash12( cell + l * 17.17 ) * 64.0 ) * 3.7 ), 1e-4, 0.9999 );
    float n;
    if ( lam > 6.0 ) n = max( 0.0, lam + sqrt( lam ) * log( u / ( 1.0 - u ) ) / 1.702 );
    else { float pp = exp( - lam ), F = pp; n = 0.0; for ( int k = 0; k < 14; k ++ ) { if ( u <= F ) break; n += 1.0; pp *= lam / n; F += pp; } }
    m += ( j == 0 ? 1.0 - ( lf - l0 ) : lf - l0 ) * min( n / max( lam, 1e-4 ), 30.0 );
  }
  return mix( 1.0, m, smoothstep( 4.0, 30.0, dist ) );
}
`;
