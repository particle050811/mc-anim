// 微地形的遮蔽取实心体素，斜照的陨坑和整块翻动的山脊另按当前姿态重投深度。
// 阴影在月体局部坐标里解算，近景、仰视以及封面都不受各自摄像机的远裁面影响。
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { spaceCut } from '../轨道.ts';
import { extent, seat, step } from './造型.ts';
import { carapaceVertex } from './壳光.ts';

const resolution = 1536;
const range = extent*step;

function shadowPass(geometry: T.BufferGeometry, poses: T.DataTexture) {
  const depth = new T.DepthTexture(resolution,resolution);
  depth.compareFunction = T.LessEqualCompare;
  depth.minFilter = depth.magFilter = T.LinearFilter;
  const buffer = new T.WebGLRenderTarget(resolution,resolution,{depthTexture:depth,type:T.UnsignedByteType});
  const lens = new T.OrthographicCamera(-1.96,1.96,1.96,-1.96,.01,9);
  lens.position.set(-.86,.67,.29).normalize().multiplyScalar(4);
  lens.lookAt(0,0,0);
  lens.updateMatrixWorld();
  const matrix = lens.projectionMatrix.clone().multiply(lens.matrixWorldInverse);
  const uniforms = {sec:{value:0},age:{value:0},entry:{value:seat},poses:{value:poses}};
  const material = new T.ShaderMaterial({
    uniforms,vertexShader:carapaceVertex,colorWrite:false,fragmentShader:'void main(){gl_FragColor=vec4(0.);}',
  });
  const body = new T.Mesh(geometry,material);
  body.frustumCulled=false;
  const scene = new T.Scene();
  scene.add(body);
  const maps = { shadowDepth:{value:depth},shadowView:{value:matrix} };
  return { maps,uniforms,scene,lens,buffer,dispose:()=>{
    material.dispose();buffer.dispose();
  }};
}

export function useShellShadow(geometry:T.BufferGeometry,poses:T.DataTexture,sec:number,age:number) {
  const pass = useMemo(()=>shadowPass(geometry,poses),[geometry,poses]);
  useEffect(()=>()=>pass.dispose(),[pass]);
  useFrame(({gl})=>{
    if (sec<spaceCut || age>=.49) return;
    pass.uniforms.sec.value=sec;
    pass.uniforms.age.value=age;
    const previous=gl.getRenderTarget();
    try {
      gl.setRenderTarget(pass.buffer);
      gl.clearDepth();
      gl.render(pass.scene,pass.lens);
    } finally {
      gl.setRenderTarget(previous);
    }
  },-.1);
  return pass.maps;
}

export const shellShade = /* glsl */ `
uniform highp sampler3D occlusionMap;
uniform highp sampler2DShadow shadowDepth;
uniform mat4 shadowView;
float ceiling(vec3 point,vec3 n) {
  vec3 coord=point/${range}+.5;
  vec3 stepN=n/${range};
  float near=textureLod(occlusionMap,coord+stepN*.026,1.51).r;
  float far=textureLod(occlusionMap,coord+stepN*.085,3.23).r;
  return exp(-2.2*near-2.7*far);
}
float visibility(vec3 point,vec3 n,float sec,float age) {
  if (sec<${spaceCut} || age>=.49) return 1.;
  vec3 q=(shadowView*vec4(point+.005*n,1.)).xyz*.5+.5;
  if(max(abs(q.x-.5),abs(q.y-.5))>.495)return 1.;
  q.z-=.00042;
  float total=0.;
  for(int i=0;i<12;i++){
    float angle=2.399963*float(i);
    vec2 pixel=vec2(cos(angle),sin(angle))*sqrt(float(i)+.21);
    total+=texture(shadowDepth,vec3(q.xy+pixel*(1.14/${resolution}.),q.z));
  }
  return mix(total/12.,1.,smoothstep(.11,.49,age));
}`;
