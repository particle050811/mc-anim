import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { reflectedFire } from './受光.ts';
import { clamp01, deg, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { sampleAnim } from '@engine/anim/基岩动画.ts';
import { boneMatrixTable } from '@engine/model/连续弯曲.ts';
import { boneGeometry, type BonePose } from '@engine/model/基岩骨骼.ts';
import { animationPose, type AnimationLayerSetting } from '@engine/model/基岩实体.tsx';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import { png } from '@engine/model/贴图.ts';
import { mergeSkeleton } from '@库/角色/骨骼表.ts';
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
import { cutTime } from './地壳.ts';
import type { Realm } from './地形.ts';
import { growMound } from './增生丘.ts';
import { Parasites } from './寄生群.tsx';
import { ProtoHivemind } from './雏型蜂巢思维.tsx';
import { FxLightPool } from '@库/特效/动态光.tsx';

type V=T.Vector3Tuple;
const bestiary=[
  defineCreature({name:'血肉牛',model:cow,贴图:cowSkin,animation:{file:cowMove,defaultLayers:[{name:'walk'}]}}),
  defineCreature({name:'肉块',model:blob,贴图:blobSkin,animation:{file:blobMove,defaultLayers:[{name:'ground.loop'}]}}),
  defineCreature({name:'血肉猪',model:pig,贴图:pigSkin,animation:{file:pigMove,defaultLayers:[{name:'walk'}]}}),
  defineCreature({name:'本源温床',model:cradle,isGlowSkeleton:name=>name==='_eye_overlay'||name==='_toppings',贴图:cradleSkin,animation:{file:cradleMove,defaultLayers:[{name:'cradle.work'}]}}),
];

const tau=Math.PI*2;
const {sin,cos,hypot}=Math;
const skin=[png(malice),png(tissue),png(flesh)];
const realmSeeds={nether:733,end:327,sky:936,earth:891};

type Cluster = {origin:V; release:number; travel:V; axis:T.Vector3; spin:number; life:number};
type Piece = {cluster:number; local:T.Matrix4; tint:T.Color; scatter:V};
type Pose = {matrix:T.Matrix4; scatter:number; glow:number; scorch:number};
type Actor = {index:number; at:V; size:number; release:number; yaw:number; alert:number; seed:number; near?:boolean};
const settings={
  nether:{view:.51,wake:.79,slots:[4,3,0],sizes:[1.45,1.38,1.32]},
  end:{view:-1.87,wake:.96,slots:[4,3,0],sizes:[1.59,1.45,1.39]},
  sky:{view:2.56,wake:.68,slots:[3,5,2],sizes:[1.45,1.55,1.37]},
  earth:{view:-.55,wake:.58,slots:[5,0,3],sizes:[1.53,1.29,1.18]},
};

function colony(realm:Realm) {
  const {view,wake,slots,sizes}=settings[realm];
  const seed=realmSeeds[realm],rand=mulberry32(seed);
  const clusters:Cluster[]=[],batches:Piece[][]=Array.from({length:5},()=>[]);
  const proxy=new T.Object3D();
  const {sites,ground,chamber,summit}=growMound(realm,view,seed,(origin,release,angle,speed,rise)=>{
    const turn=angle+(sin(angle-view)<0?-1:1)*smoothstep(.54,.99,cos(angle-view))*.76;
    const axis=new T.Vector3(sin(turn),.21*(rand()-.5),-cos(turn)).normalize();
    clusters.push({origin,release,axis,travel:[speed*cos(turn),rise,speed*sin(turn)],spin:3.25+rand()*4.5,life:.46+.25*rand()});
    return clusters.length-1;
  },(cluster,layer,at,size,tint,rotation=[0,0,0])=>{
    proxy.position.set(...at);
    proxy.rotation.set(...rotation);
    proxy.scale.set(...size);
    proxy.updateMatrix();
    batches[layer].push({cluster,local:proxy.matrix.clone(),tint:new T.Color(tint),
      scatter:[5*rand()-2.5,6*rand()-3,5*rand()-2.5]});
  });

  const actors:Actor[]=slots.map((slot,index)=>{
    const [x,,z]=sites[slot],y=ground.get(x*64+z)!;
    const foot:V=realm==='earth'&&index===2 ? [x-.32,y,z+.43] : [x,y,z];
    return {index,at:foot,size:sizes[index],release:cutTime(realm,x,z),yaw:atanInward(x,z),
      alert:wake+[.062,.017,.143][index],seed:seed+index*41};
  });
  // 中心不生成生物，侧面的温床从原地表取高，伸刺后等这一格的地裂。
  const perch={
    nether:{slot:5,size:2.72,yaw:.73},end:{slot:2,size:2.38,yaw:-1.23},
    sky:{slot:1,size:1.29,yaw:2.78},earth:{slot:1,size:1.73,yaw:-1.02},
  }[realm];
  const [x,,z]=sites[perch.slot],y=ground.get(x*64+z)!;
  const host:Actor={index:3,at:[x,y,z],size:perch.size,release:cutTime(realm,x,z),yaw:perch.yaw,
    alert:wake,seed:seed+137,near:realm==='earth'||realm==='sky'};
  actors.push(host);
  // 空出的平台由模组寄生兽站位，末地留下血肉牛和猪，天堂保留小型肉块。
  const retained=actors.filter(a=>a.index===3||(a.index===0?realm==='end':a.index===1?realm==='nether'||realm==='sky':true));
  return {clusters,batches,actors:retained,chamber,host,summit,collapse:cutTime(realm,chamber[0],chamber[2])};
}

const atanInward=(x:number,z:number)=>Math.atan2(-z,-x);

function livePose(actor:Actor,sec:number) {
  const {at:[x,y,z],index,alert,size}=actor;
  const host=index===3,leaping=index===1;
  const t=Math.min(sec,actor.release);
  const layers:AnimationLayerSetting[]=[];
  const pose:Record<string,BonePose>={};
  const env={'变量':{limb_swing:0,limb_swing_amount:0}};
  const position:V=[x,y,z];
  let bearing=actor.yaw;
  if (host) {
    const pull=smoothstep(alert-.17,alert+.165,t);
    const clock=Math.min(.6399,Math.max(0,t-.848));
    const work=.1+.66*Math.max(0,t)+.27*pull;
    // 林中最近的机位只混入一部分伸刺，避免侧刺掠过相机。咬合与腹壁收缩保持原动作。
    const weight=actor.near?1-.82*sin(Math.PI*Math.min(clock,.52)/.52)**2:1;
    layers.push({name:'cradle.work',sec:work},{name:'cradle.spike',sec:clock,weight});
    // 底纹原来横跨二十七像素。仅收进丘面承托区，main 抵消父级缩放，保留肌壁、牙列与突刺的原尺寸。
    const footprint=Math.min(1,1.105/size);
    const growth=sampleAnim(bestiary[3].animationFiles!['cradle.spike'],clock).skeleton.main?.scale;
    const axes=typeof growth==='number'?[growth,growth,growth]:growth??[1,1,1];
    pose.root={scale:footprint};
    pose.main={scale:axes.map(n=>n/footprint)};
  } else {
    const side=sin(actor.yaw)>0?1:-1;
    const sense=smoothstep(alert-.06,alert+.17,t);
    const back=smoothstep(1.14+index*.045,1.44+index*.045,t);
    const step=smoothstep(alert-.49,alert-.081,t);
    const start=alert+.169;
    const leap=clamp01((t-start)/.368);
    const move=leaping ? .37-.79*leap : -.37+.61*step-.59*back;
    position[0]+=move*cos(bearing);
    position[2]+=move*sin(bearing);
    bearing+=.27*side*(1-sense)-side*.48*back;
    if (leaping) {
      position[1]+=size/16+3.03*leap*(1-leap);
      layers.push(t<start-.28 ? {name:'ground.loop',sec:t+1.5} :
        t<start ? {name:'jump.startup',sec:t-start+.28} :
        leap<1 ? {name:'jump.air.loop',sec:t-start} :
        t<start+.648 ? {name:'jump.impact',sec:t-start-.368} : {name:'ground.loop',sec:t-start-.648});
    } else {
      layers.push({name:'walk',sec:t});
      const stride=index===2?.91:1.48;
      env['变量'].limb_swing=deg(tau*(move+.37)/stride)/38.1704;
      env['变量'].limb_swing_amount=.49*sin(Math.PI*step)+.61*sin(Math.PI*back);
      const angle=rad(sampleAnim(bestiary[index].animationFiles!.walk,t,{env}).skeleton.leg0.rot![0]);
      position[1]+=((index===0?12:6)*(cos(angle)-1)+(index===0?3:2)*Math.abs(sin(angle)))*size/16;
      pose.head={rot:[7-41*sense+15*back-4*cos(t*6)*(1-sense),-side*(12+19*sense),side*7*back]};
    }
  }
  return {position,yaw:-90-deg(bearing),layers,pose,env};
}

function originalMatrices(actor:Actor,t:number) {
  const body=bestiary[actor.index];
  const model=body.getModel();
  const {position,yaw,layers,pose,env}=livePose(actor,t);
  const skeleton=mergeSkeleton(animationPose({file:body.animationFiles!,layers,env},t),pose);
  const matrixOf=boneMatrixTable(model.bones,model.bones.map(b=>b.name),skeleton);
  const base=new T.Matrix4().makeRotationY(rad(yaw)).scale(new T.Vector3().setScalar(actor.size/16)).setPosition(...position);
  return {model,world:(name:string)=>new T.Matrix4().multiplyMatrices(base,matrixOf(name))};
}

// 在接触姿态上按模型文件已有的 cube 边界解开。外皮、透明边、原始贴图坐标全部随碎片移动。
function splitOriginal(actor:Actor) {
  const {model,world}=originalMatrices(actor,actor.release);
  const random=mulberry32(actor.seed);
  const parts:{geo:T.BufferGeometry;at:T.Vector3;velocity:T.Vector3;axis:T.Vector3;turn:number;delay:number;life:number}[]=[];
  for (const bone of model.bones) {
    const matrix=world(bone.name);
    for (const cube of bone.cubes??[]) {
      const geo=boneGeometry({...bone,cubes:[cube]},model.texW,model.texH);
      if (!geo) continue;
      geo.applyMatrix4(matrix);
      geo.computeBoundingBox();
      const at=geo.boundingBox!.getCenter(new T.Vector3());
      geo.translate(-at.x,-at.y,-at.z);
      const rooted=actor.index===3;
      const decal=rooted&&bone.name==='root';
      const a=Math.atan2(at.z,at.x)+(random()-.5)*(rooted?.54:.81);
      const speed=decal?1.7:rooted?9.45+random()*7.5:7.83+random()*6;
      const rise=decal?2.15:rooted?2.86+random()*5.69:6.27+random()*6.81;
      const velocity=new T.Vector3(cos(a)*speed,rise,sin(a)*speed);
      const axis=new T.Vector3(sin(a),random()-.5,-cos(a)).normalize();
      parts.push({geo,at,velocity,axis,turn:3.3+random()*6.6,delay:rooted?Math.max(0,(at.y-actor.at[1])/142):0,
        life:decal?.085:.38+.22*random()});
    }
  }
  return {parts,texture:model.texture};
}

function Ash({actor,age,realm}:{actor:Actor;age:number;realm:Realm}) {
  const {parts,texture}=useMemo(()=>splitOriginal(actor),[actor]);
  const fire=useMemo(()=>reflectedFire(realm),[realm]);
  fire.illuminate(age);
  const mat=useMemo(()=>new T.MeshStandardMaterial({
    map:entityTexture(texture),alphaTest:.5,side:T.DoubleSide,roughness:.88,
  }),[texture]);
  mat.onBeforeCompile=fire.apply;
  useEffect(()=>()=>{for (const part of parts) part.geo.dispose();mat.dispose();},[mat,parts]);
  const burn=smoothstep(.018,.126,age);
  mat.color.setRGB(1-.914*burn,1-.93*burn,1-.915*burn);
  mat.emissive.setRGB(.25,.035,.004).multiplyScalar(1-smoothstep(.01,.142,age));
  return <>{parts.map((part,i)=>{
    const dt=Math.max(0,age-part.delay);
    if (dt>=part.life) return null;
    const p=part.at.clone().addScaledVector(part.velocity,dt);
    p.y-=12.7*dt*dt;
    return <mesh key={i} geometry={part.geo} material={mat} position={p}
      quaternion={new T.Quaternion().setFromAxisAngle(part.axis,dt*part.turn)}
      scale={1-smoothstep(part.life*.39,part.life,dt)} dispose={null}/>;
  })}</>;
}

function Native({actor,sec,realm}:{actor:Actor;sec:number;realm:Realm}) {
  const age=sec-actor.release;
  if(age>.64)return null;
  if(age>0)return <Ash actor={actor} age={age} realm={realm}/>;
  const Body=bestiary[actor.index];
  const {position,yaw,layers,env,pose}=livePose(actor,sec);
  return <group position={position} rotation={[-Math.PI/2,0,0]} scale={actor.size}>
    <Body pose={{loc:[0,0,0],yaw}} sec={Math.max(0,sec)} layers={layers} env={env} bonePose={pose}/>
  </group>;
}

function sample(clusters: Cluster[], sec: number) {
  const root=new T.Object3D(),spin=new T.Quaternion();
  return clusters.map((part):Pose | null => {
    const age=Math.max(0,sec-part.release);
    if (age>=part.life) return null;
    root.position.set(...part.origin);
    root.scale.setScalar(1);
    root.rotation.set(0,0,0);
    const light=.67;
    if (age>0) {
      const [x,y,z]=part.travel;
      root.position.x+=x*age;
      root.position.y+=age*(y-12.4*age);
      root.position.z+=z*age;
      root.quaternion.premultiply(spin.setFromAxisAngle(part.axis,part.spin*age));
      root.scale.multiplyScalar(1-smoothstep(.17,part.life,age));
    }
    root.updateMatrix();
    const scorch=age>0 && hypot(part.origin[0],part.origin[2])<10 ? smoothstep(.029,.196,age) : 0;
    return {matrix:root.matrix.clone(),scatter:Math.max(0,age-.071),scorch,
      glow:light*(1-.92*smoothstep(.008,.14,age))};
  });
}

function Tissue({pieces,layer,poses}:{pieces:Piece[];layer:number;poses:(Pose|null)[]}) {
  const mesh=useMemo(() => {
    const mat=layer===4 ? new T.MeshBasicMaterial({color:new T.Color(1.91,1.69,1.47)})
      : new T.MeshStandardMaterial({map:layer<3?entityTexture(skin[layer]):null,
        roughness:layer===0?.755:.91});
    const instance=new T.InstancedMesh(new T.BoxGeometry(),mat,pieces.length);
    instance.frustumCulled=false;
    return instance;
  },[layer,pieces]);
  useEffect(() => () => {mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();},[mesh]);
  const matrix=new T.Matrix4(),color=new T.Color();
  let n=0;
  for (const piece of pieces) {
    const pose=poses[piece.cluster];
    if (!pose) continue;
    matrix.multiplyMatrices(pose.matrix,piece.local);
    if (pose.scatter) {
      for (let k=0;k<3;k++) matrix.elements[12+k]+=piece.scatter[k]*pose.scatter;
    }
    mesh.setMatrixAt(n,matrix);
    color.copy(piece.tint);

    // 细缝处留接触阴影。受压焦化后不再把柱脚的遮蔽投到空中。
    if(layer<=2){
      const x=matrix.elements[12],h=matrix.elements[13],z=matrix.elements[14];
      const contact=Math.exp(-1.76*(x*x+z*z))*smoothstep(1.28,1.74,h);
      const shade=(.74+.134*sin(13*x+.28*z+11*h))*(1-.74*contact);
      color.r*=shade*.91; color.g*=shade*.84; color.b*=shade*1.03;
    }
    if (layer===4) color.multiplyScalar(pose.glow*.63);
    else if (pose.scorch) {
      color.r*=1-.84*pose.scorch;
      color.g*=1-.89*pose.scorch;
      color.b*=1-.9*pose.scorch;
    }
    mesh.setColorAt(n++,color);
  }
  mesh.count=n;
  mesh.instanceMatrix.needsUpdate=true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
  return <primitive object={mesh}/>;
}

export function Colony({realm,sec}:{realm:Realm;sec:number}) {
  const {actors,host,batches,clusters,collapse,chamber}=useMemo(()=>colony(realm),[realm]);
  const poses=sample(clusters,sec);
  const glow=smoothstep(host.alert-.04,host.release-.093,sec);
  const pulse=(1-smoothstep(host.release,host.release+.064,sec))*(.8+.16*sin(7.05*sec)+.48*glow);
  const {pose}=livePose(host,Math.min(sec,host.release));
  const main=pose.main.scale as number[];
  const base=(pose.root.scale as number)*host.size;
  const radius=base*main[2]*.47+.75;
  const organ:V=[host.at[0]+radius*cos(host.yaw),host.at[1]+base*main[1]*.621,host.at[2]+radius*sin(host.yaw)];
  return <>
    {batches.map((pieces,layer) => pieces.length ? <Tissue key={layer} pieces={pieces} layer={layer} poses={poses}/> : null)}
    {actors.map(actor=><Native key={actor.index} actor={actor} sec={sec} realm={realm}/>)}
    <Parasites realm={realm} sec={sec}/>
    {realm==='sky'&&<ProtoHivemind sec={sec}/>}
    <FxLightPool size={5} lights={[
      {at:[0,7.82,0],color:'#d5e94b',decay:2,distance:6.22,intensity:13.79*(1-smoothstep(1.398,1.461,sec))},
      {at:[0,4.12,0],color:'#c6dc69',decay:2,distance:5.1,intensity:7.52*(1-smoothstep(1.398,1.475,sec))},
      {at:chamber,color:'#4df26d',decay:2,distance:3.85,
        intensity:(4.7+1.21*sin(sec*6.61)+1.15*glow)*(1-smoothstep(collapse,collapse+.058,sec))},
      {at:organ,color:'#ea62d3',decay:2,distance:8.2,intensity:6.74*pulse},
      {at:[host.at[0],host.at[1]+host.size*.66,host.at[2]],color:'#fa72ae',decay:2,distance:6.33,intensity:4.73*pulse},
    ]}/>
  </>;
}
