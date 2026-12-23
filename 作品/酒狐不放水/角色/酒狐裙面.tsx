// 把 酒狐裙子.ts 算出来的那一圈布画出来：贴图、褶、滚边都是模型原来那十二条硬片和围裙上的，跟着布的点一起弯。挂在上身骨骼 UpBody 上（原点 = 骨骼的 pivot，单位模型像素）。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { png } from '@engine/model/贴图.ts';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import foxSkin from 'asset:贴图/角色/九胡';
import { skirtSkin, skirtVertices } from './酒狐裙子.ts';

// 和 基岩模型.tsx 画身子用的一样
const look = { map: entityTexture(png(foxSkin)), roughness: 0.9, alphaTest: 0.5, side: THREE.DoubleSide } as const;
const cloth = new THREE.MeshStandardMaterial(look), apron = new THREE.MeshStandardMaterial(look);
// 围裙贴着裙子盖在外面，折得狠的地方底下的褶会顶穿它：比深度的时候让它往镜头靠 0.035 格（不到一像素），画的位置不变。教堂前用的是对数深度，两种都要改
apron.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', `#include <logdepthbuf_vertex>
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    vFragDepth -= 0.035;
  #else
    vec4 nearer = projectionMatrix * vec4(mvPosition.xyz * (1.0 - min(0.5, 0.035 / length(mvPosition.xyz))), 1.0);
    gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  #endif`);
};
apron.customProgramCacheKey = () => 'fox-apron';
const materials = [cloth, apron];
const uv = new THREE.BufferAttribute(skirtSkin.uv, 2);

/** nodes 是布的点，三个数一个，上身骨骼的坐标 */
export const FoxSkirt: React.FC<{ nodes: readonly number[] }> = ({ nodes }) => {
  const geometry = useMemo(() => {
    const { position, normal } = skirtVertices(nodes), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('uv', uv);
    g.setIndex(skirtSkin.index);
    g.addGroup(0, skirtSkin.cloth, 0);
    g.addGroup(skirtSkin.cloth, skirtSkin.index.length - skirtSkin.cloth, 1);
    return g;
  }, [nodes]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={materials} castShadow receiveShadow />;
};
