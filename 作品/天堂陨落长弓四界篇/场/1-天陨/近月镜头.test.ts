import { expect, it } from 'vitest';
import * as T from 'three';
import { ascentClock, jumpSec } from './高空时标.ts';
import { trajectory, cloudScale } from './升空机位.ts';
import { contact, escapeAge, orbitAt, rupture, spaceCut, target } from './轨道.ts';
import { novaLens } from './月爆机位.ts';
import { centerline, lunarUniforms } from './近月航迹.ts';
import { piercePose } from './贯月航迹.ts';

it('云顶出发后相机沿上升方向出大气层，白闪时对齐天体镜头，此后回到原节拍', () => {
  let height = -Infinity, previous = -Infinity;
  for (let tenth = 0; tenth <= 930; ++tenth) {
    const sec = tenth / 600;
    const clock = ascentClock(sec);
    if (!(clock > previous)) throw new Error('跳时回退');
    previous = clock;
    if (sec < 35 / 60 || sec > jumpSec) continue;
    const lens = trajectory(clock);
    if (lens.eye.y <= height || lens.target.y <= lens.eye.y || lens.tip.y <= lens.eye.y)
      throw new Error('升空镜头有俯冲');
    height = lens.eye.y;
  }
  expect(ascentClock(jumpSec)).toBeCloseTo(spaceCut, 10);
  expect(ascentClock(93 / 60)).toBe(93 / 60);
  expect(ascentClock(rupture)).toBe(rupture);
  expect((trajectory(spaceCut).tip.y - trajectory(spaceCut).eye.y) * cloudScale).toBeGreaterThan(30);
  expect(669 + rupture * 60).toBe(879);
});

it('入轨到接触前，尾迹从实际箭尖连续伸到画外，镜头近裁面之前已经消隐', () => {
  for (let i = Math.round(jumpSec * 60); i / 60 < contact; ++i) {
    const sec = ascentClock(i / 60);
    const lens = novaLens(sec), camera = new T.PerspectiveCamera(lens.fov, 16 / 9, .025, 600);
    camera.position.set(...lens.eye);
    camera.lookAt(...lens.target);
    camera.rotateZ(lens.roll);
    camera.updateMatrixWorld();
    const trail = centerline(sec);
    const first = trail[0];
    expect(first.tip.distanceTo(orbitAt(sec + escapeAge).tip)).toBeLessThan(1e-10);
    const outside = trail.find(p => {
      const q = p.tip.clone().project(camera);
      return Math.max(Math.abs(q.x), Math.abs(q.y)) > 1;
    });
    expect(outside?.energy ?? 0).toBeGreaterThan(.6);
    expect(Math.min(...trail.map(p => p.depth))).toBeGreaterThan(camera.near);
  }
  expect(orbitAt(contact + escapeAge).tip.distanceTo(target)).toBeLessThan(1e-9);
  expect(lunarUniforms(ascentClock(93 / 60)).lunarIncident.value.w).toBe(1);
  expect(lunarUniforms(rupture).lunarIncident.value.w).toBe(0);
  for(let i=0;i<=6;i++){
    const sec=contact+i/60;
    expect(centerline(sec)[0].tip.distanceTo(piercePose(sec).tip)).toBeLessThan(1e-10);
  }
  expect(centerline(rupture).every(p => p.energy === 0)).toBe(true);
});
