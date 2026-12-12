// 时间从每界近景段的第一帧算。主箭 1.15 秒碰柱顶，1.40 秒触地，附箭追着地表冲击前沿落下。
// 坐标沿用星幕的 three 世界。崩碎、烟尘和折射组件单独按场景坐标给值。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { gameToScene, type V3 } from '@engine/core/坐标.ts';
import { clamp01, hermite, lerp, mulberry32, pick, smoothstep } from '@engine/core/数学.ts';
import { blockGridOf } from '@engine/voxel/方块格.ts';
import { FxLightPool, type FxLight } from '@库/特效/动态光.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import type { Shock } from '@库/特效/冲击扭曲状态.ts';
import { BlockBreaks, DebrisFaceShade, DebrisScreenCap, planBreaks, type BreakEvent } from '@库/特效/方块崩碎.tsx';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { dustJet, dustRing } from '@库/特效/烟尘计划.ts';

import { anchor, footholds, islandArrowHeight, shots, surface, type Realm } from './地形.ts';

type Theme = { seed: number; light: string; edge: Rgb; fire: Rgb; soot: Rgb; rock: string; sweep: number };
const themes: Record<Realm, Theme> = {
  nether: { seed: 911, light: '#ff852f', edge: [1, .21, .038], fire: [1, .48, .045], soot: [.46, .26, .24], rock: 'netherrack', sweep: .43 },
  end: { seed: 421, light: '#c38aff', edge: [.55, .19, 1], fire: [1, .35, .86], soot: [.54, .45, .59], rock: 'end_stone', sweep: -.28 },
  sky: { seed: 352, light: '#77eeff', edge: [.055, .55, 1], fire: [.28, 1, .96], soot: [.63, .69, .81], rock: 'calcite', sweep: -.61 },
  earth: { seed: 131, light: '#ffdb85', edge: [.07, 1, .58], fire: [1, .67, .11], soot: [.47, .38, .31], rock: 'dirt', sweep: .19 },
};
const gold: Rgb = [1, .54, .085];
const ice: Rgb = [.065, .88, 1];
const white: Rgb = [1, .92, .67];
const tau = Math.PI * 2;
const impact = 1.4;
const speed = 36;
const waveSpeed = 14;
const nearFade = [1.15, 2.9] as const;

type Arrow = {
  x: number; y: number; z: number; at: number; slopeX: number; slopeZ: number;
  size: number; velocity: number; roll: number; color: Rgb; main: boolean; fleck: boolean;
};
type Spark = {
  x: number; y: number; z: number; birth: number; span: number; size: number; color: Rgb;
  vx: number; vy: number; vz: number; drag: number; gravity: number; shine: number;
};

function localTerrain(realm: Realm) {
  const cells = surface(realm);
  const lookup = new Map(cells.map(([x, y, z]) => [x * 64 + z, y]));
  const height = (x: number, z: number) => {
    const h = lookup.get(Math.round(x) * 64 + Math.round(z));
    if (h !== undefined) return h;
    // 只有飞出寄染圈的碎屑和烟气会走到这里，沿用同一方位的坑沿高度。
    const scale = 8 / Math.hypot(x, z);
    return lookup.get(Math.round(x * scale) * 64 + Math.round(z * scale)) ?? 0;
  };
  const slope = (x: number, z: number) => {
    const i = Math.floor(x), j = Math.floor(z);
    return lerp(lerp(height(i, j), height(i + 1, j), x - i),
      lerp(height(i, j + 1), height(i + 1, j + 1), x - i), z - j);
  };
  return { cells, height, slope };
}
type Surface = ReturnType<typeof localTerrain>;

// 镜头下压时箭尖保持在上沿以内，距柱顶最后半格加速穿柱。过了柱顶按 36 格/秒直落。
function tipHeight(a: Arrow, sec: number) {
  if (a.main && sec < 0) return islandArrowHeight(sec);
  if (!a.main || sec >= 1.15) return a.y + (a.at - sec) * a.velocity;
  if (sec < 1.1) return hermite(29.1, -20.9, 9.95, -11.55, sec / 1.1);
  return hermite(9.95, -.525, 9, -1.8, (sec - 1.1) / .05);
}

