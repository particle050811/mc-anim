// 带火的陨石 `FireRocks`：画 火陨石项.ts 的每一颗，放在场景坐标那层。石头在 陨石体.tsx，火是流光带的 fire 质感，火星走 火星条.tsx。
// 火贴着石头的腰往后窜，顺着它飞过的路拖成长尾，尾梢夹几缕黑烟；正面留着石头看得见。
// 挨刀那一刻劈成两半：断面朝里烧得通红，两半一左一右从刀的两侧飞过去，各自打着转、拖着火，落地弹一下、蹭着停住。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, lerpV, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { unitOnSphere } from '@库/特效/拔刀剑剑技/共用.ts';
import { vAdd, vCross, vDot, vLen, vMad, vNorm, vScale, vSub } from '@库/特效/向量.ts';
import { groundY } from '../地点/教堂外/战场.ts';
import type { FireRock } from './火陨石项.ts';
import type { Ribbon } from './流光项.ts';
import { StreamRibbons } from './流光.tsx';
import { gold, Streaks, type Streak } from './火星条.tsx';
import { streaksOf } from './星芒.tsx';
import { Rock } from './陨石体.tsx';

const flame = { core: [1, 0.86, 0.42], body: [1, 0.4, 0.05], edge: [0.62, 0.05, 0.02] } as const;
const soot = { core: [0.1, 0.05, 0.05], body: [0.06, 0.03, 0.04], edge: [0.02, 0.01, 0.02] } as const;
const gravity = 13;

const velocityOf = (at: (sec: number) => V3, t: number): V3 => { const h = 1 / 90; return vScale(vSub(at(t), at(t - h)), 1 / h); };
/** 劈开以后一半的去向：side 往刀的哪一侧；没劈开前两半是同一颗 */
type Half = { at: (sec: number) => V3; side: 1 | -1 };
const halves = (r: FireRock): { normal: V3; list: readonly Half[] } | null => {
  if (r.cutAt === undefined) return null;
  const cut = r.cutAt, p0 = r.at(cut), v0 = velocityOf(r.at, cut), ahead = vNorm(v0, [0, -1, 0]), normal = vNorm(vCross(r.cutDir ?? [0, 0, -1], ahead), [1, 0, 0]), floor = (r.ground ?? groundY) + r.size * 0.2;
  const half = (side: 1 | -1): Half => ({
    side,
    at: (sec) => {
      const age = sec - cut;
      if (age <= 0) return r.at(sec);
      // 往两边让开：先弹出去一个石头那么远，再匀着飘
      const apart = r.size * 0.24 * smoothstep(0, 0.06, age) + (3 + 1.5 * r.size) * age, vz = v0[2] * 0.85 + 2.2;
      const flat = (a: number): V3 => vMad(vMad(p0, normal, side * apart), [v0[0], v0[1], 0], 0.92 * a), z = p0[2] + normal[2] * side * apart + vz * age - 0.5 * gravity * age * age;
      if (z >= floor) { const p = flat(age); return [p[0], p[1], z]; }
      // 落地：弹一下，蹭着地慢下来
      const land = (vz + Math.sqrt(Math.max(0, vz * vz + 2 * gravity * Math.max(0, p0[2] - floor)))) / gravity, slid = Math.max(0, age - land), up = 0.3 * Math.max(0, gravity * land - vz), p = flat(land + (1 - Math.exp(-4 * slid)) / 4);
      return [p[0], p[1], floor + Math.max(0, up * slid - 0.5 * gravity * slid * slid)];
    },
  });
  return { normal, list: [half(1), half(-1)] };
};
/** 自己转：整块慢慢翻，劈开以后各往外翻 */
const turnAt = (r: FireRock, sec: number, side = 0): THREE.Quaternion => {
  const rand = mulberry32(r.seed * 37 + 5), axis = new THREE.Vector3(...unitOnSphere(rand)), rate = lerp(1.2, 3, rand()), until = Math.min(sec, r.cutAt ?? sec), whole = new THREE.Quaternion().setFromAxisAngle(axis, rate * (until - r.from) + r.seed);
  if (!side) return whole;
  const age = Math.min(1.1, sec - r.cutAt!), ahead = vNorm(velocityOf(r.at, r.cutAt!), [0, -1, 0]);
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...ahead), side * 1.5 * age).multiply(whole);
};

