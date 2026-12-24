// 战场方块的材质：基地那套（../基地/材质.ts，贴图、烘好的天光和方块光都在里头）外面再套一层。
// 基岩顶面重画：原版那张贴图反差大，铺满一片就是噪点，所以压低反差、照它的明暗做出一格格的凹凸，再叠上 地面.ts 的大块明暗、花瓣、反光、焦黑和裂缝，和打过以后的痕迹；离远了细纹收掉，只剩大块。
// 场边的草照同一张图烧焦。另外不吃给人物单独打的灯（天光.tsx 的 ActorLights），不然地上有一圈光斑跟着人走。
import * as THREE from 'three';
import { blockAtlas } from '@engine/voxel/真实方块图集.ts';
import { faceTable, voxelFromState } from '@engine/voxel/真实方块表.ts';
import { baseMaterial } from '../基地/材质.ts';
import type { MeshClass } from '../基地/网格.ts';
import { marksGlsl, markUniforms } from '../../特效/地痕画法.ts';
import { groundCracks, groundTone, type GroundMap } from './地面.ts';
import { hellSkyGlsl, hellUniforms } from './地狱天.ts';
import { petalArea, petalPile } from './落花.ts';
import { actorDecay } from './天光.tsx';
import { groundY } from './战场.ts';

const mapTexture = ({ data, width, height }: GroundMap, format: THREE.PixelFormat) => {
  const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, width, height, format);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
};
const groundUniforms = () => {
  const { cols } = blockAtlas(), tile = faceTable[voxelFromState('minecraft:bedrock')]![2]!;
  return { groundTone: { value: mapTexture(groundTone(), THREE.RGBAFormat) }, groundCrack: { value: mapTexture(groundCracks(), THREE.RedFormat) }, bedTile: { value: new THREE.Vector3(tile % cols, Math.floor(tile / cols), tile) }, petalPile, ...hellUniforms, ...markUniforms };
};

