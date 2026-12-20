// 留下像素图的弧线和方梢。整条连续的深色切面容纳星野，握点不接独立零件。
// 局部 s 沿图标左下到右上，w 朝弓背。两端的弦随同一套顶点变形，开合时不离开弓梢。
import * as T from 'three';
import { useMemo, useEffect } from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp } from '@engine/core/数学.ts';
import { releaseSec } from './时间线.ts';
import { space } from './星幕.tsx';
export const gripDepth=Math.SQRT2/8;
export const threadAt=(tension:number)=>-Math.SQRT2/16*(1+3*tension);
const root=.53, inv=Math.SQRT1_2;
const arch=(s:number)=>gripDepth-s*s*(.96-.20*s*s);
const objectPoint=(s:number,w:number,z:number):V3=>[(s-w)*inv,(s+w)*inv,z];
const angular=(s:number)=>s*s/.36;
export const stringPin=(side:number,tension:number):V3=>[
  root*side*(1-.071*angular(root)*tension), threadAt(0)-.074*angular(root)*tension,0,
];
export const flexAt=(time:number,draw:number)=>{
  const age=time-releaseSec;
  if(age<0)return draw;
  // 离弦后在约两个画格内回弹。余振减幅快于箭尾的耗散。
  return Math.exp(-22*age)*Math.cos(78*age);
};

type Rib=readonly [s:number,offset:number,radius:number,depth:number];
function model(){
  const positions:number[]=[], release:number[]=[], profile:number[]=[], finish:number[]=[];
  function vertex(v:V3,id:number,thread=false){
    const [s,w,z]=v;
    const t=angular(s);
    const p=objectPoint(s,w,z);
    const q=thread?objectPoint(s*stringPin(1,1)[0]/root,lerp(threadAt(1),stringPin(1,1)[1],Math.abs(s/root))+w-threadAt(0),z):
      objectPoint(s*(1-.071*t),w-.074*t,z);
    positions.push(...p); release.push(...q);
    profile.push(s,w-arch(s),z); finish.push(id);
  }
  const tri=(a:V3,b:V3,c:V3,m:number,thread=false)=>{
    vertex(a,m,thread);vertex(b,m,thread);vertex(c,m,thread);
  };
  const quad=(a:V3,b:V3,c:V3,d:V3,m:number,thread=false)=>{
    tri(a,b,c,m,thread);tri(a,c,d,m,thread);
  };
  // 始终共用一圈八边截面，弧段对称向两端收细。每条倒角同时构成轮廓光的细边。
  const strip=(rows:readonly Rib[],thread=false)=>{
    let prev:V3[]=[];
    for(const [s,offset,width,depth] of rows){
      const v=(thread?threadAt(0):arch(s))+offset;
      const b=Math.min(width*.46,depth*.54,.0095);
      const corners:V3[]=[
        [s,v-width+b,depth],[s,v+width-b,depth],
        [s,v+width,depth-b],[s,v+width,-depth+b],
        [s,v+width-b,-depth],[s,v-width+b,-depth],
        [s,v-width,-depth+b],[s,v-width,depth-b],
      ];
      if(prev.length)for(let j=0;j<8;j++){
        const k=(j+1)%8;
        quad(prev[j],corners[j],corners[k],prev[k],thread?8:j%4===0?0:j%2===1?1:2,thread);
      }
      if(!prev.length||s===rows[rows.length-1][0]){
        for(let j=1;j<7;j++)tri(corners[0],corners[j],corners[j+1],thread?8:2,thread);
      }
      prev=corners;
    }
  };
  const side:Rib[]=[
    [.05,0,.056,.033],[.114,0,.057,.033],[.19,0,.058,.032],
    [.263,0,.061,.031],[.333,.002,.063,.03],[.396,.002,.062,.029],
    [.447,.001,.057,.028],[.48,0,.052,.027],[.505,-.002,.047,.025],
    [root,-.004,.041,.023],[.56,.001,.032,.021],[.593,.012,.019,.016],
  ];
  strip([...side.slice().reverse().map(([s,q,w,d]):Rib=>[-s,q,w,d]),[0,0,.055,.033],...side]);
  strip([[-root,0,.0027,.0027],[0,0,.0027,.0027],[root,0,.0027,.0027]],true);
  const geo=new T.BufferGeometry();
  for(const [key,values,count] of [
    ['position',positions,3],['tension',release,3],['profile',profile,3],['finish',finish,1],
  ] as const)geo.setAttribute(key,new T.Float32BufferAttribute(values,count));
  return geo;
}

const vertex=/* glsl */`
attribute vec3 tension,profile;
attribute float finish;
uniform float pull;
varying vec3 point,local,eye;
varying float face;
void main(){
  vec3 p=mix(position,tension,pull);
  vec4 view=modelViewMatrix*vec4(p,1.);
  vec3 look=normalize(-view.xyz)*mat3(modelViewMatrix);
  eye=vec3(look.x+look.y,look.y-look.x,look.z*1.41421356);
  point=view.xyz;
  face=finish;
  local=profile;
  gl_Position=projectionMatrix*view;
}`;

