// 近月摄影机比箭慢，余迹保留箭尖真正经过的空间位置。省略的航程从物理钟回采，
// 避免在切出大气层的帧把轨道坐标突变成地表坐标。
import * as T from 'three';
import { lerp, mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { contact, escapeAge, groundScale, lightScale, physicalOrbit, rupture, spaceCut,
  storyClock, viewTilt, worldDistance } from './轨道.ts';
import { novaLens } from './月爆机位.ts';
import { piercePose } from './贯月航迹.ts';

const up = new T.Vector3(0, 1, 0);
const inverseTilt = viewTilt.clone().invert();
const mint: Rgb = [.14, 1.12, 1.68], white: Rgb = [1.52, 1.62, 1.81], violet: Rgb = [.36, .12, 1.44];
const braid: Rgb[] = [mint, [.46, .47, 1.65], white, [.13, 1.42, 1.26], violet, [.52, 1.12, 1.27], [1.12, .82, .64]];
const tau = Math.PI * 2;
const step = .012;
const history = 1.68;

// 壳层用月体局部坐标。接触前只照亮向着箭尖的面，位置、指向均取物理轨道。
// 星爆由受创壳层自身接管，向内钻入的光源不能继续从外面把母星照透。
export function lunarUniforms(sec: number) {
  const active = sec >= spaceCut && sec < contact + .105;
  const power = active ? smoothstep(spaceCut, spaceCut + .24, sec) *
    (1 - smoothstep(contact - .026, contact + .105, sec)) : 0;
  const tip = new T.Vector4(0, 0, 0, 0);
  const axis = new T.Vector3(0, 0, -1);
  if (power > 0) {
    const orbit = piercePose(sec);
    const p = orbit.tip.applyQuaternion(inverseTilt);
    tip.set(p.x, p.y, p.z, power);
    axis.copy(orbit.dir).applyQuaternion(inverseTilt);
  }
  return { lunarIncident: { value: tip }, lunarBeam: { value: axis } };
}

export function centerline(sec: number) {
  const age = sec + escapeAge;
  const now = storyClock(age), travel = worldDistance(now);
  const scale = lightScale(age) / groundScale;
  const lens = novaLens(sec), eye = new T.Vector3(...lens.eye);
  const sight = new T.Vector3(...lens.target).sub(eye).normalize();
  const opening = smoothstep(spaceCut, spaceCut + .41, sec);
  const rush = smoothstep(spaceCut + .55, contact, sec);
  const gain = 1 - smoothstep(contact + .008, rupture - .046, sec);
  const path = [];
  for (let i = 0; i <= Math.round(history / step); ++i) {
    const delay = step * i;
    // 接触后的几帧，螺旋丝逐渐熄灭。它的根与迎面反光仍跟着孔内的光头。
    const { tip, dir } = sec-delay>=contact ? piercePose(sec-delay) : physicalOrbit(now-delay);
    const ray = tip.clone().sub(eye);
    const depth = ray.dot(sight);
    if (depth < .115) break;
    const d = (travel - worldDistance(now - delay)) / groundScale;
    // 截面沿切线走，右轴跟随轨道。宽光芯的投影沿视线与切线的公垂线伸开。
    const right = dir.clone().cross(up).normalize();
    const vertical = right.clone().cross(dir);
    const normal = dir.clone().cross(ray).normalize();
    const radius = scale * (.37 + .25 * opening + .32 * rush + .16 * Math.min(1, d));
    const width = Math.min(.115 * depth, radius) * (.52 + .48 * smoothstep(0, .14, d));
    const edge = smoothstep(.12, .26, depth) * (1 - smoothstep(1.33, history, delay));
    const draw = 1 - smoothstep(.026, .31, sec - contact + delay * .123);
    path.push({ tip, right, vertical, normal, depth, d, width, delay, energy: edge * draw * gain });
  }
  return path;
}
type Trace = ReturnType<typeof centerline>;
type Section = Trace[number];
const around = (q: Section, a: number, radius: number) =>
  q.tip.clone().addScaledVector(q.right, radius * Math.cos(a)).addScaledVector(q.vertical, radius * Math.sin(a));

const random = mulberry32(828711);
const flecks = Array.from({ length: 430 }, (_, i) => ({
  phase: random(), speed: .65 + random() * .57, angle: i * 2.399963,
  pitch: (random() - .5) * 2.7, reach: .56 + random() ** 1.32 * 1.9,
  length: 1 + Math.floor(random() ** 2.8 * 5), width: .0039 + random() ** 2 * .012,
  color: i % 9 === 1 ? [1.5, .71, .22] as Rgb : i % 4 === 0 ? white : mint,
}));

export function lunarSparks(sec: number, path: Trace): GlowItem[] {
  const items: GlowItem[] = [];
  if (path.length < 2) return items;
  const head = path[0], point = head.tip.toArray();
  const open = smoothstep(spaceCut + .01, spaceCut + .49, sec);
  const flight = 1 - smoothstep(contact - .005, contact + .105, sec);
  const lead = head.width * (1.16 + .17 * open);
  const line = (a: T.Vector3, b: T.Vector3, w: number, color: Rgb, alpha: number) => {
    if (alpha > .002) items.push({ a: a.toArray(), b: b.toArray(), w, color, alpha });
  };
  if (flight > 0) {
    items.push(
      { a: point, w: lead * 1.52, color: [.08, .37, 1.32], alpha: .24 * flight },
      { a: point, w: lead * .77, color: mint, alpha: .95 * flight, hot: .13 },
      { a: point, w: lead * .3, color: white, alpha: 4.21 * flight, hot: .67 },
    );
  }
  // 弓上的七根弦延续成七道丝。距离按弧长算，后半程的弧线不会在月面前散成直线。
  for (let arm = 0; arm < braid.length; ++arm) {
    const seed = arm * tau / braid.length;
    let prev = head.tip;
    for (const q of path) {
      const a = seed + 3.72 * sec - (6.4 + .61 * Math.sin(seed)) * q.d;
      const r = q.width * (.39 + .58 * open) * (.89 + .18 * Math.cos(5.8 * q.d + seed)) *
        (.52 + .78 * smoothstep(.018, .55, q.d)) * smoothstep(0, .07, q.d);
      const next = around(q, a, r);
      const flare = .5 + .5 * Math.cos(13.6 * q.d - 6.1 * sec + seed * 2);
      const power = q.energy * (.18 + .74 * flare ** 2) * (.35 + .65 * open);
      if (q !== head) line(prev, next, q.width * (.012 + .006 * flare), braid[arm], power);
      prev = next;
    }
  }
  // 两瓣弯曲的前缘留出暗部，迎向主光的尖部较窄。贴轨道截面展开，镜头侧移时会显出前后遮挡。
  for (let wing = 0; wing < 2; ++wing) {
    let prev = head.tip;
    for (let i = 1; i <= 26 && i < path.length; ++i) {
      const q = path[i], u = i / 26;
      const a = wing * Math.PI + 1.12 + .37 * Math.sin(sec * 4.08) + 1.63 * u;
      const r = q.width * (1.24 + .17 * Math.cos(sec * 5.6 + wing)) * Math.sqrt(u);
      const p = around(q, a, r);
      const k = q.energy * (.24 + .76 * open) * (1 - u) ** 1.55;
      line(prev, p, q.width * .048, mint, .74 * k);
      line(prev, p, q.width * .017, white, 1.64 * k);
      prev = p;
    }
  }
  // 每粒光屑保留出生时的切线和速度。按当前视野中的相对行程拉长，只在暗处重新入流。
  for (const f of flecks) {
    const phase = mod(f.phase + sec * f.speed / history, 1) * history / step;
    const i = Math.floor(phase);
    if (i + 1 + f.length >= path.length) continue;
    const q = path[i];
    const position = (index: number) => {
      const c = path[index];
      const angle = f.angle + f.pitch * c.delay;
      const r = c.width * f.reach * (.29 + .71 * smoothstep(.0, .32, c.d));
      return around(c, angle, r);
    };
    const sample = (j: number) => position(j).lerp(position(j + 1), phase - i);
    const active = q.energy * smoothstep(.012, .08, q.d) * (1 - smoothstep(.96, 1.48, q.delay));
    line(sample(i), sample(i + f.length), q.width * f.width, f.color, active * (.43 + .56 * open));
  }
  return items;
}
