// 血肉触手：一节一节的血肉方块沿一条曲线排，根粗梢细，节和节拧着错开，每隔几节鼓一圈。背上紫黑、长一排骨刺，肚皮粉、两列吸盘，梢头是骨刺或者举着一团酸液。
// 曲线由 path 给：这一刻的控制点（米）加固定的节数，节数不随时间变，方块才不会一帧帧地冒出来又没了。姿势函数：whipPath 甩、aimPath 扬起来对准、coilPath 缠柱子、reachPath 往天上伸。
// 动作函数（每根演一段自己的戏，挨着的两根别用同一个）：slamPath 高高扬起再砸下、grabPath 卷起东西举着、crawlPath 贴着面爬、pointPath 从一卷慢慢张开指人、spasmPath 抽搐着蜷起来；都不合适就用 actPath 自己排姿势。
// freeze 从梢往根变成冰；shatter 冻裂：先裂开缝，再一块块崩下来。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep, smoothstep01 } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { beatsAt } from '../手书/节拍.ts';
import { sway } from '../手书/摆动.ts';
import { Ink } from '../手书/画布.tsx';
import { BlockCloud, PropCloud, type PutBlock, type PutProp } from './块云.tsx';
import { bakeBoxes, boneRamp, fangBoxes, standFrame, type BakedBox } from './盒子.ts';
import { greyTint, shadeTint, type Rgb } from './料.ts';
import { acidCells, writeAcid } from './酸液.tsx';

export type TentaclePath = { points: readonly V3[]; /** 一共几节 */ links: number };
export type TentacleProps = {
  film: number;
  path: TentaclePath;
  /** 根、梢的半径（米） */
  radius: readonly [root: number, tip: number];
  /** 一块多大（米），默认 1，和山体一样 */
  cell?: number;
  seed?: number;
  /** 肚皮（吸盘）在根上朝哪边，默认朝下 */
  belly?: V3;
  tip?: 'spike' | 'acid' | 'none';
  /** 酸液团直径（米） */
  acid?: number;
  /** 骨刺大小的倍数，0 = 不长 */
  spikes?: number;
  freeze?: number;
  shatter?: number;
  /** 描边分组号，几根触手挨着时各给一个才分得开 */
  ink?: number;
  /** 投不投影子，默认投。抡得快的那根关掉：影子一帧扫过山身，像闪了一下 */
  shadow?: boolean;
};

const tints: Record<'back' | 'backLight' | 'flank' | 'flankDark' | 'belly' | 'bellyLight' | 'ring', Rgb> = {
  back: greyTint('#2c0a2a'),
  backLight: greyTint('#4b123c'),
  flank: greyTint('#86152f'),
  flankDark: greyTint('#5c0f2b'),
  belly: greyTint('#c25a78'),
  bellyLight: greyTint('#e39db0'),
  ring: greyTint('#3a0d24'),
};

const spike = bakeBoxes(fangBoxes({ length: 1, width: 0.34, bend: 34, steps: 7, tip: 0.14, ramp: boneRamp }));
const tipSpike = bakeBoxes(fangBoxes({ length: 1, width: 0.3, bend: 40, steps: 9, tip: 0.1, ramp: boneRamp }));
const icicle = bakeBoxes(fangBoxes({ length: 1, width: 0.36, bend: 0, steps: 5, tip: 0.2 }).map((box, i): BakedBox => ({ ...box, tile: i % 2 ? 'packedIce' : 'blueIce', tint: shadeTint(1.25), glow: 0.12 })));
/** 吸盘：一圈粉肉框，中间一个黑洞，洞口几颗小牙 */
const sucker = (() => {
  const boxes: BakedBox[] = [];
  const add = (x: number, y: number, z: number, size: V3, tint: Rgb, tile: BakedBox['tile'] = 'fibreGrey') => boxes.push({ frame: new THREE.Matrix4().makeTranslation(x, y, z), size, tile, tint, tileM: 0.6 });
  for (const s of [-1, 1]) {
    add(s * 0.36, 0, 0.14, [0.28, 1, 0.42], tints.bellyLight);
    add(0, s * 0.36, 0.12, [0.46, 0.28, 0.38], tints.belly);
    add(s * 0.17, 0, 0.24, [0.12, 0.14, 0.16], greyTint('#fff3e2'), 'boneGrey');
  }
  add(0, 0, 0.02, [0.5, 0.5, 0.2], greyTint('#14020f'), 'plainGrey');
  return bakeBoxes(boxes);
})();

type Layer = { at: THREE.Vector3; t: THREE.Vector3; n: THREE.Vector3; b: THREE.Vector3; u: number; step: number };
/** 沿曲线每节一个架子：切线、背、侧（侧 × 背 = 切线，反了实例会里外翻过来）。背用双反射往下传，不会突然翻面 */
const layersOf = ({ points, links }: TentaclePath, belly: V3): Layer[] => {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  curve.arcLengthDivisions = Math.max(120, links * 3);
  const step = curve.getLength() / links;
  const out: Layer[] = [];
  let n = new THREE.Vector3(...belly).negate();
  for (let i = 0; i < links; i++) {
    const u = (i + 0.5) / links, at = curve.getPointAt(u), t = curve.getTangentAt(u);
    const prev = out[i - 1];
    if (prev) {
      const v1 = at.clone().sub(prev.at), c1 = v1.lengthSq();
      const nl = prev.n.clone().addScaledVector(v1, (-2 / c1) * v1.dot(prev.n)), tl = prev.t.clone().addScaledVector(v1, (-2 / c1) * v1.dot(prev.t));
      const v2 = t.clone().sub(tl), c2 = v2.lengthSq();
      n = c2 < 1e-12 ? nl : nl.addScaledVector(v2, (-2 / c2) * v2.dot(nl));
    }
    n = n.clone().addScaledVector(t, -n.dot(t));
    if (n.lengthSq() < 1e-6) n.set(1, 0, 0).addScaledVector(t, -t.x);
    n.normalize();
    out.push({ at, t, n, b: new THREE.Vector3().crossVectors(n, t), u, step });
  }
  return out;
};

