// 三渲二的受光：把场景里任何 three 自带材质（体素地形、方块拼搭、角色）换成同一套着色的变体，布光参数全片共用一份 uniform。
// 画法对着参考片 BV1TkhX6VEvz 定：每个面一档明暗，受光面推到近白，影子是一整块纯色；光斑和影子边吸附到贴图像素上，像画上去的像素阴影。
// 做法和 engine/三渲二/描边.tsx 的遮罩一样：克隆原材质，onBeforeCompile 先跑原来的再改，镂空、体素批绘制的 uSec、角色自己加的形变都照样有效。
//   toneVariant：彩色遍。原来的物理受光整段换成 handShade；自带基础材质（不受光的眼睛、光效）只过雾。
//   auxVariant：辅助遍，写（深度，物体号 + 描边粗细，法线），后期照它描边、算遮蔽、雾、景深。
// 主光必须是 engine/light/环境部件.tsx 的 ShadowMainLight（SunLight + 级联阴影）：影子直接调 级联阴影.ts 的 sunShadowPCF，换成自己的半影宽和吸附后的位置。
import * as THREE from 'three';
import '@engine/light/级联阴影.ts';

export const maxLamps = 8;

const v3 = () => ({ value: new THREE.Vector3() });
/** 全部受光 uniform，画布每帧填。颜色都是线性、已乘强度 */
export const lightUniforms = {
  hdSunDir: v3(),
  hdSun: v3(),
  hdShadeUp: v3(),
  hdShadeDown: v3(),
  hdKickDir: v3(),
  hdKick: v3(),
  hdLampN: { value: 0 },
  hdLampPos: { value: Array.from({ length: maxLamps }, () => new THREE.Vector4()) },
  hdLamp: { value: Array.from({ length: maxLamps }, () => new THREE.Vector4()) },
  // x 量，y 斑块大小（米），z 影子边的软硬（米，0 = 没有边）；边在 hdDappleAt、往 hdDappleDir 那边是阳光
  hdDapple: v3(),
  hdDappleAt: v3(),
  hdDappleDir: v3(),
  hdFog: v3(),
  // near, far, max
  hdFogRange: v3(),
  // 贴地雾：底高、衰减高度、浓度
  hdFogLow: v3(),
  hdPenumbra: { value: 0.16 },
  hdSec: { value: 0 },
};