const groundHead = /* glsl */ `
varying vec3 vAt;
flat varying float vBed;
varying float vCrown;
uniform mat3 normalMatrix;
uniform vec4 atlasGrid;
uniform vec3 bedTile;
uniform sampler2D groundTone;
uniform sampler2D groundCrack;
uniform float petalPile;
${hellSkyGlsl}
${marksGlsl}
vec2 groundUv( vec2 p ) { return vec2( p.x - ${petalArea.x0.toFixed(1)}, - p.y - ${petalArea.z0.toFixed(1)} ) / vec2( ${(petalArea.x1 - petalArea.x0).toFixed(1)}, ${(petalArea.z1 - petalArea.z0).toFixed(1)} ); }
// 基岩贴图在 p 处的明暗（画面数值）；lod 往上走就是几个像素并一个。每格转个方向，看不出一格格重复
float bedAt( vec2 p, float lod ) {
  vec2 cell = floor( p ), q = p - cell;
  float r = hellHash( cell + 3.7 ), pad = 0.5 * exp2( lod ) / 16.0;
  if ( r > 0.5 ) q = q.yx;
  if ( fract( r * 2.0 ) > 0.5 ) q.x = 1.0 - q.x;
  if ( fract( r * 4.0 ) > 0.5 ) q.y = 1.0 - q.y;
  return sqrt( textureLod( map, ( bedTile.xy + clamp( q, vec2( pad ), vec2( 1.0 - pad ) ) ) / atlasGrid.xy, lod ).g );
}
// 离裂缝边多少格：正的在缝里，负的在缝外
float crackAt( vec2 p ) { return texture2D( groundCrack, groundUv( p ) ).r * 2.0 - 1.0; }
vec3 bedNormal = vec3( 0.0, 0.0, 1.0 ), bedGlow = vec3( 0.0 );
float bedRough = 1.0, bedShine = 0.0;
// 眼睛往这一点看过去的方向，换回场地自己的坐标：世界劈开以后这块地会整个挪走、歪过去
vec3 fieldLook() { return normalize( - vViewPosition * normalMatrix ); }
vec3 paintBed( vec2 at ) {
  vec2 dx = dFdx( at ), dy = dFdy( at );
  // 一个屏幕像素盖住几个贴图像素：贴着地看时前后拉得长、左右不长，取中间
  float foot = 16.0 * sqrt( max( length( dx ), 1e-5 ) * max( length( dy ), 1e-5 ) ), lod = clamp( log2( foot * 1.4 ), 0.0, 4.0 ), fine = 1.0 - smoothstep( 0.8, 3.0, foot ), carve = 1.0 - smoothstep( 0.18, 0.80, foot );
  vec2 p = ( floor( at * 16.0 ) + 0.5 ) / 16.0;
  p = mix( at, p, step( foot, 1.5 ) );
  vec4 tone = texture2D( groundTone, groundUv( at ) );
  float c = bedAt( p, lod ), e = crackAt( p ), grain = hellHash( floor( at * 16.0 ) + 0.5 );
  // 照明暗分高低：比旁边高的，边上那一窄条是斜的，迎着光就亮；比迎光那边矮的，落一截影子
  vec2 bevel = vec2( 0.0 );
  float shade_ = 0.0;
  if ( carve > 0.0 ) {
    vec2 f = fract( at * 16.0 ) - 0.5;
    vec4 drop = max( vec4( 0.0 ), c - vec4( bedAt( p + vec2( 0.0625, 0.0 ), 0.0 ), bedAt( p - vec2( 0.0625, 0.0 ), 0.0 ), bedAt( p + vec2( 0.0, 0.0625 ), 0.0 ), bedAt( p - vec2( 0.0, 0.0625 ), 0.0 ) ) );
    vec4 rim = smoothstep( vec4( 0.26 ), vec4( 0.46 ), vec4( f.x, - f.x, f.y, - f.y ) ) * smoothstep( 0.02, 0.22, drop );
    bevel = vec2( rim.x - rim.y, rim.z - rim.w ) * carve;
    for ( float k = 0.6; k < 2.0; k += 0.65 ) shade_ = max( shade_, smoothstep( 0.03, 0.10, bedAt( at + hellFire * k * 0.0625, 0.0 ) - c - k * 0.11 ) );
    shade_ *= carve;
  }
  vec2 swell = vec2( texture2D( groundTone, groundUv( at + vec2( 0.7, 0.0 ) ) ).r, texture2D( groundTone, groundUv( at + vec2( 0.0, 0.7 ) ) ).r ) - tone.r;
  float soot = tone.a * ( 0.75 + 0.5 * mix( 0.5, grain, fine ) );
  // 明暗：贴图的反差收到四成，大块起伏放大
  float shade = ( 0.215 + ( c - 0.30 ) * 0.33 ) * mix( 0.46, 1.55, smoothstep( 0.16, 0.86, tone.r ) ) * ( 1.0 - 0.58 * min( soot, 1.0 ) ) * ( 1.0 - 0.42 * shade_ );
  vec3 col = shade * mix( vec3( 0.76, 0.82, 1.04 ), vec3( 0.93, 0.93, 1.02 ), smoothstep( 0.35, 0.75, tone.r ) );
  bedShine = tone.b * ( 1.0 - 0.7 * min( soot, 1.0 ) ) * mix( 0.8, 0.45 + 1.2 * c, fine ) * ( 1.0 - 0.6 * shade_ );
  // 落花：近处一像素一像素地铺，远了并成一片浅色；高出地面的那些在 特效/花瓣.tsx
  float cover = smoothstep( 0.30, 1.0, tone.g ) * 0.82;
  // 打过以后留下的：焦痕、霜、刀痕、坑（特效/地痕画法.ts）
  vec2 dent = vec2( 0.0 );
  vec3 markGlow = paintMarks( p, fine, col, cover, dent, bedShine );
  // 过了很久又落下来的：扫开过、砸过的地方照样盖上，先积在低处
  cover = max( cover, petalPile * 0.62 * smoothstep( 0.22, 0.85, 0.5 * tone.g + 0.5 * tone.r + 0.5 * ( 0.42 - c ) ) );
  float there = mix( cover, step( grain, cover ), fine ), hue = hellHash( floor( at * 16.0 ) + 71.5 );
  vec3 petal = mix( vec3( 0.80, 0.46, 0.58 ), vec3( 0.93, 0.66, 0.74 ), mix( 0.5, hue, fine ) ) * mix( 0.78, 1.0, c * 2.0 );
  col = mix( col, petal, there );
  bedShine *= 1.0 - there;
  // 裂缝：边上烧黑，里头斜着看先看见缝壁，再往下是岩浆
  float broad = smoothstep( 0.06 + foot / 16.0, 0.0, - e );
  vec3 look = fieldLook();
  float below = crackAt( p + look.xy / max( - look.z, 0.12 ) * 0.10 ), depth = smoothstep( -0.05, 0.16, min( e, below ) );
  float pulse = 0.72 + 0.5 * hellRing( at.x * 0.35, 997.0, at.y * 0.35 + hellMood.w * 0.5 ), heat = mix( 0.55, 1.0, hellMood.y ) * ( 1.0 - 0.72 * hellMood.x ) * pulse;
  col *= 1.0 - 0.8 * smoothstep( 0.34, 0.0, - e ) * ( 1.0 - 0.5 * there );
  col = mix( col, vec3( 0.03, 0.012, 0.010 ), broad );
  bedGlow = heat * ( broad * mix( vec3( 0.34, 0.030, 0.008 ), vec3( 1.9, 0.44, 0.070 ), depth * depth ) + vec3( 0.105, 0.016, 0.005 ) * exp( min( e, 0.0 ) * 4.6 ) * smoothstep( -1.0, -0.8, e ) );
  // 焦黑里还没灭的火星子
  float spark = step( 0.9925, hellHash( floor( at * 16.0 ) + 23.5 ) ) * smoothstep( 0.45, 0.9, tone.a ) * fine;
  bedGlow += spark * vec3( 0.9, 0.20, 0.03 ) * heat * ( 0.35 + 0.65 * hellRing( hue * 90.0, 997.0, hellMood.w * 1.7 ) );
  bedGlow += markGlow;
  bedShine *= 1.0 - broad;
  bedNormal = normalize( vec3( bevel * 0.72 * ( 1.0 - there ) + dent - swell * 0.5 + ( vec2( hue, grain ) - 0.5 ) * mix( 0.10, 0.5, there ) * fine, 1.0 ) );
  bedRough = mix( 0.95, 0.58, bedShine );
  return pow( max( col, 0.0 ), vec3( 2.2 ) );
}
// 掠着地面看过去，地上映出天边那圈火光：越平越亮，光滑的地方亮
vec3 bedMirror() {
  vec3 look = fieldLook(), n = normalize( mix( vec3( 0.0, 0.0, 1.0 ), bedNormal, 0.3 ) ), r = reflect( look, n );
  float graze = pow( 1.0 - clamp( - dot( look, n ), 0.0, 1.0 ), 4.0 );
  return pow( hellHaze( normalize( vec3( r.xy, max( r.z, 0.015 ) ) ) ), vec3( 2.2 ) ) * ( 0.02 + 0.40 * graze ) * ( 0.03 + 0.8 * bedShine );
}
`;
/** 场边的草（带染色的那几种）照底图烧焦：越靠场子越黑，剩一点枯黄；焦土、碎石只熏黑 */
const scorchGrass = /* glsl */ `
  if ( vBed < 0.5 && vAt.z < ${(groundY + 0.95).toFixed(2)} && vAt.z > ${(groundY - 1).toFixed(1)} && vGlow < 0.5 ) {
    float burnt = texture2D( groundTone, groundUv( vAt.xy ) ).a, grainy = hellHash( floor( vAt.xy * 16.0 ) + 0.5 ), char_ = smoothstep( 0.15, 0.85, burnt + 0.35 * ( grainy - 0.5 ) ), l = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );
    diffuseColor.rgb = vTint.r < 0.93 ? mix( diffuseColor.rgb, l * vec3( 0.62, 0.36, 0.22 ) * mix( 1.0, 0.30, smoothstep( 0.6, 1.0, burnt ) ), char_ ) : diffuseColor.rgb * mix( 0.72, 0.42, char_ );
    bedGlow = step( 0.986, hellHash( floor( vAt.xy * 16.0 ) + 23.5 ) ) * smoothstep( 0.5, 0.95, burnt ) * vec3( 0.8, 0.17, 0.025 ) * mix( 0.5, 1.0, hellMood.y ) * ( 1.0 - 0.72 * hellMood.x );
  }`;

