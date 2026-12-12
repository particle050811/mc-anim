import { expect, it } from 'vitest';
import * as T from 'three';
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
  expect(viewer.position.distanceTo(moon)).toBeCloseTo(orbitRadius,9);
  expect(viewer.position.length()).toBeCloseTo(orbitRadius,9);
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
