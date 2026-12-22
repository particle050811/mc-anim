// 怡人花和阴郁果（泰坦生物模组的两种作物，全片转折）：照原贴图逐像素立起来的体素小物。
// 花冠、果子是贴图轮廓绕中轴转一圈，叶子是贴图像素挤出厚度再转着摆；颜色全取自原贴图。自己发光，亮暗面仍然看得出来。
// 果子能咬：bites 0、1、2 口，按像素缺掉，露出亮的果肉和籽；汁水用 JuiceBurst，往上飘的光点用 LightMotes，照到雪地上的光用 fruitLamps 写进 look.lamps。
// 尺寸：scale 1 时一像素 = 1/16 米，植株一格高（1 米），和原版作物一样大。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mod, rad } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { png } from '@engine/model/贴图.ts';
import { ownSway } from '../手书/摆动.ts';
import { realSec } from '../手书/节拍.ts';
import { Ink } from '../手书/画布.tsx';
import type { FruitKind } from './补光.ts';
import { Swarm } from './方块群.tsx';
import { blendHex, makeGlowMaterial, makeVoxels, scaleHex, texelHex, type Voxels } from './像素体.ts';

import malgrumPlant from 'asset:贴图/泰坦/阴郁果植株';
import pleasantPlant from 'asset:贴图/泰坦/怡人花植株';

const px = 1 / 16;

// 原贴图的青 0x00ae9c、0x00ffe4 往翠绿偏一点，和紫的那株拉开
const teal = 0x06ab82, cyan = 0x2ff2b4, mint = 0x8cd270;
/** 花冠：伞形，一圈八瓣，中间一点黑蕊，伞底下垂着发亮的花粉珠。cx、cy 是中轴（可以是半格），top 是最高一层 */
const flowerCap = (v: Voxels, cx: number, cy: number, top: number, wide: number) => {
  const reach = Math.ceil(wide) + 2;
  for (let x = -reach; x <= reach; x++) for (let y = -reach; y <= reach; y++) {
    const [dx, dy] = [x + (cx % 1), y + (cy % 1)];
    const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const petal = 0.55 * Math.cos(a * 8);
    const put = (z: number, color: number, glow: number) => v.set(Math.round(cx + dx - 0.001), Math.round(cy + dy - 0.001), z, color, glow);
    if (r < wide - 1.9) put(top, r < 1.1 ? 0x06140f : r < wide - 2.7 ? cyan : teal, r < 1.1 ? 0 : 0.62);
    if (r < wide - 0.8 + petal * 0.4) put(top - 1, r > wide - 1.7 ? teal : cyan, 0.6);
    if (r > wide - 2.6 && r < wide + petal) put(top - 2, r > wide - 0.9 ? teal : cyan, r > wide - 0.9 ? 0.5 : 0.72);
    if (r > wide - 1.1 && r < wide + petal && petal > 0.15) put(top - 3, teal, 0.45);
    if (r < 1.8) put(top - 2, mint, 0.45);
    if (petal > 0.4 && r > wide - 2.4 && r < wide - 1.4) put(top - 4, 0xd8fff2, 1.25);
  }
};

/** 把贴图里一块（叶子）立成一片：x 是离茎多远，贴图行号越小越高；turn 0～3 绕茎转几个直角。中脉厚两格、边上薄一格 */
const leafFrom = (v: Voxels, image: ReturnType<typeof png>, columns: readonly number[], rows: readonly [number, number], stem: number, turn: number, lift: number, glowOf: (c: number) => number) => {
  for (let row = rows[0]; row <= rows[1]; row++) columns.forEach((column) => {
    const color = texelHex(image, column, row);
    if (color === null) return;
    const out = Math.abs(column - 7.5) - 0.5, z = 15 - row + lift;
    if (out < 1) return;
    const thick = texelHex(image, column, row - 1) !== null && texelHex(image, column, row + 1) !== null ? 2 : 1;
    for (let t = 0; t < thick; t++) {
      const [a, b] = [out, t];
      const [x, y] = turn === 0 ? [a + 1, b] : turn === 1 ? [1 - b, a + 1] : turn === 2 ? [-a, 1 - b] : [b, -a];
      v.set(x + stem, y + stem, z, t ? scaleHex(color, 0.86) : color, glowOf(color));
    }
  });
};