/** 树冠顶上那一圈叶子映着后头天边的火光（哪几条边由 战场景.tsx 记在 tint 的第四位里）；从高处往下看，背后不是天，就没有 */
const crownRim = /* glsl */ `
  if ( vCrown > 0.01 ) {
    vec3 look = fieldLook();
    bedGlow += pow( hellHaze( normalize( vec3( look.xy, 0.05 ) ) ), vec3( 2.2 ) ) * ( 0.10 + 1.5 * diffuseColor.rgb ) * vCrown * vCrown * 1.15 * smoothstep( 0.42, 0.08, - look.z );
  }`;

const insert = (code: string, at: string, more: string) => {
  if (!code.includes(at)) throw new Error(`战场材质：着色器里找不到「${at.slice(0, 40)}」，基地材质或 three 变了`);
  return code.replace(at, more);
};
const pointLight = 'light.color = pointLight.color;';
/** 场地只吃天光那一套灯（每种的头一盏）：开场镜头还在教堂里时，屋里的灯是排在后面的第二盏，照不到门外的草木上 */
export const outdoorOnly = (code: string) => {
  const hemi = 'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );', sun = 'directionalLight = directionalLights[ i ];';
  let f = insert(code, '#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin);
  f = insert(f, hemi, `#if UNROLLED_LOOP_INDEX < 1\n\t\t${hemi}\n\t\t#endif`);
  return insert(f, sun, `${sun}\n\t\t#if UNROLLED_LOOP_INDEX > 0\n\t\tdirectionalLight.color = vec3( 0.0 );\n\t\t#endif`);
};
let shared: ReturnType<typeof groundUniforms> | null = null;
const made = new Map<MeshClass, THREE.MeshStandardMaterial>();
export const fieldMaterial = (kind: MeshClass): THREE.MeshStandardMaterial => {
  let m = made.get(kind);
  if (m) return m;
  const base = baseMaterial(kind), ground = kind === '实心', grass = kind !== '半透明';
  m = new THREE.MeshStandardMaterial().copy(base);
  m.customProgramCacheKey = () => `战场-${kind}`;
  m.onBeforeCompile = (s, renderer) => {
    base.onBeforeCompile(s, renderer);
    let f = insert(s.fragmentShader, '#include <lights_pars_begin>', THREE.ShaderChunk.lights_pars_begin);
    f = insert(f, pointLight, `light.color = abs( pointLight.decay - ${actorDecay} ) < 0.001 ? vec3( 0.0 ) : pointLight.color;`);
    if (grass) {
      Object.assign(s.uniforms, (shared ??= groundUniforms()));
      s.vertexShader = `varying vec3 vAt;\nvarying float vCrown;\nflat varying float vBed;\nuniform vec3 bedTile;\n${insert(s.vertexShader, '#include <begin_vertex>', `#include <begin_vertex>\n  vAt = position; vBed = tile.x == bedTile.z && normal.z > 0.5 && position.z > ${(groundY - 0.1).toFixed(1)} ? 1.0 : 0.0;\n  vCrown = tile.w == 2.0 && tint.a < 0.9 ? tint.a * 1.275 : 0.0;`)}`;
      f = insert(f, '#include <map_pars_fragment>', `#include <map_pars_fragment>\n${groundHead}`);
      f = insert(f, 'diffuseColor.rgb *= vTint;', `diffuseColor.rgb *= vTint;${ground ? '\n  if ( vBed > 0.5 ) diffuseColor.rgb = paintBed( vAt.xy );' : ''}${scorchGrass}${ground ? '' : crownRim}`);
      f = insert(f, '#include <lights_physical_fragment>', `${ground ? '  if ( vBed > 0.5 ) { normal = normalize( normalMatrix * bedNormal ); roughnessFactor = bedRough; totalEmissiveRadiance += bedMirror(); }\n' : ''}  totalEmissiveRadiance += bedGlow;\n#include <lights_physical_fragment>${ground ? '\n  // 石头不是水面，掠射那一下的高光压住，不然迎着火光一整片发亮\n  if ( vBed > 0.5 ) material.specularF90 = 0.10 + 0.55 * bedShine;' : ''}`);
    }
    s.fragmentShader = outdoorOnly(f);
  };
  made.set(kind, m);
  return m;
};
