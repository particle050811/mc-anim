import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { clamp01, mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import { png } from '@engine/model/贴图.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { defineCreature } from '@库/生物/定义生物.ts';
import malice from 'asset:贴图/天陨/malignant_flesh';
import tissue from 'asset:贴图/天陨/fibrous_flesh';
import flesh from 'asset:贴图/天陨/primal_flesh';
import blob from 'asset:模型/天陨/肉块';
import blobSkin from 'asset:贴图/天陨/肉块';
import blobMove from 'asset:动画/天陨/肉块';
import pig from 'asset:模型/天陨/血肉猪';
import pigSkin from 'asset:贴图/天陨/血肉猪';
import pigMove from 'asset:动画/天陨/血肉猪';
import cow from 'asset:模型/天陨/血肉牛';
import cowSkin from 'asset:贴图/天陨/血肉牛';
import cowMove from 'asset:动画/天陨/血肉牛';
import cradle from 'asset:模型/天陨/本源温床';
import cradleSkin from 'asset:贴图/天陨/本源温床';
import cradleMove from 'asset:动画/天陨/本源温床';
import { cutTime, scars, waveDelay } from './地壳.ts';
import { footholds, surface, type Realm } from './地形.ts';

type V=T.Vector3Tuple;
const bestiary=[
  defineCreature({name:'血肉牛',model:cow,贴图:cowSkin,animation:{file:cowMove,defaultLayers:[{name:'walk'}]}}),
  defineCreature({name:'肉块',model:blob,贴图:blobSkin,animation:{file:blobMove,defaultLayers:[{name:'ground.loop'}]}}),
  defineCreature({name:'血肉猪',model:pig,贴图:pigSkin,animation:{file:pigMove,defaultLayers:[{name:'walk'}]}}),
  defineCreature({name:'本源温床',model:cradle,贴图:cradleSkin,animation:{file:cradleMove,defaultLayers:[{name:'cradle.work'}]}}),
];

const tau=Math.PI*2;
const {sin,cos,hypot}=Math;
const skin=[png(malice),png(tissue),png(flesh)];
const realmSeeds={nether:733,end:327,sky:936,earth:891};
const plumes={nether:'#ff890b',end:'#e8ff52',sky:'#85ffe8',earth:'#adff3a'};
type Chunk={at:V;size:V;rot:V; tint:T.Color; start:number; motion:number; delay:number; speed:V};
// 保真包中宽五格、顶面同高的生长点。四周山坡和岛缘还有许多较小的召唤柱。
const hives:Record<Realm,V[]>={
  nether: [[16,0,1],[-4,-1,-13],[6,3,25],[-23,-1,-10],[20,1,-14],[14,1,13],[3,4,39],[-31,-1,-20],[40,2,2],[50,15,37],[52,8,-46],[63,11,17],[-47,-1,-14]],
  end: [[19,2,0],[-11,-1,14],[7,0,-11],[6,1,15],[-9,-2,-10],[21,1,-12],[-5,0,25],[23,3,16],[15,-9,-33],[7,0,41],[36,2,-9],[-19,-9,33],[44,5,42],[46,1,-40],[1,-1,58],[-43,-2,-43],[57,1,6],[-41,-2,38],[30,3,46],[42,0,-28],[-32,-1,50]],
  sky: [[14,16,1],[-18,16,18],[7,1,-11],[12,17,15],[29,17,-5],[-7,16,25],[11,16,30],[-31,16,-18],[41,17,-2],[-34,17,-42],[60,9,4],[14,9,-60]],
  earth: [[18,0,0],[-14,1,13],[2,2,-21],[10,0,10],[-18,0,-6],[23,1,-15],[-11,1,-18],[-33,1,20],[13,4,-38],[-40,5,-14],[35,0,-12],[-57,6,3],[41,5,-38],[-34,16,-49],[68,-10,4],[22,4,-51],[-55,5,-16]],
};
const hits=(x:number,z:number)=>1.4+hypot(x,z)/14;

// 地面叠一层独立的寄染方块。爆炸时每格只脱落一次，连同下方的土石交给地形网格和抛射碎块处理。
function colony(realm:Realm) {
  const batches:Chunk[][]=Array.from({length:5},()=>[]);
  const rng=mulberry32(realmSeeds[realm]);
  const color=plumes[realm];
  const sites=footholds(realm);
  const place=(layer:number,at:V,size:V,tint:string,start:number,rot:V=[0,0,0],motion=0)=>{
    const [x,,z]=at;
    const a=Math.atan2(z,x)+rng()*.79-.395;
    const v=1.38+rng()*4.76;
    batches[layer].push({at,size,tint:new T.Color(tint),start,rot,motion,delay:rng()*tau,
      speed:[v*cos(a),3+rng()*8,v*sin(a)]});
  };
  for(const [x,y,z] of surface(realm)){
    const r=hypot(x,z);
    if(r>5.7&&rng()<.23*(r-5.6))continue;
    const t=hits(x,z);
    const height=.084+.12*rng();
    place(rng()<.36?1:0,[x,y+height-.45,z],[.999,.9,.999],rng()<.4?'#893947':'#e17a81',t);
    if(rng()<.37) {
      const ang=rng()*tau;
      place(3,[x,y+height+.029,z],[.095,.062,.85],'#380e18',t,[0,ang,0]);
      place(4,[x,y+height+.068,z],[.031,.015,.62],'#cf1835',t,[0,ang,0]);
    }
    if(r>3&&rng()<.22)for(let i=0;i<4;i++){
      const h=.12+rng()*.64;
      place(2,[x+rng()*.74-.37,y+height+h/2,z+rng()*.74-.37],[.12,h,.13],'#de7077',t,[.17,0,(rng()-.5)*.67],.15);
    }
  }
  // 本片原创的寄生召唤柱。方形骨节向上逐层开裂，孢囊里的十字眼与活体行星同拍搏动。
  const sections=realm==='end'?7:realm==='nether'?5:6;
  const turn=realmSeeds[realm]*.316;
  for(let i=0;i<31;i++){
    const y=i*.25+.2;
    const width=.84+1.39*Math.exp(-i*.23)+.58*smoothstep(18,29,i);
    const start=1.15+(9-y)/36;
    place(i%4?0:1,[sin(.5*y)*.076,y,0],[width,.37,width*.96],i%3?'#733241':'#af6053',start,[0,turn+.06*i,0],.19);
    for(let j=0;j<sections;j++){
      const a=j*tau/sections+turn+.32*sin(i*.21);
      const radius=.55*width;
      place(3,[radius*cos(a),y,radius*sin(a)],[.19,.34,.28],i%4?'#33141d':'#522636',start,[0,-a,.03],.3);
      if(i%3!==2)place(4,[(radius+.111)*cos(a),y,(radius+.111)*sin(a)],[.061,.135,.13],color,start,[0,-a,0],.33);
    }
  }
  for(let j=0;j<sections;j++){
    const a=j*tau/sections+turn;
    for(let i=0;i<17;i++){
      const u=i/16;
      const h=5.2+3.5*u+.25*sin(4*a);
      const r=.48+1.94*sin(u*2.46);
      const w=.5-.31*u;
      const t=1.15+(9-h)/36;
      const yaw=a+.19*u;
      place(1,[r*cos(yaw),h,r*sin(yaw)],[w,.43,w*1.16],'#b65256',t,[0,-yaw,.11],1);
      place(3,[(r+.16)*cos(yaw),h,(r+.16)*sin(yaw)],[w*.6,.42,w],'#2b151e',t,[0,-yaw,.11],1);
      if(i%3===2)place(3,[(r-.24)*cos(yaw),h,(r-.24)*sin(yaw)],[.44,.083,.16],'#f0c492',t,[0,-yaw,.77],1);
    }
    for(let i=0;i<17;i++){
      const f=i/16,r=.7+3*f,ax=a+.33*sin(f*3.8);
      const h=.25+(1-f)**3*2;
      place(0,[r*cos(ax),h,r*sin(ax)],[.42,.44-.23*f,.48-.25*f],'#a6564a',hits(r,0),[0,-ax,0],.24);
    }
  }
  for(let layer=0;layer<6;layer++){
    const w=1.92-.16*Math.abs(layer-2);
    place(3,[0,6.9+layer*.33,0],[w,.41,w],layer===2?'#fe6542':'#471927',1.18,[0,layer*.32,0],.4);
  }
  for(let n=0;n<4;n++){
    const a=n*Math.PI/2+Math.PI*.25;
    for(let i=-4;i<=4;i++){
      const w=1.05-Math.abs(i)*.21;
      place(4,[1.36*cos(a),7.66+i*.18,1.36*sin(a)],[.115,.182,w],color,1.18,[0,-a,0],.25);
      place(3,[1.44*cos(a),7.66+i*.18,1.44*sin(a)],[.098,.19,w*.26],'#210a16',1.18,[0,-a,0],.25);
    }
  }

  // 真菌母体以覆有菌盖的巢心、成束触丝和发光单眼区分。体型始终低于主召唤柱。
  const fungusIndex=realm==='sky'?1:0;
  const [x,y,z]=sites[fungusIndex];
  const time=realm==='earth'?cutTime(realm,x,z):hits(x,z);
  const yaw=realm==='earth'||realm==='end'?-.9:.78;
  for(let k=0;k<52;k++){
    const angle=tau*k/13;
    const h=Math.floor(k/13);
    const r=[1.31,1.04,1.06,.82][h];
    place(3,[x+r*cos(angle),y+.58+h*.58,z+r*sin(angle)],[.64,.94,.61],h%2?'#735670':'#655b72',time,[0,-angle,0],.43);
  }
  for(let k=0;k<23;k++){
    const angle=tau*rng(),r=rng()*1.51;
    const cx=x+r*cos(angle),cz=z+r*sin(angle),cy=y+3.62-r*.94+rng()*.69;
    place(3,[cx,cy-.59,cz],[.18,1.25,.18],'#efdcb7',time,[0,angle,-.13],1);
    place(3,[cx,cy+.065,cz],[.56,.28,.59],k%3?'#da6842':'#eba764',time,[0,angle,0],1);
    place(4,[cx,cy-.092,cz],[.51,.039,.49],'#ffc97c',time,[0,angle,0],1);
  }
  for(let i=0;i<5;i++) {
    const r=1.24+.06*i;
    place(i===2||i===3?4:3,[x+r*cos(yaw),y+2.07,z+r*sin(yaw)],
      [.15,1.26-i*.22,1.56-i*.29],['#372131','#edc5a3','#fac063','#ff652a','#2e040e'][i],time,[0,-yaw,0],.33);
  }
  for(const side of [-1,1]){
    for(let k=0;k<14;k++){
      const a=yaw+side*(.56+.34*sin(k*.42)),r=1+k*.125;
      place(3,[x+r*cos(a),y+1.79-k*.105+.22*sin(k*.5),z+r*sin(a)],[.21,.31,.23],'#b4958d',time,[0,-a,.32],.58);
    }
  }
  // 多足异形只在下方使用窄长骨脚，避免与菌盖和悬空的温床混为一体。
  const [sx,sy,sz]=sites[4];
  const clash=realm==='earth'?cutTime(realm,sx,sz):hits(sx,sz);
  for(let k=-3;k<=3;k++){
    place(1,[sx+k*.23,sy+1.32+.05*cos(k),sz],[.35,.55,.72-.088*Math.abs(k)],'#ab5268',clash,[0,0,k*.062],.34);
  }
  for(const s of [-1,1]) for(let i=-1;i<=1;i++){
    for(let j=0;j<10;j++){
      const q=j/9;
      place(3,[sx+i*(.38+q*.61),sy+.32+1.04*(1-q)+.62*sin(q*3.14),sz+s*(.22+1.12*q)],[.145,.356,.19],
        j===7?'#ffe3a3':'#321722',clash,[s*.32,0,i*.24],.4);
    }
    if(i===0)place(4,[sx+.73,sy+1.41,sz+s*.19],[.106,.098,.098],'#ff4218',clash);
  }
  // 远柱与近柱共用方形组织和孢囊，沿同一股地面冲击依次倒下。
  for(const [index,[cx,cy,cz]] of hives[realm].entries()){
    // 留出跟拍的航线。右边近柱和天际的高柱仍能报出岛的实际尺度。
    if(realm==='end' && cz<0 && cx>0 && cx<17)continue;
    if(realm==='earth' && cx===11 && cz===-18)continue;
    const span=4.3+rng()*8.4;
    const r=hypot(cx,cz);
    const t=1.4+waveDelay(realm,scars(realm)[0],r);
    const twist=rng()*tau;
    const blooms=index%3===2;
    for(let k=0;k<12;k++){
      const u=k/12;
      const w=(.33+.22*Math.cos(u*6)+.14*rng())*(span/4);
      const h=span*(u+.04);
      place(1,[cx,cy+h,cz],[w,span*.105,w],k%3?'#7d383f':'#441f25',t,[0,.42*k,0],.09);
      if(k%2===0)place(4,[cx,cy+h,cz],[w*1.07,.095,w*1.07],color,t,[0,.42*k,0],.015);
    }
    for(let j=0;j<(blooms?8:4);j++){
      const a=j*tau/(blooms?8:4)+twist;
      for(let k=0;k<7;k++){
        const u=k/6;
        const distance=.07*span+.147*span*sin(2.58*u);
        const height=span*(.6+u*(blooms?.22:.56));
        const width=(1.06-.53*u)*span*.069;
        const at:V=[cx+cos(a)*distance,cy+height,cz+sin(a)*distance];
        place(0,at,[width,span*.11,width*1.38],blooms?'#bc7858':'#68202c',t,[0,-a,0],.19);
        if(k===5)place(4,at,[width*1.15,span*.053,width*1.43],color,t,[0,-a,0],.08);
      }
    }
    place(4,[cx,cy+span*.92,cz],[span*.094,span*.124,span*.094],color,t,[0,twist,.42],.31);
  }
  return {batches,sites,fungusIndex};
}

function burstPose(piece:Chunk,t:number,model:T.Object3D){
  const {at:[x,y,z],size,rot,start,delay,motion,speed}=piece;
  const age=Math.max(0,t-start);
  const shrink=1-smoothstep(.08,.57+delay*.052,age);
  if(shrink<=0)return false;
  const sway=motion*sin(t*3.82+delay*.048+y*.81)*.092;
  model.position.set(x+sway+age*speed[0],y+age*(speed[1]-age*9.6),z+age*speed[2]);
  if(model.position.y<y-.25-age*.2)return false;
  model.rotation.set(rot[0]+age*delay,rot[1]+age*(3+delay),rot[2]-age*5.8);
  const pulse=shrink*(1+motion*.051*sin(t*6.28+y));
  model.scale.set(size[0]*pulse,size[1]*shrink,size[2]*pulse);
  model.updateMatrix();
  return true;
}

function Tissue({pieces,layer,sec}:{pieces:Chunk[];layer:number;sec:number}){
  const mesh=useMemo(()=>{
    const mat=layer===4?new T.MeshBasicMaterial({color:new T.Color(2.21,1.93,1.52)}):
      new T.MeshStandardMaterial({map:layer<3?entityTexture(skin[layer]):null,roughness:.84});
    const instance=new T.InstancedMesh(new T.BoxGeometry(),mat,pieces.length);
    instance.frustumCulled=false;
    return instance;
  },[layer,pieces]);
  useEffect(()=>()=>{mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();},[mesh]);
  const dummy=new T.Object3D();
  let n=0;
  for(const piece of pieces){
    if(!burstPose(piece,sec,dummy))continue;
    mesh.setMatrixAt(n,dummy.matrix);
    mesh.setColorAt(n++,piece.tint);
  }
  mesh.count=n;
  mesh.instanceMatrix.needsUpdate=true;
  if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  return <primitive object={mesh}/>;
}

export function Colony({realm,sec}:{realm:Realm;sec:number}){
  const {sites,batches,fungusIndex}=useMemo(()=>colony(realm),[realm]);
  const rand=mulberry32(376);
  const sparks:GlowItem[]=[];
  const pulse=(1-smoothstep(1.16,1.47,sec))*(.76+.24*sin(sec*7.38));
  for(let i=0;i<178;i++){
    const a=rand()*tau+sec*.26,r=.91+rand()*4;
    const h=mod(rand()*9+sec*1.52,9);
    sparks.push({a:[r*cos(a),h,r*sin(a)],w:.042*rand()+.014,color:[.72,.95,.16],alpha:1.58*pulse});
  }
  return <>
    {batches.map((pieces,layer)=><Tissue key={layer} pieces={pieces} layer={layer} sec={sec}/>)}
    {sites.filter((_,i)=>i!==fungusIndex&&i!==4).map(([x,y,z],i)=>{
      const Body=bestiary[i];
      const dt=Math.max(0,sec-hits(x,z));
      const size=(i===1?1.48:i===3?1.76:1.26)*(1-smoothstep(.01,.24,dt));
      if(size<.01)return null;
      const bump=i===1?.34*Math.abs(sin(4.31*sec)):0;
      const run=i===3?0:clamp01(sec*.82)*.52;
      return <group key={i} position={[x+run*cos(i),y+.15+bump+dt*4,z+run*sin(i)]}
        scale={size} rotation={[-Math.PI/2+dt*3.4,0,0]}>
        <Body pose={{loc:[0,0,0],yaw:90+i*87}} sec={sec+.17*i} hurt={dt>0?1:0}/>
      </group>;
    })}
    <pointLight position={[0,6.75,0]} color={plumes[realm]} intensity={pulse*5.6} distance={6}/>
    <GlowQuads items={sparks}/>
  </>;
}