const leftColumns = [1, 2, 3, 4, 5, 6, 0], rightColumns = [9, 10, 11, 12, 13, 14, 15];
const plantParts = {
  // 茎占 (0,0)～(1,1) 四格，中轴在 1；头单独一份，晚一点跟着晃
  pleasant: () => {
    const image = png(pleasantPlant);
    const stalk = makeVoxels(), head = makeVoxels();
    const leafGlow = (c: number) => (c === 0x8ac954 ? 0.42 : c === 0x77bb02 ? 0.55 : 0.16);
    for (let z = 0; z < 13; z++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) stalk.set(x, y, z, z === 7 || z === 3 ? 0x8ac954 : scaleHex(0x65bb24, x + y === 1 ? 1 : 0.9), 0.24);
    for (const turn of [0, 2]) leafFrom(stalk, image, leftColumns, [3, 8], 0, turn, 0, leafGlow);
    for (const turn of [0, 1, 2, 3]) leafFrom(stalk, image, rightColumns, [11, 14], 0, turn, turn % 2 ? 1 : 0, leafGlow);
    flowerCap(head, 0.5, 0.5, 15, 5.2);
    return { stalk, head, neck: 12 };
  },
  malgrum: () => {
    const image = png(malgrumPlant);
    const stalk = makeVoxels(), head = makeVoxels();
    const leafGlow = (c: number) => (c === 0xc954c2 ? 0.5 : c === 0xb624bb ? 0.45 : 0.18);
    for (let z = 0; z < 10; z++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) stalk.set(x, y, z, x ? 0x604600 : 0x795800, 0.12);
    leafFrom(stalk, image, leftColumns, [9, 14], 0, 2, 0, leafGlow);
    leafFrom(stalk, image, rightColumns, [7, 12], 0, 0, 0, leafGlow);
    leafFrom(stalk, image, leftColumns, [9, 14], 0, 1, 1, leafGlow);
    leafFrom(stalk, image, rightColumns, [7, 12], 0, 3, -1, leafGlow);
    berry(head, 0.5, 0.5, 12.5, 4.35, 0);
    // 果蒂：四片小叶托着
    for (const [x, y] of [[-1, 0], [-1, 1], [2, 0], [2, 1], [0, -1], [1, -1], [0, 2], [1, 2]] as const) stalk.set(x, y, 9, 0x850087, 0.3);
    return { stalk, head, neck: 9 };
  },
};

