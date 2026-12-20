import { expect, it } from 'vitest';
import * as T from 'three';
import { rad } from '@engine/core/数学.ts';
import { airClock, airLimit, airSeconds, arrivalRadius, arrivalSeconds, arrivalSpeed, cloudEnd, cloudTime,
  contact, cutAge, escapeAge, exitSpeed, flight, groundScale, headOffset, hitAge, impactSeconds, impactSpeed,
  moonMeters, omittedSeconds, orbitAt, physicalOrbit, range, speedAt, storyClock, target, worldDistance, worldSpeed } from './轨道.ts';
import { cloudRotation, cloudScale, lunarCenter, path, tipAt, trajectory } from './升空机位.ts';
import { eclipseScale, forward, halfSide, moonSide, orbitRadius, rupture, satellite, shockTurn, solarDistance,
  solarMeters, spaceCut, strikeLens, sunHalf, sunX, sunY, viewTilt } from './天体.ts';
import { lunarAttitude, novaLens } from './月爆机位.ts';

const start=new T.Vector3(0,0,orbitRadius);
const axis=path.clone().applyQuaternion(cloudRotation);
const right=axis.clone().cross(new T.Vector3(0,1,0)).normalize();
const up=right.clone().cross(axis);
const turn=new T.Matrix4().makeBasis(right,up,axis.clone().negate());
const toOrbit=(v:T.Vector3)=>v.clone().applyQuaternion(cloudRotation).multiplyScalar(cloudScale)
  .sub(lunarCenter).applyMatrix4(turn.clone().invert()).divideScalar(groundScale);

it('按边长定义真实月体，双月与地面发射点等距，固定日面按 1919 角秒投影',()=>{
  expect(moonMeters).toBe(3_474_000);
  expect(moonSide*groundScale).toBeCloseTo(moonMeters,6);
  expect(range).toBe(384_400_000);
  expect(start.length()*groundScale).toBeCloseTo(range,5);
  expect(start.distanceTo(new T.Vector3(...satellite))*groundScale).toBeCloseTo(range,5);
  expect((orbitRadius+solarDistance)*groundScale).toBeCloseTo(solarMeters,3);
  expect(2*Math.atan(sunHalf/(orbitRadius+solarDistance))).toBeCloseTo(rad(1919/3600),12);
  expect(2*Math.atan(halfSide/orbitRadius)).toBeLessThan(rad(1919/3600));
});

it('沿地面到月心的主轴，封闭外层完全遮住固定方日的四角，主壳尺寸不随相机改变',()=>{
  const inverse=viewTilt.clone().invert();
  const box=new T.Box3().setFromCenterAndSize(new T.Vector3(),new T.Vector3().setScalar(moonSide*eclipseScale));
  const corners=[-1,1].flatMap(x=>[-1,1].map(y=>
    new T.Vector3(sunX+x*sunHalf,sunY+y*sunHalf,-solarDistance).applyQuaternion(inverse)));
  const covered=(eye:T.Vector3)=>{
    const source=eye.clone().applyQuaternion(inverse);
    return corners.every(corner=>new T.Ray(source,corner.clone().sub(source).normalize()).intersectsBox(box));
  };
  // 地面横摇范围只占数格，用更大的相机包围盒八角另作校验。
  for(const x of [-300,300])for(const y of [-300,300])for(const z of [-300,300]){
    expect(covered(start.clone().addScaledVector(new T.Vector3(x,y,z),1/groundScale))).toBe(true);
  }
  for(let i=0;i<=Math.round(rupture*60);i++){
    const sec=i/60;
    const eye=sec<spaceCut?toOrbit(trajectory(sec).eye):new T.Vector3(...strikeLens(sec).eye);
    expect(covered(eye)).toBe(true);
  }
  expect(covered(toOrbit(trajectory(spaceCut).eye))).toBe(true);
});

it('侧拍移出月影时方日只露出一次，接回星图时相机已经回到主轴镜头',()=>{
  const box=new T.Box3().setFromCenterAndSize(new T.Vector3(),new T.Vector3().setScalar(moonSide*eclipseScale));
  const corners=[-1,1].flatMap(x=>[-1,1].map(y=>new T.Vector3(sunX+x*sunHalf,sunY+y*sunHalf,-solarDistance)));
  let visible=0;
  for(let i=Math.ceil(spaceCut*60);i<=rupture*60;i++){
    const sec=i/60;
    const inverse=lunarAttitude(sec).invert();
    const eye=new T.Vector3(...novaLens(sec).eye).applyQuaternion(inverse);
    const count=corners.filter(p=>!new T.Ray(eye,p.clone().applyQuaternion(inverse).sub(eye).normalize()).intersectsBox(box)).length;
    if(sec<contact-.5) expect(count).toBe(0);
    if(sec>contact) expect(count).toBe(4);
    expect(count).toBeGreaterThanOrEqual(visible);
    visible=count;
  }
  for(let i=0;i<=30;i++){
    const sec=rupture+2.02+i/60;
    expect(novaLens(sec)).toEqual(strikeLens(sec));
  }
});

