// 仅核查弓与瞳孔的遮挡。用双眼发光面的中心点投线，材质和粒子是否抢眼仍需看原生静帧。
import { expect,it } from 'vitest';
import * as T from 'three';
import { boneMatrixTable } from '@engine/model/连续弯曲.ts';
import { boneGeometry,type BedrockModel } from '@engine/model/基岩模型.tsx';
import { segFps } from '@engine/段/段定义.ts';
import raw from 'asset:模型/角色/星之魔女';
import { witchAt } from '../../场/1-天陨/酒狐.tsx';
import { cameraAt,castProps } from '../../段/1-星之魔女/机位.ts';
import { castingTime,exhibitClock,handoverSec,poseOrigin } from '../../场/1-天陨/时间线.ts';
import { flexAt,relicGeometry } from '../../场/1-天陨/神弓.tsx';
import { bowAt,bowMaskAt } from '../../场/1-天陨/长弓.tsx';
import { classicCells,marrowCells,splitCells } from '../../场/1-天陨/星弓/像素弓臂.ts';

const model=raw as unknown as BedrockModel;
const eyes=['ysmGlowRightEyePublic','ysmGlowLeftEyePublic'].map(name=>{
  const bone=model.bones.find(b=>b.name===name)!;
  const geo=boneGeometry(bone,model.texW,model.texH);
  geo.computeBoundingBox();
  const center=geo.boundingBox!.getCenter(new T.Vector3());
  center.z=geo.boundingBox!.min.z;
  return {name,center};
});

it('接弓至离弦近景中弓臂不挡双瞳，细弦扫过的时刻与过渡版一致',()=>{
  const material=new T.MeshBasicMaterial({side:T.DoubleSide});
  const models=[undefined,classicCells(bowAt(0),bowMaskAt(0)),marrowCells(),splitCells()].map(cells=>{
    const geo=relicGeometry(cells);
    geo.morphAttributes.position=[geo.getAttribute('tension')];
    return {mesh:new T.Mesh(geo,material),body:[] as string[],thread:[] as string[]};
  });
  try{
    // 第 154 帧切到人物，第 318 帧离开酒狐跟入云层。模型、镜头都在舞台旋转前的坐标系内。
    for(let frame=154;frame<318;frame++){
      const scene=exhibitClock(handoverSec+frame/segFps),time=castingTime(scene);
      const pose=witchAt(time,castProps),eye=new T.Vector3(...cameraAt(time-poseOrigin).eye);
      const bones=boneMatrixTable(model.bones,eyes.map(b=>b.name),pose.pose);
      for(const pupil of eyes){
        const target=pupil.center.clone().applyMatrix4(bones(pupil.name)).multiplyScalar(.7/16);
        const ray=new T.Raycaster(eye,target.clone().sub(eye).normalize(),0,eye.distanceTo(target));
        for(const item of models){
          const mesh=item.mesh;
          mesh.matrixWorld.compose(pose.center,pose.bowRotation,new T.Vector3().setScalar(pose.artScale));
          mesh.morphTargetInfluences![0]=flexAt(scene,pose.draw);
          const hit=ray.intersectObject(mesh,false)[0];
          if(!hit)continue;
          const normal=mesh.geometry.getAttribute('normal'),i=hit.face!.a;
          const strand=normal.getX(i)===0&&normal.getY(i)===0&&normal.getZ(i)===0;
          (strand?item.thread:item.body).push(frame+' '+pupil.name);
        }
      }
    }
    for(const item of models){
      expect(item.body).toEqual([]);
      expect(item.thread).toEqual(models[0].thread);
    }
  }finally{
    for(const item of models)item.mesh.geometry.dispose();
    material.dispose();
  }
});
