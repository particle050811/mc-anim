// 从近掠的实物盒剥下砖石，保持贴图和方块格距。分离前共用母板矩阵，脱离时保留角速度产生的切向速度。
import { Quaternion, Vector3 } from 'three';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import type { fallenField } from './坠岛来源.ts';
import { positionAt, type Airborne } from './云下航线.ts';

type Surface = ReturnType<typeof fallenField>['attributes'];
type Chip = {
  carrier: number;
  center: Vector3;
  at: number;
  origin: Vector3;
  rotation: Quaternion;
  axis: Vector3;
  spin: number;
  velocity: Vector3;
  gust: Vector3;
  span: number;
  seed: number;
};

export function looseStones(tracks: Airborne[], { site, extent }: Surface) {
  const out: Chip[] = [];
  tracks.forEach((track, carrier) => {
    if (!track.close) return;
    const { first, end, radius, masonry } = track.body;
    const pieces = new Map<number, number[]>();
    const cell = masonry ? 3 : 5;
    for (let i = first * 4; i < end * 4; i += 4) {
      const [x, y, z] = [site[i], site[i + 1], site[i + 2]];
      if (Math.hypot(x, y, z) < radius * .54) continue;
      const dims = [extent[i], extent[i + 1], extent[i + 2]].sort((a, b) => b - a);
      if (dims[0] > 6 || dims[0] >= 4 * dims[1]) continue;
      const key = Math.floor(x / cell) * 4096 + Math.floor(y / cell) * 64 + Math.floor(z / cell);
      let indices = pieces.get(key);
      if (!indices) pieces.set(key, indices = []);
      indices.push(i);
    }

    for (const [key, indices] of pieces) {
      const rng = mulberry32(key * 763 + track.body.key * 2);
      if (rng() > (masonry ? .46 : .36)) continue;
      const center = new Vector3();
      let mass = 0;
      for (const i of indices) {
        const volume = extent[i] * extent[i + 1] * extent[i + 2];
        center.x += site[i] * volume; center.y += site[i + 1] * volume; center.z += site[i + 2] * volume;
        mass += volume;
      }
      center.divideScalar(mass);
      const seed = rng(), at = track.t - .62 + .77 * seed;
      const dt = at - track.t;
      const rotation = new Quaternion().setFromAxisAngle(track.axis, dt * track.spin).multiply(track.tilt);
      const arm = center.clone().applyQuaternion(rotation);
      const origin = positionAt(track, at).add(arm);
      const velocity = track.speed.clone().addScaledVector(track.axis.clone().cross(arm), track.spin);
      velocity.y -= 32 * dt;
      const axis = new Vector3(rng() - .5, rng() - .5, rng() - .5).normalize();
      const width = Math.cbrt(mass);
      // 低惯量碎石更早被气流甩进尾焰，弹出速度从零起步，不能在第一帧跳离断口。
      const gust = arm.normalize().multiplyScalar(12 + 28 * rng()).addScaledVector(axis, 18)
        .addScaledVector(track.speed, -(.21 + rng() * .49) / Math.sqrt(width));
      for (const i of indices) site[i + 3] = tracks.length + out.length;
      out.push({ carrier, center, at, origin, rotation, axis, velocity, gust, seed,
        span: .53 + .27 * rng() + .055 * width, spin: (5 + 8 * rng()) / width });
    }
  });
  return out;
}

export function shed(chips: Chip[], tracks: Airborne[], elapsed: number, eye: Vector3, data: Float32Array, sparks: GlowItem[]) {
  const orientation = new Quaternion(), inherited = new Quaternion();
  const offset = new Vector3(), center = new Vector3();
  chips.forEach((piece, index) => {
    const track = tracks[piece.carrier], k = 16 * (tracks.length + index);
    const t = elapsed - piece.at;
    if (t <= 0) {
      data.copyWithin(k, piece.carrier * 16, piece.carrier * 16 + 16);
      return;
    }
    if (t >= piece.span) { data[k + 3] = 0; return; }
    const ramp = t + .067 * Math.expm1(-t / .067);
    inherited.setFromAxisAngle(track.axis, (t - ramp) * track.spin);
    orientation.setFromAxisAngle(piece.axis, ramp * piece.spin).multiply(inherited).multiply(piece.rotation);
    center.copy(piece.origin).addScaledVector(piece.velocity, t).addScaledVector(piece.gust, ramp);
    center.y -= 16 * t * t;
    const scale = (1 - smoothstep(.54, 1, t / piece.span)) * smoothstep(60, 100, center.y);
    if (!scale) { data[k + 3] = 0; return; }
    // 共享的顶点仍相对原岛心。先扣去旋转后的力臂，使小块绕自己的质心转动。
    offset.copy(piece.center).applyQuaternion(orientation).multiplyScalar(-scale).add(center).toArray(data, k);
    data[k + 3] = scale;
    orientation.toArray(data, k + 4);
    offset.copy(piece.velocity).addScaledVector(piece.gust, 1 - Math.exp(-t / .067));
    offset.y -= 32 * t;
    offset.normalize().toArray(data, k + 8);
    data[k + 11] = center.distanceTo(eye);
    data[k + 12] = track.heat + .54 * smoothstep(0, .18, t);
    data[k + 13] = 0;
    data[k + 14] = track.body.radius;
    data[k + 15] = track.seed;
    const hot = smoothstep(.02, .23, t) * scale;
    if (hot > .05) sparks.push({
      a: center.toArray(), b: offset.multiplyScalar(-1.1 - 3.9 * piece.seed).add(center).toArray(),
      w: .11 + .15 * piece.seed, color: [3.2, .63, .04], alpha: hot * .69,
    });
  });
}
