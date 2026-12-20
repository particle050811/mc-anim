import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { shots } from '../../场/1-天陨/地形.ts';
import { reentries } from '../../场/1-天陨/再入航迹.ts';
import { islandArt } from '../../场/1-天陨/天境方块.ts';
import { geometryOf } from '../../场/1-天陨/天境群岛.tsx';
import { afterDay, daybreakStart, novaBearing, returnLight } from '../../场/1-天陨/耀变.ts';
import { FireTrails, type Wake } from '../../场/1-天陨/气焰.tsx';
import { fallenField } from './坠岛来源.ts';
import { flights, airPose, positionAt } from './云下航线.ts';
import { looseStones, shed } from './断檐剥落.ts';
import { overhangs } from './檐下遮蔽.ts';
import { vertex, fragment } from './岩体受热.ts';

function build() {
  const { bodies, attributes } = fallenField();
  const tracks = flights(bodies);
  const chips = looseStones(tracks, attributes);
  const tiles = islandArt();
  const shading = overhangs(tracks, attributes);
  const data = new Float32Array(512 * Math.ceil((tracks.length + chips.length) / 128) * 4);
  const poses = new T.DataTexture(data, 512, data.length / 2048, T.RGBAFormat, T.FloatType);
  const day = { value: 0 }, flare = { value: 0 };
  const source = new T.Vector3(...novaBearing).normalize();
  const firefalls = reentries.flatMap(t => t.hit ? [new T.Vector4(...t.hit, t.at)] : []);
  const time = { value: 0 };
  const material = new T.ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment,
    uniforms: {
      tiles: { value: tiles }, poses: { value: poses }, day, flare, sun: { value: source },
      firefalls: { value: firefalls }, time, ...shading.uniforms,
    },
  });
  const geometry = geometryOf(attributes);
  const rock = new T.Mesh(geometry, material);
  rock.frustumCulled = false;
  const velocity = new T.Vector3();
  const shift = new T.Vector3();
  const eye = new T.Vector3();
  const random = mulberry32(934403);
  const flecks = Array.from({ length: 53 }, () => ({
    phase: random(), theta: random() * Math.PI * 2, speed: 1.4 + .95 * random(),
    weight: random() ** 2, radius: .34 + random() * .4,
  }));
  const limit = tracks.length + tracks.filter(t => t.close).length * 3;
  function advance(elapsed: number) {
    const sec = daybreakStart + elapsed;
    eye.set(...shots('earth', sec).eye);
    time.value = sec;
    day.value = afterDay(sec);
    flare.value = returnLight(sec);
    const wakes: Wake[] = [], sparks: GlowItem[] = [];
    const arc = new T.Quaternion();
    for (let i = 0; i < tracks.length; i++) {
      const track = tracks[i], k = i * 16;
      const pose = airPose(track, elapsed, eye);
      if (!pose) { data[k + 3] = 0; continue; }
      const { position, tilt, scale, distance, depth, energy, width } = pose;
      velocity.copy(track.speed);
      velocity.y -= 32 * (elapsed - track.t);
      velocity.normalize();
      shift.copy(position).lerp(eye, 1 - depth);
      shift.toArray(data, k);
      data[k + 3] = depth * scale;
      tilt.toArray(data, k + 4);
      velocity.toArray(data, k + 8);
      data[k + 11] = distance;
      data[k + 12] = energy;
      data[k + 13] = shading.slots[i];
      data[k + 14] = track.body.radius;
      data[k + 15] = track.seed;

      // 烟根随岩角转动，尾部取同一岩块稍早走过的弧线。中远景只给角宽足够的岩块画尾迹。
      const near = track.close;
      const detail = smoothstep(.0016, .0058, width / distance);
      const brightness = energy * detail * Math.exp(-.00031 * distance);
      if (brightness < .014) continue;
      for (let j = 0; j < (near ? 4 : 1); j++) {
        const seed = (track.seed * 173 + j * .614) % 1;
        const a = new T.Vector3(Math.cos(39 * seed), .18, Math.sin(39 * seed));
        a.applyQuaternion(tilt).multiplyScalar(width * (j ? .57 : .08));
        const head = a.clone().multiplyScalar(depth).add(shift);
        const lag = track.span * (j ? .44 + seed * .58 : 1);
        const tail = positionAt(track, elapsed - lag);
        a.applyQuaternion(arc.setFromAxisAngle(track.axis, -lag * track.spin));
        tail.addScaledVector(a, 1.53).lerp(eye, 1 - depth);
        wakes.push({ head: head.toArray(), end: tail.toArray(), width: width * depth * (j ? .51 : 1.08),
          seed, opacity: brightness * (near ? .81 : .63), heat: .66 + .29 * seed });
      }
      const sparksGain = smoothstep(.19, .39, brightness);
      if (!sparksGain) continue;
      const count = near ? 23 : 3;
      for (let j = 0; j < count; j++) {
        const fleck = flecks[(i + j) % flecks.length];
        const seed = fleck.weight;
        const theta = track.seed * 11 + fleck.theta;
        const age = (elapsed * fleck.speed + fleck.phase + track.seed) % 1;
        const delta = track.span * age;
        const center = positionAt(track, elapsed - delta);
        const size = width * (fleck.radius + .79 * age);
        center.x += size * Math.cos(theta);
        center.z += size * Math.sin(theta);
        center.lerp(eye, 1 - depth);
        const past = center.clone().addScaledVector(velocity, -(1.6 + 4.3 * seed) * depth);
        sparks.push({ a: center.toArray(), b: past.toArray(), w: (.23 + .37 * seed) * depth,
          color: [3.67, .96, .14], alpha: brightness * sparksGain * smoothstep(0, .11, age) * (1 - age), hot: .31 });
      }
    }
    shed(chips, tracks, elapsed, eye, data, sparks);
    poses.needsUpdate = true;
    return { wakes, sparks };
  }
  return { rock, limit, advance, dispose() { geometry.dispose(); material.dispose(); tiles.dispose(); poses.dispose(); shading.map.dispose(); } };
}

export function FallingIsles({ elapsed }: { elapsed: number }) {
  const field = useMemo(build, []);
  useEffect(() => () => field.dispose(), [field]);
  const { wakes, sparks } = field.advance(elapsed);
  return <>
    <primitive object={field.rock} dispose={null}/>
    <FireTrails sec={daybreakStart + elapsed} wakes={wakes} limit={field.limit}/>
    <GlowQuads items={sparks} nearFade={[6, 26]} renderOrder={7}/>
  </>;
}