export const Tentacle: React.FC<TentacleProps> = ({ film, path, radius, cell = 1, seed = 0, belly = [0, 0, -1], tip = 'spike', acid = 0, spikes = 1, freeze = 0, shatter = 0, ink = 20, shadow = true }) => {
  const layers = layersOf(path, belly);
  const thickAt = (i: number, u: number) => {
    const base = lerp(radius[0], radius[1], u ** 0.85) * (1 + 0.35 * smoothstep(0.12, 0, u));
    return base * (i % 5 === 0 ? 1.15 : 1);
  };
  const frostAt = (u: number, h: number) => (freeze <= 0 ? 0 : clamp01((freeze * 1.28 - (1 - u) - 0.16 * h) * 6));
  /** 冻裂后这一块飞到哪、转多少 */
  const burst = (m: THREE.Matrix4, out: THREE.Vector3, h: number, k: number) => {
    if (shatter <= 0) return 1;
    const crack = Math.min(shatter / 0.18, 1), fly = Math.max(0, shatter - 0.18 - 0.12 * h);
    const e = m.elements, push = cell * 0.22 * crack + (7 + 16 * h) * fly;
    const x = e[12]! + out.x * push + (hash2(k, 3, seed) - 0.5) * 14 * fly, y = e[13]! + out.y * push + (hash2(k, 4, seed) - 0.5) * 14 * fly, z = e[14]! + out.z * push + 9 * h * fly - 22 * fly * fly;
    m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((h * 9 - 4) * fly, (h * 13 - 6) * fly, crack * (h - 0.5) * 0.3)));
    m.setPosition(x, y, z);
    return 1 - 0.75 * smoothstep(0.55, 1, shatter);
  };
  const m = new THREE.Matrix4(), side = new THREE.Vector3(), up = new THREE.Vector3(), out = new THREE.Vector3();
  const flesh = (put: PutBlock) => {
    layers.forEach((layer, i) => {
      const r = thickAt(i, layer.u), n = Math.max(1, Math.round((2 * r) / cell)), s = (2 * r) / n;
      // 每节拧一点、一正一反地错开
      const turn = i * 0.05 + (i % 2 ? 0.11 : -0.11);
      side.copy(layer.b).multiplyScalar(Math.cos(turn)).addScaledVector(layer.n, Math.sin(turn));
      up.copy(layer.n).multiplyScalar(Math.cos(turn)).addScaledVector(layer.b, -Math.sin(turn));
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        const inner = a > 0 && a < n - 1 && b > 0 && b < n - 1;
        const corner = (a === 0 || a === n - 1) && (b === 0 || b === n - 1), k = i * 97 + a * 11 + b, h = hash2(k, 1, seed);
        if (inner || (n > 2 && corner && h < 0.72)) continue;
        const p = (a + 0.5 - n / 2) * s, q = (b + 0.5 - n / 2) * s;
        out.copy(side).multiplyScalar(p).addScaledVector(up, q);
        const reach = out.length() || 1e-3, facing = n === 1 ? (i % 3 ? 0.1 : 0.8) : out.dot(layer.n) / reach;
        out.divideScalar(reach);
        const lift = n === 1 ? 0 : s * (0.3 * hash2(k, 2, seed) - 0.06), frost = frostAt(layer.u, h);
        m.makeBasis(side, up, layer.t).setPosition(layer.at.x + out.x * (reach + lift), layer.at.y + out.y * (reach + lift), layer.at.z + out.z * (reach + lift));
        const keep = burst(m, out, h, k), big = s * (1.03 + 0.1 * h + 0.08 * frost) * keep;
        const tint = i % 5 === 0 ? (facing < -0.5 ? tints.belly : tints.ring) : facing > 0.55 ? (h > 0.7 ? tints.backLight : tints.back) : facing < -0.55 ? (h > 0.6 ? tints.bellyLight : tints.belly) : h > 0.45 ? tints.flank : tints.flankDark;
        put(m, [big, big, layer.step * (1.12 + 0.06 * frost) * keep], { tile: facing < -0.55 ? 'fibreGrey' : 'grainGrey', tint, seed: h, frost, tileM: Math.min(cell, s) });
      }
    });
    if (tip === 'acid') {
      const end = layers.at(-1)!;
      out.copy(end.at).addScaledVector(end.t, acid * 0.52);
      writeAcid(put, { at: [out.x, out.y, out.z], size: acid * (1 - smoothstep(0.1, 0.4, shatter)), seed, frost: frostAt(1, 0) }, film);
    }
  };
  const thorns = (put: PutProp) => {
    if (spikes <= 0) return;
    for (let i = 2; i < layers.length - 1; i += 3) {
      const layer = layers[i]!, r = thickAt(i, layer.u), h = hash2(i, 5, seed), long = spikes * (0.9 + 0.9 * h) * lerp(r * 1.15, r * 1.7, layer.u);
      const lean = (h - 0.5) * 0.9, dir = layer.n.clone().addScaledVector(layer.b, lean).addScaledVector(layer.t, 0.55);
      const mat = standFrame(layer.at.clone().addScaledVector(layer.n, r * 0.82).addScaledVector(layer.b, lean * r), dir, layer.t);
      const keep = burst(mat, layer.n, h, i), wide = long * 0.95 * keep;
      put(mat.scale(new THREE.Vector3(wide, wide, long * keep)), { frost: frostAt(layer.u, h), seed: h });
    }
  };
  const cups = (put: PutProp) => {
    for (let i = 1; i < layers.length - 2; i += 2) {
      const layer = layers[i]!, r = thickAt(i, layer.u), two = r > cell * 1.4;
      if (r < cell * 0.6) break;
      for (const s of two ? [-1, 1] : [0]) {
        const h = hash2(i, 7 + s, seed), wide = r * (two ? 0.66 : 1.05) * (0.85 + 0.3 * h);
        const mat = standFrame(layer.at.clone().addScaledVector(layer.n, -r * 1.02).addScaledVector(layer.b, s * r * 0.48), layer.n.clone().negate().addScaledVector(layer.b, s * 0.3), layer.t);
        const keep = burst(mat, layer.n.clone().negate(), h, i * 3 + s);
        put(mat.scale(new THREE.Vector3(wide * keep, wide * keep, wide * keep)), { frost: frostAt(layer.u, h), seed: h });
      }
    }
  };
  const ends = (put: PutProp) => {
    const end = layers.at(-1)!, r = thickAt(1, 1);
    if (tip === 'spike') {
      const mat = standFrame(end.at.clone().addScaledVector(end.t, end.step * 0.2), end.t, end.n.clone().negate()), long = r * 7.5, keep = burst(mat, end.t, 0.5, 9);
      put(mat.scale(new THREE.Vector3(r * 7.4 * keep, r * 7.4 * keep, long * keep)), { frost: frostAt(1, 0), seed: 0.3 });
    } else if (tip === 'acid') {
      // 五根爪子托着酸液团
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2, spread = end.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(end.b, Math.sin(a));
        const mat = standFrame(end.at.clone().addScaledVector(spread, r * 0.7), end.t.clone().multiplyScalar(0.6).addScaledVector(spread, 1), spread.clone().negate()), long = acid * 1.05, keep = burst(mat, spread, 0.4, i);
        put(mat.scale(new THREE.Vector3(long * 0.95 * keep, long * 0.95 * keep, long * keep)), { frost: frostAt(1, 0.2), seed: i / 5 });
      }
    }
  };
  const ice = (put: PutProp) => {
    if (freeze <= 0 || shatter > 0.5) return;
    layers.forEach((layer, i) => {
      for (let q = 0; q < 2; q++) {
        const h = hash2(i, 11 + q, seed), grow = smoothstep01(frostAt(layer.u, h) * 1.4 - 0.4);
        if (grow <= 0.02 || h > 0.75) continue;
        const a = h * 41, r = thickAt(i, layer.u), dir = layer.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(layer.b, Math.sin(a)).addScaledVector(layer.t, 0.5 * (h - 0.3)), long = r * (0.7 + 1.1 * h) * grow;
        const mat = standFrame(layer.at.clone().addScaledVector(dir, r * 0.7), dir, layer.t);
        const keep = burst(mat, dir, h, i + q * 50);
        put(mat.scale(new THREE.Vector3(long * 0.9 * keep, long * 0.9 * keep, long * keep)), { seed: h });
      }
    });
  };
  const most = Math.max(3, Math.ceil((2.6 * radius[0]) / cell)) * 4 * path.links;
  return (
    <Ink id={ink} weight={1} reach={8} unit={cell * 1.6}>
      <BlockCloud capacity={most + (tip === 'acid' ? acidCells : 0)} write={flesh} castShadow={shadow} />
      <PropCloud geometry={spike} capacity={Math.ceil(path.links / 3) + 2} write={thorns} castShadow={shadow} />
      <PropCloud geometry={sucker} capacity={path.links + 4} write={cups} castShadow={shadow} />
      <PropCloud geometry={tipSpike} capacity={6} write={ends} castShadow={shadow} />
      {freeze > 0 && <PropCloud geometry={icicle} capacity={path.links * 2} write={ice} />}
    </Ink>
  );
};