/** 山跟着拍子摆（布光的 heave）。xyz 是山脚中心、w 是摆满的高度；range 是全摆、不动的半径和往外鼓多少 */
export const heaveUniforms = { hdHeaveAt: { value: new THREE.Vector4(0, 0, 0, 1) }, hdHeaveShift: v3(), hdHeaveRange: v3() };
/** 不跟着山动的东西用这份，摆幅恒为零 */
const stillUniforms: typeof heaveUniforms = { hdHeaveAt: { value: new THREE.Vector4(0, 0, 0, 1) }, hdHeaveShift: v3(), hdHeaveRange: { value: new THREE.Vector3(0, 1, 0) } };
const heavePars = /* glsl */ `
uniform vec4 hdHeaveAt; uniform vec3 hdHeaveShift; uniform vec3 hdHeaveRange;
varying vec3 vHdHeave;
vec3 hdHeave( vec3 p ) {
  vec2 d = p.xz - hdHeaveAt.xz;
  float r = length( d ), h = clamp( ( p.y - hdHeaveAt.y ) / hdHeaveAt.w, 0.0, 1.2 );
  float near = 1.0 - smoothstep( hdHeaveRange.x, max( hdHeaveRange.y, hdHeaveRange.x + 1.0 ), r );
  vec2 swell = d / max( r, 12.0 ) * hdHeaveRange.z * smoothstep( 0.0, 0.25, h );
  return near * ( hdHeaveShift * pow( h, 1.5 ) + vec3( swell.x, 0.0, swell.y ) );
}`;
const patchHeave = (shader: AnyShader, still: boolean) => {
  Object.assign(shader.uniforms, still ? stillUniforms : heaveUniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${heavePars}`)
    .replace('#include <project_vertex>', `#include <project_vertex>
  vHdHeave = hdHeave( cameraPosition + transpose( mat3( viewMatrix ) ) * mvPosition.xyz );
  mvPosition.xyz += mat3( viewMatrix ) * vHdHeave;
  gl_Position = projectionMatrix * mvPosition;`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHdHeave;');
};

/** 雾：彩色遍（只给半透明的）、后期合成共用一段。d 是离镜头的距离，h 是世界高度 */
export const fogGlsl = /* glsl */ `
uniform vec3 hdFog; uniform vec3 hdFogRange; uniform vec3 hdFogLow;
float hdFogAmount( float d, float h ) {
  float k = clamp( ( d - hdFogRange.x ) / max( hdFogRange.y - hdFogRange.x, 1e-3 ), 0.0, 1.0 );
  float far = ( 1.0 - exp( - 2.6 * k ) ) / ( 1.0 - exp( - 2.6 ) ) * hdFogRange.z;
  float low = hdFogLow.z > 0.0 ? 1.0 - exp( - hdFogLow.z * d * exp( - max( h - hdFogLow.x, 0.0 ) / max( hdFogLow.y, 1e-3 ) ) ) : 0.0;
  return 1.0 - ( 1.0 - far ) * ( 1.0 - low );
}`;

const shadeGlsl = /* glsl */ `
uniform vec3 hdSunDir; uniform vec3 hdSun; uniform vec3 hdShadeUp; uniform vec3 hdShadeDown; uniform vec3 hdKickDir; uniform vec3 hdKick;
uniform int hdLampN; uniform vec4 hdLampPos[ ${maxLamps} ]; uniform vec4 hdLamp[ ${maxLamps} ];
uniform vec3 hdDapple; uniform vec3 hdDappleAt; uniform vec3 hdDappleDir; uniform float hdPenumbra; uniform float hdSec;
${fogGlsl}
float hdHash( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float hdNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hdHash( vec3( i, 1.0 ) ), hdHash( vec3( i + vec2( 1, 0 ), 1.0 ) ), f.x ), mix( hdHash( vec3( i + vec2( 0, 1 ), 1.0 ) ), hdHash( vec3( i + vec2( 1, 1 ), 1.0 ) ), f.x ), f.y );
}
// 沿主光方向看到的影子，wp 可以是吸附过的位置；dpx、dpy 仍是没吸附的面的导数（同一个平面，斜率一样）
float hdSunShadow( vec3 wp, vec3 n, float viewDepth, vec3 dpx, vec3 dpy ) {
  #if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_SUN_LIGHT_SHADOWS > 0
    if ( ! receiveShadow ) return 1.0;
    vec4 p = vec4( wp + n * 0.03, 1.0 );
    float s = 1.0;
    float fadeEnd = sunShadowCascade[ 0 ].w;
    float pen = mix( hdPenumbra, max( hdPenumbra, sunShadowCascade[ SUN_LIGHT_CASCADES - 1 ].w ), smoothstep( 0.5 * fadeEnd, fadeEnd, viewDepth ) );
    for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
      vec4 c = sunShadowCascade[ i ];
      if ( viewDepth >= c.x && viewDepth < c.y ) {
        float k = sunShadowPCF( sunShadowMap[ 0 ], 1.0, sunLightShadows[ 0 ].shadowBias, pen, sunShadowMatrix[ i ], p, dpx, dpy );
        s = mix( k, s, smoothstep( c.z, c.y, viewDepth ) );
      }
    }
    return s;
  #else
    return 1.0;
  #endif
}
// 树影三档：影子里、阳光里、叶缝漏下来的最亮的几块（大于 1，南瓜上那片发白的光斑）
float hdDapplePattern( vec3 wp ) {
  if ( hdDapple.x <= 0.0 ) return 1.0;
  vec3 u = normalize( cross( vec3( 0.0, 1.0, 0.0 ), hdSunDir ) ), v = cross( hdSunDir, u );
  vec2 q = vec2( dot( wp, u ), dot( wp, v ) ) / max( hdDapple.y, 1e-3 );
  float n = hdNoise( q ) * 0.62 + hdNoise( q * 2.3 + 7.1 ) * 0.38;
  float past = hdDapple.z > 0.0 ? dot( wp - hdDappleAt, hdDappleDir ) / hdDapple.z : 0.0;
  float hot = smoothstep( 0.60, 0.70, hdNoise( q * 1.7 + 23.0 ) );
  return mix( 1.0, smoothstep( 0.44, 0.56, n + past ) * ( 1.0 + 0.9 * hot ), hdDapple.x );
}
// 返回光（乘反照率前）；share 是影子色在总亮度里占的份（遮蔽只压这一份）
vec3 handLight( vec3 n, vec3 wp, vec3 dpx, vec3 dpy, float viewDepth, float grain, out float share ) {
  float ndl = dot( n, hdSunDir );
  float lit = smoothstep( 0.02, 0.10, ndl );
  if ( lit > 0.0 ) lit *= hdSunShadow( wp, n, viewDepth, dpx, dpy ) * hdDapplePattern( wp );
  vec3 shade = mix( hdShadeDown, hdShadeUp, 0.5 + 0.5 * n.y );
  // 朝向分档：正对主光的面最亮，斜的面压下来，雪地台阶才看得出棱
  vec3 key = hdSun * lit * mix( 0.42, 1.0, smoothstep( 0.05, 0.72, ndl ) );
  key += hdKick * smoothstep( 0.05, 0.35, dot( n, hdKickDir ) ) * ( 0.6 + 0.4 * dot( n, hdKickDir ) );
  for ( int i = 0; i < hdLampN; i ++ ) {
    vec3 d = hdLampPos[ i ].xyz - wp;
    float r = length( d );
    float k = clamp( 1.0 - r / hdLampPos[ i ].w, 0.0, 1.0 );
    float wrap = hdLamp[ i ].w;
    k = clamp( k + grain * 0.34 * k * ( 1.0 - k ) * 2.0, 0.0, 1.0 );
    key += hdLamp[ i ].rgb * k * k * clamp( dot( n, d / max( r, 1e-3 ) ) * ( 1.0 - wrap ) + wrap, 0.0, 1.0 );
  }
  float a = dot( shade, vec3( 0.333 ) ), b = dot( key, vec3( 0.333 ) );
  share = a / max( a + b * 1.6, 1e-4 );
  return shade + key;
}`;

// 吸附到贴图像素：体素按世界里的 1/16 格，有贴图的按贴图像素（解屏幕导数，斜着的面也准）。一个像素在画面上小于约 1.5 个输出像素时不吸附，免得远处发颗粒
const snapVoxel = /* glsl */ `
  vec3 hdP = hdWorld;
  if ( hdTexelPx < 0.65 ) {
    vec3 q = ( floor( hdWorld * 16.0 + 0.002 ) + 0.5 ) / 16.0;
    hdP = mix( q, hdWorld, step( vec3( 0.5 ), abs( hdN ) ) );
    hdGrain = hdHash( floor( hdP * 16.0 ) + 0.5 ) - 0.5;
  }`;
const snapMapped = /* glsl */ `
  vec3 hdP = hdWorld;
  {
    vec2 t = vMapUv * vec2( textureSize( map, 0 ) );
    vec2 tx = dFdx( t ), ty = dFdy( t );
    float det = tx.x * ty.y - tx.y * ty.x;
    if ( abs( det ) > 1e-9 && max( length( tx ), length( ty ) ) < 0.65 ) {
      vec2 d = floor( t ) + 0.5 - t;
      vec2 s = vec2( d.x * ty.y - d.y * ty.x, tx.x * d.y - tx.y * d.x ) / det;
      hdP = hdWorld + hdDx * s.x + hdDy * s.y;
      hdGrain = hdHash( vec3( floor( t ) + 0.5, 3.0 ) ) - 0.5;
    }
  }`;

type AnyShader = THREE.WebGLProgramParametersWithUniforms;
type Marked = THREE.Material & { isMeshStandardMaterial?: boolean; isMeshBasicMaterial?: boolean; isMeshLambertMaterial?: boolean };
const isLit = (m: Marked) => !!m.isMeshStandardMaterial;
const isBasic = (m: Marked) => !!m.isMeshBasicMaterial;
/** 能换成三渲二变体的材质。ShaderMaterial、精灵、点、线自己管自己，原样画在叠加遍 */
export const derivable = (m: THREE.Material) => isLit(m as Marked) || isBasic(m as Marked);
/** 体素地形的材质（材质.ts 的 voxelMaterial，cache key 以「体素-」开头） */
const isVoxel = (m: THREE.Material) => m.customProgramCacheKey().startsWith('体素-');

const between = (source: string, from: string, to: string, replacement: string) => {
  const a = source.indexOf(from), b = source.indexOf(to);
  if (a < 0 || b < a) throw new Error(`三渲二受光：three 的 meshphysical 着色器变了，找不到「${from}」到「${to}」`);
  return source.slice(0, a) + replacement + source.slice(b + to.length);
};

const surfaceGlsl = (snap: string) => /* glsl */ `
  // 没摆动时的位置：影子、像素格都按它算，山摆起来时花纹不滑
  vec3 hdWorld = cameraPosition - ( transpose( mat3( viewMatrix ) ) * vViewPosition ) - vHdHeave;
  vec3 hdN = normalize( transpose( mat3( viewMatrix ) ) * normal );
  vec3 hdDx = dFdx( hdWorld ), hdDy = dFdy( hdWorld );
  float hdTexelPx = max( length( hdDx ), length( hdDy ) ) * 16.0;
  float hdGrain = 0.0; // 这颗贴图像素的随机深浅 −0.5～0.5，灯光渐变段里用
