// 实地上空只有十道来光与中央主箭。雷达远区先按可见面积分配，再将投影挤在一起的光迹合束。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { earthLights, entryPower, incomingStar } from './林地落点.ts';
import { scanLens } from './星图机位.ts';
import { infectionPattern } from './菌床.ts';
import { planRain, skyField } from './主界密度.ts';
import type { Belts } from './远域星雨.ts';

type RainProps={belts:Belts;heightAt:(x:number,z:number)=>number;sec:number;beat:number;gain:number;focus:V3;reveal:number};

function streams(capacity:number){
  const geo=new T.InstancedBufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));
  geo.setIndex([0,1,2,0,2,3]);
  const attribute=(name:string)=>{
    const array=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3);
    array.setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name,array);
    return array;
  };
  const starts=attribute('fromPoint'),ends=attribute('toPoint'),groups=attribute('groupInfo');
  const update=({beams}:ReturnType<typeof planRain>)=>{
    for(const [i,p] of beams.entries()){
      starts.setXYZ(i,...p.head);
      ends.setXYZ(i,...p.tail);
      groups.setXYZ(i,p.hue,p.mass,p.opacity);
    }
    geo.instanceCount=beams.length;
    for(const buffer of [starts,ends,groups]){
      buffer.clearUpdateRanges();
      if(beams.length)buffer.addUpdateRange(0,beams.length*3);
      buffer.needsUpdate=true;
    }
  };
  return {geo,update};
}

const skyVertex=/* glsl */`
attribute vec3 fromPoint,toPoint,groupInfo;
uniform vec3 aim;
varying vec2 streak;
varying vec3 shade;
varying float light;
void main(){
  vec3 head=(modelViewMatrix*vec4(fromPoint,1.)).xyz;
  vec3 tail=(modelViewMatrix*vec4(toPoint,1.)).xyz;
  float depth=-head.z;
  float weight=clamp(log2(groupInfo.y)/9.,0.,1.);
  vec2 delta=tail.xy*head.z-head.xy*tail.z;
  vec2 tangent=vec2(-delta.x,-delta.y)/max(.001,length(delta));
  vec2 normal=vec2(tangent.y,-tangent.x);
  float lengthPx=360.*projectionMatrix[1][1]*length(delta)/(head.z*tail.z);
  float close=1.-smoothstep(2800.,15500.,depth);
  vec3 q=mix(head,tail,position.y);
  float width=(1.17+.49*weight+1.76*close*close)*(1.-.57*position.y);
  // 极远的边缘束只剩一个发光格，至少保留一个像素的覆盖。
  vec2 footprint=normal*position.x*width+tangent*max(0.,1.-lengthPx)*(position.y-.5);
  q.xy+=footprint*(-q.z)/(360.*projectionMatrix[1][1]);
  gl_Position=projectionMatrix*vec4(q,1.);
  gl_Position.z=min(gl_Position.z,.999999*gl_Position.w);
  vec3 focus=(modelViewMatrix*vec4(aim,1.)).xyz;
  float gap=length(head.xy/depth-focus.xy/max(-focus.z,1.));
  float contrast=.17+.83*smoothstep(.036,.18,gap);
  float density=mix(.242,1.06,close)*(.62+.77*weight);
  light=groupInfo.z*contrast*density*smoothstep(110.,420.,depth);
  float hue=groupInfo.x;
  shade=hue<.5?vec3(1.73,.39,.17):hue<1.5?vec3(.62,.19,1.79):
    hue<2.5?vec3(.10,1.21,.97):hue<3.5?vec3(.31,.48,1.83):vec3(.063,.83,1.72);
  shade=mix(shade,vec3(.81,1.14,1.38),.29*weight);
  streak=position.xy;
}`;

const skyPixel=/* glsl */`
varying vec2 streak;
varying vec3 shade;
varying float light;
void main(){
  float d=abs(streak.x),f=clamp(streak.y,0.,1.);
  float soft=exp(-d*d*5.8);
  float edge=exp(-d*d*31.);
  float tip=exp(-f*21.);
  vec3 c=shade*(.40*soft+.84*edge)+vec3(1.62,1.68,1.83)*tip*soft;
  gl_FragColor=vec4(c,light*(1.-f)*(1.-f));
}`;

function Canopy({belts,heightAt,sec,beat,gain,focus,reveal}:RainProps){
  const field=useMemo(()=>skyField(belts,heightAt),[belts,heightAt]);
  const stream=useMemo(()=>streams(field.reduce((n,p)=>n+p.rays.length,0)),[field]);
  useEffect(()=>()=>stream.geo.dispose(),[stream]);
  stream.update(planRain(field,sec,beat,reveal,gain));
  return <mesh geometry={stream.geo} frustumCulled={false} renderOrder={6}>
    <shaderMaterial vertexShader={skyVertex} fragmentShader={skyPixel} transparent depthWrite={false} depthTest={false}
      blending={T.AdditiveBlending} side={T.DoubleSide} forceSinglePass
      uniforms={{aim:{value:new T.Vector3(...focus)}}}/>
  </mesh>;
}

