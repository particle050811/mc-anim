import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import { png } from '@engine/model/贴图.ts';
import scar from 'asset:贴图/天陨/寄染植被/parasitetrunk_deadhead_side';
import bark from 'asset:贴图/天陨/寄染植被/infestedtrunk_side';
import { useTurbulence } from '../热云.tsx';
import { lunarUniforms } from '../近月航迹.ts';
import { contact, rupture, spaceCut, viewTilt } from '../轨道.ts';
import { Ejecta } from './飞屑.tsx';
import { DustSheet } from './尘幕.tsx';
import { Exosphere } from './浮尘.tsx';
import { OrbitingRock } from './环月岩屑.tsx';
import { CrustMesh, seat, incident } from './造型.ts';
import { addCrust } from './裂壳.ts';
import { markFaults } from './表皮.ts';
import { addColonies } from './寄巢.ts';
import { shellRig } from './解体.ts';
import { carapacePixel, carapaceVertex } from './壳光.ts';
import { useShellShadow, shellShade } from './遮蔽.ts';

const fragment = shellShade + carapacePixel;

function makeShell() {
  const model = new CrustMesh();
  const heights=addCrust(model);
  addColonies(model,heights);
  const rig=shellRig(model.pieces);
  markFaults(model,heights,rig.tracks);
  return { ...model.finish(),...rig };
}

export function Devourer({sec,attitude,crimson}: {sec:number;attitude:T.Quaternion;crimson:number}) {
  const age = sec-rupture;
  const shell = useMemo(makeShell,[]);
  useEffect(()=>()=>{ shell.geometry.dispose(); shell.poses.dispose(); shell.atlas.dispose(); shell.volume.dispose(); },[shell]);
  shell.update(age);
  const shadows = useShellShadow(shell.geometry,shell.poses,sec,age);
  const vapour = useTurbulence();
  const light = lunarUniforms(sec);
  if (light.lunarIncident.value.w>0) {
    const inverse=attitude.clone().invert().multiply(viewTilt);
    const v=light.lunarIncident.value;
    const point=new T.Vector3(v.x,v.y,v.z).applyQuaternion(inverse);
    v.set(point.x,point.y,point.z,v.w);
    light.lunarBeam.value.applyQuaternion(inverse);
  }
  const uniforms = {
    sec:{value:sec},age:{value:age},crimson:{value:crimson},poses:{value:shell.poses},entry:{value:seat},
    vapour:{value:vapour},scarTex:{value:entityTexture(png(scar))},
    barkTex:{value:entityTexture(png(bark))},atlas:{value:shell.atlas},occlusionMap:{value:shell.volume},waveAxis:{value:incident},...shadows,...light,
  };
  return <>
    <mesh geometry={shell.geometry} quaternion={attitude} frustumCulled={false}>
      <shaderMaterial vertexShader={carapaceVertex} fragmentShader={fragment} uniforms={uniforms}/>
    </mesh>
    {sec>=spaceCut&&age<.1&&<Exosphere sec={sec} attitude={attitude} vapour={vapour}/>}
    {sec>=spaceCut&&age<1.43&&<OrbitingRock age={age}/>}
    {sec>=contact&&<Ejecta age={age} pieces={shell.pieces} tracks={shell.tracks}/>}
    {sec>=contact&&<DustSheet age={age} tracks={shell.tracks}/>}
  </>;
}
