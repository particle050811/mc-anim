import * as T from 'three';
import { expect, it } from 'vitest';
import { contact, forward, rupture, target, viewTilt } from '../轨道.ts';
import { penetrationTime, piercePose, plasmaAt, transit } from '../贯月航迹.ts';
import { novaLens } from '../月爆机位.ts';
import { CrustMesh, incident, seat } from './造型.ts';
import { addCrust } from './裂壳.ts';
import { addColonies } from './寄巢.ts';
import { shellRig } from './解体.ts';

it('贯穿线不拐弯，孔内释放时钟与光头弧长互逆，出画以后亮头不会回到画面',()=>{
  for(let i=0;i<=90;i++){
    const t=transit*i/90;
    const {tip}=piercePose(contact+t);
    expect(penetrationTime(tip.distanceTo(target))).toBeCloseTo(t,10);
  }
  const camera=new T.PerspectiveCamera(40,16/9,.025,600);
  let last=-Infinity;
  for(let frame=0;frame<.92*60;frame++){
    const sec=contact+frame/60;
    const {tip,dir}=piercePose(sec);
    expect(dir.dot(forward)).toBeCloseTo(1,10);
    const shot=novaLens(sec);
    camera.position.set(...shot.eye);
    camera.lookAt(...shot.target);
    camera.rotateZ(shot.roll);
    camera.fov=shot.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const x=tip.project(camera).x;
    if(last>=1)expect(x).toBeGreaterThanOrEqual(1);
    else expect(x).toBeGreaterThan(last);
    last=x;
  }
  expect(last).toBeGreaterThan(1);
});

it('实际格面先挡住光路，高速束贯出后双端贯通，背壳有净顺向冲量，跳帧不改变残片姿态',()=>{
  const model=new CrustMesh();
  const heights=addCrust(model);
  addColonies(model,heights);
  const {geometry,pieces,atlas,volume}=model.finish();
  const rig=shellRig(pieces);
  const {panel,parcel}=geometry.attributes;
  // 将射线逆变换到每个刚体的格点坐标，按实际提交给渲染器的有向矩形求交。
  function nearest(age:number,source=seat,ray=incident) {
    rig.update(age);
    const rays=pieces.map((_,i)=>{
      const inverse=new T.Quaternion().fromArray(rig.values,i*12).invert();
      const shift=new T.Vector3().fromArray(rig.values,i*12+4);
      return {
        origin:source.clone().sub(shift).applyQuaternion(inverse).toArray(),
        direction:ray.clone().applyQuaternion(inverse).toArray(),
      };
    });
    let distance=Infinity;
    for(let i=0;i<geometry.instanceCount;i++){
      const {origin:p,direction:d}=rays[parcel.getZ(i)];
      const axis=Math.abs(panel.getW(i))-1, u=(axis+1)%3, v=(axis+2)%3;
      if(d[axis]*panel.getW(i)>=0) continue;
      const t=(panel.getComponent(i,axis)-p[axis])/d[axis];
      if(t>=distance)continue;
      if(Math.abs(p[u]+d[u]*t-panel.getComponent(i,u))>parcel.getX(i)/2+1e-7)continue;
      if(Math.abs(p[v]+d[v]*t-panel.getComponent(i,v))>parcel.getY(i)/2+1e-7)continue;
      distance=t;
    }
    return distance;
  }
  const first=contact-rupture;
  expect(nearest(first-1/60)).toBeCloseTo(0,6);
  const halfway=nearest(first+transit/2);
  expect(halfway).toBeGreaterThan(0);
  expect(halfway).toBeLessThan(1.5);
  expect(nearest(0)).toBe(Infinity);
  const state=rig.values.slice();
  // 沿箭路已经打通，仍要防止一整块厚壳沿着摄影机的视线飞，长时间盖住亮口。
  const inverse=viewTilt.clone().invert();
  for(const age of [.2,.3,.4,.5]){
    const eye=new T.Vector3(...novaLens(rupture+age).eye).applyQuaternion(inverse);
    const offset=plasmaAt(age).applyQuaternion(inverse).sub(eye);
    expect(nearest(age,eye,offset.clone().normalize())).toBeGreaterThan(offset.length());
  }
  rig.update(.61);
  let rear=0,front=0;
  for(const [i,part] of pieces.entries()) {
    const moved=part.center.clone().applyQuaternion(new T.Quaternion().fromArray(rig.values,i*12))
      .add(new T.Vector3().fromArray(rig.values,i*12+4)).sub(part.center);
    const impulse=moved.dot(incident)*part.count;
    if(part.center.z<-.48)rear+=impulse;
    if(part.center.z>.48)front+=impulse;
  }
  expect(rear).toBeGreaterThan(Math.abs(front));
  rig.update(0);
  expect(rig.values.every((v,i)=>v===state[i])).toBe(true);
  geometry.dispose();atlas.dispose();volume.dispose();rig.poses.dispose();
});
