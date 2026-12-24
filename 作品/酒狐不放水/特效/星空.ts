// 世界斩斩开以后的星空，用的是真实的银河：NASA 按 17 亿颗星的实测位置、亮度、颜色画的全天图（Deep Star Maps 2020，出处和署名见 资产表/贴图.toml）。
// 分成两种，一眼分得开：starVoid 是裂口外头、罩住全场的天，退在最远处，又暗又冷，满天细星里一条银河；cosmicSlice 盖在断面上，取银心最密的那片云放大、染成无尽的蓝，再叠几层跟着镜头错开的近星。
// 两张图按 13 档对数编码存成 8 位，着色器里按 (exp2(13x)-1)/4096 还原线性光。图是单独的文件，要等读完才能放行这一帧：loadGalaxy。
// 各材质共用一份参数，取天上哪一块、银心朝哪一镜一组数（戏/世界斩.ts 的 galaxyAt），每帧用 aimGalaxy 写进来。
import * as THREE from 'three';
import galaxyMap from 'asset:贴图/星空/银河银道8K';
import cloudMap from 'asset:贴图/星空/银心云16K';

/** 这一镜的银河怎么摆 */
export type GalaxyAim = {
  /** 云铺在断面后头几格。离断面越近的镜头要铺得越远，不然图上一个点摊成一大块 */
  depth: number;
  /** 断面正中对着天上哪一块：银经、银纬（度） */
  at: readonly [number, number];
  /** 断面跟前那三层星留几成：镜头离断面只有几格时会变成一个个大圆点，关掉 */
  near: number;
  /** 云从摆好的地方流开了几格：往东、往上 */
  flow: readonly [number, number];
  /** 裂口外头银心在哪：从正东往北几度、抬多高、银河再转几度；全 0 时银河竖着立在刀口那个面里 */
  core: readonly [number, number, number];
  /** 裂口外头调成什么样：颜色往冰蓝、冷白里压几成、细碎的明暗化开几成、多亮、星点补几成。[0, 0, 1, 0] 是图上本来的颜色 */
  sky: readonly [number, number, number, number];
};

const map = (wrapS: THREE.Wrapping, anisotropy: number) => {
  const t = new THREE.Texture();
  t.wrapS = wrapS;
  // 图只到银纬 ±45°（云那张 ±15°），再往外翻折着接
  t.wrapT = THREE.MirroredRepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  // 存的是对数编码的数，不是颜色
  t.colorSpace = THREE.NoColorSpace;
  t.flipY = false;
  return t;
};
const shared = {
  galaxy: { value: map(THREE.RepeatWrapping, 1) }, cloud: { value: map(THREE.MirroredRepeatWrapping, 8) },
  galaxyFrame: { value: new THREE.Matrix3() }, cloudAim: { value: new THREE.Vector4(0, 0, 40, 1) }, cloudFlow: { value: new THREE.Vector2() }, voidLook: { value: new THREE.Vector4(0, 0, 1, 0) },
} as const;
/** 用 cosmicSlice、starVoid 的材质都要挂上这几个 uniform */
export const galaxyUniforms = () => shared;

let loading: Promise<void> | undefined;
/** 两张图读进来，只读一次 */
export const loadGalaxy = () => (loading ??= Promise.all(([[shared.galaxy.value, galaxyMap], [shared.cloud.value, cloudMap]] as const).map(async ([texture, url]) => {
  texture.image = await new THREE.ImageLoader().loadAsync(url);
  texture.needsUpdate = true;
})).then(() => undefined));

/** 每帧画之前写进这一镜的数 */
export const aimGalaxy = ({ depth, at, near, flow, core, sky }: GalaxyAim) => {
  const [az, up, roll] = core.map(THREE.MathUtils.degToRad) as [number, number, number];
  // 世界方向（three 坐标）→ 银道坐标：x 银心、y 银经 90°、z 北银极
  const center = new THREE.Vector3(Math.cos(up) * Math.cos(az), Math.sin(up), -Math.cos(up) * Math.sin(az));
  const pole = new THREE.Vector3(0, 1, 0).cross(center).normalize().applyAxisAngle(center, roll), side = pole.clone().cross(center);
  shared.galaxyFrame.value.set(...center.toArray(), ...side.toArray(), ...pole.toArray());
  shared.cloudAim.value.set(at[0], at[1], depth, near);
  shared.cloudFlow.value.set(...flow);
  shared.voidLook.value.set(...sky);
};