function shower(realm: Realm, ground: Surface) {
  const theme = themes[realm];
  const rand = mulberry32(theme.seed);
  const arrows: Arrow[] = [{
    x: 0, y: 0, z: 0, at: impact, slopeX: 0, slopeZ: 0, size: 1, velocity: speed,
    roll: .45, color: gold, main: true, fleck: false,
  }];
  // 六个脚点优先。其余散布在三圈不同半径，落在格心，留出外面的植被。
  const targets = [...footholds(realm)];
  for (const [radius, count] of [[3.1, 4], [5.5, 6], [7.95, 9]]) {
    for (let i = 0; i < count; i++) {
      const angle = (i + .35 * rand()) * tau / count + radius * .72 + theme.sweep;
      const tx = radius * Math.cos(angle), tz = radius * Math.sin(angle);
      let best: V3 | undefined, min = Infinity;
      for (const cell of ground.cells) {
        const [x, , z] = cell;
        const d = (x - tx) ** 2 + (z - tz) ** 2;
        if (d >= min || x * x + z * z > 69 || targets.some(p => (p[0] - x) ** 2 + (p[2] - z) ** 2 < 4)) continue;
        best = cell; min = d;
      }
      if (best) targets.push(best);
    }
  }
  for (const [i, [x, y, z]] of targets.entries()) {
    const at = impact + Math.hypot(x, z) / waveSpeed;
    const lean = realm === 'end' ? .042 : realm === 'sky' ? .021 : .031;
    const slopeX = theme.sweep * .35 + x * lean, slopeZ = z * lean - .085;
    const color = i % 3 === 0 ? ice : i % 3 === 1 ? gold : theme.edge;
    arrows.push({ x, y, z, at, slopeX, slopeZ, size: .26 + rand() * .19,
      velocity: 13 + rand() * 10, roll: rand() * tau, color, main: false, fleck: false });
    for (let j = 0; j < 3; j++) {
      arrows.push({
        x: x + .26 * (rand() - .5), y, z: z + .26 * (rand() - .5), at: at + (rand() - .53) * .18,
        slopeX: slopeX + (rand() - .5) * .38, slopeZ: slopeZ + (rand() - .5) * .37,
        size: .075 + .09 * rand(), velocity: 12 + 17 * rand(), roll: rand() * tau,
        color: pick(rand, [ice, gold, theme.edge]), main: false, fleck: true,
      });
    }
  }
  return arrows;
}