// ---------- 姿势 ----------
const V = (p: V3) => new THREE.Vector3(...p);
const list = (points: THREE.Vector3[]): V3[] => points.map((p) => [p.x, p.y, p.z]);
const linksFor = (length: number, cell: number) => Math.max(8, Math.round(length / (cell * 0.92)));

export type WhipOptions = {
  /** 多长（米） */
  length: number;
  cell?: number;
  /** 整根往哪边倾（水平方向，长度是倾出去占全长的几成） */
  lean?: V3;
  /** 甩的方向和幅度（占全长的几成） */
  swing?: V3;
  phase?: number;
  /** 梢头往倾的方向卷多少 0～1 */
  curl?: number;
};
/** 原地随拍甩：根不动，劲从根往梢传，梢最后到、甩得最远 */
export const whipPath = (film: number, root: V3, { length, cell = 1, lean = [0.2, 0, 0], swing = [0.32, 0, 0], phase = 0, curl = 0.4 }: WhipOptions): TentaclePath => {
  const at = V(root), n = 9;
  const points = Array.from({ length: n }, (_, i) => {
    const u = i / (n - 1);
    const push = sway(film, { delay: 0.02 + 0.2 * u, flip: phase >= 0.5, overshoot: 0.22 }) * u ** 1.35, breathe = 0.05 * Math.sin(film * 2.3 + phase * 6.28 + u * 4) * u;
    const p = V(lean).multiplyScalar(u ** 1.5).addScaledVector(V(swing), push + breathe);
    p.z += u * (1 - 0.16 * u) - curl * 0.42 * Math.max(0, u - 0.62) ** 1.3 * 2.6;
    p.addScaledVector(V(lean).setZ(0).normalize(), curl * 0.5 * Math.max(0, u - 0.6));
    return at.clone().addScaledVector(p, length);
  });
  return { points: list(points), links: linksFor(length, cell) };
};

