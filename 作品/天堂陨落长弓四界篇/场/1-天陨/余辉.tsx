// 从每块月壳的两层物质之间抽出稀疏的丝状余辉。轨道依时间直接求值，正反面沿用同一个三维流场。
// 回望和地面只改变观测坐标。细丝写在云层之前，岩块能挡住后侧的余光。
import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as T from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import { moonFragments } from './月壳动力.ts';
import { plateCount } from './月壳格.ts';
import { afterDay,returnLight } from './耀变.ts';
import { MoonRemnant } from './月壳残骸.tsx';

type View={center:T.Vector3;orientation:T.Quaternion;scale:number;elapsed:number;groundSec?:number};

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
  // 多重采样在细丝三角形外求插值时，外推值可能越过软边。限制到有效半径，避免孤立的过曝白点。
  float x=clamp(profile.x*profile.x,.0,1.);
  float veil=(1.-x)*(1.-x);
  float thread=exp(-x*mix(8.,64.,smoothstep(1.4,8.,profile.y)));
  float shine=clamp(tint.w,.0,.82)*(.33*veil+.55*thread);
  gl_FragColor=vec4(clamp(tint.rgb,vec3(0.),vec3(1.13,.41,.49))*shine,shine*.77);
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
  function update(elapsed:number,heightPx:number,weather:T.Vector3){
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
        const near=.5+.5*Math.tanh(at.z*.48);
        const skyline=weather.x>0 ? (.34+.39*near)*(1.-.54*weather.y) : 1;
        const glow=(.31+heat)*density*skyline;
        const copper=.45+.52*Math.cos(phase+2.7*frost);
        const radius=halfWidth*(.66+.75*t+.21*bend);
        for(let i=0;i<2;i++){
          point.setXYZ(n,p.x,p.y,p.z);
          direction.setXYZ(n,along.x,along.y,along.z);
          flank.setXY(n,i===0?-1:1,radius);
          stream.setXYZW(n,.33+.51*heat+.19*copper,.071+.123*heat+.137*frost,.126+.18*frost-.086*copper,glow);
          n++;
        }
      }
    }
    point.needsUpdate=direction.needsUpdate=flank.needsUpdate=stream.needsUpdate=true;
  }
  return {mesh,update,dispose(){geo.dispose();material.dispose();}};
}

export function RemnantField({center,orientation,scale,elapsed,groundSec}:View){
  const veil=useMemo(buildWake,[]);
  const gl=useThree(s=>s.gl);
  useEffect(()=>()=>veil.dispose(),[veil]);
  const weather=groundSec===undefined?new T.Vector3():new T.Vector3(1,afterDay(groundSec),returnLight(groundSec));
  const dust=useMemo(buildDust,[]);
  useEffect(()=>()=>dust.dispose(),[dust]);
  const height=gl.getDrawingBufferSize(new T.Vector2()).y;
  veil.update(elapsed,height,weather);
  dust.update(elapsed,height,weather);
  return <group position={center} quaternion={orientation} scale={scale}>
    <MoonRemnant age={elapsed} weather={weather}/>
    <primitive object={dust.mesh} dispose={null}/>
    <primitive object={veil.mesh} dispose={null}/>
  </group>;
}

// 板块间的细尘取三层质心的分离量。少量团簇有长尾，其他片只带短屑，不围日心等距排布。
function buildDust(){
  const r=mulberry32(652751);
  const clouds=Array.from({length:plateCount},(_,id)=>{
    const activity=r()**2.45;
    const angle=r()*Math.PI*2;
    const cross=new T.Vector3(Math.cos(angle),Math.sin(angle),.46-r());
    const spray=Array.from({length:Math.floor(9+143*activity)},(_,i)=>{
      const veil=i%11===0;
      const spread=r()**1.85;
      const distance=(.11+spread)*(.31+activity*1.67);
      const factor=.046+spread*(.22+.79*activity);
      return {distance,side:(r()-.44)*factor,alt:(r()-.53)*factor,
        size:veil?.16+.51*r():.009+.037*r()**3,veil,seed:r()};
    });
    return {id,activity,angle,cross,spray};
  });
  const total=clouds.reduce((n,c)=>n+c.spray.length,0);
  const geo=new T.InstancedBufferGeometry();
  geo.instanceCount=total;
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  geo.setIndex([0,1,2,0,2,3]);
  const sites=new T.InstancedBufferAttribute(new Float32Array(total*4),4).setUsage(T.DynamicDrawUsage);
  const tones=new T.InstancedBufferAttribute(new Float32Array(total*4),4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('site',sites);
  geo.setAttribute('shade',tones);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,premultipliedAlpha:true,uniforms:{heightPx:{value:1080}},
    vertexShader:/* glsl */`
      attribute vec4 site,shade;
      uniform float heightPx;
      varying vec4 tint;
      varying vec2 part;
      void main(){
        vec4 p=modelViewMatrix*vec4(site.xyz,1.);
        float radius=site.w*length(modelViewMatrix[0].xyz);
        float px=max(.0001,-2.*p.z/(heightPx*projectionMatrix[1][1]));
        float width=max(px*.91,radius);
        p.xy+=position.xy*width;
        part=position.xy;
        tint=vec4(shade.rgb,shade.a*radius*radius/(width*width));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:/* glsl */`
      varying vec4 tint;
      varying vec2 part;
      void main(){
        float f=max(0.,1.-dot(part,part));
        float alpha=f*f*tint.w;
        gl_FragColor=vec4(tint.rgb*alpha,alpha);
      }`,
  });
  const mesh=new T.Mesh(geo,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=-25;
  const path=new T.Vector3(),side=new T.Vector3(),top=new T.Vector3(),place=new T.Vector3();
  function update(elapsed:number,heightPx:number,weather:T.Vector3){
    material.uniforms.heightPx.value=heightPx;
    const outer=moonFragments(elapsed,2),stone=moonFragments(elapsed),inner=moonFragments(elapsed,1);
    let n=0;
    for(const {id,cross,spray,angle,activity} of clouds){
      const at=stone[id].center;
      path.subVectors(inner[id].center,outer[id].center);
      side.crossVectors(path,cross).normalize();
      top.crossVectors(side,path).normalize();
      const tint=.5+.5*Math.cos(2.17*angle);
      const visibility=weather.x>0 ? (.32+.15*Math.tanh(at.z*.51))*(1.-.43*weather.y) : .94;
      const heat=stone[id].heat*19;
      for(const piece of spray){
        const {distance,alt,seed,veil,size}=piece;
        const phase=.067*elapsed+distance*2.7+angle;
        const roll=.24*distance*(.27+activity);
        place.copy(at).addScaledVector(path,distance)
          .addScaledVector(side,piece.side+roll*Math.cos(phase))
          .addScaledVector(top,alt+roll*Math.sin(phase));
        sites.setXYZW(n,place.x,place.y,place.z,size);
        const light=.21+.68*seed*seed;
        const fading=1.-.31*distance;
        const opacity=visibility*fading*(veil?.105:.79)*(.63+.36*heat);
        if(veil)tones.setXYZW(n,.088+.16*tint,.039+.043*tint,.136-.056*tint,opacity);
        else tones.setXYZW(n,(.21+.86*light)*heat,.043+.36*light*tint,.081+.29*light*(1.-tint),opacity);
        n++;
      }
    }
    sites.needsUpdate=tones.needsUpdate=true;
  }
  return {mesh,update,dispose(){geo.dispose();material.dispose();}};
}