function debrisPlan(realm: Realm, arrows: readonly Arrow[], ground: Surface) {
  const theme = themes[realm], rand = mulberry32(theme.seed + 229);
  const infected = ['blackstone', 'nether_wart_block', 'netherrack', 'obsidian', 'nether_wart_block'];
  const cells: { at: V3; state: string }[] = [];
  // 碰撞格只给碎片取材、反弹。原位地形、洞壁和柱身已有各自的模型，不能在这里补回去。
  for (const [x, y, z] of ground.cells) {
    const rock = rand() < .21 ? theme.rock : pick(rand, infected);
    cells.push({ at: [x, y - 1, z], state: 'minecraft:' + rock });
  }
  for (let y = 0; y < 9; y++) cells.push({ at: [0, y, 0], state: 'minecraft:' + pick(rand, infected) });
  const events: BreakEvent[] = [
    {
      kind: 'capsule', path: [{ sec: 1.15, p: [0, 0, 9] }, { sec: impact, p: [0, 0, .4] }],
      seed: theme.seed, radius: .72, jitter: 0, push: 2, spread: 10, lift: 4, chips: 70,
      maxParticles: 68, shatter: 9, linger: .1, dust: 0,
    },
    {
      kind: 'sphere', center: [0, 0, -.85], sec: impact, spreadSpeed: waveSpeed,
      radius: 3.1, push: 12, lift: 9, spread: 4, jitter: .27, seed: theme.seed + 391,
      scaleMode: 'mountain', maxDebris: 42, maxParticles: 114, chips: 135, shatter: 12, linger: .14, dust: 0,
    },
  ];
  const dust = dustRing({ sec: impact + .045, at: [0, 0, .1], radius: 8.5, speed: 2.2,
    height: .81, count: 43, color: theme.soot, floor: 0, seed: theme.seed });
  for (const [i, arrow] of arrows.entries()) {
    if (arrow.fleck || arrow.main) continue;
    const at = gameToScene([arrow.x, arrow.y + .065, arrow.z]);
    const onSlope = [-1, 1].some(k => ground.height(arrow.x + k, arrow.z) !== arrow.y ||
      ground.height(arrow.x, arrow.z + k) !== arrow.y);
    events.push({ kind: 'spray', at, sec: arrow.at, radius: onSlope ? .42 : .74, speed: 8 + rand() * 7,
      count: 13, size: [.075, .48], cone: .82, dust: 0, seed: theme.seed + i });
    dust.push(...dustJet({ sec: arrow.at + .055, at, dir: [at[0] * .12, at[1] * .12, 1],
      speed: 6.3, size: .37, life: 1.12, count: 5, alpha: .46, seed: theme.seed + i, color: theme.soot, floor: arrow.y }));
  }
  for (const y of [8.9, 6.4, 4.1, 1.7]) {
    dust.push(...dustJet({ sec: impact - y / speed, at: [0, 0, y], dir: [0, 0, 1], cone: 1.35,
      speed: 5, size: .56, life: .68, count: 7, color: [.28, .105, .15], alpha: .36, seed: theme.seed + Math.round(y * 10) }));
  }
  const plan = planBreaks({
    grid: blockGridOf(cells), origin: [.5, 0, .5],
    collide: (x, y, z) => y < ground.height(x, z) - (x * x + z * z > 12 ? 0 : 1),
  }, events);
  return { ...plan, faces: { ...plan.faces, faceCount: 0 }, dust: plan.dust.concat(dust) };
}

function sparkPlan(realm: Realm, arrows: readonly Arrow[], ground: Surface) {
  const theme = themes[realm], rand = mulberry32(theme.seed * 19);
  const sparks: Spark[] = [];
  const scatter = (x: number, y: number, z: number, sec: number, count: number, reach: number, pillar = false) => {
    for (let i = 0; i < count; i++) {
      const angle = tau * rand(), fast = rand() > .78;
      const horizontal = reach * (.31 + rand()) * (fast ? 1.6 : 1);
      const up = pillar ? (rand() - .4) * 11 : reach * (.12 + .91 * rand()) * (realm === 'nether' ? 1.28 : 1);
      const color = pick(rand, [white, gold, ice, theme.edge, theme.fire, theme.fire]);
      sparks.push({
        x, y, z, birth: sec + .08 * rand() ** 2, span: fast ? .24 + rand() * .44 : .42 + rand() * .67,
        vx: Math.cos(angle) * horizontal, vy: up, vz: Math.sin(angle) * horizontal,
        drag: 1.6 + rand() * 1.5, gravity: pillar ? 16 : 12 + rand() * 13,
        size: (fast ? .027 : .019) + rand() * .037, color, shine: fast ? 3.7 : 2.05,
      });
    }
  };
  for (let y = 9; y > 0; y -= .75) scatter(0, y, 0, impact - y / speed, 23, 11, true);
  for (const a of arrows) if (!a.fleck) scatter(a.x, a.y + .12, a.z, a.at, a.main ? 460 : 23, a.main ? 18 : 8);
  // 潮头过后，火屑变成向上飘的灰；主世界留少量较慢的金点给复明。
  for (let i = 0; i < (realm === 'earth' ? 345 : 208); i++) {
    const a = rand() * tau, r = Math.sqrt(rand()) * 8.2;
    const x = r * Math.cos(a), z = r * Math.sin(a);
    sparks.push({
      x, y: ground.height(x, z) + .24, z,
      birth: impact + r / waveSpeed + rand() * .42, span: .66 + rand() * (realm === 'earth' ? 1.96 : 1.05),
      vx: theme.sweep * 2 + rand() - .5, vy: 1.6 + rand() * (realm === 'nether' ? 6 : 3), vz: rand() - .5,
      drag: .84, gravity: -.42, size: .02 + .058 * rand(), color: i % 3 ? theme.fire : theme.edge, shine: 1.77,
    });
  }
  return sparks;
}

