// 从每块月壳的两层物质之间抽出稀疏的丝状余辉。轨道依时间直接求值，正反面沿用同一个三维流场。
// 回望和地面只改变观测坐标。细丝写在云层之前，岩块能挡住后侧的余光。
import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as T from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import { moonFragments } from './月壳动力.ts';
import { plateCount } from './月壳格.ts';
import { MoonRemnant } from './月壳残骸.tsx';

type View={center:T.Vector3;orientation:T.Quaternion;scale:number;elapsed:number};

const vertex=/* glsl */ `
attribute vec3 flowAxis;
attribute vec4 stream;
attribute vec2 flank;
uniform float heightPx;
varying vec4 tint;
varying vec2 profile;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  vec3 d=mat3(modelViewMatrix)*flowAxis;
  vec2 axis=d.xy*p.z-d.z*p.xy;
  // 几乎平行视线时让投影退亮，避免带子在反转点拉出尖刺。
  float parallel=smoothstep(.02,.24,length(axis)/max(.0001,length(d)*length(p.xyz)));
  vec2 side=vec2(-axis.y,axis.x)/max(1.e-5,length(axis));
  float radius=flank.y*length(modelViewMatrix[0].xyz);
  float px=max(.00001,-p.z*2./(heightPx*projectionMatrix[1][1]));
  float width=max(1.38*px,radius);
  p.xy+=side*flank.x*width;
  tint=vec4(stream.xyz,stream.w*parallel*radius/width);
  profile=vec2(flank.x,radius/px);
  gl_Position=projectionMatrix*p;
}`;

const fragment=/* glsl */ `
varying vec4 tint;
varying vec2 profile;
void main(){
  float x=profile.x*profile.x;
  float veil=(1.-x)*(1.-x);
  float thread=exp(-x*mix(8.,64.,smoothstep(1.4,8.,profile.y)));
  float shine=tint.w*(.28*veil+.74*thread);
  gl_FragColor=vec4(tint.rgb*shine,min(.71,shine*.68));
}`;

const sections=22;
function buildWake(){
  const r=mulberry32(241213);
  const streams=Array.from({length:plateCount},(_,id)=>{
    const phase=r()*Math.PI*2;
    const pole=new T.Vector3().setFromSphericalCoords(1,Math.acos(2*r()-1),phase);
    const halfWidth=.084+.145*r();
    const frost=r();
    const length=.53+1.32*r();
    return Array.from({length:r()<.32?2:3},(_,strand)=>({
      id,pole,phase:phase+.35*r(),halfWidth:halfWidth*(strand===0?1:.29+.39*r()),
      amplitude:(.26+.68*r())*(strand===0?1:.62),frost,reach:length*(.65+.59*r()),
      split:strand===0?0:(strand===1?1:-1)*(.069+.135*r()),
      frequency:2.9+2.1*r(),bleed:.14+.44*r(),
    }));
  }).flat();
  const total=streams.length*(sections+1)*2;
  const geo=new T.BufferGeometry();
  function attribute(name:string,size:number){
    const attr=new T.BufferAttribute(new Float32Array(total*size),size).setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name,attr);
    return attr;
  }
  const point=attribute('position',3),direction=attribute('flowAxis',3);
  const stream=attribute('stream',4),flank=attribute('flank',2);
  const faces:number[]=[];
  streams.forEach((_,i)=>{
    for(let j=0;j<sections;j++){
      const n=(i*(sections+1)+j)*2;
      faces.push(n,n+1,n+2,n+2,n+1,n+3);
    }
  });
  geo.setIndex(faces);
  const material=new T.ShaderMaterial({
    vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,depthTest:true,
    side:T.DoubleSide,forceSinglePass:true,premultipliedAlpha:true,uniforms:{heightPx:{value:1080}},
  });
  const mesh=new T.Mesh(geo,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=-24;
  const path=Array.from({length:sections+1},()=>new T.Vector3());
  const normal=new T.Vector3(),binormal=new T.Vector3(),drift=new T.Vector3(),along=new T.Vector3();
  const {sin,cos}=Math;
  function update(elapsed:number,heightPx:number){
    material.uniforms.heightPx.value=heightPx;
    const bodies=moonFragments(elapsed),inner=moonFragments(elapsed,1);
    let n=0;
    for(const strand of streams){
      const {id,pole,phase,reach,amplitude,split,frequency,halfWidth,frost,bleed}=strand;
      const body=bodies[id],at=body.center;
      drift.subVectors(inner[id].center,at);
      normal.crossVectors(drift,pole).normalize();
      binormal.crossVectors(drift,normal).normalize();
      // 松脱的内层比外壳慢。弧长取两者间距，横向摆幅随离开母块的距离增长。
      for(let j=0;j<=sections;j++){
        const t=j/sections;
        const u=t*frequency+phase+.082*elapsed;
        const curl=sin(u)+.25*sin(3.7*u+phase);
        path[j].copy(at).addScaledVector(drift,t*reach)
          .addScaledVector(normal,.18*split+t*(bleed*curl+split))
          .addScaledVector(binormal,t*(.207*cos(u*1.48)+split*sin(2.*u)));
      }
      for(let j=0;j<=sections;j++){
        const t=j/sections,p=path[j];
        along.subVectors(path[Math.min(j+1,sections)],path[Math.max(j-1,0)]);
        const bend=sin(t*frequency*4.7+phase-.143*elapsed);
        const density=amplitude*(.73+.27*bend)*Math.pow(1-t,1.14);
        const heat=body.heat*24;
        const glow=(.41+heat)*density;
        const radius=halfWidth*(.66+.75*t+.21*bend);
        for(let i=0;i<2;i++){
          point.setXYZ(n,p.x,p.y,p.z);
          direction.setXYZ(n,along.x,along.y,along.z);
          flank.setXY(n,i===0?-1:1,radius);
          stream.setXYZW(n,.81+.31*heat,.057+.104*heat+.082*frost,.052+.089*frost*frost,glow);
          n++;
        }
      }
    }
    point.needsUpdate=direction.needsUpdate=flank.needsUpdate=stream.needsUpdate=true;
  }
  return {mesh,update,dispose(){geo.dispose();material.dispose();}};
}

export function RemnantField({center,orientation,scale,elapsed}:View){
  const veil=useMemo(buildWake,[]);
  const gl=useThree(s=>s.gl);
  useEffect(()=>()=>veil.dispose(),[veil]);
  veil.update(elapsed,gl.getDrawingBufferSize(new T.Vector2()).y);
  return <group position={center} quaternion={orientation} scale={scale}>
    <MoonRemnant age={elapsed}/>
    <primitive object={veil.mesh} dispose={null}/>
  </group>;
}
