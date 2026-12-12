import { ThreeCanvas } from '@remotion/three';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, type ReactNode } from 'react';
import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { canvasDpr } from '@engine/core/渲染级别.ts';

import { createOptics, type Optics } from './光学.ts';

function LightPass({strength,exposure,optics}:{strength:number;exposure:number;optics?:Optics}){
  const enabled=!!optics;
  const { gl, scene, camera } = useThree();
  const pipeline = useMemo(() => {
    const size = gl.getDrawingBufferSize(new T.Vector2());
    const target = new T.WebGLRenderTarget(size.x, size.y, { type: T.HalfFloatType, samples: 4 });
    const lens=enabled?createOptics():null;
    if(lens)target.depthTexture=new T.DepthTexture(size.x,size.y);
    const composer = new EffectComposer(gl, target);
    const bloom = new UnrealBloomPass(size, 0.6, 0.38, 1.01);
    const output = new OutputPass();
    composer.addPass(new RenderPass(scene, camera));
    if(lens)composer.addPass(lens.pass);
    composer.addPass(bloom);
    composer.addPass(output);
    return { composer, bloom, output, lens };
  }, [gl, scene, camera, enabled]);
  useEffect(() => () => {
    pipeline.lens?.pass.dispose();
    pipeline.bloom.dispose();
    pipeline.output.dispose();
    pipeline.composer.dispose();
  }, [pipeline]);
  useFrame(() => {
    gl.toneMappingExposure = exposure;
    pipeline.bloom.strength = strength;
    if(optics)pipeline.lens?.prepare(pipeline.composer.readBuffer,camera as T.PerspectiveCamera,optics);
    pipeline.composer.render(0);
  }, 1);
  return null;
}

export function Stage({ children, strength = 0.52, exposure = 1, optics }: { children: ReactNode; strength?: number; exposure?:number; optics?:Optics }) {
  const camera = useMemo(() => new T.PerspectiveCamera(38, 16 / 9, 0.025, 600), []);
  return <ThreeCanvas width={1280} height={720} camera={camera} dpr={canvasDpr(1)} gl={{ antialias: false, toneMapping: T.ACESFilmicToneMapping }}>
    <LightPass strength={strength} exposure={exposure} optics={optics}/>
    {children}
  </ThreeCanvas>;
}

export function Lens({ eye, target, fov, roll = 0 }: {
  eye: T.Vector3Tuple; target: T.Vector3Tuple; fov: number; roll?: number;
}) {
  useFrame(({ camera }) => {
    const lens = camera as T.PerspectiveCamera;
    lens.near=.025;
    lens.far=600;
    lens.fov = fov;
    lens.position.set(...eye);
    lens.lookAt(...target);
    lens.rotateZ(roll);
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
  }, -2);
  return null;
}

// 世界方向采样，横摇时星点锁在天球上。强光留在 HDR 空间，最后一遍才压高光。
export const space = /* glsl */ `
float hash21(vec2 v){
  vec3 p = fract(vec3(v.xyx) * vec3(.1031,.1030,.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float field(vec2 p){
  vec2 cell=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash21(cell),hash21(cell+vec2(1,0)),f.x),
             mix(hash21(cell+vec2(0,1)),hash21(cell+1.),f.x),f.y);
}
float dust(vec2 p) {
  float sum=0., a=.51;
  for(int i=0;i<6;i++) {
    sum+=a*field(p);
    p=mat2(1.7,-1.1,1.1,1.7)*p+3.2;
    a*=.5;
  }
  return sum;
}
float stars(vec2 p, float size){
  vec2 g=floor(p), d=fract(p)-.16-.68*vec2(hash21(g+12.2),hash21(g-3.5));
  float r=max(size,fwidth(p.x)*.52);
  return pow(hash21(g),17.)*exp(-dot(d,d)/(r*r))*size*size/(r*r);
}
vec3 cosmos(vec3 ray) {
  vec2 p=ray.xy/(1.55+ray.z)*1.7+ray.zy*.43;
  float n=dust(6.*p+vec2(8.,3.));
  float veil=pow(max(.0,1.-abs(p.y-.37*p.x+.27+.6*n)),6.);
  vec3 haze=mix(vec3(.008,.006,.024),vec3(.135,.029,.28),n*n);
  haze+=mix(vec3(.06,.011,.24),vec3(.02,.21,.38),field(p*4.))*veil*dust(p*34.);
  return haze+vec3(.74,.84,1.)*(stars(p*150.,.057)*2.5+stars(p*51.,.042)*4.+stars(p*530.,.093));
}
`;

const skyVertex = `
varying vec3 direction;
void main(){
  direction=position;
  vec4 clip=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
  gl_Position=clip.xyww;
}`;

export function Sky({ sec, fragment, params = {} }: { sec: number; fragment: string; params?: Record<string, number> }) {
  const uniforms = Object.fromEntries(Object.entries({ time: sec, ...params }).map(([key, value]) => [key, { value }]));
  return <mesh frustumCulled={false} renderOrder={-100}>
    <sphereGeometry args={[100, 48, 32]} />
    <shaderMaterial side={T.BackSide} depthWrite={false} uniforms={uniforms} vertexShader={skyVertex}
      fragmentShader={'varying vec3 direction; uniform float time;\n' + space + fragment} />
  </mesh>;
}