// 共用一支有厚度的像素箭。四向阶梯刃和箭羽从俯视转到侧视时都保留轮廓。
function arrowGeometry() {
  const cube = new T.BoxGeometry();
  const pos = cube.getAttribute('position'), norm = cube.getAttribute('normal');
  const coords: number[] = [], colors: number[] = [], indices: number[] = [];
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, rgb: Rgb, power: number) => {
    const offset = coords.length / 3;
    for (let i = 0; i < pos.count; i++) {
      coords.push(x + pos.getX(i) * w, y + pos.getY(i) * h, z + pos.getZ(i) * d);
      const light = power * (.77 + norm.getY(i) * .16 + norm.getX(i) * .13 - norm.getZ(i) * .09);
      colors.push(rgb[0] * light, rgb[1] * light, rgb[2] * light);
    }
    for (const i of cube.index!.array) indices.push(i + offset);
  };
  const dark: Rgb = [.015, .039, .079];
  box(0, .27, 0, .23, .54, .23, white, 6);
  box(0, .91, 0, .46, .91, .46, gold, 2.4);
  box(0, 4.77, 0, .34, 6.92, .34, dark, 1);
  for (const y of [1.56, 1.98, 5.87, 6.23, 8.14]) box(0, y, 0, .51, .17, .51, gold, 2.75);
  for (const k of [-1, 1]) {
    for (const cross of [false, true]) {
      const vane = (r: number, y: number, w: number, h: number, depth: number, c: Rgb, lum: number) =>
        box(cross ? 0 : r * k, y, cross ? r * k : 0, cross ? depth : w, h, cross ? w : depth, c, lum);
      vane(.188, 4.04, .05, 5.49, .09, ice, 4.25);
      for (let i = 0; i < 4; i++) {
        vane(.287 + i * .178, .63 + i * .24, .185, .31, .21, white, 3.9);
        vane(.287 + i * .178, .998 + i * .24, .185, .43, .18, i === 3 ? gold : ice, i === 3 ? 2.38 : 1.12);
        vane(.26 + i * .151, 6.85 + .31 * i, .155, .79, .118, i % 2 ? ice : white, i % 2 ? 1.51 : 2.72);
      }
    }
  }
  cube.dispose();
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

function buildArrows(arrows: readonly Arrow[]) {
  const geometry = arrowGeometry();
  const material = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false });
  const instances = new T.InstancedMesh(geometry, material, arrows.length);
  const up = new T.Vector3(0, 1, 0);
  const poses = arrows.map(a => {
    const dir = new T.Vector3(a.slopeX, 1, a.slopeZ);
    const length = dir.length();
    const tilt = new T.Quaternion().setFromUnitVectors(up, dir.normalize());
    tilt.multiply(new T.Quaternion().setFromAxisAngle(up, a.roll));
    return new T.Matrix4().makeRotationFromQuaternion(tilt).scale(new T.Vector3(a.size, a.size * length, a.size));
  });
  instances.frustumCulled = false;
  instances.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const pose=new T.Matrix4(), width=new T.Vector3();
  const draw = (sec: number, eye: V3) => {
    let count = 0;
    for (let i = 0; i < arrows.length; i++) {
      const a = arrows[i], y = tipHeight(a, sec), delta = y - a.y;
      if (delta < -8.3 * a.size) continue;
      const x=a.x+a.slopeX*delta, z=a.z+a.slopeZ*delta;
      // 追拍镜头会从两排箭羽间穿过。按相机到整根箭的最短距离收窄近景翼片，保留亮尾。
      const dx=eye[0]-x,dy=eye[1]-y,dz=eye[2]-z;
      const span=8.44*a.size;
      const u=span*clamp01((dx*a.slopeX+dy+dz*a.slopeZ)/(span*(1+a.slopeX**2+a.slopeZ**2)));
      const clearance=Math.hypot(dx-u*a.slopeX,dy-u,dz-u*a.slopeZ);
      const k=a.main?1:smoothstep(.94,2.54,clearance);
      if(k<.015)continue;
      pose.copy(poses[i]).scale(width.set(k,1,k)).setPosition(x,y,z);
      instances.setMatrixAt(count++,pose);
    }
    instances.count = count;
    instances.instanceMatrix.needsUpdate = true;
  };
  return { instances, draw, dispose: () => { instances.dispose(); geometry.dispose(); material.dispose(); } };
}