function approach(sec:number,beat:number,gain:number,focus:V3){
  const items:GlowItem[]=[];
  const eye=new T.Vector3(...scanLens(sec).eye);
  const center=new T.Vector3(...focus).sub(eye).normalize();
  for(const p of earthLights){
    const entry=entryPower(p,beat);
    if(entry<.0001)continue;
    const a=incomingStar(p,beat);
    const relative=new T.Vector3(...a).sub(eye);
    const d=relative.length();
    const gap=relative.normalize().distanceTo(center);
    const first=items.length;
    const atrium=.59+.41*smoothstep(.025,.081,gap);
    const group=gain*entry*atrium;
    if(group<.0001)continue;
    const join=smoothstep(p.start-.116,p.start,beat);
    const size=Math.max(.2,d*.0045956);
    const w=size*(1-join)+8.98*join;
    const power=group*1.13;
    const line=group*(1-smoothstep(p.start-.038,p.start+.027,beat));
    // 核光与彩色光柱在同一颗格顶光点处交接，均按原落地表的秒数计时。
    items.push({a,w,color:[2.9,2.65,1.91],alpha:.73*power,hot:.33},
      {a,w:size*3.5*(1-join)+29.7*join,color:p.tint,alpha:power*(.17+.26*join)});
    const length=.26;
    let start=a;
    const n=12;
    for(let j=1;j<=n;j++){
      const t=j/n;
      const b=incomingStar(p,beat-length*t);
      const scale=line*(1-(t-.5/n))*1.26;
      items.push({a:start,b,w:size*(.88-.42*t),color:p.tint,alpha:scale*1.17,hot:.31});
      start=b;
    }
    // 高空的外侧光头会超过 5100 格远裁面。整束沿相机视线同比缩放，保留角宽，实景出现前归回原距。
    if(d>4096){
      const scale=4096/d;
      const move=(v:V3):V3=>[eye.x+(v[0]-eye.x)*scale,eye.y+(v[1]-eye.y)*scale,eye.z+(v[2]-eye.z)*scale];
      for(let i=first;i<items.length;i++){
        const dot=items[i];
        dot.a=move(dot.a);
        if(dot.b)dot.b=move(dot.b);
        dot.w*=scale;
      }
    }
  }
  return items;
}

// 空气层跟随视线采样。以世界方向决定地平线，俯冲时始终贴在山脊和远星之间。
const airVertex=/* glsl */`
varying vec3 bearing;
void main(){
  vec2 xy=(position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  bearing=vec3(xy,-1.)*mat3(viewMatrix);
  gl_Position=vec4(position.xy,.999,1.);
}`;
const airPixel=/* glsl */`
uniform float opacity,time;
varying vec3 bearing;
${infectionPattern}
void main(){
  vec3 d=normalize(bearing);
  float h=d.y+.007;
  vec2 p=vec2(atan(d.x,d.z),h);
  float a=colonyValue(p*vec2(7.,22.)+time*.06);
  float b=colonyValue(p*vec2(24.,56.)-.087*time+.64*a);
  float band=exp(-abs(h)*12.);
  float sky=exp(-abs(h-.026)*6.7);
  float mist=.49+.41*a+.18*b;
  vec3 base=vec3(.026,.091,.155)*band+vec3(.067,.029,.116)*sky;
  base+=vec3(.024,.113,.171)*exp(-abs(h)*41.);
  base+=vec3(.019,.034,.081)*sky*pow(colonyValue(p*vec2(88.,2.3)+.14*a),4.);
  gl_FragColor=vec4(base*mist,opacity);
}`;
function Horizon({gain,time}:{gain:number;time:number}){
  return <mesh frustumCulled={false} renderOrder={2}>
    <planeGeometry args={[2,2]}/>
    <shaderMaterial vertexShader={airVertex} fragmentShader={airPixel} transparent depthWrite={false} depthTest={false}
      blending={T.AdditiveBlending} uniforms={{opacity:{value:gain},time:{value:time}}}/>
  </mesh>;
}

export function AerialRain(props:RainProps){
  const {sec,beat,gain,focus}=props;
  const strength=gain*(1-smoothstep(1.22,1.56,beat));
  return <>
    {strength>0&&<Horizon gain={strength} time={beat}/>}
    {beat<1.87&&<Canopy {...props}/>}
    <GlowQuads items={approach(sec,beat,gain,focus)} nearFade={[65,206]} renderOrder={10}/>
  </>;
}
