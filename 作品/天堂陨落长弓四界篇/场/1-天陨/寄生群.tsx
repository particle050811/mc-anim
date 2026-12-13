// 地面寄生体使用 SRP 1.10.9 的原始树、UV 和活动关节。每只按部件合为一次绘制，命中时从当前姿势分裂。
import * as T from 'three';
import { reflectedFire } from './受光.ts';
import { useEffect, useMemo } from 'react';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { ownPartGeometry, type EntityModelData, type EntityPart, type PartPose } from '@engine/model/实体模型.tsx';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import { png } from '@engine/model/贴图.ts';
import { beckonPose } from './召唤柱动作.ts';
import { manglerPose, assimilatedCowPose } from './寄生动作.ts';
import { cutTime } from './地壳.ts';
import type { Realm } from './地形.ts';
import m1 from 'asset:模型/天陨/一阶召唤柱';
import t1 from 'asset:贴图/天陨/一阶召唤柱';
import g1 from 'asset:贴图/天陨/一阶召唤柱发光';
import m2 from 'asset:模型/天陨/二阶召唤柱';
import t2 from 'asset:贴图/天陨/二阶召唤柱';
import g2 from 'asset:贴图/天陨/二阶召唤柱发光';
import m3 from 'asset:模型/天陨/三阶召唤柱';
import t3 from 'asset:贴图/天陨/三阶召唤柱';
import g3 from 'asset:贴图/天陨/三阶召唤柱发光';
import m4 from 'asset:模型/天陨/四阶召唤柱';
import t4 from 'asset:贴图/天陨/四阶召唤柱';
import g4 from 'asset:贴图/天陨/四阶召唤柱发光';
import m5 from 'asset:模型/天陨/凶裂兽';
import t5 from 'asset:贴图/天陨/凶裂兽';
import m6 from 'asset:模型/天陨/被同化的牛';
import t6 from 'asset:贴图/天陨/被同化的牛';

type V = T.Vector3Tuple;
type Stage = 1|2|3|4;
type Kind = Stage|5|6;
type Cast = { kind:Kind; at:V; size:number; view:number; shift:number };
const {cos,sin,PI}=Math;
const raw=[m1,m2,m3,m4,m5,m6] as unknown as {models:Record<string,EntityModelData>}[];
const skins=[t1,t2,t3,t4,t5,t6].map(t=>entityTexture(png(t)));
const luminous=[g1,g2,g3,g4].map(t=>entityTexture(png(t)));
type Joint = {
  part:EntityPart; parent:number; local:T.BufferGeometry; matrix:T.Matrix4; pivot:T.Vector3;
  drift:T.Vector3; axis:T.Vector3; twist:number; delay:number;
};

function assemble(kind:Kind,realm:Realm){
  return assembleHost(Object.values(raw[kind-1].models)[0],realm,3097+kind*17,skins[kind-1],luminous[kind-1]);
}