// 复用线段、端点和碎光的实例缓冲。每帧只覆盖活跃项，跳帧与从头播放的结果一致。
class LightBatch {
  pool: Glow[] = [];
  count = 0;
  line(x: number, y: number, z: number, tx: number, ty: number, tz: number,
       w: number, color: Rgb, alpha: number, hot = 0) {
    if (alpha < .004 || w < .002) return;
    const i = this.count++;
    const g = this.pool[i] ??= new Glow([0, 0, 0], [0, 0, 0], w, color, alpha);
    g.a[0] = x; g.a[1] = y; g.a[2] = z;
    g.b![0] = tx; g.b![1] = ty; g.b![2] = tz;
    g.w = w; g.color = color; g.alpha = alpha; g.hot = hot;
  }
  dot(x: number, y: number, z: number, w: number, color: Rgb, alpha: number, hot = 0) {
    this.line(x, y, z, x, y, z, w, color, alpha, hot);
  }
  ring(x: number, y: number, z: number, r: number, w: number, color: Rgb, alpha: number,
       count: number, angle = 0, fill = 1, tilt = 0, ground?: Surface) {
    if (r < .065 || alpha < .004) return;
    for (let i = 0; i < count; i++) {
      const a = angle + tau * i / count, b = a + tau * fill / count;
      const ax = x + r * Math.cos(a), az = z + r * Math.sin(a);
      const bx = x + r * Math.cos(b), bz = z + r * Math.sin(b);
      this.line(ax, y + tilt * (az - z) + (ground?.slope(ax, az) ?? 0), az,
        bx, y + tilt * (bz - z) + (ground?.slope(bx, bz) ?? 0), bz, w, color, alpha, .17);
    }
  }
}

function buildSparks(sparks: readonly Spark[], ground: Surface) {
  const geometry = new T.BoxGeometry();
  const material = new T.MeshBasicMaterial({ fog: false, toneMapped: false });
  const instances = new T.InstancedMesh(geometry, material, sparks.length);
  instances.frustumCulled = false;
  instances.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const m = new T.Matrix4(), color = new T.Color();
  const draw = (sec: number, batch: LightBatch) => {
    let count = 0;
    for (const f of sparks) {
      const t = sec - f.birth;
      if (t < 0 || t > f.span) continue;
      const k = t / f.span, tail = f.gravity > 0;
      const fade = smoothstep(1, .56, k) * (tail ? 1 : smoothstep(0, .15, k));
      const loss = Math.exp(-f.drag * t), travel = (1 - loss) / f.drag;
      const x = f.x + f.vx * travel, z = f.z + f.vz * travel;
      const y = f.y + f.vy * travel - f.gravity * (t - travel) / f.drag;
      if (y < ground.height(x, z) + .035 || fade < .02) continue;
      const edge = f.size * fade;
      const power = f.shine * fade * (1 - .53 * k);
      m.makeScale(edge, edge, edge).setPosition(x, y, z);
      instances.setMatrixAt(count, m);
      instances.setColorAt(count++, color.setRGB(f.color[0] * power, f.color[1] * power, f.color[2] * power));
      const dt = tail ? Math.min(t, .039) : 0;
      batch.line(x, y, z, x - f.vx * loss * dt, y - (f.vy * loss - f.gravity * travel) * dt,
        z - f.vz * loss * dt, edge * (tail ? 1.04 : 2.32), f.color, power * (tail ? .7 : .19), .24);
    }
    instances.count = count;
    if (count) {
      instances.instanceMatrix.needsUpdate = true;
      instances.instanceColor!.needsUpdate = true;
    }
  };
  // 首帧还没有火星，也先把实例色属性建好。
  instances.setColorAt(0, color);
  instances.instanceColor!.setUsage(T.DynamicDrawUsage);
  return { instances, draw, dispose: () => { instances.dispose(); geometry.dispose(); material.dispose(); } };
}

