// 远处只显示飞行中的一截。聚合只改变光束的线宽与明度，抵达实地前已按真实的单星轨迹展开。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { earthLights } from './地壳.ts';
import { scanLens } from './星图机位.ts';
import { infectionPattern } from './菌床.ts';
import { distantShower, entryPower, incomingStar, type distantBelts } from './远域星雨.ts';

type Belts=ReturnType<typeof distantBelts>;
function streams(belts:Belts){
  const geo=new T.InstancedBufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));
  geo.setIndex([0,1,2,0,2,3]);
  const {flights,motion,groups,count}=distantShower(belts);
  for(const [name,array] of [['site',flights],['style',motion],['batch',groups]] as const){
    geo.setAttribute(name,new T.InstancedBufferAttribute(array,4));
  }
  geo.instanceCount=count;
  return geo;
}

const skyVertex=/* glsl */`
attribute vec4 site,style,batch;
uniform float time,opacity;
uniform vec3 aim;
varying vec2 streak;
varying vec3 shade;
varying float light;
void main(){
  gl_Position=vec4(2.,2.,2.,1.);
  float span=.172+.188*style.x;
  float left=site.z-time;
  if(left<0.||left>span)return;
  vec2 axis=normalize(site.xy);
  vec2 wind=vec2(.11,-.074)+axis*(style.y*.34-.13)+vec2(-axis.y,axis.x)*(.91*style.z-.455);
  vec3 dir=vec3(wind.x,1.,wind.y);
  float family=fract(style.z*7.133+style.x*2.43);
  float front=1.-smoothstep(4600.,21000.,length(site.xy));
  float cloud=step(.69,family);
  float slope=mix(.19+.74*style.y,.59+style.y,cloud);
  float ceiling=mix(112.+site.w*(.006+.37*style.y*style.y),site.w*(.39+.51*style.y),cloud);
  float advance=site.w*slope*left/span;
  float reach=site.w*(.027+.109*style.x*style.x)*(.76+front*.81);
  vec3 p=vec3(site.x,ceiling,site.y)+advance*dir;
  vec3 head=(modelViewMatrix*vec4(p,1.)).xyz;
  vec3 tail=head+mat3(modelViewMatrix)*dir*reach;
  float depth=-head.z;
  if(min(depth,-tail.z)<176.)return;

  // 以 1080p 的横截面估算可分清的束数。余量平顺交接，避免取整使光点突然加倍。
  float radius=batch.z*540.*projectionMatrix[1][1]/depth;
  float budget=min(batch.y,1.+.49*radius+.014*radius*radius);
  float detail=smoothstep(batch.x,batch.x+1.,budget);
  if(detail<=.0001)return;
  float mass=max(1.,batch.w/budget);
  float weight=min(1.,log2(mass)/13.);
  vec2 delta=tail.xy*head.z-head.xy*tail.z;
  vec2 normal=vec2(-delta.y,delta.x)/max(.001,length(delta));
  float close=1.-smoothstep(2100.,15800.,depth);
  vec3 q=mix(head,tail,position.y);
  float width=(.61+.73*style.z+.37*weight+1.59*close*close)*(1.-.57*position.y);
  q.xy+=normal*position.x*width*(-q.z)/(360.*projectionMatrix[1][1]);
  gl_Position=projectionMatrix*vec4(q,1.);
  gl_Position.z=min(gl_Position.z,.999999*gl_Position.w);
  vec3 focus=(modelViewMatrix*vec4(aim,1.)).xyz;
  float gap=length(head.xy/depth-focus.xy/max(-focus.z,1.));
  float contrast=.14+.86*smoothstep(.038,.21,gap);
  float life=smoothstep(0.,.041,left)*(1.-smoothstep(span-.067,span,left));
  float altitude=smoothstep(176.,880.,min(depth,-tail.z));
  float density=mix(.37,1.04,close)*(.82+.32*cloud);
  light=detail*opacity*contrast*life*altitude*(.33+.41*style.y+.27*weight)*density;
  // 大部分远雨偏青白。金色主星在中心单独保留最长的尾迹。
  shade=style.w<.5?vec3(1.73,.39,.17):style.w<1.5?vec3(.62,.19,1.79):
    style.w<2.5?vec3(.10,1.21,.97):style.w<3.5?vec3(.31,.48,1.83):vec3(.063,.83,1.72);
  shade=mix(shade,vec3(.72,1.16,1.48),.39*style.z);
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
  vec3 c=shade*(.28*soft+1.26*edge)+vec3(1.41,1.54,1.76)*tip*soft;
  gl_FragColor=vec4(c,light*(1.-f)*(1.-f));
}`;

function Canopy({belts,time,gain,focus}:{belts:Belts;time:number;gain:number;focus:V3}){
  const geo=useMemo(()=>streams(belts),[belts]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  return <mesh geometry={geo} frustumCulled={false} renderOrder={6}>
    <shaderMaterial vertexShader={skyVertex} fragmentShader={skyPixel} transparent depthWrite={false} depthTest={false}
      blending={T.AdditiveBlending} side={T.DoubleSide} forceSinglePass
      uniforms={{aim:{value:new T.Vector3(...focus)},time:{value:time},opacity:{value:gain}}}/>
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
    const fall=1-smoothstep(4550,5060,d);
    const atrium=.12+.88*smoothstep(.032,.11,gap);
    const group=gain*entry*fall*atrium;
    if(group<.0001)continue;
    const join=smoothstep(p.start-.116,p.start,beat);
    const size=Math.max(.2,d*(.00139+.00183*p.weight));
    const w=size*(1-join)+(3.4+3.8*p.weight)*join;
    const alpha=(.19+.64*p.weight)*smoothstep(.04,.217,p.weight);
    const power=group*((.66+.84*p.weight)*(1-join)+alpha*join);
    const line=group*(1-smoothstep(p.start-.038,p.start+.027,beat));
    // 核光与彩色光柱在同一颗格顶光点处交接，均按原落地表的秒数计时。
    items.push({a,w,color:[2.9,2.65,1.91],alpha:.73*power,hot:.33},
      {a,w:size*3.5*(1-join)+(9.6+13.7*p.weight)*join,color:p.tint,alpha:power*(.17+.26*join)});
    const length=p.major?.238:.121+.057*Math.sin(p.phase);
    let start=a;
    const n=p.major?9:5;
    for(let j=1;j<=n;j++){
      const t=j/n;
      const b=incomingStar(p,beat-length*t);
      const scale=line*(1-(t-.5/n))*(.29+.71*p.weight);
      items.push({a:start,b,w:size*(.88-.42*t),color:p.tint,alpha:scale*1.17,hot:.31});
      start=b;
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

export function AerialRain({belts,sec,beat,gain,focus}:{belts:Belts;sec:number;beat:number;gain:number;focus:V3}){
  const strength=gain*(1-smoothstep(1.22,1.56,beat));
  return <>
    {strength>0&&<Horizon gain={strength} time={beat}/>}
    {strength>0&&<Canopy belts={belts} time={beat} gain={strength} focus={focus}/>}
    <GlowQuads items={approach(sec,beat,gain,focus)} nearFade={[65,206]} renderOrder={10}/>
  </>;
}