/** 高高扬起对准 target：先往后仰成一个问号，strike 0→1 往前一探。keep 是梢头离根的水平距离占高的几成 */
export const aimPath = (film: number, root: V3, target: V3, { height, cell = 1, strike = 0, phase = 0, keep = 0.42 }: { height: number; cell?: number; strike?: number; phase?: number; keep?: number }): TentaclePath => {
  const at = V(root), to = V(target).sub(at), flat = to.clone().setZ(0).normalize(), cross = new THREE.Vector3(-flat.y, flat.x, 0);
  const a = sway(film, { delay: phase * 0.12, flip: phase >= 0.5 }), h = height;
  const put = (forward: number, up: number, sideways: number) => at.clone().addScaledVector(flat, forward * h).addScaledVector(cross, sideways * h * a).setZ(at.z + up * h);
  const s = smoothstep01(strike);
  const points = [put(0, -0.08, 0), put(-0.1, 0.2, 0.02), put(-0.25 + 0.1 * s, 0.5, 0.05), put(-0.2 + 0.25 * s, 0.82, 0.08), put(0.02 + 0.36 * s, 0.99 - 0.06 * s, 0.09), put(keep * 0.62 + 0.55 * s, 0.98 - 0.12 * s, 0.09)];
  const last = points.at(-1)!, dir = V(target).sub(last).normalize();
  points.push(last.clone().addScaledVector(dir, h * (0.22 + 0.25 * s)));
  return { points: list(points), links: linksFor(height * 1.75, cell) };
};

/** 缠住一根柱子：从 root 过来，贴着柱子绕 turns 圈，梢头往外一翘。column 是柱子的下端、上端和半径，start 是从哪个方位（度）贴上去，grip 随拍勒紧几成 */
export const coilPath = (film: number, root: V3, column: { from: V3; to: V3; radius: number }, { thick, turns = 2.5, start = 0, cell = 1, slack = 0, grip = 0.05 }: { thick: number; turns?: number; start?: number; cell?: number; /** 松开多少 0～1 */ slack?: number; grip?: number }): TentaclePath => {
  const a = V(column.from), axis = V(column.to).sub(a), z = axis.clone().normalize();
  const x = new THREE.Vector3(1, 0, 0).addScaledVector(z, -z.x).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  const tight = 1 + grip * sway(film) * 0.5 + slack * 0.7, per = 7, n = Math.round(turns * per);
  const on = (k: number, extra = 0) => {
    const turn = ((start * Math.PI) / 180) + (k / per) * Math.PI * 2, u = k / n, r = (column.radius + thick * lerp(0.95, 0.5, u)) * tight + extra;
    return a.clone().addScaledVector(axis, u).addScaledVector(x, Math.cos(turn) * r).addScaledVector(y, Math.sin(turn) * r);
  };
  const r0 = V(root), first = on(0), tangent = on(1).sub(first).normalize();
  const points = [r0, r0.clone().lerp(first, 0.45).add(new THREE.Vector3(0, 0, 0.14 * r0.distanceTo(first) + thick * 0.8 * sway(film, { delay: 0.05 }))), first.clone().addScaledVector(tangent, -thick * 3.4)];
  for (let k = 0; k <= n; k++) points.push(on(k));
  points.push(on(n + 0.7, thick * 1.6), on(n + 1.2, thick * 4));
  const length = r0.distanceTo(first) * 1.1 + turns * 2 * Math.PI * (column.radius + thick * 0.75) + thick * 6;
  return { points: list(points), links: linksFor(length, cell) };
};

/** 往天上伸去挡：先顺着 out 往外拱，再笔直往上，梢头张开；grab 0～1 是伸到位的进度 */
export const reachPath = (film: number, root: V3, { height, out = [0, 0, 0], cell = 1, phase = 0, grab = 1 }: { height: number; out?: V3; cell?: number; phase?: number; grab?: number }): TentaclePath => {
  const at = V(root), o = V(out), n = 8, h = height * lerp(0.35, 1, smoothstep01(grab)), across = new THREE.Vector3(-o.y, o.x, 0).normalize();
  const points = Array.from({ length: n }, (_, i) => {
    const u = i / (n - 1), a = sway(film, { delay: 0.16 * u, flip: phase >= 0.5 });
    return at.clone().addScaledVector(o, Math.sin(Math.min(u * 1.5, 1) * Math.PI * 0.5) * (1 - 0.35 * u)).addScaledVector(across, h * 0.1 * (a * u + 0.5 * Math.sin(u * 6 + phase * 6.28 + film * 1.6) * u)).add(new THREE.Vector3(0, 0, h * u ** 1.12));
  });
  return { points: list(points), links: linksFor(height * 1.08, cell) };
};

