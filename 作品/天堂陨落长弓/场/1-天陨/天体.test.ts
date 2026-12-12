import { expect, it } from 'vitest';
import * as T from 'three';
import { contact, escapeAge, flight, groundScale, headOffset, hitAge, orbitAt, speedAt, target } from './轨道.ts';
import { cloudRotation, cloudScale, lunarCenter, path, trajectory } from './升空机位.ts';
import { forward, halfSide, orbitRadius, rupture, satellite, satelliteTilt, shockTurn, solarDistance,
  spaceCut, strikeLens, sunHalf, sunPerspective, sunX, sunY, viewTilt } from './天体.ts';

it('出云后两颗月亮离起点等距，同框时主体的画面尺寸接近', () => {
  const lens = strikeLens(spaceCut);
  const viewer = new T.PerspectiveCamera(lens.fov,16/9,.025,600);
  viewer.position.set(...lens.eye);
  viewer.lookAt(...lens.target);
  viewer.rotateZ(lens.roll);
  viewer.updateMatrixWorld();
  const moon = new T.Vector3(...satellite);
  const launch=new T.Vector3(0,0,orbitRadius);
  expect(launch.distanceTo(moon)).toBeCloseTo(orbitRadius,9);
  expect(viewer.position.length()).toBeLessThan(orbitRadius);
  expect(viewer.position.distanceTo(moon)).toBeLessThan(orbitRadius);
  const size = (center:T.Vector3, tilt:T.Quaternion) => {
    const bounds = new T.Box3();
    for(const x of [-1,1]) for(const y of [-1,1]) for(const z of [-1,1]) {
      const p = new T.Vector3(x,y,z).multiplyScalar(halfSide).applyQuaternion(tilt);
      bounds.expandByPoint(p.add(center).project(viewer));
    }
    return bounds.getSize(new T.Vector3());
  };
  const planet = size(new T.Vector3(),viewTilt);
  const lunar = size(moon,new T.Quaternion().setFromEuler(new T.Euler(...satelliteTilt)));
  expect(Math.abs(lunar.x/planet.x-1)).toBeLessThan(.08);
  expect(Math.abs(lunar.y/planet.y-1)).toBeLessThan(.08);
});

it('从离开大气层到破壳，方形日面的四角始终被母体遮蔽', () => {
  const inverse = viewTilt.clone().invert();
  const plane = new T.Vector3(0,0,-solarDistance);
  let furthest = 0;
  for(let frame=Math.ceil(60*spaceCut);frame<=60*rupture;frame++){
    const eye = new T.Vector3(...strikeLens(frame/60).eye);
    const k = Math.max(.63,1-sunPerspective/eye.distanceTo(plane));
    for(const x of [-1,1]) for(const y of [-1,1]){
      const corner = new T.Vector3((sunX+sunHalf*x)/k,(sunY+sunHalf*y)/k,-solarDistance);
      const p = eye.clone().lerp(corner,eye.z/(eye.z+solarDistance)).applyQuaternion(inverse);
      furthest = Math.max(furthest,Math.abs(p.x),Math.abs(p.y),Math.abs(p.z));
    }
  }
  expect(furthest).toBeLessThan(halfSide);
});

it('两圈压缩波的局部法线平行于母体处的入射方向', () => {
  const normal = new T.Vector3(0,0,1).applyEuler(new T.Euler(...shockTurn));
  expect(normal.dot(forward)).toBeCloseTo(1,12);
});

it('离弦到接触，世界轨迹持续前进，速度沿弧长连续',()=>{
  const first=orbitAt(0);
  expect(first.tip.z).toBeCloseTo(orbitRadius-headOffset/groundScale,10);
  let previous=first.tip;
  for(let i=1;i<=Math.round(hitAge*1000);i++){
    const age=i/1000;
    const {tip}=orbitAt(age);
    const measured=tip.distanceTo(previous)*groundScale*1000;
    expect(Math.abs(measured-speedAt(age-.0005))).toBeLessThan(.01);
    expect(tip.z).toBeLessThan(previous.z);
    previous=tip;
  }
  expect(orbitAt(hitAge).tip.distanceTo(target)).toBeLessThan(1e-9);
  expect(orbitAt(hitAge).dir.dot(forward)).toBeCloseTo(1,12);
  expect(contact+escapeAge).toBeCloseTo(hitAge,12);
});

it('大气与星空的交接共用世界位置、朝向、亮区长度和相机',()=>{
  const axis=path.clone().applyQuaternion(cloudRotation);
  const right=axis.clone().cross(new T.Vector3(0,1,0)).normalize();
  const up=right.clone().cross(axis);
  const basis=new T.Matrix4().makeBasis(right,up,axis.clone().negate());
  const world=(v:T.Vector3)=>v.clone().applyMatrix4(basis).multiplyScalar(groundScale).add(lunarCenter);
  const cloud=(v:T.Vector3)=>v.clone().applyQuaternion(cloudRotation).multiplyScalar(cloudScale);
  const air=trajectory(spaceCut),space=orbitAt(spaceCut+escapeAge),lens=strikeLens(spaceCut);
  expect(world(space.tip).distanceTo(cloud(air.tip))).toBeLessThan(1e-8);
  expect(world(new T.Vector3(...lens.eye)).distanceTo(cloud(air.eye))).toBeLessThan(1e-8);
  expect(air.target.clone().sub(air.eye).normalize().dot(path)).toBeCloseTo(1,10);
  expect(air.scale*cloudScale).toBeCloseTo(space.scale*groundScale,10);
  expect(air.roll).toBeCloseTo(lens.roll,10);
  expect(air.fov).toBeCloseTo(lens.fov,10);
  expect(flight(spaceCut+escapeAge)).toBeGreaterThan(500);
});
