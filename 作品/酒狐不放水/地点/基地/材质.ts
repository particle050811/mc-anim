// 基地的材质：three 的标准材质，贴图取方块图集；环境光乘烘好的天光，再加上烘好的带色方块光，灯笼、屏幕这类满亮的面自己发光。
// 太阳照旧由 <环境> 的投影主光给，树叶、栏杆这些镂空的面投影时按贴图透明度丢像素。
import * as THREE from 'three';
import { blockAtlas } from '@engine/voxel/真实方块图集.ts';
import { selfLight, terrainLightGain, terrainLightGainBody, terrainLightGainHead } from '@engine/light/光照配比.ts';
import type { MeshClass } from './网格.ts';

/** 全场共用：方块光多亮、自发光的面多亮、屋里最少留多少天光、玻璃斜着看映出的天色。段里按镜头设（屋里、夜里、白天不一样） */
export const baseLight = { block: { value: 3 }, glow: { value: 1.6 }, floor: { value: 0.02 }, sky: { value: 1 }, glass: { value: new THREE.Color(0.4, 0.55, 0.72) } };

const vertexHead = /* glsl */ `
attribute vec4 tile;
attribute vec4 tint;
attribute vec4 lit;
uniform vec4 atlasGrid;
flat varying vec4 vRect;
varying vec4 vLit;
varying vec3 vTint;
flat varying float vGlow;
`;
const vertexUv = /* glsl */ `
  float col = mod( tile.x, atlasGrid.x ), row = floor( tile.x / atlasGrid.x );
  vMapUv = vec2( ( col + tile.y / 1024.0 ) / atlasGrid.x, ( row + tile.z / 1024.0 ) / atlasGrid.y );
  vec2 inset = vec2( atlasGrid.z );
  vRect = vec4( ( col + inset.x ) / atlasGrid.x, ( row + inset.y ) / atlasGrid.y, ( col + 1.0 - inset.x ) / atlasGrid.x, ( row + 1.0 - inset.y ) / atlasGrid.y );
`;
const grid = () => {
  const { rows, cols, cell } = blockAtlas();
  return { value: new THREE.Vector4(cols, rows, 0.5 / cell, 0) };
};

const patch = (m: THREE.MeshStandardMaterial, glass = false) => {
  m.customProgramCacheKey = () => `基地-${glass}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { atlasGrid: grid(), blockLight: baseLight.block, glowGain: baseLight.glow, skyFloor: baseLight.floor, skyGain: baseLight.sky, glassSky: baseLight.glass, selfLight, terrainLightGain });
    s.vertexShader = vertexHead + s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n${vertexUv}\n  vLit = lit; vTint = pow( tint.rgb, vec3( 2.2 ) ); vGlow = tile.w;`);
    s.fragmentShader =
      `flat varying vec4 vRect;\nvarying vec4 vLit;\nvarying vec3 vTint;\nflat varying float vGlow;\nuniform float blockLight;\nuniform float glowGain;\nuniform float skyFloor;\nuniform float skyGain;\nuniform vec3 glassSky;\nuniform float selfLight;\n${terrainLightGainHead}\n` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          // 树叶贴图明暗跳得厉害，远看是一片噪点：往整张的平均色收一截
          'diffuseColor *= texture2D( map, clamp( vMapUv, vRect.xy, vRect.zw ) );\n  if ( vGlow > 1.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, textureLod( map, ( vRect.xy + vRect.zw ) * 0.5, 8.0 ).rgb, 0.42 );\n  diffuseColor.rgb *= vTint;',
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  vec4 baked = vLit * vLit * 2.0;\n  // 引擎的方块材质都补一份 颜色 × 自发光系数 的底光，背阴面才不发黑；这里再乘烘好的天光\n  totalEmissiveRadiance += diffuseColor.rgb * ( vGlow > 0.5 && vGlow < 1.5 ? glowGain : selfLight * max( skyFloor, baked.x * skyGain ) );')
        .replace(
          '#include <lights_fragment_end>',
          `${terrainLightGainBody}\n  reflectedLight.indirectDiffuse *= max( skyFloor, baked.x * skyGain );\n  reflectedLight.indirectDiffuse += BRDF_Lambert( diffuseColor.rgb ) * baked.yzw * blockLight;`,
        );
    // 玻璃斜着看映天，正着看透亮
    if (glass)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <opaque_fragment>',
        'float sheen = pow( 1.0 - abs( dot( normalize( vViewPosition ), normal ) ), 3.0 ) * 0.6 * min( 1.0, baked.x );\n  outgoingLight = mix( outgoingLight, glassSky, sheen );\n  diffuseColor.a += ( 1.0 - diffuseColor.a ) * sheen;\n#include <opaque_fragment>',
      );
  };
  return m;
};

const made = new Map<MeshClass, THREE.MeshStandardMaterial>();
export const baseMaterial = (c: MeshClass): THREE.MeshStandardMaterial => {
  let m = made.get(c);
  if (m) return m;
  const common = { map: blockAtlas().original, roughness: 1, metalness: 0 };
  m = patch(
    c === '镂空' ? new THREE.MeshStandardMaterial({ ...common, alphaTest: 0.5, side: THREE.DoubleSide })
    : c === '半透明' ? new THREE.MeshStandardMaterial({ ...common, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial(common),
    c === '半透明',
  );
  made.set(c, m);
  return m;
};

let depth: THREE.MeshDepthMaterial | null = null;
/** 镂空面投影用：按贴图透明度丢像素 */
export const cutoutDepth = () => {
  if (depth) return depth;
  depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blockAtlas().original, alphaTest: 0.5, side: THREE.DoubleSide });
  depth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { atlasGrid: grid() });
    s.vertexShader = vertexHead + s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n${vertexUv}\n  vLit = lit; vTint = tint.rgb; vGlow = tile.w;`);
    s.fragmentShader = 'flat varying vec4 vRect;\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D( map, clamp( vMapUv, vRect.xy, vRect.zw ) );');
  };
  return depth;
};