// ---------- 动作：一根触手演一段戏 ----------
// 时刻都是全片秒（拿 beatAt 给），说的是梢头到位的那一刻，根比梢早动 lag 秒。姿势之间按「每一节朝哪」转过去再一节节接起来，总长不变，甩得多猛都不会被拉长压短。
const joints = 28;
const upward = new THREE.Vector3(0, 0, 1);
type Shape = { dirs: readonly THREE.Vector3[]; long: number };
const shapeOf = (points: readonly THREE.Vector3[]): Shape => {
  const curve = new THREE.CatmullRomCurve3([...points], false, 'centripetal');
  curve.arcLengthDivisions = 120;
  const spots = curve.getSpacedPoints(joints);
  return { dirs: spots.slice(1).map((p, i) => p.clone().sub(spots[i]!).normalize()), long: curve.getLength() };
};
/** 方向 a 往 b 转 k 成（可以超过 1 或是负的）；正好反着时绕 fallback 转 */
const turnTo = (a: THREE.Vector3, b: THREE.Vector3, k: number, fallback: THREE.Vector3) => {
  const axis = new THREE.Vector3().crossVectors(a, b), s = axis.length();
  if (s < 1e-4) return a.dot(b) > 0 ? a : a.applyAxisAngle(fallback, Math.PI * k);
  return a.applyAxisAngle(axis.divideScalar(s), Math.atan2(s, a.dot(b)) * k);
};
/** 水平方向 flat 的左手边 */
const leftOf = (flat: THREE.Vector3) => new THREE.Vector3(-flat.y, flat.x, 0).normalize();
const flatten = (v: THREE.Vector3, instead: THREE.Vector3 = new THREE.Vector3(1, 0, 0)) => {
  const f = v.clone().setZ(0);
  return f.lengthSq() < 1e-6 ? instead.clone() : f.normalize();
};
/** 从根起一节节接出控制点 */
const chain = (root: V3, dirOf: (u: number, j: number) => THREE.Vector3, stepOf: (j: number) => number): V3[] => {
  const at = V(root), points = [at.clone()];
  for (let j = 0; j < joints; j++) points.push(at.addScaledVector(dirOf((j + 0.5) / joints, j), stepOf(j)).clone());
  return list(points);
};

export type TentacleKey = {
  /** 梢头到位的时刻（全片秒） */
  at: number;
  /** 从上一个姿势过来用几秒 */
  take: number;
  /** 到位时的样子：从根到梢的几个点（米），头一个点是根 */
  shape: readonly V3[];
  /** 到位后冲过头几成再收住；负的是弹回来 */
  over?: number;
  /** strike 先慢后猛（砸、抽），ease 两头缓（举、伸） */
  move?: 'strike' | 'ease';
};
export type ActOptions = {
  /** 大约多长（米）：只用来定节数 */
  length: number;
  cell?: number;
  /** 梢比根晚几秒 */
  lag?: number;
  /** 底下垫着的随拍摆动有多大（弧度）；做动作时摆动要退到底下，别给大 */
  sway?: number;
  /** ≥ 0.5 往另一边摆 */
  phase?: number;
  /** 绷着发抖有多大（弧度） */
  tremble?: number;
};
/** 自己排戏：第一个 key 是起手的样子（at、take 不用管），后面一个接一个到位 */
export const actPath = (film: number, keys: readonly TentacleKey[], { length, cell = 1, lag = 0.1, sway: swing = 0.05, phase = 0, tremble = 0 }: ActOptions): TentaclePath => {
  const shapes = keys.map((key) => shapeOf(key.shape.map(V))), first = keys[0]!.shape;
  const across = leftOf(flatten(V(first.at(-1)!).sub(V(first[0]!)))), steps: number[] = [];
  const points = chain(first[0]!, (u, j) => {
    const t = film + lag * (1 - u), dir = shapes[0]!.dirs[j]!.clone();
    let long = shapes[0]!.long;
    for (let i = 1; i < keys.length; i++) {
      const { at, take, over = 0, move = 'ease' } = keys[i]!, p = (t - at) / take + 1;
      if (p <= 0) break;
      const late = t - at, k = p < 1 ? (move === 'strike' ? 0.18 * p + 0.82 * p ** 3.4 : smoothstep01(p)) : over >= 0 ? 1 + over * Math.exp(-6.5 * late) * Math.sin(late * 15) : 1 + over * Math.exp(-6.5 * late) * Math.abs(Math.sin(late * 11));
      turnTo(dir, shapes[i]!.dirs[j]!, k, across);
      long = lerp(long, shapes[i]!.long, Math.min(k, 1));
    }
    steps[j] = long / joints;
    const a = swing * sway(film, { delay: 0.16 * u, flip: phase >= 0.5 }) * u + tremble * Math.sin(film * 41 + u * 11 + phase * 9) * u;
    return dir.addScaledVector(across, a).normalize();
  }, (j) => steps[j]!);
  return { points, links: linksFor(length, cell) };
};

type Limb = { length: number; cell?: number; phase?: number };
/** 在「往前 flat、往上」的竖面里按全长的几成写一条曲线 */
const profile = (root: THREE.Vector3, flat: THREE.Vector3, length: number, pts: readonly (readonly [forward: number, up: number])[]): V3[] =>
  list(pts.map(([f, h]) => root.clone().addScaledVector(flat, f * length).addScaledVector(upward, h * length)));

