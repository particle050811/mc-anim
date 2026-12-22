// 血肉触手：一节一节的血肉方块沿一条曲线排，根粗梢细，节和节拧着错开，每隔几节鼓一圈。背上紫黑、长一排骨刺，肚皮粉、两列吸盘，梢头是骨刺或者举着一团酸液。
// 曲线由 path 给：这一刻的控制点（米）加固定的节数，节数不随时间变，方块才不会一帧帧地冒出来又没了。摆姿势的函数在下半截：whipPath 甩、aimPath 扬起来对准、coilPath 缠柱子、reachPath 往天上伸。
// freeze 从梢往根变成冰；shatter 冻裂：先裂开缝，再一块块崩下来。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep, smoothstep01 } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { sway } from '../手书/摆动.ts';
import { Ink } from '../手书/画布.tsx';
import { BlockCloud, PropCloud, type PutBlock, type PutProp } from './块云.tsx';
import { bakeBoxes, boneRamp, fangBoxes, type BakedBox } from './盒子.ts';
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

const spike = bakeBoxes(fangBoxes({ length: 1, width: 0.34, bend: 34, steps: 5, tip: 0.12, ramp: boneRamp }));
const tipSpike = bakeBoxes(fangBoxes({ length: 1, width: 0.3, bend: 40, steps: 8, tip: 0.08, ramp: boneRamp }));
const icicle = bakeBoxes(fangBoxes({ length: 1, width: 0.36, bend: 0, steps: 4, tip: 0.2 }).map((box, i): BakedBox => ({ ...box, tile: i % 2 ? 'packedIce' : 'blueIce', tint: shadeTint(1.25), glow: 0.12 })));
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

export const Tentacle: React.FC<TentacleProps> = ({ film, path, radius, cell = 1, seed = 0, belly = [0, 0, -1], tip = 'spike', acid = 0, spikes = 1, freeze = 0, shatter = 0, ink = 20 }) => {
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
  /** 局部 +z 朝 dir、弯向 toward 的反面 */
  const stand = (at: THREE.Vector3, dir: THREE.Vector3, toward: THREE.Vector3) => {
    const z = dir.clone().normalize(), y = toward.clone().addScaledVector(z, -toward.dot(z)).normalize();
    return new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z).setPosition(at);
  };
  const thorns = (put: PutProp) => {
    if (spikes <= 0) return;
    for (let i = 2; i < layers.length - 1; i += 3) {
      const layer = layers[i]!, r = thickAt(i, layer.u), h = hash2(i, 5, seed), long = spikes * (0.9 + 0.9 * h) * lerp(r * 1.15, r * 1.7, layer.u);
      const lean = (h - 0.5) * 0.9, dir = layer.n.clone().addScaledVector(layer.b, lean).addScaledVector(layer.t, 0.55);
      const mat = stand(layer.at.clone().addScaledVector(layer.n, r * 0.82).addScaledVector(layer.b, lean * r), dir, layer.t.clone().negate());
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
        const mat = stand(layer.at.clone().addScaledVector(layer.n, -r * 1.02).addScaledVector(layer.b, s * r * 0.48), layer.n.clone().negate().addScaledVector(layer.b, s * 0.3), layer.t);
        const keep = burst(mat, layer.n.clone().negate(), h, i * 3 + s);
        put(mat.scale(new THREE.Vector3(wide * keep, wide * keep, wide * keep)), { frost: frostAt(layer.u, h), seed: h });
      }
    }
  };
  const ends = (put: PutProp) => {
    const end = layers.at(-1)!, r = thickAt(1, 1);
    if (tip === 'spike') {
      const mat = stand(end.at.clone().addScaledVector(end.t, end.step * 0.2), end.t, end.n), long = r * 7.5, keep = burst(mat, end.t, 0.5, 9);
      put(mat.scale(new THREE.Vector3(r * 7.4 * keep, r * 7.4 * keep, long * keep)), { frost: frostAt(1, 0), seed: 0.3 });
    } else if (tip === 'acid') {
      // 五根爪子托着酸液团
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2, spread = end.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(end.b, Math.sin(a));
        const mat = stand(end.at.clone().addScaledVector(spread, r * 0.7), end.t.clone().multiplyScalar(0.6).addScaledVector(spread, 1), spread), long = acid * 0.95, keep = burst(mat, spread, 0.4, i);
        put(mat.scale(new THREE.Vector3(long * 0.62 * keep, long * 0.62 * keep, long * keep)), { frost: frostAt(1, 0.2), seed: i / 5 });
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
        const mat = stand(layer.at.clone().addScaledVector(dir, r * 0.7), dir, layer.t);
        const keep = burst(mat, dir, h, i + q * 50);
        put(mat.scale(new THREE.Vector3(long * 0.9 * keep, long * 0.9 * keep, long * keep)), { seed: h });
      }
    });
  };
  const most = Math.max(3, Math.ceil((2.6 * radius[0]) / cell)) * 4 * path.links;
  return (
    <Ink id={ink} weight={1} reach={8} unit={cell * 1.6}>
      <BlockCloud capacity={most + (tip === 'acid' ? acidCells : 0)} write={flesh} />
      <PropCloud geometry={spike} capacity={Math.ceil(path.links / 3) + 2} write={thorns} />
      <PropCloud geometry={sucker} capacity={path.links + 4} write={cups} />
      <PropCloud geometry={tipSpike} capacity={6} write={ends} />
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