/** 一颗（或一半）拖着的火：at 是它的球心，火尾最远回到 since 那一刻的位置；半颗的只在 outward 那侧冒火，断面和当中的人露出来 */
const flamesOf = (r: FireRock, at: (sec: number) => V3, sec: number, key: number, fuel: number, since: number, outward?: V3): Ribbon[] => {
  if (fuel <= 0.02) return [];
  const v = velocityOf(at, sec), speed = vLen(v), ahead = vNorm(v, [0, 0, -1]), [e1, e2] = ((): [V3, V3] => { const a = vNorm(vCross(ahead, Math.abs(ahead[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1])); return [a, vCross(a, ahead)]; })(), R = r.size / 2, lift = 1.5 * (1 - smoothstep(4, 14, speed)), out: Ribbon[] = [];
  const rand = mulberry32(r.seed * 911 + key * 53);
  /** 从尾到头一串点：先贴着石头的皮从 waist（离正前方几弧度）往后爬过腰，再离开石头顺着飞过的路往后拖，越往中间收、越抖；慢的时候火往上窜 */
  const steps = 15, tongue = (toward: number, waist: number, reach: number, shake: number): V3[] => {
    const lean = outward ? Math.atan2(vDot(outward, e2), vDot(outward, e1)) : 0, angle = outward ? lean + (((toward - lean + 9 * Math.PI) % (2 * Math.PI)) - Math.PI) * 0.42 : toward;
    const fast = Math.max(speed, 7), long = Math.min(reach, (sec - since) * fast), leave = Math.max(waist, 1.85), hug = Math.min(0.5, (R * (leave - waist)) / (long + R));
    return Array.from({ length: steps + 1 }, (_, k): V3 => {
      const s = 1 - k / steps, on = hug > 0 ? Math.min(1, s / hug) : 1, off = (s - hug * on) / (1 - hug), a = waist + (leave - waist) * on, c = at(sec - (off * long) / fast);
      const wide = R * 1.05 * Math.sin(a) * (1 + 0.9 * off ** 0.7 - 1.55 * off ** 1.1), sway = R * shake * off * Math.sin(angle * 3 + sec * 13 - off * 5);
      const p = vMad(vMad(vMad(c, ahead, R * 1.05 * Math.cos(a) * (1 - off)), e1, wide * Math.cos(angle) + sway * Math.sin(angle)), e2, wide * Math.sin(angle) - sway * Math.cos(angle));
      return [p[0], p[1], p[2] + (lift * long * 0.5 + R * 0.35) * off ** 1.3];
    });
  };
  const widths = (w: number, thin = 1) => Array.from({ length: steps + 1 }, (_, k) => w * (0.12 + 0.88 * (k / steps) ** 0.7) * (k > steps * 0.75 ? 1 - (1 - thin) * ((k / steps - 0.75) / 0.25) : 1));
  // 石头正面留着看得见：火挡在它和镜头之间的那一截淡掉
  const veil = { at: at(sec), radius: R * 1.05, keep: 0.06 };
  out.push({ path: tongue(0, outward ? 1.9 : Math.PI - 0.7, r.size * 3.8 * fuel, 0.4), width: widths(R * 0.95), look: 'fire', ...flame, alpha: 0.95 * fuel, seed: r.seed + key, flow: 10, veil, glow: 0.6 });
  // 一半从石头前脸爬过来：正面的一段看不见，露出来的就是沿着轮廓的一圈火边
  for (let i = 0; i < 20; i++) {
    const front = i % 2, angle = ((i + 0.7 * rand()) / 20) * Math.PI * 2, long = r.size * lerp(1.4, front ? 3 : 4.4, rand() ** 1.5) * fuel, waist = front ? lerp(0.5, 0.95, rand()) : lerp(1.35, 1.95, rand());
    out.push({ path: tongue(angle, waist, long, 0.3), width: widths(R * lerp(0.2, 0.42, rand()), front ? 0.3 : 1), look: 'fire', ...flame, alpha: fuel, seed: r.seed * 3 + key * 17 + i, flow: lerp(7, 12, rand()), veil, glow: 0.6 });
  }
  for (let i = 0; i < 5; i++) {
    const path = tongue(rand() * 6.3, 1.1, r.size * lerp(3.4, 5.6, rand()) * fuel, 0.6).slice(0, 11);
    out.push({ path, width: R * lerp(0.14, 0.26, rand()), look: 'wind', ...soot, alpha: 0.5 * fuel, seed: r.seed * 5 + key + i, glow: 0 });
  }
  return out;
};
/** 一路甩下来的火星、身后那团橙光 */
const sparksOf = (r: FireRock, at: (sec: number) => V3, sec: number, key: number, fuel: number): Streak[] => {
  if (fuel <= 0.02) return [];
  const p = at(sec), v = velocityOf(at, sec), out: Streak[] = [{ a: p, b: p, w: r.size * 0.95, heat: 0.36, alpha: 0.55 * fuel, color: gold, round: true }];
  for (let i = 0; i < 44; i++) {
    const fixed = mulberry32(r.seed * 613 + key * 71 + i), life = lerp(0.28, 0.75, fixed()), cycle = sec / life + fixed(), age = (cycle % 1) * life, born = sec - age;
    if (born < r.from || born > r.to) continue;
    const rand = mulberry32(r.seed * 613 + key * 71 + i + Math.floor(cycle) * 7919), d = unitOnSphere(rand), start = vMad(at(born), d, r.size * 0.46), drift = vAdd(vScale(v, lerp(0.08, 0.4, rand())), vMad([0, 0, 1.4], d, lerp(0.8, 3.4, rand())));
    const place = (a: number): V3 => { const q = vMad(start, drift, a); return [q[0], q[1], q[2] - 1.6 * a * a]; };
    out.push({ a: place(age - 0.03), b: place(age), w: lerp(0.012, 0.03, rand()) * Math.sqrt(r.size), heat: 0.95 * (1 - age / life), alpha: fuel * (1 - age / life) ** 0.6, color: gold });
  }
  return out;
};

/** 这一刻活着的每一块：整颗，或两半 */
const bodiesOf = (r: FireRock, sec: number) => {
  if (sec < r.from || sec >= r.to) return [];
  const cut = r.cutAt !== undefined && sec >= r.cutAt ? halves(r) : null;
  if (!cut) return [{ at: r.at, side: 0 as const, normal: null, fuel: smoothstep(0, 0.12, sec - r.from), key: 0 }];
  const age = sec - r.cutAt!;
  return cut.list.map((h, i) => ({ at: h.at, side: h.side, normal: cut.normal, fuel: 0.8 - 0.55 * smoothstep(0.3, 1.5, age), key: i + 1 }));
};
const crumbs = 14;
/** 劈开时崩出去的碎块 */
const crumbsOf = (r: FireRock, sec: number) => {
  const age = r.cutAt === undefined ? -1 : sec - r.cutAt;
  if (age < 0 || age > 1.6 || sec >= r.to) return [];
  const v0 = velocityOf(r.at, r.cutAt!), p0 = r.at(r.cutAt!), floor = (r.ground ?? groundY) + 0.05;
  return Array.from({ length: crumbs }, (_, i) => {
    const rand = mulberry32(r.seed * 331 + i * 19), d = unitOnSphere(rand), v = vAdd(vScale(v0, lerp(0.25, 0.8, rand())), vMad([0, 0, 2.5], d, lerp(3, 9, rand()))), size = r.size * lerp(0.07, 0.2, rand() ** 1.6), p = vMad(vMad(p0, d, r.size * 0.3), v, age), spin = lerp(5, 14, rand()), axis = unitOnSphere(rand);
    return { key: i, seed: r.seed + i, size, at: [p[0], p[1], Math.max(floor, p[2] - 0.5 * gravity * age * age)] as V3, turn: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis), spin * Math.min(age, 0.9)) };
  });
};