function drawFlight(batch: LightBatch, a: Arrow, sec: number, theme: Theme) {
  const t = sec - a.at, y = tipHeight(a, sec), delta = y - a.y;
  const s = a.size;
  const end = y + (a.main ? 29 : a.fleck ? 56 : 39) * s;
  if (end < a.y || t > (a.main ? .47 : .21)) return;
  const fade = smoothstep(a.main ? .47 : .21, 0, t);
  const from = Math.max(a.y + .055, y + (a.main ? 6.5 : 3) * s);
  const x = a.x + a.slopeX * (from - a.y), z = a.z + a.slopeZ * (from - a.y);
  const topX = a.x + a.slopeX * (end - a.y), topZ = a.z + a.slopeZ * (end - a.y);
  const weight = a.fleck ? .45 : a.main ? 1 : .81;
  batch.line(x, from, z, topX, end, topZ, s * .67, a.color, .25 * weight * fade);
  batch.line(x, from, z, topX, end, topZ, s * .16, a.color, 2.47 * weight * fade, .31);
  if (delta > 0) {
    batch.dot(a.x + a.slopeX * delta, y, a.z + a.slopeZ * delta, .88 * s, a.color, weight * .67, .54);
    if (a.main) batch.dot(0, y, 0, 2.12, ice, .16);
  }
  if (!a.main) return;
  // 双弦沿三维轨道从尾羽绞开，露出金白箭芯。
  for (const side of [-1, 1]) {
    let px = 0, py = 0, pz = 0;
    for (let i = 0; i <= 54; i++) {
      const u = i / 54, h = y + 5.78 + u * 23;
      const r = .23 + Math.sin(u * Math.PI) * .94;
      const angle = u * 11 - sec * 6.6;
      const qx = Math.cos(angle) * r * side, qz = Math.sin(angle) * r * side;
      if (i && py >= 0) batch.line(px, py, pz, qx, h, qz, .084 - u * .043,
        side === 1 ? ice : theme.edge, 2.41 * fade * (1 - u ** 2), .25);
      px = qx; py = h; pz = qz;
    }
  }
}

function drawPressure(batch: LightBatch, realm: Realm, sec: number, arrows: readonly Arrow[], ground: Surface) {
  const theme = themes[realm], t = sec - impact;
  for (const y of [9, 5.65, 2.2]) {
    const age = t + y / speed;
    if (age < -1e-6 || age > .29) continue;
    const fade = smoothstep(.29, .012, age);
    batch.dot(0, y, 0, 1.76, ice, .91 * fade, .55);
    batch.ring(0, y, 0, .29 + 10.2 * age, .066, gold, 1.97 * fade, 32, y + age, .79);
  }
  if (t < -1e-6 || t > 1.42) return;
  const flash = smoothstep(.25, .008, t);
  batch.dot(0, .6, 0, 1.63 + t * 3.9, white, 2.38 * flash, .62);
  batch.dot(0, .47, 0, 3.18 + t * 4.4, theme.edge, .39 * flash);
  const r = Math.max(0, t) * waveSpeed;
  const fade = smoothstep(10.2, 7.65, r);
  batch.ring(0, .32, 0, r, .09, white, 2.61 * fade, 72, 0, 1, 0, ground);
  batch.ring(0, .33, 0, r, .34, theme.edge, .41 * fade, 72, 0, 1, 0, ground);
  batch.ring(0, .39, 0, r * .86, .055, theme.fire, 1.58 * fade, 48, t, .68, 0, ground);
  if (realm === 'end' || realm === 'sky') {
    for (const sign of [-1, 1]) {
      const tilt = realm === 'sky' ? sign * .34 : 0;
      batch.ring(0, .61 + t * (sign + 1) * 2.2, 0, r * (sign > 0 ? .69 : .91),
        .078, sign > 0 ? theme.edge : ice, 1.42 * fade, 48, sign * t, .86, tilt, ground);
    }
  }
  for (const a of arrows) {
    if (a.main) continue;
    const age = sec - a.at;
    if (age < 0 || age > .34) continue;
    const k = smoothstep(a.fleck ? .115 : .27, .002, age);
    batch.dot(a.x, a.y + .26, a.z, a.size * 3.35, a.color, .84 * k, .24);
    if (a.fleck) continue;
    batch.ring(a.x, .21, a.z, .15 + age * 5.1, .046, a.color, 1.55 * k, 15, 0, 1, 0, ground);
    if (realm === 'nether') {
      batch.line(a.x, a.y + .05, a.z, a.x * 1.08, a.y + 2.4 + 7 * age, a.z * 1.08, .19, theme.fire, 1.54 * k, .38);
    }
  }
}