export type SlamOptions = Limb & {
  /** 砸在哪：从近到远的几个点，梢头落在最后一个点。砸在山坡上就给几个山面上的点（onMountain） */
  onto: readonly V3[];
  /** 举到最高、砸到的时刻 */
  lift: number;
  hit: number;
  /** 砸完再抬起前半截补一下的时刻 */
  again?: readonly number[];
};
/** 砸：高高扬起、往后仰着绷住，到点猛地抡下来拍在 onto 上，弹一下，之后趴着。碎块用 SlamChips */
export const slamPath = (film: number, root: V3, { length, cell = 1, phase = 0, onto, lift, hit, again = [] }: SlamOptions): TentaclePath => {
  const at = V(root), end = V(onto.at(-1)!), flat = flatten(end.clone().sub(at)), lying = onto.map(V);
  const used = lying.reduce((sum, p, i) => sum + p.distanceTo(i ? lying[i - 1]! : at), 0), hump = Math.min(0.3, Math.max(0.07, ((length - used) / length) * 0.7)) * length;
  const middle = at.clone().lerp(lying[0]!, 0.5).addScaledVector(upward, hump);
  const down = list([at, middle, ...lying]);
  const rest = profile(at, flat, length, [[0, 0], [0.1, 0.2], [0.28, 0.36], [0.5, 0.36], [0.66, 0.22], [0.74, 0.04]]);
  const high = profile(at, flat, length, [[0, 0], [0.13, 0.14], [0.2, 0.37], [0.16, 0.61], [0.02, 0.77], [-0.15, 0.79]]);
  const cocked = profile(at, flat, length, [[0, 0], [0.11, 0.16], [0.11, 0.4], [-0.02, 0.61], [-0.2, 0.7], [-0.35, 0.6]]);
  // 前半截抬起来，根那头还趴着
  const half = list([at, middle, ...lying.map((p, i) => p.clone().addScaledVector(upward, 0.2 * length * ((i + 1) / lying.length) ** 1.5))]);
  const keys: TentacleKey[] = [
    { at: 0, take: 1, shape: rest },
    { at: lift, take: 0.5, shape: high, over: 0.1 },
    { at: hit - 0.15, take: 0.22, shape: cocked },
    { at: hit, take: 0.15, shape: down, move: 'strike', over: -0.12 },
  ];
  for (const t of again) keys.push({ at: t - 0.12, take: 0.24, shape: half }, { at: t, take: 0.12, shape: down, move: 'strike', over: -0.08 });
  return actPath(film, keys, { length, cell, phase, lag: 0.09, sway: 0.03, tremble: 0.05 * smoothstep(lift, lift + 0.1, film) * (1 - smoothstep(hit - 0.1, hit, film)) });
};

/** 砸中那一下崩起来的碎肉：sec 是砸到后几秒，size 是触手梢头那一截有多粗（米） */
export const SlamChips: React.FC<{ at: V3; sec: number; size: number; count?: number; seed?: number; ink?: number }> = ({ at, sec, size, count = 54, seed = 0, ink = 29 }) => {
  if (sec < 0 || sec > 1.5) return null;
  const write = (put: PutBlock) => {
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const [h, g, k] = [hash2(i, 1, seed + 240), hash2(i, 2, seed + 240), hash2(i, 3, seed + 240)], a = (i / count) * Math.PI * 2 + h, out = (1 - Math.exp(-4 * sec)) / 4, flat = size * (3 + 9 * g), high = size * (5 + 15 * k * (1 - 0.6 * g));
      const big = size * (0.16 + 0.5 * h * h) * (1 - smoothstep(0.8, 1.4, sec)), z = high * out - 13 * sec * sec;
      if (big < 0.02 || z < -size) continue;
      m.makeRotationFromEuler(new THREE.Euler(h * 6 + sec * (g - 0.5) * 14, g * 6 + sec * 5 * (k - 0.5), a)).setPosition(at[0] + Math.cos(a) * flat * out, at[1] + Math.sin(a) * flat * out, at[2] + z);
      put(m, [big, big, big], { tile: 'grainGrey', tint: k > 0.75 ? tints.belly : h > 0.5 ? tints.flank : tints.backLight, seed: g });
    }
  };
  return (
    <Ink id={ink} weight={0.9} reach={6} unit={size * 0.4}>
      <BlockCloud capacity={count} write={write} />
    </Ink>
  );
};