// Java 部件树共用一份动态几何，连同附着的膜层一起按接触姿势拆开。
export function assembleHost(data:EntityModelData,realm:Realm,seed:number,skin:T.Texture,glow?:T.Texture){
  const fire=reflectedFire(realm);
  const rng=mulberry32(seed);
  const joints:Joint[]=[];
  const triangles:number[]=[],coords:number[]=[];
  function collect(part:EntityPart,parent:number){
    const local=ownPartGeometry(part,data.texSize);
    const index=joints.length;
    const count=coords.length/2;
    const angle=rng()*2*PI;
    const pivot=new T.Vector3();
    if(local.getAttribute('position').count){
      local.computeBoundingBox();
      local.boundingBox!.getCenter(pivot);
      for(const k of local.index!.array)triangles.push(count+k);
      coords.push(...local.getAttribute('uv').array);
    }
    joints.push({part,parent,local,matrix:new T.Matrix4(),pivot,
      drift:new T.Vector3(cos(angle),.15+rng()*.63,sin(angle)).multiplyScalar(5.1+12*rng()),
      axis:new T.Vector3(-sin(angle),.55-rng(),cos(angle)).normalize(),
      twist:(rng()-.5)*25,delay:rng()*.037});
    for(const child of part.children)collect(child,index);
  }
  collect(data.root,-1);
  const pos=new T.BufferAttribute(new Float32Array(coords.length/2*3),3).setUsage(T.DynamicDrawUsage);
  const normal=new T.BufferAttribute(new Float32Array(pos.array.length),3).setUsage(T.DynamicDrawUsage);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',pos);
  geometry.setAttribute('normal',normal);
  geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
  geometry.setIndex(triangles);
  const mat=new T.MeshStandardMaterial({
    map:skin,roughness:.66,alphaTest:.1,
    emissiveMap:glow??null,emissive:0xffffff,emissiveIntensity:0,
  });
  // 游戏发光层与表层共用 UV 并以加色叠加。把透明像素剔掉，亮部不在另一套骨架上漂移。
  mat.onBeforeCompile=shader=>{
    fire.apply(shader);
    // 反射积云和熔岩形成极窄的冷暖轮廓，暗壳的纹理仍由模组贴图决定。
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      `float grazing=pow(1.-max(.0,dot(normal,normalize(vViewPosition))),3.);
       float wrap=max(0.,dot(normal,normalize(vec3(-.78,.84,.17))));
       float litEdge=.25+.75*wrap;
       outgoingLight+=vec3(.18,.17,.23)*grazing*litEdge;
       outgoingLight+=vec3(.036,.032,.061)*wrap*wrap*(1.-min(1.,fireLevel));
       outgoingLight+=diffuseColor.rgb*vec3(.48,.52,.72);
       #include <opaque_fragment>`);
    if(!glow)return;
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      'vec4 lumen=texture2D(emissiveMap,vEmissiveMapUv);totalEmissiveRadiance*=lumen.a*lumen.rgb;');
  };
  // 模型空间为像素，Y 朝下。直接变换到当前场的 Y 朝上坐标，正面 +Z。
  const pieceMatrix=new T.Matrix4(),normalMatrix=new T.Matrix3();
  const root=new T.Matrix4().makeScale(1/16,-1/16,-1/16).setPosition(0,1.501,0);
  const turn=new T.Euler(),chip=new T.Matrix4(),p=new T.Vector3(),n=new T.Vector3();
  const center=new T.Vector3(),displacement=new T.Vector3(),rot=new T.Quaternion();
  function setPose(pose:Record<string,PartPose>,age:number,size:number,emission:number){
    let index=0;
    const scaled=Object.values(pose).some(part=>part.scale!==undefined);
    fire.illuminate(age);
    const scorch=smoothstep(.006,.115,age);
    mat.color.setRGB(1-.93*scorch,1-.962*scorch,1-.952*scorch);
    mat.emissiveIntensity=glow?(1-smoothstep(-.003,.051,age))*emission:0;
    for(const link of joints){
      const {part,parent,local,matrix}=link;
      const sample=pose[part.name];
      const [x,y,z]=sample?.rot??part.pose.rot;
      matrix.makeRotationFromEuler(turn.set(x,y,z,'ZYX')).setPosition(...(sample?.offset??part.pose.offset) as V);
      if(sample?.scale)matrix.scale(p.fromArray(sample.scale));
      matrix.premultiply(parent<0?root:joints[parent].matrix);
      const positions=local.getAttribute('position');
      if(!positions.count)continue;
      center.copy(link.pivot).applyMatrix4(matrix);
      // 断裂从冠部传到根部，爆散的每块沿自身中心翻滚，不把母骨骼的位移再叠给子件。
      const dt=Math.max(0,age-link.delay-Math.min(.063,.009*Math.max(0,7.1-size*center.y)));
      const life=1-smoothstep(.19+.84*link.delay,.51+3*link.delay,dt);
      chip.copy(matrix);
      if(dt>0){
        rot.setFromAxisAngle(link.axis,dt*link.twist);
        displacement.copy(center).applyQuaternion(rot).multiplyScalar(-life).add(center);
        displacement.addScaledVector(link.drift,dt/size);
        displacement.x+=center.x*dt*2.85;
        displacement.z+=center.z*dt*2.85;
        displacement.y-=dt*dt*14/size;
        chip.premultiply(pieceMatrix.makeRotationFromQuaternion(rot).scale(p.setScalar(life)).setPosition(displacement));
      }
      // 孢子脑组织脉动时高、宽不同，子部件的法线也要按逆转置变换。
      if(scaled)normalMatrix.getNormalMatrix(chip);
      const normals=local.getAttribute('normal');
      for(let j=0;j<positions.count;j++){
        p.fromBufferAttribute(positions,j).applyMatrix4(chip);
        n.fromBufferAttribute(normals,j);
        if(scaled)n.applyNormalMatrix(normalMatrix);else n.transformDirection(chip);
        pos.setXYZ(index,p.x,p.y,p.z);
        normal.setXYZ(index,n.x,n.y,n.z);
        index++;
      }
    }
    pos.needsUpdate=normal.needsUpdate=true;
  }
  return {geometry,mat,setPose};
}