function lightPool(realm: Realm, sec: number, main: Arrow, ground: Surface) {
  const theme = themes[realm], t = sec - impact;
  const wave = clamp01(t * waveSpeed / 10.6);
  const lights: FxLight[] = [{
    at: [0, Math.max(1.8, tipHeight(main, sec) + .48), 0], distance: 14,
    color: t < -1e-6 ? '#91eaff' : '#ffe0aa',
    intensity: t < -1e-6 ? 45 : 185 * Math.exp(-t * 6.7),
  }];
  for (let i = 0; i < 3; i++) {
    const a = tau * i / 3 + theme.sweep + wave * .57;
    const r = 10.6 * wave, x = r * Math.cos(a), z = r * Math.sin(a);
    lights.push({
      at: [x, ground.slope(x, z) + 1.53, z], color: theme.light, distance: 7.8,
      intensity: 41 * smoothstep(0, .155, t) * smoothstep(1.21, .47, t),
    });
  }
  return lights;
}

export function Fallout({ realm, sec }: { realm: Realm; sec: number }) {
  const fx = useMemo(() => {
    const ground = localTerrain(realm), arrows = shower(realm, ground);
    // 只有屏幕折射直接拿点乘相机矩阵。光片、灯和碎块都继承 Domain 父组的平移。
    const [x, y, z] = anchor(realm);
    const hitAt = (height: number) => gameToScene([x, y + height, z]);
    const shocks: Shock[] = [
      { at: hitAt(8.91), sec: 1.15, radius: 2.8, strength: .47, ringSec: .18, rim: .085, maxScreen: .29 },
      { at: hitAt(.43), sec: impact, radius: 6.1, strength: .73, ringSec: .42, blur: .037,
        sphereFrac: .23, ringFrac: .12, rim: .14, rimColor: themes[realm].fire, maxScreen: .57 },
    ];
    return {
      arrows, shocks, ground, debris: debrisPlan(realm, arrows, ground), batch: new LightBatch(),
      flight: buildArrows(arrows), sparks: buildSparks(sparkPlan(realm, arrows, ground), ground),
    };
  }, [realm]);
  useEffect(() => () => { fx.flight.dispose(); fx.sparks.dispose(); }, [fx]);
  const { arrows, batch, flight, sparks, shocks, debris } = fx;
  batch.count = 0;
  flight.draw(sec,shots(realm,sec).eye);
  sparks.draw(sec, batch);
  for (const arrow of arrows) drawFlight(batch, arrow, sec, themes[realm]);
  drawPressure(batch, realm, sec, arrows, fx.ground);
  return <>
    <primitive object={flight.instances} />
    <primitive object={sparks.instances} />
    <GlowQuads items={batch.pool.slice(0, batch.count)} nearFade={nearFade} />
    <FxLightPool lights={lightPool(realm, sec, arrows[0], fx.ground)} size={4} />
    <ShockDistortion sec={sec} shocks={shocks} drawsScene={false} />
    <ParticleNearFade.Provider value={nearFade}>
      <DebrisFaceShade.Provider value={true}>
        <DebrisScreenCap.Provider value={.137}>
          <group rotation={[-Math.PI / 2, 0, 0]}>
            <BlockBreaks plan={debris} sec={sec} />
          </group>
        </DebrisScreenCap.Provider>
      </DebrisFaceShade.Provider>
    </ParticleNearFade.Provider>
  </>;
}
