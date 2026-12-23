// 战场方块的材质：基地那套（../基地/材质.ts，贴图、烘好的天光和方块光都在里头）外面再套一层，只改这一场要的：不吃给人物单独打的灯。
import * as THREE from 'three';
import { baseMaterial } from '../基地/材质.ts';
import type { MeshClass } from '../基地/网格.ts';
import { actorDecay } from './天光.tsx';

const pointLight = 'light.color = pointLight.color;';
const made = new Map<MeshClass, THREE.MeshStandardMaterial>();
export const fieldMaterial = (kind: MeshClass): THREE.MeshStandardMaterial => {
  let m = made.get(kind);
  if (m) return m;
  const base = baseMaterial(kind);
  m = new THREE.MeshStandardMaterial().copy(base);
  m.customProgramCacheKey = () => `战场-${kind}`;
  m.onBeforeCompile = (s, renderer) => {
    base.onBeforeCompile(s, renderer);
    const lights = THREE.ShaderChunk.lights_pars_begin;
    if (!lights.includes(pointLight)) throw new Error('战场材质：three 的 lights_pars_begin 变了，点光源那一行找不到');
    s.fragmentShader = s.fragmentShader.replace('#include <lights_pars_begin>', lights.replace(pointLight, `light.color = abs( pointLight.decay - ${actorDecay} ) < 0.001 ? vec3( 0.0 ) : pointLight.color;`));
  };
  made.set(kind, m);
  return m;
};