export type GrabOptions = Limb & {
  /** 卷着东西的那一截多粗（半径，米），大约是 radius 根和梢的中间 */
  thick: number;
  /** 东西原来在哪：攥住的那一点；举到哪 */
  from: V3;
  to: V3;
  /** 攥住的那一截多粗（半径，米） */
  girth: number;
  /** 攥紧、举到位的时刻；举着以后每个 shake 时刻猛晃一下 */
  grip: number;
  lift: number;
  shake?: readonly number[];
  turns?: number;
  /** 举到位后东西往哪边歪、歪几度 */
  tilt?: number;
};
/** 被 grabPath 攥着的东西这一刻在哪、头朝哪：画树、画冰锥照它摆（at 是攥住的那一点） */
export const grabHold = (film: number, { from, to, grip, lift, shake = [], tilt = 28, phase = 0 }: GrabOptions): { at: V3; up: V3 } => {
  // 先往下一沉再连根拔起来，过了头再落回手里
  const p = clamp01((film - grip) / (lift - grip)), k = film <= grip ? 0 : p < 1 ? p ** 2.2 * (1.25 - 0.25 * p) - 0.05 * Math.sin(Math.min(p * 2.4, 1) * Math.PI) : 1 + 0.07 * Math.exp(-6 * (film - lift)) * Math.sin((film - lift) * 16);
  let jerk = 0;
  for (const t of shake) if (film > t - 0.12) jerk += film < t ? -0.5 * smoothstep(t - 0.12, t, film) : 1.5 * Math.exp(-7 * (film - t)) * Math.cos((film - t) * 20);
  const a = V(from), b = V(to), at = a.lerp(b, k), flat = flatten(V(to).sub(V(from))), side = leftOf(flat);
  const lean = ((tilt * smoothstep01(p) + 26 * jerk + 4 * sway(film, { flip: phase >= 0.5 }) * p) * Math.PI) / 180;
  const up = upward.clone().applyAxisAngle(side, lean);
  at.addScaledVector(flat, jerk * 0.03 * V(from).distanceTo(V(to)));
  return { at: [at.x, at.y, at.z], up: [up.x, up.y, up.z] };
};
/** 卷：梢头松松地绕上去，grip 那一刻勒紧，连根拔起来举到 to，之后每个 shake 猛晃一下 */
export const grabPath = (film: number, root: V3, options: GrabOptions): TentaclePath => {
  const { length, cell = 1, thick, girth, grip, turns = 2.2 } = options, { at, up } = grabHold(film, options), p = V(at), z = V(up);
  const slack = 1 - smoothstep(grip - 0.3, grip, film), high = turns * thick * 1.15;
  const x = flatten(V(root).sub(p)).addScaledVector(z, -flatten(V(root).sub(p)).dot(z)).normalize(), y = new THREE.Vector3().crossVectors(z, x), per = 7, n = Math.round(turns * per);
  const on = (k: number, extra = 0) => {
    const a = (k / per) * Math.PI * 2 + 0.7, u = k / n, r = girth + thick * lerp(0.75, 0.42, u) + (girth * 1.6 + thick) * slack + extra;
    return p.clone().addScaledVector(z, (u - 0.5) * high * (1 + 0.8 * slack)).addScaledVector(x, Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r);
  };
  const r0 = V(root), first = on(0), into = on(1).sub(first).normalize(), before = first.clone().addScaledVector(into, -thick * 2.6);
  // 胳膊那截多出来的长度往上拱，举高、放低时总长都差不多
  const coil = turns * 2 * Math.PI * (girth + thick * 0.6), spare = Math.max(0, length - coil - r0.distanceTo(before) - thick * 6), bow = Math.min(spare * 0.8, length * 0.3) + length * 0.05, far = flatten(before.clone().sub(r0));
  const arm = [0.3, 0.68].map((u, i) => r0.clone().lerp(before, u).addScaledVector(upward, bow * (i ? 0.8 : 1)).addScaledVector(far, -bow * 0.18 * (1 - i)));
  const points = [r0, ...arm, before];
  for (let k = 0; k <= n; k++) points.push(on(k));
  points.push(on(n + 0.8, thick * 0.7), on(n + 1.4, thick * 2.2));
  return { points: list(points), links: linksFor(length, cell) };
};

export type CrawlOptions = Limb & {
  /** 贴着什么爬：从洞里到终点的一串点，头一个点埋在里面，后面的用 onMountain 取山面上的点（往外留半个身子） */
  route: readonly V3[];
  /** 这一片表面朝外的方向：身子一拱一拱往这边鼓 */
  out: V3;
  /** 起爬的时刻、爬几拍；每一拍往前蹿一截，拍点上抓牢 */
  start: number;
  beats?: number;
  /** 梢头从 route 的几成爬到几成 */
  from?: number;
  to?: number;
  /** 拱起来多高（米） */
  arch?: number;
};
/** 爬：从洞里钻出来贴着面往前蹿，一拍一蹿，身子跟着一拱，梢头抬起来探一探 */
export const crawlPath = (film: number, { length, cell = 1, route, out, start, beats = 4, from = 0.35, to = 1, arch = 3 }: CrawlOptions): TentaclePath => {
  const curve = new THREE.CatmullRomCurve3(route.map(V), false, 'centripetal'), whole = curve.getLength(), o = V(out).normalize();
  const b = Math.max(0, beatsAt(film) - beatsAt(start)), i = Math.floor(b), f = b - i;
  // 蹿之前先往回缩一点，临到拍点猛地到位
  const lunge = f < 0.45 ? 0 : f < 0.62 ? -0.12 * Math.sin(((f - 0.45) / 0.17) * Math.PI) : ((f - 0.62) / 0.38) ** 2.2, gone = Math.min(1, (i + lunge) / beats);
  const head = lerp(from, to, gone) * whole, back = curve.getPointAt(0), inside = back.clone().sub(curve.getPointAt(Math.min(1, 2 / whole))).normalize();
  const n = 30;
  const points = Array.from({ length: n + 1 }, (_, k) => {
    const u = k / n, s = head - length * (1 - u);
    if (s <= 0) return back.clone().addScaledVector(inside, -s);
    const v = Math.min(1, s / whole), p = curve.getPointAt(v), t = curve.getTangentAt(v), side = new THREE.Vector3().crossVectors(o, t).normalize();
    // 拱从尾巴往头上跑，一拍一个；快到根那里收平，免得从洞口拔出来
    const wave = Math.max(0, Math.sin((u * 2.2 - b) * Math.PI * 2)) ** 2, grown = smoothstep(0, length * 0.15, s);
    p.addScaledVector(o, arch * grown * (0.25 + wave * (1 - 0.5 * u)) + arch * 1.8 * Math.max(0, u - 0.84) ** 1.4 * 9 * (0.7 + 0.3 * Math.sin(film * 5)));
    return p.addScaledVector(side, arch * 0.55 * grown * Math.sin(u * 8 - b * 1.6) * (1 - 0.4 * u));
  });
  return { points: list(points), links: linksFor(length, cell) };
};