it('云口不加速播放，实时时钟持续加速，跨过真实的十万米高度后才省略航程',()=>{
  expect(cloudTime(.5)).toBe(.5);
  expect(airClock(escapeAge+cloudEnd)).toBeCloseTo(escapeAge+cloudEnd,12);
  expect(speedAt(escapeAge)).toBeCloseTo(389,9);
  expect(airClock(cutAge)).toBeCloseTo(airSeconds,10);
  expect(worldDistance(airSeconds)).toBeCloseTo(airLimit,5);
  expect(worldSpeed(airSeconds)).toBeCloseTo(exitSpeed,6);
  expect(storyClock(cutAge)-airClock(cutAge)).toBeCloseTo(omittedSeconds,9);
  expect(storyClock(hitAge)).toBeCloseTo(impactSeconds,9);
  expect(worldSpeed(arrivalSeconds)).toBeCloseTo(arrivalSpeed,6);
  expect(worldSpeed(impactSeconds)).toBeCloseTo(impactSpeed,6);
  let speed=389;
  for(let i=1;i<=2000;i++){
    const t=impactSeconds*i/2000;
    expect(worldSpeed(t)).toBeGreaterThanOrEqual(speed);
    speed=worldSpeed(t);
  }
  expect(orbitAt(hitAge).tip.distanceTo(target)).toBeLessThan(1e-9);
  expect(physicalOrbit(impactSeconds).dir.dot(forward)).toBeCloseTo(1,12);
});

it('地面与升空共用离弦位置，闪白前后光团方向、投影位置和张角一致，近月以一条边的正视角为 20 度',()=>{
  const z=orbitRadius-(headOffset+flight(escapeAge))/groundScale;
  expect(toOrbit(tipAt(0)).distanceTo(new T.Vector3(0,0,z))).toBeLessThan(1e-10);
  const air=trajectory(spaceCut),lens=strikeLens(spaceCut),space=orbitAt(cutAge);
  const eye=new T.Vector3(...lens.eye);
  expect(eye.length()).toBeCloseTo(arrivalRadius,10);
  expect(2*Math.atan(halfSide/eye.length())).toBeCloseTo(rad(20),12);
  expect(space.dir.z).toBeCloseTo(-1,12);
  expect(air.target.clone().sub(air.eye).normalize().dot(path)).toBeCloseTo(1,10);
  const ray=air.tip.clone().sub(air.eye).applyQuaternion(cloudRotation).applyMatrix4(turn.clone().invert());
  expect(ray.clone().normalize().dot(space.tip.clone().sub(eye).normalize())).toBeCloseTo(1,11);
  expect(air.scale/ray.length()).toBeCloseTo(space.scale/eye.distanceTo(space.tip),10);
  expect(air.fov).toBeCloseTo(lens.fov,10);
  expect(air.roll).toBeCloseTo(lens.roll,10);
  expect(contact+escapeAge).toBeCloseTo(hitAge,10);
});

it('两圈压缩波的局部法线平行于母体处的入射方向',()=>{
  const normal=new T.Vector3(0,0,1).applyEuler(new T.Euler(...shockTurn));
  expect(normal.dot(forward)).toBeCloseTo(1,12);
});

it('闪白过后光点从月壳之外进入，逐帧靠近原命中点，不能再从轮廓上倒退出去',()=>{
  const box=new T.Box3().setFromCenterAndSize(new T.Vector3(),new T.Vector3().setScalar(moonSide*eclipseScale));
  let previous=Infinity;
  let overFace=false;
  for(let frame=Math.round(spaceCut*60);frame<contact*60;frame++){
    const sec=frame/60;
    const lens=novaLens(sec);
    const inverse=lunarAttitude(sec).invert();
    const camera=new T.PerspectiveCamera(lens.fov,16/9,.025,600);
    camera.position.set(...lens.eye);
    camera.lookAt(...lens.target);
    camera.rotateZ(lens.roll);
    camera.updateMatrixWorld();
    const tip=orbitAt(sec+escapeAge).tip;
    const p=tip.clone().project(camera);
    const q=target.clone().project(camera);
    const gap=Math.hypot((p.x-q.x)*1920,(p.y-q.y)*1080);
    expect(gap).toBeLessThan(previous);
    previous=gap;
    const direction=tip.sub(camera.position).normalize().applyQuaternion(inverse);
    const overlap=new T.Ray(camera.position.clone().applyQuaternion(inverse),direction).intersectsBox(box);
    if(sec<contact-1)expect(overlap).toBe(false);
    if(overFace)expect(overlap).toBe(true);
    overFace=overlap;
  }
  expect(overFace).toBe(true);
});
