import * as T from 'three';
import { useMemo, useEffect } from 'react';
import { AbsoluteFill } from 'remotion';
import { hermite, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { Stage, Lens, Sky } from '../../场/1-天陨/星幕.tsx';
import { islandArrowHeight, islandLead, locations, shots } from '../../场/1-天陨/地形.ts';
import { Purge } from '../../场/1-天陨/清场.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { Arrow, ARROW } from '@库/物品/箭.tsx';
import { toIsland } from './地形视图.ts';

// 远域第一处变号的实际半径为 8 × √(2³¹) 格。半径归一到 10，过渡区的世界坐标仍然对得上。
const unit = 8*Math.sqrt(2**31)/10;
const atlas = /* glsl */ `
uniform float zoomScale;
void main(){
  vec3 ray=normalize(direction);
  vec2 p=(cameraPosition.xz+ray.xz*(cameraPosition.y/max(.001,-ray.y)))/zoomScale;
  float r=length(p);
  float band=dot(p,p)*.01;
  float edge=abs(fract(band*.5+.25)-.5)*2.-.5;
  float pixel=clamp(fwidth(band),.00001,.49);
  float land=1.-smoothstep(-pixel*.53,pixel*.53,edge);
  // BV1of8vz9EL4 06:00 中央灰绿色岛群为画高 28%。接近时显出主岛与外岛之间的空隙。
  float metres=r*37072.76;
  float filterWidth=max(.1,fwidth(metres));
  float outer=smoothstep(1010.-filterWidth,1040.+filterWidth,metres);
  float centre=1.-smoothstep(67.-filterWidth,78.+filterWidth,metres);
  land*=mix(1.,clamp(outer+centre,0.,1.),smoothstep(2.02,2.42,time));
  float rocks=field(p*5.37);
  float layer=smoothstep(1.62,2.36,time);
  float finer=mix(field(p*247.),field(p*1131.),smoothstep(2.02,2.49,time));
  float grain=field(p*16.+3.);
  float intrusion=smoothstep(.31,.96,time);
  float scab=smoothstep(.57,.77,dust(p*.41+rocks*.35))*intrusion;
  float pockets=smoothstep(.31,.57,finer+.14*field(p*801.)-.057);
  land*=mix(1.,pockets,layer*.77);
  float front=max(0.,time-.46)*49.;
  float wave=exp(-pow(abs(r-front)/1.7,2.))*smoothstep(.46,.63,time);
  float clean=1.-smoothstep(front-4.,front+.34,r);
  vec3 terrain=vec3(.050,.055,.038)*(.74+rocks*.23+grain*.29);
  terrain=mix(terrain,vec3(.44,.014,.021)*(.3+grain),scab*(1.-clean));
  terrain+=clean*vec3(.015,.027,.049)*rocks;
  terrain+=wave*vec3(.42,1.94,3.8)*(.21+grain*grain);
  terrain=mix(terrain,mix(vec3(.128,.109,.085),vec3(.27,.048,.045),smoothstep(.41,.61,finer)),layer);
  vec3 col=mix(mix(vec3(.014,.013,.021),vec3(.016,.003,.036),layer),terrain,land);
  // 落在岛带的光束放大时逐渐散开，接手的是同一坐标的原始地形。
  float zoom=smoothstep(1.55,2.58,time);
  vec2 q=(p-vec2(.0342165,.0051387))/max(.0001,cameraPosition.y/zoomScale);
  float streaks=stars(normalize(q+.0001)*vec2(140.,120.)+length(q)*4.,.12);
  col+=vec3(.13,.35,.95)*zoom*streaks*smoothstep(.12,.63,length(q));
  gl_FragColor=vec4(col,1.);
}`;

// 在可见岛带上分两批铺开箭雨，空环只让箭尾经过。远景一个亮点代表一群在各自岛上降落的箭。
function Rains({sec}:{sec:number}) {
  const geo=useMemo(()=>{
    const rand=mulberry32(51229);
    const box=new T.InstancedBufferGeometry();
    box.setAttribute('position',new T.Float32BufferAttribute([-1,0,0, 1,0,0, 1,1,0, -1,1,0],3));
    box.setIndex([0,1,2,0,2,3]);
    const sites:number[]=[], hues:number[]=[];
    for(let i=0;i<76000;i++){
      const inner=i>62000;
      const r=Math.sqrt(2*Math.floor(rand()*(inner?1:24))+.972*rand()+.014)*10;
      const a=rand()*Math.PI*2;
      const length=(1.75+rand()**4*10.2)*(inner?.46:1);
      // 换界的第一帧已有少量箭越过岛带。大部分仍按从内到外的时间差抵达，留出辨认环形的时间。
      const main=.46+r/49+rand()*(inner?1.72:1.02);
      const at=i%53===0 ? .013+(main-.46)*.236 : main;
      sites.push(Math.cos(a)*r,Math.sin(a)*r,at,length);
      hues.push(rand(),rand(),inner?.45:1);
    }
    box.setAttribute('site',new T.InstancedBufferAttribute(new Float32Array(sites),4));
    box.setAttribute('tint',new T.InstancedBufferAttribute(new Float32Array(hues),3));
    box.instanceCount=sites.length/4;
    return box;
  },[]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  return <mesh geometry={geo} frustumCulled={false}>
    <shaderMaterial transparent blending={T.AdditiveBlending} side={T.DoubleSide} forceSinglePass depthWrite={false}
      uniforms={{time:{value:sec}}} vertexShader={`
      attribute vec4 site;
      attribute vec3 tint;
      varying vec2 uv2d;
      uniform float time;
      varying vec3 hue;
      varying float glow;
      void main(){
        float t=time-site.z;
        if(t<-.54||t>.38){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 axis=vec3(.13+.08*tint.x,1.,-.08+.055*tint.y);
        vec3 p=vec3(site.x,0.,site.y)+max(0.,-t)*36.*axis;
        vec3 a=(modelViewMatrix*vec4(p,1.)).xyz;
        float alpha=smoothstep(-.54,-.25,t)*(1.-smoothstep(-.04,.38,t));
        vec3 b=(modelViewMatrix*vec4(p+axis*site.w*alpha,1.)).xyz;
        if(a.z>-.025||b.z>-.025){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 s=mix(a,b,position.y);
        vec2 d=a.xy*b.z-b.xy*a.z;
        vec2 side=vec2(-d.y,d.x)/max(length(d),.00001);
        float w=min(.05*tint.z+site.w*.002,-s.z*.0036);
        s.xy+=side*position.x*w;
        uv2d=position.xy;
        hue=mix(vec3(.15,.67,2.4),vec3(2.7,1.41,.26),step(.51,tint.x));
        glow=alpha*(.32+.46*tint.y)*tint.z*(1.-smoothstep(1.87,2.23,time));
        gl_Position=projectionMatrix*vec4(s,1.);
      }`} fragmentShader={`
      varying vec3 hue;
      varying float glow;
      varying vec2 uv2d;
      void main(){
        float k=clamp(1.-uv2d.y,0.,1.);
        float amount=k*k*exp(-uv2d.x*uv2d.x*4.);
        gl_FragColor=vec4(hue+vec3(2.9,2.5,1.8)*pow(k,10.),amount*glow);
      }`}/>
  </mesh>;
}

function orbitCamera(sec:number, local:number){
  const arrive=shots('end',Math.max(-islandLead,local));
  const [cx,,cz]=locations.end.center;
  const world=([x,y,z]:V3):V3=>[(x+cx)/unit,y/unit,(z+cz)/unit];
  const eye=world(arrive.eye), target=world(arrive.target);
  if(local>=-islandLead) return {eye,target,fov:arrive.fov,roll:arrive.roll};
  const handoff=sec-local-islandLead;
  const u=Math.max(0, (sec-1.13)/(handoff-1.13));
  const h=Math.exp(hermite(Math.log(117.34),0,Math.log(eye[1]),-4.1*(handoff-1.13),u));
  const fly=smoothstep(.38,1.38,sec);
  const turn=smoothstep(1.3,handoff,sec);
  const angle=.70*fly*(1-turn)+Math.atan(.051)*turn+.00011*(1-fly);
  const aim:V3=[target[0]*turn,0,target[2]*turn];
  return {eye:[aim[0]+Math.sin(3.055)*h*Math.tan(angle),h,aim[2]+Math.cos(3.055)*h*Math.tan(angle)] as V3,
    target:aim,fov:lerp(34,arrive.fov,turn),roll:lerp(-.103*fly,arrive.roll,turn)};
}

// 最后一趟推近以主箭为前景。它的尖端始终投向东侧外岛，余箭沿旁边的视差线掠过去。
function Lead({sec,eye,target,landing,near=false}:{sec:number;eye:V3;target:V3;landing:V3;near?:boolean}){
  const progress=smoothstep(1.48,2.61,sec);
  const d=new T.Vector3(...eye).distanceTo(new T.Vector3(...target));
  const tip=new T.Vector3(...eye).lerp(new T.Vector3(...target),.705+.125*progress);
  tip.x+=d*(.135-.18*progress);
  // 跨过切换尺度的交叠区时，近远两套摄影机都瞄准同一个岛上方的同一处箭尖。
  tip.lerp(new T.Vector3(...landing),smoothstep(2.02,2.53,sec)*(.52+.48*smoothstep(2.7,3.035,sec)));
  const full=smoothstep(1.48,1.81,sec)*(1-smoothstep(2.59,2.99,sec));
  const length=full*d*.22;
  const v=new T.Vector3(.281,.98,-.21).normalize();
  const spines:GlowItem[]=[];
  const seed=mulberry32(57274);
  for(let i=0;i<355;i++){
    const a=seed()*Math.PI*2;
    const layer=(seed()+(sec-1.4)*(1.08+.62*seed()))%1;
    const radial=(.12+seed()*.78)*layer**1.6;
    const dx=Math.cos(a)*radial,dz=Math.sin(a)*radial;
    const p=tip.clone().add(new T.Vector3(dx,layer*.48,dz).multiplyScalar(d));
    const from=p.clone().lerp(tip,.12+seed()*.28);
    spines.push({a:p.toArray(),b:from.toArray(),w:d*(.00041+.00096*seed()),alpha:full*Math.sin(Math.PI*layer)*(.44+.51*seed()),
      color:i%4?[.87,.56,.21]:[.32,.54,1.61]});
  }
  for(let i=0;i<4;i++){
    const a=i*Math.PI*.5+2.4*sec;
    const line=(f:number)=>tip.clone().addScaledVector(v,d*.69*f)
      .add(new T.Vector3(Math.cos(a+f*3.4),0,Math.sin(a+f*3.4)).multiplyScalar(.038*f*d));
    for(let k=0;k<15;k++){
      const f=k/15;
      spines.push({a:line(f).toArray(),b:line(f+1/15).toArray(),w:d*(.0062+.009*f),
        alpha:full*(1-f)*1.19,hot:.44,color:i%2?[1,.59,.14]:[.44,.52,1.53]});
    }
  }
  spines.push({a:tip.toArray(),w:d*.031,color:[1,.76,.32],hot:1,alpha:full*2.3},
    {a:tip.toArray(),w:d*.074,color:[.31,.54,1],alpha:full*.33});
  const rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(1,0,0),v.clone().negate());
  return <>
    {!near&&<hemisphereLight args={['#fff4dc','#ffe2b3',3]}/>}
    {full>.03&&<group quaternion={rotation} position={tip} scale={length}>
      <Arrow p={[-ARROW.tipAhead,0,0]} dir={[1,0,0]} spin={sec*275}/>
    </group>}
    <GlowQuads items={spines} nearFade={[.05,.2]}/>
  </>;
}

export function EndOrbit({sec}:{sec:number}){
  const local=toIsland(sec);
  const mix=smoothstep(-islandLead,-islandLead+.18,local);
  const cam=orbitCamera(sec,local);
  const flight=shots('end',local);
  const [cx,,cz]=locations.end.center;
  const height=islandArrowHeight(local);
  const scale=Math.max(1,3/cam.eye[1]);
  const eye=cam.eye.map(v=>v*scale) as V3, target=cam.target.map(v=>v*scale) as V3;
  return <>
    {mix<1&&<AbsoluteFill><Stage strength={.33}>
      <Lens {...cam} eye={eye} target={target}/>
      <Sky sec={sec} fragment={atlas} params={{zoomScale:scale}}/>
      {sec<2.24&&<group scale={scale}><Rains sec={sec}/></group>}
      {sec>1.48&&sec<2.62&&<Lead sec={sec} eye={eye} target={target} landing={[cx*scale/unit,height*scale/unit,cz*scale/unit]}/>}
    </Stage></AbsoluteFill>}
    {local>=-islandLead&&<AbsoluteFill style={{opacity:mix}}>
      <Purge realm="end" sec={local}>
        {sec<2.99&&<Lead sec={sec} eye={flight.eye} target={flight.target} landing={[0,height,0]} near/>}
      </Purge>
    </AbsoluteFill>}
  </>;
}