/** 果子：体素球，左上（lit = 1 时右上）一块白高光，另一边往下变深；bites 口咬掉，断面是一圈皮、亮果肉和籽 */
const berry = (v: Voxels, cx: number, cy: number, cz: number, radius: number, bites: number, lit = -1) => {
  const reach = Math.ceil(radius) + 1;
  for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) for (let k = -reach; k <= reach; k++) {
    const [x, y, z] = [Math.round(cx + i - 0.001), Math.round(cy + j - 0.001), Math.round(cz + k - 0.001)];
    const [dx, dy, dz] = [x - cx, y - cy, z - cz];
    const r = Math.hypot(dx, dy, dz);
    if (r > radius) continue;
    if (bitten(dx / radius, dy / radius, dz / radius, bites)) continue;
    const light = (lit * 0.45 * dx - 0.55 * dy + 0.7 * dz) / Math.max(r, 0.5);
    const skin = r > radius - 1.05;
    const exposed = bites > 0 && [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([a, b, c]) => bitten((dx + a!) / radius, (dy + b!) / radius, (dz + c!) / radius, bites));
    // 咬口边上一圈皮发黑，缺掉的那块才看得清
    if (exposed && r >= radius - 0.75) v.set(x, y, z, 0x5c0a6e, 0.16);
    else if (skin && !exposed) {
      const shine = Math.hypot(dx - lit * 0.42 * radius, dy + 0.62 * radius, dz - 0.52 * radius) < (lit > 0 ? 0.22 : 0.3) * radius;
      v.set(x, y, z, shine ? 0xffffff : light > 0.25 ? 0xee57e2 : light > -0.35 ? 0xdb13cf : 0x8f0a92, shine ? 1.3 : light > 0.25 ? 0.62 : 0.5);
    } else {
      const seed = Math.abs(r - radius * 0.5) < 0.6 && hash2(x + 40, y * 9 + z, 3) > 0.62;
      const heart = clamp01(1 - r / (radius * 0.8));
      v.set(x, y, z, seed ? 0x5a0060 : blendHex(0xffb4ec, 0xffffff, heart), seed ? 0.1 : 0.6 + 0.6 * heart);
    }
  }
};
/** 咬口：每口两三个牙印叠起来，坐标按果子半径归一，x 是咬进去的方向；整套再转 biteYaw 度，开在画面左前方，迎着镜头 */
const biteYaw = rad(218);
const biteMarks: readonly (readonly [number, number, number, number, number])[] = [
  // 第几口、中心 x、y、z、半径
  [1, 0.94, -0.05, 0.5, 0.68],
  [1, 0.98, 0.02, -0.1, 0.56],
  [2, 0.62, -0.3, 0.1, 0.5],
  [2, 0.55, 0.25, -0.42, 0.52],
  [2, 0.42, 0.1, 0.62, 0.46],
];
const bitten = (x: number, y: number, z: number, bites: number) => {
  const a = x * Math.cos(biteYaw) + y * Math.sin(biteYaw), b = y * Math.cos(biteYaw) - x * Math.sin(biteYaw);
  return biteMarks.some(([at, bx, by, bz, r]) => bites >= at && Math.hypot(a - bx, b - by, z - bz) < r);
};

// ---------- 组件 ----------
const cached = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => {
  let g = cached.get(key);
  if (!g) cached.set(key, (g = make()));
  return g;
};
const useGlow = (value: number) => {
  const glow = useMemo(() => makeGlowMaterial(), []);
  useEffect(() => () => glow.material.dispose(), [glow]);
  glow.glow.value = value;
  return glow.material;
};

export type FruitPlantProps = {
  kind: FruitKind;
  /** 茎根部，z 是地面高度 */
  at: V3;
  yaw?: number;
  /** 1 = 一米高 */
  scale?: number;
  film: number;
  /** 发光 0～1.5：0 = 只受光，1 = 平常 */
  glow?: number;
  /** 动得多大 */
  groove?: number;
  ink?: number;
  /** 被碰歪、躲开：每高 1 米往画面右边多斜几米 */
  bend?: number;
  /** 果子被扯开几米（舞台方向），摘下来以后跟着手走 */
  pull?: V3;
};
/** 长在地上的一株，根不动，自己动自己的，不跟拍子：怡人花轻，茎晃得快，花头左顾右盼；阴郁果沉，坠着慢慢荡，隔一阵往下一沉 */
export const FruitPlant: React.FC<FruitPlantProps> = ({ kind, at, yaw = 0, scale = 1, film, glow = 1, groove = 1, ink = 20, bend = 0, pull = [0, 0, 0] }) => {
  const parts = useMemo(() => {
    let made: ReturnType<(typeof plantParts)['pleasant']> | null = null;
    const get = () => (made ??= plantParts[kind]());
    return { stalk: once(`${kind}-茎`, () => get().stalk.geometry(px, [-px, -px, 0])), head: once(`${kind}-头`, () => get().head.geometry(px, [-px, -px, 0])), neck: kind === 'pleasant' ? 12 : 9 };
  }, [kind]);
  const light = kind === 'pleasant', own = light ? 3 : 8, period = light ? 2.1 : 3.3;
  const material = useGlow(glow * (1.02 + 0.13 * ownSway(film, own + 0.7, light ? 2.7 : 4.1)));
  const s = ownSway(film, own, period) * groove, h = ownSway(film - 0.22, own, period) * groove, about = ownSway(film, own + 0.3, light ? 2.9 : 5) * groove;
  const q = 1 + (light ? 0.02 : 0.035) * ownSway(film, own + 0.5, light ? 1.7 : 2.6) * groove;
  const lean = (light ? 0.13 : 0.09) * s + bend, neck = parts.neck * px, [c, d] = [Math.cos(rad(yaw)) / scale, Math.sin(rad(yaw)) / scale];
  const stalk = new THREE.Matrix4().set(1, 0, lean, 0, 0, 1, 0, 0, 0, 0, q, 0, 0, 0, 0, 1);
  return (
    <Ink id={ink} weight={1} reach={2}>
      <group position={at} rotation={[0, 0, rad(yaw)]} scale={scale}>
        <mesh geometry={parts.stalk} material={material} matrixAutoUpdate={false} matrix={stalk} castShadow receiveShadow />
        <group position={[lean * neck + pull[0] * c + pull[1] * d, pull[1] * c - pull[0] * d, neck * q + pull[2] / scale]} rotation={[rad((light ? 5 : 2) * about), rad((light ? 11 : 14) * h + 40 * bend), rad((light ? 16 : 5) * about)]}>
          <mesh geometry={parts.head} material={material} position={[0, 0, -neck]} castShadow receiveShadow />
        </group>
      </group>
    </Ink>
  );
};