/** 每颗陨石照亮四周的灯 */
export const rockLights = (items: readonly FireRock[], sec: number): FxLight[] => items.flatMap((r) => bodiesOf(r, sec).map((b) => ({ at: b.at(sec), color: '#ff8a3c', intensity: 9 * r.size * b.fuel, distance: 6 + r.size * 3 })));

export const FireRocks: React.FC<{ items: readonly FireRock[]; sec: number }> = ({ items, sec }) => {
  const live = items.filter((r) => sec >= r.from && sec < r.to), ribbons: Ribbon[] = [], sparks: Streak[] = [], burst: Streak[] = [], bodies: React.ReactNode[] = [];
  live.forEach((r, n) => {
    for (const b of bodiesOf(r, sec)) {
      const p = b.at(sec), turn = turnAt(r, sec, b.side), back = vScale(vNorm(velocityOf(b.at, sec), [0, 0, -1]), -1);
      const normal = b.normal && (new THREE.Vector3(...b.normal).applyQuaternion(turnAt(r, r.cutAt!).invert()).toArray() as V3);
      bodies.push(<Rock key={`${n}-${b.key}`} at={p} size={r.size} turn={turn} seed={r.seed} sec={sec} back={back} cut={normal && b.side ? { normal, side: b.side, hot: 1 - smoothstep(0.3, 1.6, sec - r.cutAt!) } : undefined} />);
      ribbons.push(...flamesOf(r, b.at, sec, b.key, b.fuel, b.side ? r.cutAt! : r.from, b.normal && b.side ? vScale(b.normal, b.side) : undefined));
      sparks.push(...sparksOf(r, b.at, sec, b.key, b.fuel));
    }
    for (const c of crumbsOf(r, sec)) bodies.push(<Rock key={`${n}-c${c.key}`} at={c.at} size={c.size} turn={c.turn} seed={c.seed} sec={sec} back={[0, 0, 1]} />);
    // 劈开之前拖着的那条火尾留在原处，很快烧完
    const left = r.cutAt === undefined || sec < r.cutAt ? 0 : 1 - (sec - r.cutAt) / 0.28;
    if (left > 0) ribbons.push(...flamesOf(r, r.at, r.cutAt!, 0, 1, r.from).map((x) => ({ ...x, alpha: x.alpha * left, burn: 1 - left })));
    if (r.cutAt !== undefined) burst.push(...streaksOf({ sec: r.cutAt, at: r.at(r.cutAt), strength: 0.34 * r.size, seed: r.seed + 9 }, sec));
  });
  return (
    <>
      {bodies}
      <StreamRibbons items={ribbons} sec={sec} renderOrder={24} />
      <Streaks items={sparks} renderOrder={23} />
      <Streaks items={burst} />
    </>
  );
};
