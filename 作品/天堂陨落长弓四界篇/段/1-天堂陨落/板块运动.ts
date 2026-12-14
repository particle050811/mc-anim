// 贯穿线上的岩心被向下带走。孔缘块先由母板带动，随后保留母板的平动和自转切速。
// 和吞日者的解体一样用绝对时间求姿态，重力按从母板起动算起，二次松脱不重置落速。
import * as T from 'three';
import { smoothstep } from '@engine/core/数学.ts';
import { cutTime, scars } from '../../场/1-天陨/地壳.ts';
import { cells, rockAt, type Rock } from './岩层切分.ts';

const { sin, cos, exp, max, hypot } = Math;
const integrate = (t: number, rise: number) => t + rise * Math.expm1(-t / rise);

function impulse(block: Rock, plate: boolean) {
  const { center, strike, seed } = block;
  const x = center.x - strike.x, z = center.z - strike.z;
  const d = hypot(x, z), depth = max(0, strike.y - center.y), phi = Math.atan2(z, x);
  const bulk = smoothstep(1.1, 6.5, Math.cbrt(block.count));
  const through = 1 - smoothstep(3 + .09 * depth, 10 + .14 * depth, d);
  const entrance = 1 - smoothstep(1.5, 6.5, depth);
  const bottom = smoothstep(16, 35, depth);
  const jet = through * (1 - entrance);
  const ripple = .54 * sin(3 * phi + .25) + .31 * cos(7 * phi + .3) + .15 * sin(4 * phi - .071 * depth);
  // 最后七格主箭已经转直。深度沿用触地速度 340 格/秒，横向沿用实测破口时钟。
  // 凹岸的质心可能落进掩模外的空隙，这时用实体格实际受击时间的质量加权平均。
  const at = cutTime('sky', center.x, center.z);
  const arrival = Number.isFinite(at) ? at : block.arrival;
  const onset = strike.at + hypot(max(0, arrival - strike.at), depth / 340) + .012 * seed + .005 * bulk;
  const side = new T.Vector3(-sin(phi), 0, cos(phi));
  const up = entrance * (23 + seed * 22) + 6 + 25 * ripple - 37 * bottom - jet * (107 + 59 * seed);
  const outward = (47 + 22 * seed + 21 * ripple - 11 * bulk) * (1 - .48 * jet);
  const velocity = new T.Vector3(cos(phi) * outward, up, sin(phi) * outward)
    .addScaledVector(side, 9 * ripple + 10 * (seed - .5));
  const axis = side.multiplyScalar(.72 + seed * .36)
    .addScaledVector(new T.Vector3(sin(seed * 18), cos(seed * 39), sin(seed * 21)), .8).normalize();
  const spin = (.7 + seed * .91) * (1.41 + 4.11 * (1 - bulk) + through * 2.09) * (seed < .29 ? -1 : 1);
  const rise = plate ? .039 : .011 + .02 * bulk;
  return { center, axis, velocity, spin, rise, onset, bulk };
}

function fracturePlan(pieces: Rock[]) {
  const plates = cells(14.8, 7), large = cells(23.5, 8);
  const families = new Map(scars('sky').map(strike => [strike, new Map<number, Rock>()]));
  const parents = pieces.map(p => {
    const x = p.center.x - p.strike.x, y = p.center.y - p.strike.y, z = p.center.z - p.strike.z;
    const r = hypot(x, z);
    if (r < 13 - y * .065) return null;
    const id = (r < 54 ? plates : large)(x + sin(z * .14), y + cos(x * .17), z + sin(y * .13));
    const groups = families.get(p.strike)!;
    let group = groups.get(id);
    if (!group) { group = rockAt(id, p.strike); groups.set(id, group); }
    group.count += p.count;
    group.center.addScaledVector(p.center, p.count);
    group.arrival += p.arrival * p.count;
    return group;
  });
  const carriers = new Map<Rock, ReturnType<typeof impulse>>();
  for (const groups of families.values()) for (const group of groups.values()) {
    group.center.divideScalar(group.count);
    group.arrival /= group.count;
    carriers.set(group, impulse(group, true));
  }
  return pieces.map((piece, i) => {
    const own = impulse(piece, false), parent = parents[i];
    const { center, seed } = piece;
    const body = parent ? carriers.get(parent)! : own;
    const bulk = own.bulk;
    if (!parent) return { center, seed, bulk, body, release: null };
    const wait = .059 + .244 * seed ** 2 + .07 * bulk;
    const speed = body.spin * (1 - exp(-wait / body.rise));
    const turn = new T.Quaternion().setFromAxisAngle(body.axis, body.spin * integrate(wait, body.rise));
    const atBreak = center.clone().sub(body.center).applyQuaternion(turn);
    const kick = own.velocity.clone().sub(body.velocity).multiplyScalar(.63).addScaledVector(atBreak, 1.04);
    const tangent = body.axis.clone().cross(atBreak).multiplyScalar(speed);
    const release = { wait, speed, turn, atBreak, kick, tangent, own };
    return { center, seed, bulk, body, release };
  });
}

// 每块两列姿态、一列时钟。纹理横排 128 块，同一岩块内的所有材质取同一四元数。
export function islandRig(pieces: Rock[]) {
  const tracks = fracturePlan(pieces);
  const width = 384, height = Math.ceil(tracks.length / 128);
  const data = new Float32Array(width * height * 4);
  const poses = new T.DataTexture(data, width, height, T.RGBAFormat, T.FloatType);
  const rotation = new T.Quaternion(), parentTurn = new T.Quaternion(), shift = new T.Vector3();
  const rotationVector = new T.Vector3();
  function update(sec: number) {
    for (let i = 0; i < tracks.length; i++) {
      const { center, seed, bulk, body, release } = tracks[i];
      const { axis, spin, velocity, onset, rise } = body;
      const t = max(0, sec - onset), travel = integrate(t, rise);
      const offset = i * 12;
      if (!release || t <= release.wait) {
        rotation.setFromAxisAngle(axis, spin * travel);
        shift.copy(body.center).applyQuaternion(rotation).negate().add(body.center);
      } else {
        const { wait, speed, turn, atBreak, kick, tangent, own } = release;
        const after = t - wait, loose = integrate(after, .028);
        parentTurn.setFromAxisAngle(axis, speed * (after - loose));
        rotation.setFromAxisAngle(own.axis, own.spin * loose).multiply(parentTurn).multiply(turn);
        shift.copy(center).applyQuaternion(rotation).negate().add(body.center).add(atBreak)
          .addScaledVector(tangent, after).addScaledVector(kick, loose);
      }
      shift.addScaledVector(velocity, travel);
      shift.y -= 31 * t * t;
      const erosion = smoothstep(.24 + .32 * bulk + .15 * seed, 1.01 + bulk * .27 + .15 * seed, t);
      // 烧蚀绕碎块自身的质心收缩。补偿缩放引起的偏移，不能把整块拉回世界原点。
      if (erosion > 0) shift.addScaledVector(rotationVector.copy(center).applyQuaternion(rotation), erosion);
      rotation.toArray(data, offset);
      shift.toArray(data, offset + 4);
      data[offset + 7] = 1 - erosion;
      data[offset + 8] = sec - onset;
      data[offset + 9] = (.32 + .68 * seed) * exp(-(11 - 3 * bulk) * t);
    }
    poses.needsUpdate = true;
  }
  return { poses, data, update };
}