export type PointOptions = Limb & {
  /** 指着谁。目标离镜头近、几乎迎着镜头时，换成画面上同一个位置、和触手差不多远的点，才看得出在指 */
  target: V3;
  /** 开始张开、猛地指到位的时刻 */
  open: number;
  aimed: number;
  /** 没张开时卷几圈，再多就挤成一个疙瘩 */
  turns?: number;
  /** 先往哪边长出去，默认朝上偏目标那边。和指的方向差九十度上下最好看；差得太多，后半截会折回来叠在前半截上 */
  out?: V3;
};
/** 指：在空中卷成一盘，从根往梢慢慢松开，aimed 那一刻最后一截猛地绷直、尖对准 target，之后绷着发抖 */
export const pointPath = (film: number, root: V3, { length, cell = 1, phase = 0, target, open, aimed, turns = 1.3, out }: PointOptions): TentaclePath => {
  const at = V(root), flat = flatten(V(target).sub(at)), start = out ? V(out).normalize() : upward.clone().multiplyScalar(0.86).addScaledVector(flat, 0.5).normalize();
  // 先慢慢松到七成，到点把剩下的一下绷直，冲过头一点
  const slow = 0.7 * smoothstep(open, aimed - 0.14, film), late = film - aimed, snap = clamp01((late + 0.12) / 0.12) ** 2.4, k = slow + 0.3 * snap + (late > 0 ? 0.05 * Math.exp(-7 * late) * Math.sin(late * 22) : 0);
  const elbow = at.clone().addScaledVector(start, length * 0.46), aim = V(target).sub(elbow).normalize(), bend = new THREE.Vector3().crossVectors(start, aim);
  // 卷和松开都在「长出去的方向」和「指的方向」张成的那个面里；out 往画面两边给，镜头才看得清这一盘
  const across = bend.lengthSq() > 1e-4 ? bend.normalize() : leftOf(flat);
  const points = chain(root, (u) => {
    const dir = start.clone();
    turnTo(dir, aim, smoothstep(0.3, 0.72, u) * lerp(0.35, 1, k), across);
    const loose = clamp01(k * 1.5 - 0.5 * u), curl = Math.max(0, (u - 0.26) / 0.74) ** 1.15 * (1 - loose);
    dir.applyAxisAngle(across, turns * Math.PI * 2 * curl);
    const a = 0.04 * sway(film, { delay: 0.16 * u, flip: phase >= 0.5 }) * u + 0.035 * snap * Math.sin(film * 43 + u * 10) * u;
    return dir.addScaledVector(across, a).normalize();
  }, () => length / joints);
  return { points, links: linksFor(length, cell) };
};

export type SpasmOptions = Limb & {
  /** 没挨打时往哪边伸着 */
  out: V3;
  /** 挨那一下的时刻 */
  hit: number;
  /** 几秒蜷成一团 */
  curl?: number;
  turns?: number;
  /** 根上这几成不卷，团就挂在半空，不缩回根上 */
  hold?: number;
  /** 抽的时刻、折的地方、往上卷还是往下卷都看它 */
  seed?: number;
};
/** 抽搐：挨打那一刻整根绷得笔直，接着一下一下抽，每抽一下就蜷进去一截，最后缩成一团还在抖。seed 不同，抽的时刻、折的地方都不一样 */
export const spasmPath = (film: number, root: V3, { length, cell = 1, out, hit, curl = 0.9, turns = 1.5, hold = 0, seed = 0 }: SpasmOptions): TentaclePath => {
  const start = V(out).normalize(), across = leftOf(flatten(start)), side = new THREE.Vector3().crossVectors(across, start).normalize(), since = film - hit, sign = hash2(seed, 1, 250) > 0.5 ? 1 : -1;
  const stiff = since < 0 ? 0 : clamp01(since / 0.05) * Math.exp(-Math.max(0, since - 0.05) / 0.12);
  const jerks: { t: number; at: number; bend: number; yaw: number; share: number }[] = [];
  for (let t = hit + 0.07, i = 0; i < 16; i++) {
    const [h, g, k] = [hash2(i, seed, 251), hash2(i, seed, 252), hash2(i, seed, 253)];
    jerks.push({ t, at: 0.25 + 0.7 * g, bend: (h - 0.35) * 1.5, yaw: (k - 0.5) * 2.2, share: 0.6 + 0.8 * h });
    t += 0.06 + 0.2 * h * (1 + i * 0.08);
  }
  const total = jerks.filter(({ t }) => t < hit + curl).reduce((sum, { share }) => sum + share, 0) || 1;
  const points = chain(root, (u) => {
    let rolled = 0, bend = 0, yaw = 0;
    for (const j of jerks) {
      const dt = since - (j.t - hit) - 0.03 * u;
      if (dt <= 0) continue;
      if (j.t < hit + curl) rolled += (j.share / total) * smoothstep01(dt / 0.07);
      const kick = Math.exp(-dt / 0.09) * clamp01(dt / 0.02), near = Math.exp(-(((u - j.at) / 0.16) ** 2));
      bend += j.bend * kick * near;
      yaw += j.yaw * kick * near;
    }
    const idle = 0.55 * Math.sin(u * 3.4 + seed) * u, wave = 0.12 * sway(film, { delay: 0.16 * u, flip: seed % 2 === 1 }) * u;
    const roll = sign * turns * Math.PI * 2 * (Math.max(0, u - hold) / (1 - hold)) ** 1.5 * Math.min(1, rolled);
    const dir = start.clone().applyAxisAngle(across, (1 - stiff) * (sign * idle * (1 - Math.min(1, rolled)) + roll) + bend + wave);
    return dir.applyAxisAngle(side, yaw + 0.03 * smoothstep(0, 0.1, since) * Math.sin(film * 47 + seed * 3 + u * 12)).normalize();
  }, () => length / joints);
  return { points, links: linksFor(length, cell) };
};