function Host({cast,sec,release,realm}:{cast:Cast;sec:number;release:number;realm:Realm}){
  const {kind,size,view,at,shift}=cast;
  const {geometry,mat,setPose}=useMemo(()=>assemble(kind,realm),[kind,realm]);
  useEffect(()=>()=>{geometry.dispose();mat.dispose();},[geometry,mat]);
  const clock=Math.min(release,sec),age=sec-release;
  const alarm=smoothstep(release-.65,release-.051,clock);
  const gait={ageInTicks:20*(clock+shift),limbSwing:clock*6.7+shift,limbSwingAmount:.28*alarm};
  const pose=kind===5?manglerPose(gait):kind===6?assimilatedCowPose({...gait,netHeadYaw:9*alarm,headPitch:-22*alarm}):
    beckonPose(kind,clock,shift,{status:alarm>.96?1:0,body:((kind===2?.5:.6)*(1-alarm))});
  setPose(pose,age,size,(kind===4?.53:.42)+.22*alarm);
  return <mesh position={at} rotation={[0,PI/2-view,0]} scale={size} geometry={geometry} material={mat}
    frustumCulled={false} />;
}

// 主体的触顶时刻沿用特效落点。四阶在模组里地上高约 8.88 格，保留原比例和完整的根部。
const populations:Record<Realm,Cast[]>={
  nether:[
    {kind:4,at:[0,1.8,0],size:.802,view:.42,shift:.047},
    {kind:1,at:[7,0,-4],size:1.19,view:.87,shift:2.6},
    {kind:5,at:[6,.14,0],size:.94,view:1.03,shift:.67},
  ],
  end:[
    {kind:4,at:[0,1.8,0],size:.802,view:-1.51,shift:1.01},
    {kind:2,at:[5,0,-5],size:.82,view:-2.35,shift:3.15},
    {kind:5,at:[1,.25,-6],size:.91,view:-1.92,shift:3.98},
  ],
  sky:[
    {kind:6,at:[-6,-.64,-3],size:1.41,view:1.66,shift:1.87},
  ],
  earth:[
    {kind:4,at:[0,1.8,0],size:.8,view:-.87,shift:4.21},
    {kind:5,at:[-4,.55,-3],size:.91,view:.17,shift:2.31},
    {kind:6,at:[-3.2,1.21,5.8],size:1.5,view:-1.19,shift:2.87},
  ],
};

export function Parasites({realm,sec}:{realm:Realm;sec:number}){
  return <>{populations[realm].map((cast,i)=>{
    const release=cutTime(realm,cast.at[0],cast.at[2]);
    return sec<release+.75?<Host key={i} cast={cast} sec={sec} release={release} realm={realm}/>:null;
  })}</>;
}