${snap}`;

const patchTone = (source: THREE.Material, shader: AnyShader, seeThrough: boolean) => {
  Object.assign(shader.uniforms, lightUniforms);
  let f = shader.fragmentShader;
  if (isLit(source as Marked)) {
    const mapped = !isVoxel(source) && !!(source as THREE.MeshStandardMaterial).map;
    f = f.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${shadeGlsl}`);
    f = between(
      f,
      '#include <lights_physical_fragment>',
      'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',
      `${surfaceGlsl(isVoxel(source) ? snapVoxel : mapped ? snapMapped : 'vec3 hdP = hdWorld;')}
  float hdShare = 0.0;
  vec3 outgoingLight = diffuseColor.rgb * handLight( hdN, hdP, hdDx, hdDy, vViewPosition.z, hdGrain, hdShare ) + totalEmissiveRadiance;
  hdShare *= 1.0 - clamp( dot( totalEmissiveRadiance, vec3( 1.0 ) ), 0.0, 1.0 );`,
    );
    // 半透明的在叠加遍画，后期不再给它上雾，自己上；不透明的把影子色的份额写进 alpha，后期算遮蔽用
    f = f.replace(
      '#include <dithering_fragment>',
      seeThrough
        ? '#include <dithering_fragment>\n  gl_FragColor.rgb = mix( gl_FragColor.rgb, hdFog, hdFogAmount( length( vViewPosition ), hdWorld.y ) );'
        : '#include <dithering_fragment>\n  gl_FragColor.a = hdShare;',
    );
  } else if (!seeThrough) {
    f = f.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = 0.0;');
  }
  shader.fragmentShader = f;
};