// 星团按观察方向产生不同深度的视差。色相取决于看的位置、镜头与时间，没有底色分段。
const fragment=space+/* glsl */`
varying vec3 point,local,eye;
varying float face;
uniform float time,charge,breath;
uniform vec3 prism[8];
vec3 spectrum(float h){
  vec3 v=.5+.5*cos(h+vec3(0.,4.18879,2.094395));
  return vec3(.011)+v*v;
}
float lightStar(vec2 p){
  vec2 g=floor(p),o=fract(p)-.22-.56*vec2(hash21(g+7.7),hash21(g+46.4));
  float beam=max(.019,.43*length(fwidth(p)));
  vec2 w=abs(o);
  float shine=exp(-min(w.x,w.y)/beam-17.*max(w.x,w.y))*.63;
  float core=exp(-dot(o,o)/(beam*beam))*.0011/(beam*beam);
  return pow(hash21(g+11.),3.)*(shine+core+.21*exp(-length(o)*19.));
}
void main(){
  float s=local.x;
  if(face>7.5){
    float t=fract(.81*s-time*.217+.42)*8.;
    int i=int(t);
    vec3 silk=mix(prism[i],prism[(i+1)%8],smoothstep(.0,1.,fract(t)));
    float flash=exp(-abs(fract(time*.72+s*.63)-.5)*38.);
    gl_FragColor=vec4(silk*(1.55+1.31*charge+.42*breath)+vec3(.031+.14*flash),1.);
    return;
  }
  vec3 v=normalize(eye);
  vec3 n=normalize(cross(dFdx(point),dFdy(point)));
  vec3 r=reflect(normalize(point),n);
  vec2 base=local.xy+vec2(0.,local.z*.26);
  vec2 at=base+v.xy*.048;
  float t=time*.32;
  mat2 spin=mat2(.864,.503,-.503,.864);
  vec2 p=spin*vec2(6.1*at.x,13.7*at.y)+vec2(-t,.16*t);
  float eddy=dust(1.74*p+.31*t);
  float cloud=dust(p*3.5+vec2(eddy*2.,-eddy)+t*.6);
  float stripe=sin(11.4*at.x+.39*t+eddy*3.)*.31+at.y*7.7+.36*(eddy-.5);
  float seam=exp(-abs(stripe)*4.6);
  float flow=cloud*cloud*(.29+1.67*seam);
  float phase=1.47*time+2.49*at.x+3.3*eddy+2.5*v.x+1.22*cloud+1.14;
  vec3 milky=spectrum(phase)+.39*spectrum(phase+1.02);
  vec3 smoke=spectrum(phase+1.67);
  vec3 c=.0015+.004*smoke+milky*(.002+.62*pow(flow,1.67))+.25*smoke*seam*pow(eddy,3.);
  float specks=0.;
  for(int i=0;i<5;i++){
    float z=float(i);
    vec2 u=base+v.xy*(.015+.024*z)+vec2(t*.031,-t*.004)*(.4+.55*z);
    vec2 a=(u*spin+z*2.68)*(18.+z*z*6.);
    specks+=stars(a,.038+.01*z)*(1.92-.18*z);
    base=spin*base;
  }
  float gleam=lightStar((at+v.xy*.051)*19.+vec2(-.21*t,t*.08));
  c+=(specks*1.52+gleam*2.3)*(.54+.63*milky);
  float facing=pow(1.-abs(dot(normalize(point),n)),2.);
  float light=.5+.5*sin(s*18.1+time*1.8+r.y*4.);
  float sweep=pow(max(0.,dot(r,normalize(vec3(-.42,.67,.62)))),18.);
  float bevel=face>.5&&face<1.5?1.:0.;
  float side=face>1.5?1.:0.;
  c*=1.-.47*side;
  c+=(.14+milky)*(.057*facing+.035*sweep+.24*bevel*(.23+light*light)+.036*side*light);
  c+=vec3(1.,.75,.58)*pow(max(0.,r.y),8.)*(.04+.78*bevel);
  c*=1.+.89*charge+.20*breath;
  gl_FragColor=vec4(c,1.);
}`;

export function Relic({time,charge,draw,tones,breath}:{
  time:number;charge:number;draw:number;tones:V3[];breath:number;
}){
  const geo=useMemo(model,[]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  return <mesh geometry={geo} frustumCulled={false}>
    <shaderMaterial side={T.DoubleSide} vertexShader={vertex} fragmentShader={fragment}
      uniforms={{time:{value:time},charge:{value:charge},pull:{value:flexAt(time,draw)},
        breath:{value:breath},prism:{value:tones.map(v=>new T.Vector3(...v))}}}/>
  </mesh>;
}