export type FruitProps = {
  kind: FruitKind;
  /** 果子中心 */
  at: V3;
  /** 转角（度，绕 x、y、z）。不转时咬口开在左前方：嘴在画面左边，镜头正好看得见 */
  turn?: V3;
  /** 1 = 果子 0.75 米宽；拿在手里约 0.45 */
  scale?: number;
  /** 咬掉几口：0、1、2 */
  bites?: number;
  glow?: number;
  ink?: number;
};
/** 摘下来的：阴郁果是一颗球，怡人花是一朵带卷须的花 */
export const Fruit: React.FC<FruitProps> = ({ kind, at, turn = [0, 0, 0], scale = 0.45, bites = 0, glow = 1, ink = 21 }) => {
  const n = Math.min(2, Math.max(0, Math.floor(bites)));
  const geometry = useMemo(
    () =>
      once(`${kind}-果-${n}`, () => {
        const v = makeVoxels();
        if (kind === 'malgrum') {
          berry(v, 0, 0, 0, 6.2, n, 1);
          for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) for (let z = 5; z < 8; z++) v.set(x - 1, y, z, x ? 0x604600 : 0x795800, 0.1);
          return v.geometry(px, [-px / 2, -px / 2, -px / 2]);
        }
        flowerCap(v, 0, 0, 4, 5.4);
        // 花托、卷着的茎
        for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) v.set(x, y, 1, 0x72b301, 0.4);
        const curl: readonly (readonly [number, number])[] = [[0, 0], [0, -1], [0, -2], [1, -3], [2, -4], [3, -4], [4, -4], [5, -3], [5, -2]];
        for (const [x, z] of curl) for (const y of [0, 1]) v.set(x, y, z, y ? 0x4f9a18 : 0x65bb24, 0.35);
        const whole = makeVoxels();
        v.each((x, y, z, color, shine) => {
          const [a, b, c] = [x / 5.4, y / 5.4, (z - 2.5) / 5.4];
          if (bitten(a, b, c, n) && z > 0) return;
          const edge = n > 0 && z > 0 && (bitten(a - 0.19, b, c, n) || bitten(a, b - 0.19, c, n) || bitten(a, b, c + 0.19, n));
          whole.set(x, y, z, edge ? 0xd6ffe9 : color, edge ? 0.8 : shine);
        });
        return whole.geometry(px, [-px / 2, -px / 2, -px * 2]);
      }),
    [kind, n],
  );
  const material = useGlow(glow);
  return (
    <Ink id={ink} weight={1} reach={2}>
      <mesh geometry={geometry} material={material} position={at} rotation={[rad(turn[0]), rad(turn[1]), rad(turn[2])]} scale={scale} castShadow receiveShadow />
    </Ink>
  );
};