type Variants = { tone: Map<boolean, THREE.Material>; aux: Map<string, THREE.Material> };
const table = new WeakMap<THREE.Material, Variants>();
const variantsOf = (m: THREE.Material) => {
  let entry = table.get(m);
  if (!entry) {
    const fresh: Variants = { tone: new Map(), aux: new Map() };
    entry = fresh;
    table.set(m, fresh);
    m.addEventListener('dispose', () => {
      for (const v of fresh.tone.values()) v.dispose();
      for (const v of fresh.aux.values()) v.dispose();
    });
  }
  return entry;
};

/** 会逐帧变的量从原材质抄过来（克隆只抄一次） */
const syncVariant = (from: THREE.Material, to: THREE.Material) => {
  const a = from as THREE.MeshStandardMaterial, b = to as THREE.MeshStandardMaterial;
  b.color.copy(a.color);
  b.opacity = a.opacity;
  b.visible = a.visible;
  if (a.emissive && b.emissive) {
    b.emissive.copy(a.emissive);
    b.emissiveIntensity = a.emissiveIntensity;
  }
  if (b.map !== a.map) {
    if (!b.map !== !a.map) b.needsUpdate = true;
    b.map = a.map;
  }
  return to;
};

const cloneWith = (m: THREE.Material, tag: string, still: boolean, patch: (shader: AnyShader) => void) => {
  const v = m.clone();
  v.toneMapped = false;
  (v as THREE.MeshBasicMaterial).fog = false;
  v.onBeforeCompile = (shader, renderer) => {
    m.onBeforeCompile(shader, renderer);
    patch(shader);
    // 最后打，插在别的顶点改动前面
    patchHeave(shader, still);
  };
  v.customProgramCacheKey = () => `${m.customProgramCacheKey()}|三渲二${tag}`;
  return v;
};