/** 着色器里通用的噪声 */
export const noiseGlsl = /* glsl */ `
float cosmicHash( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float cosmicNoise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( cosmicHash( i ), cosmicHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( cosmicHash( i + vec3( 0, 1, 0 ) ), cosmicHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( cosmicHash( i + vec3( 0, 0, 1 ) ), cosmicHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( cosmicHash( i + vec3( 0, 1, 1 ) ), cosmicHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float cosmicFbm( vec3 p ) { float s = 0.0, a = 0.5; for ( int i = 0; i < 5; i++ ) { s += a * cosmicNoise( p ); p = p * 2.03 + vec3( 17.1, 5.3, 9.7 ); a *= 0.5; } return s; }
`;

/** 星空的着色函数（颜色都是画面数值，直接写出去）：cosmicSlice 断面，starVoid 天外。px 是一个像素张多大的角（弧度） */
export const cosmicGlsl = /* glsl */ `
${noiseGlsl}
uniform sampler2D galaxy;
uniform sampler2D cloud;
uniform mat3 galaxyFrame;
uniform vec4 cloudAim;
uniform vec2 cloudFlow;
uniform vec4 voidLook;
vec3 galaxyLight( vec3 coded ) { return ( exp2( 13.0 * coded ) - 1.0 ) / 4096.0; }
/* 天外那张图上一颗小星只占一两个点。存的是对数，照平常那样在两个点之间取、再还原成光，星就尖得不到一个像素宽，镜头一动便闪。错开四处取了平均（二次 B 样条），尖磨成圆圆的一小团 */
vec3 galaxyPick( vec2 uv, vec2 dx, vec2 dy ) {
  vec2 size = vec2( textureSize( galaxy, 0 ) ), q = fract( uv * size ), k = ( q * ( q - 1.0 ) + 0.5 ) / size;
  return 0.25 * ( textureGrad( galaxy, uv - k, dx, dy ).rgb + textureGrad( galaxy, uv + k, dx, dy ).rgb
    + textureGrad( galaxy, uv + vec2( k.x, - k.y ), dx, dy ).rgb + textureGrad( galaxy, uv + vec2( - k.x, k.y ), dx, dy ).rgb );
}
/* 一颗星在离星心 far 的地方多亮。size 是星的半径，seen 是一个像素多大，单位都跟 far 一样。
   一个像素只取一个样，星比两个多像素还小时，挪零点几个像素就忽亮忽暗，镜头一动满天都在闪：摊到 2.4 个像素，照摊开的倍数减暗，总的光不变（光按平方减，换成画面数值再除以 2.2，约 0.9 次方） */
float starReach( float size, float seen ) { return max( size, 2.4 * seen ); }
float starSpot( float far, float size, float seen ) {
  float r = starReach( size, seen ), k = max( 0.0, 1.0 - far * far / ( r * r ) );
  return k * k * pow( size / r, 0.9 );
}
/* 细碎的星：把方向放到 n 格的立方格里，每格最多一颗；亮度拉得很开，少数几颗特别亮 */
vec3 cosmicDust( vec3 d, float n, float density, float px ) {
  vec3 p = d * n, c = floor( p );
  float h = cosmicHash( c + n );
  if ( h > density ) return vec3( 0.0 );
  vec3 at = c + 0.25 + 0.5 * vec3( cosmicHash( c + 11.3 ), cosmicHash( c + 27.9 ), cosmicHash( c + 41.7 ) );
  float far = length( cross( normalize( at ), d ) ) * n, lum = pow( cosmicHash( c + 63.1 ), 5.0 );
  return mix( vec3( 1.0, 0.80, 0.70 ), vec3( 0.66, 0.80, 1.0 ), cosmicHash( c + 80.2 ) ) * starSpot( far, 0.043 + 0.062 * lum, px * n ) * ( 0.16 + 1.3 * lum );
}
/* 裂口外头补的星点：圆的，亮的大一点、带一小圈晕。离格子边太近的画不全，越近越暗，到放不下整颗时正好没了：像素大小跟着视角变，直接丢掉的话会忽然冒出一颗 */
vec3 pinStar( vec3 d, float n, float density, float px ) {
  vec3 c = floor( d * n );
  if ( cosmicHash( c + n ) > density ) return vec3( 0.0 );
  vec3 at = normalize( c + 0.25 + 0.5 * vec3( cosmicHash( c + 11.3 ), cosmicHash( c + 27.9 ), cosmicHash( c + 41.7 ) ) ), off = abs( at * n - c - 0.5 );
  float lum = pow( cosmicHash( c + 63.1 ), 3.2 ), size = 0.042 + 0.101 * lum, r = starReach( size, px * n ), room = ( 0.5 - max( off.x, max( off.y, off.z ) ) ) / r;
  if ( room < 1.0 ) return vec3( 0.0 );
  float far = length( cross( at, d ) ) * n;
  return mix( vec3( 1.0, 0.85, 0.72 ), vec3( 0.74, 0.86, 1.0 ), smoothstep( 0.05, 0.35, cosmicHash( c + 80.2 ) ) )
    * ( starSpot( far, size, px * n ) * ( 0.46 + 1.1 * lum ) * smoothstep( 1.0, 1.3, room ) + 0.34 * lum * exp( - far * far / ( 0.95 * r * r ) ) * smoothstep( 1.5, 2.2, room ) );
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
  float far = length( cross( star - at, v ) ), lum = pow( cosmicHash( vec3( c, back + 13.3 ) ), 3.0 ), k = starSpot( far, cell * ( 0.041 + 0.088 * lum ), px * length( star - cam ) );
  // 擦着表面看过去时一颗星只在窄窄一条里找得到，会拉成横道，淡掉
  return mix( vec3( 0.62, 0.86, 1.0 ), vec3( 0.95, 0.72, 1.0 ), cosmicHash( vec3( c, back + 21.9 ) ) ) * k * ( 0.35 + 1.5 * lum ) * smoothstep( 0.05, 0.26, abs( v.y ) );
}
/* 断面后头 cloudAim.z 格处铺着的银心那片云。明暗、云的形状、尘带全是图上的，颜色是染的：暗处无尽的深蓝，中间天蓝，最亮的云芯近白，偏红的地方带一点紫 */
vec3 galaxyCloud( vec3 at, vec3 cam, float px ) {
  vec3 v = normalize( at - cam );
  // 贴着墙往天边看的那一条，云会被挤成一道道竖丝：越斜越少走一点。错开也封个顶，不然墙根会滑到银河外头去
  float open = min( 1.0, 4.0 * abs( v.y ) / max( length( v.xz ), 0.0001 ) );
  vec2 q = cam.xz + ( at.xz - cam.xz ) * open * ( 2.0 - open ) + v.xz * cloudAim.z * 1.42 / ( abs( v.y ) + 0.42 ) - vec2( 64.0, -57.0 ) - cloudFlow;
  // 一格 0.091 度，左右翻过来，再斜着放一点
  const float turn = radians( -5.9 );
  q = 0.091 * vec2( q.y * sin( turn ) - q.x * cos( turn ), q.y * cos( turn ) + q.x * sin( turn ) );
  vec2 uv = vec2( 0.5 + ( cloudAim.x + q.x ) / 90.0, 0.5 - ( cloudAim.y + q.y ) / 30.0 );
  vec3 light = galaxyLight( textureGrad( cloud, uv, dFdx( uv ), dFdy( uv ) ).rgb );
  float l = max( dot( light, vec3( 0.3, 0.6, 0.1 ) ) - 0.0012, 0.0 ) * 70.0, warm = clamp( ( light.r / max( light.b, 0.00001 ) - 1.1 ) * 0.5, 0.0, 1.0 );
  l = min( 1.12 * l / ( 1.0 + l ), 1.0 );
  vec3 col = ( vec3( 0.020, 0.040, 0.150 ) + pow( vec3( l ), vec3( 2.6, 1.7, 0.95 ) ) * vec3( 0.86, 0.92, 0.98 ) ) * ( 1.0 + warm * l * vec3( 0.35, -0.10, 0.0 ) );
  // 放大以后图上的星是软的，同样远的地方再撒两层尖的小星：云里亮，尘带里暗
  return col + ( cosmicDeep( at, cam, cloudAim.z, 1.7, cloudFlow, px ) + cosmicDeep( at, cam, cloudAim.z, 4.1, cloudFlow, px ) * 1.3 ) * ( 0.18 + 1.1 * l );
}
/* 断面上盖着的：云，加三层深浅不一、慢慢流的近星。at、cam 在这块东西自己的坐标里 */
vec3 cosmicSlice( vec3 at, vec3 cam, float time, float px ) {
  vec3 col = galaxyCloud( at, cam, px );
  if ( cloudAim.w > 0.0 ) col += cloudAim.w * ( cosmicDeep( at, cam, 7.0, 2.7, vec2( time * 0.30, - time * 0.10 ), px ) * 0.7
    + cosmicDeep( at, cam, 26.0, 4.2, vec2( time * 0.34, - time * 0.12 ), px ) * 0.8 + cosmicDeep( at, cam, 80.0, 8.0, vec2( time * 0.4, - time * 0.15 ), px ) * 0.8 );
  return col;
}
/* 天外：真银河调到夜空照片那样的反差。底子压黑，尘带的棕色去掉几成（不去像烟，还和岩浆混），外圈偏冷，银心留着本来的金。
   照原色在窄窄的裂口里像一堵发黄的岩壁，voidLook 再往远处推：颜色收到冰蓝、冷白，只有银心留一点暖，尘带的黑提起来一点，整体压暗，另补几层圆星点：先认出是星空，再认出是银河。dir 是世界里的视线方向（three 坐标） */
vec3 starVoid( vec3 dir, float px ) {
  vec3 g = galaxyFrame * dir;
  // 横着一圈银经（往左增）、竖着银纬 ±45°；接缝那一列的导数要去掉整圈，不然取到最糊的一级
  vec2 uv = vec2( 0.5 - atan( g.y, g.x ) / 6.2831853, 0.5 - asin( clamp( g.z, -1.0, 1.0 ) ) / 1.5707963 ), dx = dFdx( uv ), dy = dFdy( uv );
  dx.x -= floor( dx.x + 0.5 );
  dy.x -= floor( dy.x + 0.5 );
  vec3 light = galaxyLight( galaxyPick( uv, dx, dy ) );
  vec3 c = pow( 1.0 - exp( - max( light - 0.004, 0.0 ) * 30.0 ), vec3( 0.70 ) );
  c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.5 );
  float l = dot( c, vec3( 0.3, 0.6, 0.1 ) ), brown = clamp( 1.0 - l / 0.45, 0.0, 1.0 ) * 0.8, crowd = exp( - g.z * g.z * 14.0 );
  c = clamp( mix( vec3( l ), c, 1.25 ), 0.0, 1.0 );
  c *= 1.0 + 0.9 * ( 1.0 - clamp( ( l - 0.35 ) / 0.5, 0.0, 1.0 ) ) * vec3( -0.45, -0.18, 0.45 );
  c = clamp( mix( c, dot( c, vec3( 0.3, 0.6, 0.1 ) ) * vec3( 0.86, 0.92, 1.2 ), brown ), 0.0, 1.0 );
  if ( voidLook.x > 0.0 ) {
    float soft = mix( dot( light, vec3( 0.3, 0.6, 0.1 ) ), dot( galaxyLight( textureLod( galaxy, uv, 3.0 ).rgb ), vec3( 0.3, 0.6, 0.1 ) ), voidLook.y ), k = pow( 1.0 - exp( - max( soft - 0.0015, 0.0 ) * 17.0 ), 0.9 );
    vec3 cold = k * mix( mix( vec3( 0.24, 0.38, 0.90 ), vec3( 0.68, 0.81, 1.0 ), smoothstep( 0.10, 0.72, k ) ), vec3( 1.0, 0.92, 0.82 ), 0.45 * smoothstep( 0.60, 0.95, k ) );
    c = mix( c, vec3( 0.007, 0.010, 0.026 ) + cold, voidLook.x );
  }
  // 补的星钉在银河上（g，不是 dir），跟着它一起转
  c = c * voidLook.z + cosmicDust( g, 190.0, 0.05 + 0.10 * crowd, px ) * 0.8 + cosmicDust( g, 74.0, 0.016 + 0.03 * crowd, px );
  if ( voidLook.w > 0.0 ) c += voidLook.w * ( pinStar( g, 96.0, 0.46, px ) * 0.75 + pinStar( g, 41.0, 0.44, px ) );
  return c;
}`;

const voidVertex = /* glsl */ `
varying vec3 vDir;
void main() { vDir = mat3( modelMatrix ) * position; gl_Position = projectionMatrix * viewMatrix * vec4( cameraPosition + vDir * 500.0, 1.0 ); }`;
const voidFragment = /* glsl */ `
varying vec3 vDir;
${cosmicGlsl}
void main() {
  vec3 dir = normalize( vDir );
  gl_FragColor = vec4( clamp( starVoid( dir, length( fwidth( dir ) ) * 0.7 ), 0.0, 1.0 ), 1.0 );
}`;
/** 天外：套在单位球上，跟着镜头走，永远在最后面（不测深度、最先画） */
export const voidMaterial = () => new THREE.ShaderMaterial({ vertexShader: voidVertex, fragmentShader: voidFragment, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false, fog: false, uniforms: { ...galaxyUniforms() } });
