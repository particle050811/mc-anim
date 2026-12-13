// 地牢随岛重返主世界。每处地形在所属枢轴转动，碰到实地以后才散开。地上看得见原本的柱身、灯石和云台。
import { useEffect,useMemo } from 'react';
import * as T from 'three';
import { geometryOf } from './天境群岛.tsx';
import { islandBatch } from './天境断面.ts';
import { islandArt } from './天境方块.ts';
import { reentries,reentryPose,type Reentry } from './再入航迹.ts';
import { returnLight } from './耀变.ts';

const vert=/* glsl */ `
attribute vec4 site,extent,skin;
uniform float age;
varying vec3 normalW,viewRay,tiled;
varying vec4 info;
void main(){
  vec3 local=position*extent.xyz;
  if(extent.w==5.){
    if(abs(normal.y)>.5)local=vec3(0.);
    else if(abs(normal.z)>.5)local.z=-local.x;
    else local.x=local.z;
  }
  vec3 p=site.xyz+local;
  vec2 coord=abs(normal.y)>.5?p.xz:abs(normal.z)>.5?vec2(p.x,-p.y):vec2(p.z,-p.y);
  tiled=vec3(coord,normal.y>.5?skin.y:normal.y<-.5?skin.z:skin.x);
  vec3 n=normal;
  float t=max(age,0.);
  vec3 axis=normalize(site.xyz+vec3(1.,1.72,.73));
  float seed=fract(sin(dot(floor(site.xyz),vec3(.781,2.613,1.347)))*452.116);
  if(t>0.){
    float s=1.-smoothstep(.18+seed*.23,.56+seed*.59,t);
    vec3 crossAxis=normalize(vec3(axis.y-.13,.27,axis.x));
    float angle=t*seed*6.1;
    n=n*cos(angle)+cross(crossAxis,n)*sin(angle)+crossAxis*dot(crossAxis,n)*(1.-cos(angle));
    p=site.xyz*(1.+t*(1.73+seed*2.36))+(p-site.xyz)*s;
    p+=axis*(10.+51.*seed)*t;
  }
  vec4 wp=modelMatrix*vec4(p,1.);
  wp.y+=(12.+seed*66.)*t-81.*t*t;
  normalW=mat3(modelMatrix)*n;
  viewRay=cameraPosition-wp.xyz;
  info=vec4(extent.w,site.w,skin.w,seed);
  gl_Position=projectionMatrix*viewMatrix*wp;
}`;
const frag=/* glsl */ `
uniform highp sampler2DArray tiles;
uniform vec3 velocity;
uniform float age,flare,preheat;
varying vec3 normalW,viewRay,tiled;
varying vec4 info;
void main(){
  float kind=info.x;
  vec4 color=texture(tiles,tiled);
  if((kind==3.||kind==5.)&&color.a<.3)discard;
  vec3 n=normalize(normalW);
  vec3 eye=normalize(viewRay);
  float impact=smoothstep(-.035,.05,age)*(1.-smoothstep(.08,.38,age));
  float leading=max(0.,dot(n,normalize(velocity)));
  float rim=pow(1.-max(0.,dot(eye,n)),3.);
  float glimmer=clamp(.7*rim+.94*leading+.15*info.w-.06,.0,1.);
  float key=max(0.,dot(n,normalize(vec3(-.62,.37,.68))));
  vec3 c=color.rgb;
  if(kind==4.)c=mix(c,vec3(.59,.77,1.),.45);
  if(kind==3.||kind==5.||kind==1.)c*=vec3(.38,.81,.42);
  vec3 light=vec3(.48,.22,.25)+vec3(.86,.47,.13)*key+vec3(.21,.3,.38)*max(n.y,0.);
  c*=light*(info.y>0.?1.62:1.);
  float heat=glimmer*(.19+.81*preheat);
  c+=heat*vec3(.81,.112,.008)+heat*heat*heat*vec3(2.15,.63,.037);
  c+=vec3(3.,1.05,.13)*(impact+(.67+.33*info.w)*float(kind==6.));
  c+=vec3(.92,.5,.28)*flare;
  float haze=1.-exp(-.00000038*dot(viewRay,viewRay));
  c=mix(c,vec3(.233,.058,.058),haze*.8);
  gl_FragColor=vec4(c,1.);
}`;

function rubble(track:Reentry,tiles:T.DataArrayTexture){
  const {site,extent,skin}=islandBatch(track);
  const geo=geometryOf({site,extent,skin});
  const velocity=new T.Vector3();
  const mat=new T.ShaderMaterial({
    vertexShader:vert,fragmentShader:frag,uniforms:{
      tiles:{value:tiles},age:{value:0},velocity:{value:velocity},flare:{value:0},preheat:{value:1},
    },
  });
  const mesh=new T.Mesh(geo,mat);
  mesh.frustumCulled=false;
  const update=(sec:number)=>{
    const pose=reentryPose(track,sec);
    const {age}=pose;
    mesh.visible=track.hit?age<1.16:Math.abs(age)<1.76;
    mesh.position.set(...pose.position);
    mesh.rotation.set(...pose.rotation);
    velocity.set(...pose.velocity);
    mat.uniforms.age.value=track.hit?age:-1;
    mat.uniforms.flare.value=returnLight(sec);
    mat.uniforms.preheat.value=track.id==='colonnade'?.17:track.hit?1:.52;
  };
  return {mesh,update,dispose(){mat.dispose();geo.dispose();}};
}

export function LostIsles({sec}:{sec:number}){
  const {art,pieces}=useMemo(()=>{
    const art=islandArt();
    return {art,pieces:reentries.map(track=>rubble(track,art))};
  },[]);
  useEffect(()=>()=>{art.dispose();for(const item of pieces)item.dispose();},[art,pieces]);
  for(const item of pieces)item.update(sec);
  return <>{pieces.map(({mesh},i)=><primitive key={i} object={mesh} dispose={null}/>)}</>;
}
