// Spore 2.2.0j 的 ProtoRenderer 常态。命名为 Nunny 才走旧模型，节庆装扮不随渲染日期开关。
// ProtoMembraneLayer 经 TranslucentLayer 取场景光，和皮肤共享 UV、骨架与断裂姿势。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import { png } from '@engine/model/贴图.ts';
import skin from 'asset:贴图/天陨/雏型蜂巢思维';
import membrane from 'asset:贴图/天陨/雏型蜂巢思维膜';
import { cutTime } from './地壳.ts';
import { shots } from './地形.ts';
import { assembleHost } from './寄生群.tsx';
import { protoModel, protoPose } from './雏型蜂巢动作.ts';
import { protoSite } from './雏型蜂巢站位.ts';

const {base,size,view,shift}=protoSite;
const release=cutTime('sky',0,0);
const surface=entityTexture(png(skin));
const film=entityTexture(png(membrane));

function buildProto(){
  const host=assembleHost(protoModel,'sky',3148,surface);
  host.mat.side=T.DoubleSide;
  const veil=new T.MeshStandardMaterial({
    map:film,roughness:.66,side:T.DoubleSide,alphaTest:.1,transparent:true,depthWrite:false,
  });
  veil.onBeforeCompile=host.mat.onBeforeCompile;
  return {...host,veil};
}

export function ProtoHivemind({sec}:{sec:number}){
  const {geometry,mat,veil,setPose}=useMemo(buildProto,[]);
  useEffect(()=>()=>{geometry.dispose();mat.dispose();veil.dispose();},[geometry,mat,veil]);
  const age=sec-release;
  if(age>=.75)return null;
  const clock=Math.min(release,sec);
  const [x,y,z]=shots('sky',clock).eye;
  const radius=Math.hypot(x,z);
  const sideDot=radius<1e-4?0:(x*Math.sin(view)-z*Math.cos(view))/radius;
  const pose=protoPose(clock+shift,sideDot,y>base+size*3.5*.85);
  setPose(pose,age,size,0);
  veil.color.copy(mat.color);
  return <group position={[0,base,0]} rotation={[0,Math.PI/2-view,0]} scale={size} dispose={null}>
    <mesh geometry={geometry} material={mat} frustumCulled={false}/>
    <mesh geometry={geometry} material={veil} frustumCulled={false}/>
  </group>;
}
