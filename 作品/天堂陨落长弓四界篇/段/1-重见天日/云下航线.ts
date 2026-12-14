// 从林地仰拍，时间从切回主世界起算。轨迹由天境切出时的板位、线速度和角速度起步。
// 大气层间的高度与横风按镜头编排，另保留四处实测撞地。其余岩块掠出画面、烧蚀或沉入山后。
import { Euler, Quaternion, Vector3 } from 'three';
import { clamp01, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { slabPoint } from '../../场/1-天陨/天境光雨.tsx';
import { novaBearing } from '../../场/1-天陨/耀变.ts';
import { outerRange, type Shelf } from './坠岛来源.ts';

const { sin, cos, cbrt, floor, max, min } = Math;
const up = new Vector3(0, 1, 0);
const bearing = new Quaternion().setFromAxisAngle(up, Math.PI / 2 - .60);
const cloudGate = new Vector3(190, 0, -265);
const exitTime = 5.35;
const sun = new Vector3(...novaBearing).normalize();
const right = sun.clone().cross(up).normalize();
const rise = right.clone().cross(sun);
const valley = new Vector3(209, 122, -267);

// 以山谷为观察点，解弹道穿过日心仰角的时间。日出时经过的岩块在入云处随横风侧移一次。
// 保持后续自由落体，不按当前屏幕位置逐帧避让，否则镜头横摇时碎石会跟着转弯。
function partAtDawn(point: Vector3, speed: Vector3, radius: number, seed: number) {
  const start = point.clone().sub(valley);
  const a = 16 * rise.y, b = speed.dot(rise), c = start.dot(rise);
  if (c <= 0) return;
  const t = (b + Math.sqrt(b * b + 4 * a * c)) / (2 * a);
  if (t < 1.18 || t > 3.8) return;
  const cross = start.addScaledVector(speed, t);
  cross.y -= 16 * t * t;
  const depth = cross.dot(sun), x = cross.dot(right);
  // 太阳贴图中央八格宽在 100 格外占 15 格，再给翻转的岩角和随风的烟尾留出空间。
  const gap = depth * .096 + radius;
  if (depth > 0 && Math.abs(x) < gap) {
    point.addScaledVector(right, (x < 0 ? -1 : 1) * (gap * (1 + .55 * seed) - Math.abs(x)));
  }
}
type Pass = { t: number; point: V3; speed: V3; tilt: V3; spin: number };

// 两翼依次掠过的是实地断崖、铜墙和银殿的另半座。用天境母板的世界坐标挑选，取其中仍连着的最大块。
// 位姿以林地局部坐标给出，靠近地面之前从镜头两侧穿出，留出中间的月壳与方日。
const passes = new Map<number, Pass>();
function pass(x: number, z: number, t: number, point: V3, speed: V3, tilt: V3, spin: number) {
  passes.set(x * 16384 + z, { t, point, speed, tilt, spin });
}
pass(-98.5, 296.5, .14, [173, 329, 92], [288, -237, -176], [.26, .52, -.39], 1.28);
pass(-466.5, -7.5, .50, [-45, 267, -256], [-42, -290, -196], [.15, .73, .61], 1.91);
pass(413.5, -343.5, .95, [274, 309, -40], [156, -266, -106], [.6, -.94, -.57], 1.37);
pass(-278.5, 380.5, 1.53, [217, 264, -56], [129, -208, -106], [-.57, -.41, -.35], 1.15);
pass(-290.5, -23.5, 1.53, [292, 233, 128], [223, -231, -169], [.17, .55, .38], .94);
pass(-206.5, -315.5, 1.81, [-47, 307, -247], [-14, -264, -169], [-.57, .4, .29], 1.34);
pass(-482.5, 424.5, 2.33, [273, 314, 66], [140, -262, -171], [-.24, .71, -.36], 1.07);
pass(393.5, -291.5, 2.62, [-102, 266, -150], [-18, -274, -186], [-.06, .61, .39], .94);

export type Airborne = {
  body: Shelf;
  point: Vector3;
  speed: Vector3;
  tilt: Quaternion;
  axis: Vector3;
  spin: number;
  t: number;
  size: number;
  heat: number;
  span: number;
  endY: number;
  seed: number;
  close: boolean;
};

export function flights(bodies: Shelf[]): Airborne[] {
  const leaders = new Set<number>();
  return bodies.map(body => {
    const { pivot, center, born, seed, range, key, mass, remote } = body;
    const age = exitTime - born;
    const gate = slabPoint(center, pivot, seed, age);
    const speed = gate.clone().sub(slabPoint(center, pivot, seed, age - .01)).multiplyScalar(100);
    const axis = new Vector3(sin(seed * 63.11), .1 + .37 * seed, cos(seed * 21.91)).normalize();
    const turn = .13 + .58 * seed;
    const tilt = new Quaternion().setFromAxisAngle(axis, age * turn).premultiply(bearing);
    axis.applyQuaternion(bearing);
    const close = remote || leaders.has(key) ? undefined : passes.get(key);
    leaders.add(key);
    if (close) {
      return { body, point: new Vector3(...close.point), speed: new Vector3(...close.speed),
        tilt: new Quaternion().setFromEuler(new Euler(...close.tilt)), axis, spin: close.spin, t: close.t,
        size: 1, heat: .93, span: .31, endY: 58, seed, close: true };
    }

    // 每片断板共享一股横风。外圈沿袭岛岸的空隙，内圈在云底分流，避免把一座岛的碎块散到全幅。
    const jet = mulberry32((remote ? floor(pivot.x / 235) * 16711 + floor(pivot.z / 235) : key * 2) ^ 958517);
    const rng = mulberry32(floor(997 * center.x + 13 * center.y + 5239 * center.z) ^ 632741);
    const size = cbrt(mass);
    const horizon = smoothstep(outerRange, 3250, range);
    const fall = jet(), drift = jet() - .5, slip = jet() - .5;
    const rock = rng(), ember = rng();
    const point = gate.applyQuaternion(bearing);
    speed.applyQuaternion(bearing);
    if (remote) {
      point.add(cloudGate);
      point.y += 1220 + (fall - .5) * 1480 + (rng() - .5) * 730;
      // 最远一层开始时已有岩板沉到云底。错开低空前缘，避免山脊上方整齐地悬着一道火幕。
      point.y -= horizon * range * (.03 + .112 * drift);
    } else {
      const yaw = -1.65 + 2.1 * jet(), depth = 474 + 786 * jet();
      const off = center.clone().sub(pivot).applyQuaternion(tilt);
      point.x = cloudGate.x + sin(yaw) * depth + off.x;
      point.z = cloudGate.z + cos(yaw) * depth + off.z;
      point.y += 1210 + (fall - .5) * 915 + (rng() - .5) * 260;
    }
    speed.y -= 135 + 138 * (1 - fall) + rng() * 70;
    speed.x += drift * 220 + (rng() - .5) * 112;
    speed.z += slip * 162 + (rng() - .5) * 96;
    const spin = turn + (.42 + 1.23 * rng()) / (1 + .037 * size);
    // 按等体积边长扣去两侧烧蚀的外层。窄小碎屑只留在原来的火雨里，厚岩板保留暗芯。
    const loss = remote ? 4 + 25 * rock ** 1.4 + 7 * horizon : 1 + 11 * rock ** 1.7;
    const fraction = clamp01(1 - loss / size) * (body.masonry ? 1 : .86);
    partAtDawn(point, speed, body.radius * fraction, seed);
    const heat = .45 + ember * .64;
    const endY = lerp(93 + 96 * rng(), -71 - max(0, range - 1740) * (.046 + .059 * ember), horizon);
    return { body, point, speed, tilt, axis, spin, t: 0, size: fraction, endY, heat, seed: rng(),
      span: .12 + .19 * ember + .11 * horizon, close: false };
  });
}

export function positionAt(track: Airborne, elapsed: number) {
  const dt = elapsed - track.t;
  const pos = track.point.clone().addScaledVector(track.speed, dt);
  pos.y -= 16 * dt * dt;
  return pos;
}

export function airPose(track: Airborne, elapsed: number, eye: Vector3) {
  if (track.size <= 0) return;
  const position = positionAt(track, elapsed);
  const altitude = position.y - track.endY;
  if (altitude <= 0) return;
  const distance = position.distanceTo(eye);
  const burn = smoothstep(0, track.close ? 62 : 137 + track.seed * 157, altitude);
  const haze = smoothstep(3.03 + track.seed * .68, 3.98 + track.seed * .33, elapsed);
  const scale = track.size * burn * (1 - haze);
  if (scale * track.body.radius < .24 || distance < track.body.radius * scale) return;
  const tilt = new Quaternion().setFromAxisAngle(track.axis, (elapsed - track.t) * track.spin).multiply(track.tilt);
  // 和地平线焰头一样收进远裁面。整片断岩和尾迹共用同一比例，保留原角宽与视差。
  const depth = distance <= 2210 ? 1 : (2210 + 1050 * (1 - Math.exp(-(distance - 2210) / 1050))) / distance;
  const size = cbrt(track.body.mass) * scale;
  const energy = track.heat * (.57 + .43 * burn) * (1 - haze);
  const width = min(track.body.radius * scale, size);
  return { position, tilt, scale, distance, depth, energy, width };
}
