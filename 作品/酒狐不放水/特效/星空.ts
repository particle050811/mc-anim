// 世界斩斩开以后的星空，用的是真实的银河：NASA 按 17 亿颗星的实测位置、亮度、颜色画的全天图（Deep Star Maps 2020，出处和署名见 资产表/贴图.toml）。
// 这里管两张图怎么读、银河怎么摆、通用的噪声和星点；断面和天上那道口子怎么画在 场/1-教堂前/劈开/断面窗.tsx。
// 两张图按 13 档对数编码存成 8 位，着色器里按 (exp2(13x)-1)/4096 还原线性光。图是单独的文件，要等读完才能放行这一帧：loadGalaxy。
// 各材质共用一份参数，取天上哪一块、银心朝哪一镜一组数（戏/世界斩.ts 的 galaxyAt），每帧用 aimGalaxy 写进来。
import * as THREE from 'three';
import galaxyMap from 'asset:贴图/星空/银河银道8K';
import cloudMap from 'asset:贴图/星空/银心云16K';

/** 这一镜的银河怎么摆：银心从正东往北几度、抬多高，银河再转几度；全 0 时银河竖着立在刀口那个面里 */
export type GalaxyAim = readonly [az: number, up: number, roll: number];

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
  galaxyFrame: { value: new THREE.Matrix3() },
} as const;
/** 用 cosmicGlsl 的材质都要挂上这几个 uniform */
export const galaxyUniforms = () => shared;

let loading: Promise<void> | undefined;
/** 两张图读进来，只读一次 */
export const loadGalaxy = () => (loading ??= Promise.all(([[shared.galaxy.value, galaxyMap], [shared.cloud.value, cloudMap]] as const).map(async ([texture, url]) => {
  texture.image = await new THREE.ImageLoader().loadAsync(url);
  texture.needsUpdate = true;
})).then(() => undefined));

/** 每帧画之前写进这一镜的数 */
export const aimGalaxy = (aim: GalaxyAim) => {
  const [az, up, roll] = aim.map(THREE.MathUtils.degToRad) as [number, number, number];
  // 世界方向（three 坐标）→ 银道坐标：x 银心、y 银经 90°、z 北银极
  const center = new THREE.Vector3(Math.cos(up) * Math.cos(az), Math.sin(up), -Math.cos(up) * Math.sin(az));
  const pole = new THREE.Vector3(0, 1, 0).cross(center).normalize().applyAxisAngle(center, roll), side = pole.clone().cross(center);
  shared.galaxyFrame.value.set(...center.toArray(), ...side.toArray(), ...pole.toArray());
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

/** 银河两张图和星点的着色函数。px 是一个像素张多大的角（弧度） */
export const cosmicGlsl = /* glsl */ `
${noiseGlsl}
uniform sampler2D galaxy;
uniform sampler2D cloud;
uniform mat3 galaxyFrame;
vec3 galaxyLight( vec3 coded ) { return ( exp2( 13.0 * coded ) - 1.0 ) / 4096.0; }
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
}`;
