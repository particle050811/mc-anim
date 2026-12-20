import { expect, it } from 'vitest';
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { anchor, domainView, shots } from '../../场/1-天陨/地形.ts';
import { daybreakStart, novaBearing } from '../../场/1-天陨/耀变.ts';
import { fallenField, outerRange } from './坠岛来源.ts';
import { flights, airPose, positionAt } from './云下航线.ts';
import { looseStones, shed } from './断檐剥落.ts';

const { bodies, attributes } = fallenField();
const tracks = flights(bodies);
const chips = looseStones(tracks, attributes);

it('远山按上一镜的断板取岩量，近处檐角归属变化前后没有重复出块', () => {
  const rim = bodies.filter(b => b.remote && b.range >= outerRange);
  expect(new Set(rim.map(b => b.key)).size).toBe(rim.length);
  expect(rim.reduce((sum, b) => sum + b.mass, 0)).toBe(363425024);
  const { site, extent } = attributes;
  const detached = new Set<number>();
  for (const [i, body] of bodies.entries()) {
    let volume = 0;
    for (let k = body.first * 4; k < body.end * 4; k += 4) {
      const id = site[k + 3];
      if (id !== i) {
        if (chips[id - tracks.length]?.carrier !== i) throw Error('檐角脱离了不相干的岩板');
        detached.add(id);
      }
      volume += extent[k] * extent[k + 1] * extent[k + 2];
    }
    if (!body.remote) expect(volume).toBeCloseTo(body.mass, 4);
  }
  expect(detached.size).toBe(chips.length);
  expect(new Set(chips.map(c => c.carrier)).size).toBe(8);
});

it('同截图时刻的近处两翼都有大块，极远处的实体保留角宽，退出时不残留', () => {
  const camera = new PerspectiveCamera();
  const elapsed = 92 / 60;
  domainView('earth', daybreakStart + elapsed).place(camera, 16 / 9);
  camera.position.sub(new Vector3(...anchor('earth')));
  camera.updateMatrixWorld();
  const wings = new Set<number>();
  let far = 0, atEnd = 0;
  const last = new Vector3(...shots('earth', daybreakStart + 269 / 60).eye);
  for (const track of tracks) {
    if (airPose(track, 269 / 60, last)) atEnd++;
    const pose = airPose(track, elapsed, camera.position);
    if (!pose) continue;
    const { position, depth, width, distance } = pose;
    const p = position.clone().lerp(camera.position, 1 - depth).project(camera);
    if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) > 1) continue;
    if (distance < 750 && width > 12) wings.add(Math.sign(p.x));
    if (distance >= 5000 && width / distance > .004) {
      const original = position.clone().project(camera);
      if (Math.hypot(p.x - original.x, p.y - original.y) > 1e-8) throw Error('远处断板投影偏移');
      far++;
    }
  }
  expect(wings.size).toBe(2);
  expect(far).toBeGreaterThan(0);
  expect(atEnd).toBe(0);
});

it('檐角剥离时连续继承位置和切向速度，独立跳帧到分离之后也一致', () => {
  const chip = chips.find(p => p.at > 1 && p.at < 1.7)!;
  const parent = tracks[chip.carrier];
  const center = (t: number) => {
    const orientation = new Quaternion().setFromAxisAngle(parent.axis, (t - parent.t) * parent.spin).multiply(parent.tilt);
    return chip.center.clone().applyQuaternion(orientation).add(positionAt(parent, t));
  };
  expect(center(chip.at).distanceTo(chip.origin)).toBeLessThan(1e-6);
  const delta = .0001;
  const v = center(chip.at + delta).sub(center(chip.at - delta)).multiplyScalar(.5 / delta);
  expect(v.distanceTo(chip.velocity)).toBeLessThan(.0001);
  const data = new Float32Array(16 * (tracks.length + chips.length));
  function after(t: number) {
    const eye = new Vector3(...shots('earth', daybreakStart + t).eye);
    shed(chips, tracks, t, eye, data, []);
    const i = 16 * (tracks.length + chips.indexOf(chip));
    return data.slice(i, i + 16);
  }
  const reference = after(chip.at + .16);
  expect(reference[3]).toBeGreaterThan(0);
  after(4.4);
  expect(after(chip.at + .16)).toEqual(reference);
});

it('日面露出时保留血月残片所在的视线，不再罩上一层新岛块', () => {
  const sun = new Vector3(...novaBearing).normalize();
  for (let frame = 92; frame <= 226; frame += 2) {
    const t = frame / 60;
    const eye = new Vector3(...shots('earth', daybreakStart + t).eye);
    for (const track of tracks) {
      const pose = airPose(track, t, eye);
      if (!pose) continue;
      const ray = pose.position.sub(eye);
      const projection = ray.dot(sun);
      if (projection > 0 && ray.addScaledVector(sun, -projection).length() < pose.width * .5) {
        throw Error('新增残骸挡住日心，段内帧 ' + frame);
      }
    }
  }
});