export const toneVariant = (m: THREE.Material, still = false) => {
  const { tone } = variantsOf(m);
  if (!tone.has(still)) tone.set(still, cloneWith(m, m.transparent ? '彩透' : '彩', still, (shader) => patchTone(m, shader, m.transparent)));
  return syncVariant(m, tone.get(still)!);
};

/**
 * 描边标记：号不同（1～30 的整数）的物体之间描外轮廓；weight 是粗细 0～1；reach 是布光里描边远近的倍数，大块头（血肉巨山、泰坦）给大些，远了也有线；
 * unit 是它一块料有多大（米）：地形、小雪傀儡是 1，放大 24 倍的泰坦是 24。线宽不超过一块料在画面上的八分之一，远处台阶才不会糊成一片黑；
 * still = 不跟着山摆（布光的 heave）。山摆是按离山轴多近来挪的，天上的雪阵横跨那条边界，里圈动、外圈不动，圆会被拽歪
 */
export type InkTag = { id: number; weight: number; reach: number; unit: number; still?: boolean };
/** 布光里的描边远近：多远开始变细、多远没有（米）；z 是离镜头 1 米处 1 米占几个描边宽 */
export const inkFade = { value: new THREE.Vector3(10, 30, 1) };

/** 辅助遍写的四个数：离镜头的纵深、物体号 + 粗细、视图空间法线的八面体编码 */
const plantWeight = (m: THREE.Material) => (m.customProgramCacheKey().startsWith('体素-花草') ? 0.35 : 1);
export const auxVariant = (m: THREE.Material, tag: InkTag) => {
  const entry = variantsOf(m);
  const key = `${tag.id}|${tag.weight}|${tag.reach}|${tag.unit}|${tag.still ? '定' : ''}`;
  let v = entry.aux.get(key);
  if (!v) {
    const uniform = { value: new THREE.Vector4(tag.id, tag.weight * plantWeight(m), tag.reach, tag.unit) };
    v = cloneWith(m, '辅', !!tag.still, (shader) => {
      shader.uniforms.hdInk = uniform;
      shader.uniforms.hdInkFade = inkFade;
      let f = shader.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nuniform vec4 hdInk; uniform vec3 hdInkFade;');
      const write = (z: string, n: string) => `
  float hdZ = ${z};
  vec3 hdVn = ${n};
  hdVn /= abs( hdVn.x ) + abs( hdVn.y ) + abs( hdVn.z );
  vec2 hdOct = hdVn.z >= 0.0 ? hdVn.xy : ( 1.0 - abs( hdVn.yx ) ) * vec2( hdVn.x >= 0.0 ? 1.0 : - 1.0, hdVn.y >= 0.0 ? 1.0 : - 1.0 );
  float hdWeight = hdInk.y * ( 1.0 - smoothstep( hdInkFade.x * hdInk.z, hdInkFade.y * hdInk.z, hdZ ) ) * clamp( hdInk.w * hdInkFade.z / hdZ * 0.125, 0.0, 1.0 );
  gl_FragColor = vec4( hdZ, hdInk.x + clamp( hdWeight, 0.0, 1.0 ) * 0.9, hdOct );`;
      if (isLit(m as Marked)) {
        f = between(f, '#include <lights_physical_fragment>', '#include <dithering_fragment>', write('vViewPosition.z', 'normal'));
      } else {
        // 基础材质没有法线：按深度的屏幕导数算
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHdView;').replace('#include <project_vertex>', '#include <project_vertex>\n  vHdView = - mvPosition.xyz;');
        f = f.replace('#include <common>', '#include <common>\nvarying vec3 vHdView;').replace('#include <dithering_fragment>', write('vHdView.z', 'normalize( cross( dFdx( - vHdView ), dFdy( - vHdView ) ) )'));
      }
      shader.fragmentShader = f;
    });
    v.transparent = false;
    entry.aux.set(key, v);
  }
  if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial) syncVariant(m, v);
  return v;
};