const burstColors: Record<FruitKind, readonly THREE.Color[]> = {
  pleasant: ['#eafff4', '#6dffb8', '#00ffe4', '#8cff5a'].map((c) => new THREE.Color(c)),
  malgrum: ['#fff0ff', '#ff86f0', '#ee3fe8', '#b12bff'].map((c) => new THREE.Color(c)),
};
/** 咬下去那一下溅出来的汁：hit 是全片秒。小方块沿抛物线飞，边飞边缩；头几帧再有一颗四角星闪一下 */
export const JuiceBurst: React.FC<{ kind: FruitKind; at: V3; /** 往哪边溅（不用是单位向量） */ dir?: V3; hit: number; film: number; scale?: number; count?: number; seed?: number; /** 散得多开，1 = 半个球 */ wide?: number }> = ({ kind, at, dir = [0, -1, 0.6], hit, film, scale = 1, count = 34, seed = 1, wide = 0.95 }) => {
  const t = film - hit;
  if (t < 0 || t > 0.9) return null;
  const colors = burstColors[kind], n = Math.hypot(...dir) || 1;
  const spin = new THREE.Quaternion(), axis = new THREE.Vector3();
  return (
    <Ink id={22} weight={0.7} reach={1}>
      <Swarm
        max={count + 4}
        kind="light"
        write={(put) => {
          for (let i = 0; i < count; i++) {
            const r = (k: number) => hash2(i, seed * 37, k);
            const life = 0.35 + 0.5 * r(1);
            if (t > life) continue;
            const speed = lerp(0.7, 2.7, r(2) ** 1.4) * scale;
            const v = [(dir[0] / n + (r(3) - 0.5) * 2 * wide) * speed, (dir[1] / n + (r(4) - 0.5) * 2 * wide) * speed, (dir[2] / n + (r(5) - 0.3) * 1.6 * wide) * speed];
            // 一出口很快，马上被空气拖住
            const drag = (1 - Math.exp(-5 * t)) / 5;
            const p = [at[0] + v[0]! * drag * 2.2, at[1] + v[1]! * drag * 2.2, at[2] + v[2]! * drag * 2.2 - 2.6 * t * t * scale];
            const s = lerp(0.014, 0.05, r(6) ** 2.2) * scale * (1 - (t / life) ** 2);
            axis.set(r(7) - 0.5, r(8) - 0.5, r(9) - 0.5).normalize();
            put(p, s, colors[Math.floor(r(10) * 4)]!.clone().multiplyScalar(1.7), spin.setFromAxisAngle(axis, 6 * r(11) + 5 * t));
          }
        }}
      />
    </Ink>
  );
};

/** 往上飘的光点：从 at 周围 radius 米里升起来，升到 height 米时缩没 */
export const LightMotes: React.FC<{ kind: FruitKind; at: V3; radius?: number; height?: number; film: number; count?: number; grain?: readonly [number, number]; strength?: number; seed?: number }> = ({ kind, at, radius = 0.4, height = 1.3, film: act, count = 26, grain = [0.012, 0.034], strength = 1, seed = 1 }) => {
  const colors = burstColors[kind], film = realSec(act);
  return (
    <Swarm
      max={count}
      kind="float"
      write={(put) => {
        if (strength <= 0) return;
        for (let i = 0; i < count; i++) {
          const r = (k: number) => hash2(i, seed * 47, k);
          const life = lerp(2.2, 4.4, r(1)), k = mod(film / life + r(2), 1);
          const a = r(3) * Math.PI * 2 + film * 0.5 * (r(4) - 0.5), d = radius * Math.sqrt(r(5)) * (1 - 0.35 * k);
          const p = [at[0] + Math.cos(a) * d + 0.04 * Math.sin(film * 2.1 + r(6) * 6), at[1] + Math.sin(a) * d, at[2] + height * k];
          const s = lerp(grain[0], grain[1], r(7) ** 1.6) * clamp01(k * 8) * clamp01((1 - k) * 2.2) * Math.min(1, strength * 1.4);
          put(p, s, colors[Math.floor(r(8) * 4)]!.clone().multiplyScalar(1.1 + 1.2 * strength));
        }
      }}
    />
  );
};

