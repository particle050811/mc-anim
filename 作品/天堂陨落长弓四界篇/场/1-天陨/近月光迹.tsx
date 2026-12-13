// 近月段重用原轨道和真实箭体，弧形光芯在世界中按横截面连成一条带。
// 每个截面只计一次光，防止沿曲线分段画圆头光片时，重叠处亮出一串结点。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Arrow, ARROW } from './星冠箭.tsx';
import { centerline, lunarSparks, lunarUniforms as incident } from './近月航迹.ts';
import { approachTrail, boreSparks, boreTrail, piercePose } from './贯月航迹.ts';
import { contact, escapeAge, groundScale, launchScale, orbitAt, rupture, spaceCut, target } from './轨道.ts';

// 月壳按同一箭尖推进开孔，保持原入射照明衰减。
export function lunarUniforms(sec: number) {
  return { ...incident(sec), drill: { value: sec > contact ? piercePose(sec).tip.distanceTo(target) : 0 } };
}

// 光束侧漏为宽而弱的冷光，掠过入射锥的组织接到较窄的冰蓝反射。
// p、n 与血月的 crustVertex 一样位于月壳的局部空间，几何朝向、褶皱遮蔽和湿度都保留。
export const lunarReflection = /* glsl */ `
uniform vec4 lunarIncident;
uniform vec3 lunarBeam;
vec3 arrowReflection(vec3 p,vec3 n,float thickness,float damp){
  if(lunarIncident.w<=0.)return vec3(0.);
  vec3 ray=lunarIncident.xyz-p;
  float d2=max(dot(ray,ray),.00001);
  float along=-dot(ray,lunarBeam);
  vec3 transverse=ray+along*lunarBeam;
  float spread=.174+.14*max(0.,along);
  float cone=exp2(-2.54*dot(transverse,transverse)/(spread*spread))*smoothstep(-.07,.24,along);
  vec3 lightDir=ray*inversesqrt(d2);
  float direct=max(0.,dot(n,lightDir));
  vec3 viewDir=normalize(-(modelViewMatrix*vec4(p,1.)).xyz);
  vec3 halfDir=normalMatrix*lightDir+viewDir;
  float wet=pow(max(0.,dot(normalize(normalMatrix*n),halfDir*inversesqrt(.0001+dot(halfDir,halfDir)))),17.);
  float facing=direct*(.37+.63*direct)*(.24+.76*thickness);
  float power=lunarIncident.w*(.115+.88*cone)/(1.+.41*d2);
  return power*facing*(vec3(.136,.46,.67)+vec3(.121,.19,.247)*wet*(.18+.82*damp));
}`;

const vertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float power;
varying float energy;
varying vec2 band;
void main(){
  energy=power;band=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  #include <logdepthbuf_vertex>
}`;

const fragment = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying float energy;
varying vec2 band;
uniform float sec;
void main(){
  #include <logdepthbuf_fragment>
  float s=band.x,r=abs(s),d=band.y;
  float wave=sin(13.6*d-6.1*sec);
  float wisps=sin(29.*d+4.7*sec+4.5*s)+.42*sin(56.*d-12.4*sec-12.*s);
  float arc=.37+.047*wave+.057*wisps;
  float skin=exp2(-147.*(r-arc)*(r-arc));
  float spine=exp2(-132.*s*s);
  float frost=exp2(-22.4*s*s);
  float haze=exp2(-4.2*s*s)*(1.-smoothstep(.76,1.,r));
  vec3 edge=mix(vec3(.28,.089,.86),vec3(.024,.62,.89),.5+.48*sin(6.*d-3.7*sec+2.1*s));
  vec3 c=vec3(3.35,3.63,3.56)*spine*(.91+.09*wave);
  c+=vec3(.137,1.24,2.56)*frost*(1.+.063*wisps);
  c+=edge*(.16*skin*(1.+.48*wave)+.22*haze*(1.+.21*wisps));
  gl_FragColor=vec4(c*energy,0.);
}`;

function beamGeometry(path: Readonly<ReturnType<typeof boreTrail>>) {
  const xyz: number[] = [], uv: number[] = [], powers: number[] = [], indices: number[] = [];
  for (const q of path) {
    const i = powers.length;
    for (const side of [-1, 1]) {
      const p = q.tip.clone().addScaledVector(q.normal, q.width * side);
      xyz.push(p.x, p.y, p.z);
      uv.push(side, q.d);
      powers.push(q.energy);
    }
    if (i) indices.push(i - 2, i - 1, i, i, i - 1, i + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('power', new T.Float32BufferAttribute(powers, 1));
  geometry.setIndex(indices);
  return geometry;
}

export function LunarTrail({ sec }: { sec: number }) {
  const frame = useMemo(() => {
    if (sec < spaceCut || sec >= contact + 1.13) return null;
    const crossed = sec >= contact;
    const path = sec < rupture - .046 ? centerline(sec) : [];
    const beam = crossed ? boreTrail(sec) : approachTrail(sec, path);
    const { tip, dir } = crossed ? piercePose(sec) : orbitAt(sec + escapeAge);
    const roll = new T.Quaternion().setFromUnitVectors(new T.Vector3(1, 0, 0), dir);
    const sparks = lunarSparks(sec, path);
    if (crossed) sparks.push(...boreSparks(sec));
    return { geometry: beamGeometry(beam), sparks, tip, roll };
  }, [sec]);
  useEffect(() => () => frame?.geometry.dispose(), [frame]);
  if (!frame) return null;
  return <>
    <group position={frame.tip} quaternion={frame.roll} scale={launchScale / groundScale}>
      <Arrow p={[-ARROW.tipAhead, 0, 0]} dir={[1, 0, 0]} spin={146 * sec}/>
    </group>
    <mesh geometry={frame.geometry} renderOrder={27} frustumCulled={false}>
      <shaderMaterial vertexShader={vertex} fragmentShader={fragment} uniforms={{sec: {value: sec}}}
        side={T.DoubleSide} forceSinglePass transparent depthWrite={false} depthTest
        blending={T.CustomBlending} blendSrc={T.OneFactor} blendDst={T.OneFactor}
        blendSrcAlpha={T.ZeroFactor} blendDstAlpha={T.OneFactor} toneMapped={false}/>
    </mesh>
    <GlowQuads items={frame.sparks} nearFade={[.098, .262]} renderOrder={28}/>
  </>;
}
